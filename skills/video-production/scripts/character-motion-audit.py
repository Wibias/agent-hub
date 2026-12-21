"""Audit one local, baked UAL GLB. Optional, tightly scoped KinemIQ idle repair."""
import argparse
from dataclasses import asdict
import hashlib
import json
import math
from pathlib import Path
import struct
import tempfile

import motion_audit as ma
from motion_audit.loaders.gltf import _accessor
import numpy as np


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def read_glb(path):
    require(path.suffix.lower() == ".glb" and path.is_file(), "expected a local GLB")
    require(path.stat().st_size <= 64 * 1024**2, "GLB exceeds 64 MiB")
    raw = path.read_bytes()
    magic, version, size, n, kind = struct.unpack_from("<4sIIII", raw)
    require((magic, version, size, kind) == (b"glTF", 2, len(raw), 0x4E4F534A), "invalid GLB 2")
    doc = json.loads(raw[20:20+n])
    length, kind = struct.unpack_from("<II", raw, 20+n)
    data = raw[28+n:]
    require(kind == 0x004E4942 and length == len(data) and len(doc["buffers"]) == 1
            and not any("uri" in entry for entry in doc["buffers"] + doc.get("images", [])),
            "expected one embedded BIN and no external resources")
    require(len(doc["animations"]) == 1 and len(doc["nodes"]) <= 128,
            "expected one animation and at most 128 nodes")
    skins = doc.get("skins", [])
    require(all(s["joints"] == skins[0]["joints"] for s in skins), "different skin hierarchies")
    anim = doc["animations"][0]
    tracks = set()
    frames = None
    for ch in anim["channels"]:
        node, key = ch["target"]["node"], ch["target"]["path"]
        require(key in ("rotation", "translation") and (node, key) not in tracks,
                "only unique translation and rotation tracks supported")
        tracks.add((node, key))
        s = anim["samplers"][ch["sampler"]]
        time, values = (doc["accessors"][s[k]] for k in ("input", "output"))
        frames = time["count"] if frames is None else frames
        require(3 <= frames <= 1800 and time["count"] == values["count"] == frames
                and s.get("interpolation", "LINEAR") == "LINEAR"
                and time["type"] == "SCALAR" and values["type"] == ("VEC4" if key == "rotation" else "VEC3")
                and all("bufferView" in a and a["componentType"] == 5126 for a in (time, values)),
                "expected dense float LINEAR tracks, 3 to 1800 samples")
        t = _accessor(doc, [data], s["input"])[:, 0]
        v = _accessor(doc, [data], s["output"])
        require(np.allclose(t, np.arange(frames) / 30, atol=3e-6, rtol=0)
                and abs(time["max"][0] - t[-1]) < 3e-6, "expected baked 30 Hz from zero")
        require(np.isfinite(v).all() and (key != "rotation" or
                np.allclose(np.linalg.norm(v, axis=1), 1, atol=1e-4)), "invalid transform")
    require(len(anim["samplers"]) == len(tracks) and
            {ch["sampler"] for ch in anim["channels"]} == set(range(len(tracks))),
            "expected one sampler per track")
    return doc, data, frames, hashlib.sha256(raw).hexdigest()


