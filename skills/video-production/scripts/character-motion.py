"""Build and qualify a trusted skinned humanoid or recheck a saved take."""
import argparse
import hashlib
import json
import math
import os
import subprocess
import sys
from pathlib import Path

# remi-kailli v1.6.1, LF-normalized source. The qualifier manually executes
# a Blender text block even under --disable-autoexec. Check that block first.
SOURCES = {
    "humanoid_control_rig.py": "9790c57a0078a7586c2854fac0b6ad04b0b073e1238c60003946f1672b1487ea",
    "qualify_control_rig.py": "18e442c076448615a2a442e2a76ac70df7ce397e9079288632788de82f6dda72",
    "apply_gait_rig.py": "1a8543b8276a1098fd26d9b846befa71e15123c8b64e81ab694d7aacf8c65514",
    "gait_planner.py": "c03406d986acfd5675c4da31c6801973a9b33bbb742d3ad154568ee5946f9d75",
    "locomotion_probes.py": "cd345f52a5faa228712faf637e8c6eb8d9ec40a5fd5df2556babf23442309126",
}
CHECK_TEXT = """import bpy, hashlib
text = bpy.data.texts['rig_tools.py'].as_string()
if hashlib.sha256(text.encode()).hexdigest() != '383fbdd30934d201ad9998e5fa85ca5155b51e7bd51e82bb5b52c226905a02d8':
    raise ValueError('Refusing to qualify an unexpected rig_tools.py')
"""


def verify_tools(root):
    for name, digest in SOURCES.items():
        data = (root / name).read_bytes().replace(b"\r\n", b"\n")
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"Unrecognized {name}. Check the provisioned version.")


def passed(report, count):
    checks = json.loads(report.read_text(encoding="utf-8"))
    if not isinstance(checks, dict) or len(checks) != count:
        raise ValueError(f"Incomplete checks in {report}")
    failed = [k for k, v in checks.items() if not isinstance(v, list) or not v or v[0] != "PASS"]
    if failed:
        raise ValueError(f"Review {report}: {', '.join(failed)}")
    print(f"{report.name} {count}/{count} PASS", flush=True)


def settings(raw):
    obj = json.loads(raw)
    if not isinstance(obj, dict) or not all(type(v) in (int, float) and math.isfinite(v) for v in obj.values()):
        raise ValueError("Gait overrides must be a JSON object of finite numbers.")
    return obj


def audit_retarget(path, frames, fps, limits):
    """Check a full, fixed-rate series measured from a reloaded skin."""
    rows = json.loads(path.read_text(encoding="utf-8"))
    keys = ("drift", "floor", "swing", "min", "p99", "max")
    if not isinstance(rows, list) or len(rows) != frames:
        raise ValueError("Missing or extra retarget frames")
    if set(limits) != {"drift", "floor", "clearance", "min", "max"} or not (
            limits["drift"] >= 0 and limits["floor"] >= 0 and limits["clearance"] > 0
            and 0 < limits["min"] <= 1 <= limits["max"]):
        raise ValueError("Set drift, floor, clearance and min/max edge ratios")
    seen = set()
    for i, row in enumerate(rows):
        if (not isinstance(row, dict) or type(row.get("i")) is not int or row["i"] != i
                or type(row.get("side")) is not int or row["side"] not in (0, 1)
                or any(type(row.get(k)) not in (int, float) or not math.isfinite(row[k]) for k in keys)
                or row["drift"] < 0 or not 0 <= row["min"] <= row["p99"] <= row["max"]):
            raise ValueError(f"Invalid frame {i}")
        if row["swing"] >= limits["clearance"]:
            seen.add(row["side"])
    bounds = {k: [min(r[k] for r in rows), max(r[k] for r in rows)] for k in keys}
    print(json.dumps(dict(frames=frames, fps=fps, bounds=bounds, limits=limits)))
    failures = []
    if bounds["drift"][1] > limits["drift"]:
        failures.append("plant drift")
    if max(map(abs, bounds["floor"])) > limits["floor"] or bounds["swing"][0] < -limits["floor"]:
        failures.append("ground")
    if len(seen) != 2:
        failures.append("bilateral clearance")
    if bounds["min"][0] < limits["min"] or bounds["max"][1] > limits["max"]:
        failures.append("edge deformation")
    if failures:
        raise ValueError("REVISE " + ", ".join(failures))


def main():
    default = Path.home() / "AppData" / "Local" / "AgentHub" / "design-tools"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--blender", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--check-take", action="store_true",
                        help="Measure the full saved scene range on an already qualified rig.")
    parser.add_argument("--map", choices=["auto", "ue", "mixamo"])
    parser.add_argument("--kind", choices=["walk", "run", "jump"])
    parser.add_argument("--set", type=settings)
    parser.add_argument("--frames", type=int)
    parser.add_argument("--fps", type=int)
    parser.add_argument("--audit-retarget", action="store_true",
                        help="Check measured skin samples using explicit --set limits")
    args = parser.parse_args()
    if args.audit_retarget:
        if (args.check_take or args.map or args.kind or args.out or args.blender or not args.set
                or not args.frames or args.frames < 2 or not args.fps or args.fps < 1):
            parser.error("Use only source JSON, --frames, --fps and --set for --audit-retarget.")
        audit_retarget(args.source, args.frames, args.fps, args.set)
        return
    if not args.blender or not args.out:
        parser.error("--blender and --out are required for Blender runs.")
    if args.source.suffix.lower() != ".blend" or not args.source.is_file() or not args.blender.is_file():
        parser.error("Provide a reviewed .blend and a local Blender executable.")
    if args.check_take and any(x is not None for x in (args.map, args.kind, args.set, args.frames, args.fps)):
        parser.error("--check-take uses the saved rig, animation, frame range and fps. Omit gait options.")
    frames = 96 if args.frames is None else args.frames
    fps = 24 if args.fps is None else args.fps
    if frames < 2 or fps < 1:
        parser.error("Use positive fps and two or more frames.")
    tools = Path(os.environ.get("AGENTHUB_DESIGN_TOOLS") or default).resolve() / "blender-motion"
    verify_tools(tools)
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    control = out / "control.blend"

    def run(script, *params, guard=False):
        cmd = [args.blender.resolve(), "--background", "--factory-startup", "--disable-autoexec",
               "--python-exit-code", "1"]
        if guard:
            cmd.extend([control, "--python-expr", CHECK_TEXT])
        log = out / f"{script}.log"
        with log.open("xb") as stream:
            result = subprocess.run([*cmd, "--python", tools / script, "--", *params],
                                    stdout=stream, stderr=subprocess.STDOUT, cwd=out)
        if result.returncode:
            raise RuntimeError(f"Blender failed ({result.returncode}). Inspect {log}")

    if args.check_take:
        # With no --frames, the pinned probe uses scene.frame_start through scene.frame_end.
        run("locomotion_probes.py", args.source.resolve(), "--json", out / "motion.json")
        passed(out / "motion.json", 10)
        return

    kind = args.kind or "walk"
    animation = out / f"{kind}.blend"
    run("humanoid_control_rig.py", args.source.resolve(), control, "--map", args.map or "auto")
    run("qualify_control_rig.py", control, "--json", out / "rig.json", guard=True)
    passed(out / "rig.json", 34)
    run("apply_gait_rig.py", control, animation, kind, "--frames", str(frames),
        "--fps", str(fps), "--set", json.dumps(args.set or {}))
    run("locomotion_probes.py", animation, "--frames", f"1-{frames}", "--json", out / "motion.json")
    passed(out / "motion.json", 10)
    print(f"Review the evaluated animation in {animation}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError) as error:
        sys.exit(str(error))