def measure(path, loop=False):
    doc, data, frames, digest = read_glb(path)
    c = ma.load_gltf(path, skeleton="ual", fps=30, loop=loop)
    require(c.n_frames == frames and np.isfinite(c.positions).all() and np.isfinite(c.rotations).all(),
            "sampling mismatch or non-finite pose")
    require(len(set(c.joint_names)) == len(c.joint_names) and set(ma.UAL.values()) <= set(c.joint_names),
            "expected unique UAL joints including both toes and wrists")
    audit = ma.audit(c)
    checks = {item.name: dict(status=item.status, **asdict(item)) for item in audit}
    slide = checks["foot_slide_total"]["detail"]
    if not math.isfinite(slide["slide_per_travel"]):
        slide["slide_per_travel"] = None
    missing = [k for k in ("twist_flip", "floor_penetration", "joint_rom", "knee_flip", "knee_reversal")
               if checks[k]["skipped"]]
    missing.extend(f"contact_{s}" for s in "lr" if not slide[f"planted_{s}_s"])
    # World-space second differences are a motion proxy, including intentional acceleration.
    accel = np.linalg.norm(np.diff(c.positions, n=2, axis=0), axis=-1) * 1000
    report = dict(sha256=digest, clip=c.name, frames=frames, fps=30, loop=loop,
                  joints=len(c.joint_names), failures=[i.name for i in audit.failures],
                  missing=missing, checks=checks, second_difference_rms_mm=float(np.mean(accel**2)**.5))
    json.dumps(report, allow_nan=False)
    return report, c, doc, data


def rig_digest(doc, data):
    # This profile is specific to the three-skin mannequin. Its image view moves on export.
    static = {k: doc[k] for k in ("nodes", "skins", "meshes", "materials", "textures",
                                  "samplers", "scene", "scenes")}
    static["accessors"] = doc["accessors"][:27]
    static["views"] = doc["bufferViews"][:27]
    image, = doc["images"]
    static["mime"] = image["mimeType"]
    h = hashlib.sha256(json.dumps(static, sort_keys=True).encode())
    for view in static["views"] + [doc["bufferViews"][image["bufferView"]]]:
        start = view.get("byteOffset", 0)
        h.update(data[start:start + view["byteLength"]])
    return h.hexdigest()


def body(c, doc, data):
    # Linear blend skinning of the known body primitive. Static scales differ from 1 by <3e-6.
    def acc(i):
        return _accessor(doc, [data], i)

    bind = acc(doc["skins"][2]["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
    attrs = doc["meshes"][2]["primitives"][0]["attributes"]
    pos = acc(attrs["POSITION"])
    weights = acc(attrs["WEIGHTS_0"])
    indices = acc(attrs["JOINTS_0"]).astype(int)
    transforms = np.concatenate([c.rotations, c.positions[..., None]], axis=-1) @ bind
    vertices = np.column_stack([pos, np.ones(len(pos))])
    result = np.zeros((c.n_frames, len(pos), 3))
    for i in range(4):
        result += np.einsum("fvij,vj->fvi", transforms[:, indices[:, i]], vertices) * weights[None, :, i, None]
    require(np.isfinite(result).all(), "invalid skin")
    return result * 1000


def guard(before, after, output):
    a, original, doc, data = before
    b, edited, new_doc, new_data = after
    require(rig_digest(new_doc, new_data) == rig_digest(doc, data)
            and original.joint_names == edited.joint_names and original.parents == edited.parents
            and a["frames"] == b["frames"], "rig or timing changed")
    require(not b["failures"] and not b["missing"], "remaining or new audit failures")
    old, new = (x["checks"]["foot_slide_total"] for x in (a, b))
    require(new["value"] < .5 * old["value"] and
            b["second_difference_rms_mm"] < a["second_difference_rms_mm"],
            "insufficient slip or jitter improvement")
    for s in "lr":
        key = f"planted_{s}_s"
        require(new["detail"][key] >= old["detail"][key], "lost planted time")
    root = [original.index(j) for j in ("root", "pelvis")]
    require(np.linalg.norm(original.positions[:, root] - edited.positions[:, root], axis=2).max() < .001,
            "root or pelvis changed over 1 mm")
    v, w = body(original, doc, data), body(edited, new_doc, new_data)
    peak = np.linalg.norm((v - w)[[0, -1]], axis=2).max()
    output["endpoint_max_mm"] = float(peak)
    require(peak <= 2, "body endpoint moved over 2 mm")
    for side, sign in (("l", 1), ("r", -1)):
        mask = (v[0, :, 1] < 0) & (v[0, :, 0] * sign > 0)
        require(mask.sum() >= 20, "insufficient sole samples")
        soles = [mesh[:, mask] for mesh in (v, w)]
        y0, y1 = [sole[:, :, 1].min(axis=1) for sole in soles]
        travel = [float(np.linalg.norm(np.diff(sole[:, :, [0, 2]], axis=0), axis=2).sum(axis=0).mean())
                  for sole in soles]
        output["sole_" + side] = dict(vertices=int(mask.sum()), mean_travel_mm=travel,
                                      min_y_mm=[float(y0.min()), float(y1.min())])
        require(np.max(abs(y1 - y0)) <= 1 and travel[1] <= travel[0] + .1,
                "sole height or travel regression")


def candidate(source, dest, before, output):
    import motion_polish as mp
    from motion_polish.stages.footlock import FootLockSettings

    check_pin(mp, "0e0d80832d05973b7b6dbf0dd786dc35d5d93c1578a9f033cd1e99a43322aac2")
    require(dest.suffix.lower() == ".glb" and not dest.exists(), "choose a fresh .glb path")
    report, c, doc, data = before
    require(doc.get("skins") and not doc.get("extensionsUsed") and not doc.get("extensions") and
            rig_digest(doc, data) == "02d1e908882851f72ac6140ffe3ecaa29d4ee53ccc38d6037360f1abf835c788",
            "expected original KinemIQ mannequin binding")
    slide = report["checks"]["foot_slide_total"]["detail"]
    require(15 <= c.n_frames <= 150 and min(slide["planted_l_s"], slide["planted_r_s"]) >= .9 * c.duration
            and slide["root_travel_m"] <= .1 and "foot_slide_standing" in report["failures"]
            and set(report["failures"]) <= {"foot_slide_standing", "twist_flip"},
            "expected a short planted idle with failed standing drift")
    m = mp.load(source)
    require(m.n_frames == c.n_frames and m.skeleton.names == c.joint_names and
            np.allclose(m.positions(), c.positions, atol=1e-5), "Polish import mismatch")
    settings = mp.PolishSettings()
    for name, spec in settings.stages.items():
        spec.enabled = name in ("twist", "smooth", "footlock")
    settings.enable("footlock", FootLockSettings(pin_height=False, pole_bias=0))
    result = mp.polish(m, settings)
    require(not result.warnings and not result.pose.get("regressions"), f"Polish warnings {result.warnings}")
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        path = Path(tmp) / "trial.glb"
        mp.write_glb(result.motion, path, template=source)
        after = measure(path)
        output["after"] = after[0]
        guard(before, after, output)
        require(hashlib.sha256(source.read_bytes()).hexdigest() == report["sha256"], "source changed")
        with dest.open("xb") as f:
            f.write(path.read_bytes())


def check_pin(package, expected):
    root = Path(package.__file__).parent
    h = hashlib.sha256()
    for path in sorted(root.rglob("*.py"), key=lambda p: p.relative_to(root).as_posix()):
        h.update(path.relative_to(root).as_posix().encode())
        h.update(path.read_bytes().replace(b"\r\n", b"\n"))
    require(h.hexdigest() == expected, f"use pinned {package.__name__} sources")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--loop", action="store_true", help="check a closed loop seam")
    mode.add_argument("--polish-to", type=Path, help="fresh GLB path for a planted mannequin idle")
    args = parser.parse_args()
    output = {}
    try:
        check_pin(ma, "cc9f74e94e08287655030aa0fb452040ee3263bf31e0547d1dc1e912cba87e3e")
        before = measure(args.source, args.loop)
        output = before[0]
        require(not output["missing"], "incomplete pose or contact evidence")
        if args.polish_to:
            output = {"before": output}
            candidate(args.source, args.polish_to, before, output)
        print(json.dumps(output, allow_nan=False))
    except Exception as exc:
        print(json.dumps(dict(output, error=str(exc) or type(exc).__name__), allow_nan=False))
        raise SystemExit(2)
    raise SystemExit(1 if output.get("failures") else 0)
