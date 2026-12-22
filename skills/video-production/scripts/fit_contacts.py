"""Fit simultaneous world contacts to one contiguous, rigid skeleton take."""
import argparse
import json
import os
import re
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

import mink
import mujoco as mj
import numpy as np


def require(condition, message):
    if not condition:
        raise ValueError(message)


def vector(values, size):
    require(isinstance(values, list) and len(values) == size and
            all(type(x) in (float, int) and abs(x) < 1e5 for x in values), "invalid vector")
    return np.array(values, dtype=float)


def rotation(values):
    q = vector(values, 4)
    require(abs(np.linalg.norm(q) - 1) < 1e-5, "expected unit XYZW")
    return np.roll(q / np.linalg.norm(q), 1)


def model_for(bones):
    require(isinstance(bones, dict) and 1 <= len(bones) <= 80, "invalid bones")
    xml = ET.Element("mujoco")
    ET.SubElement(xml, "compiler", angle="radian", fusestatic="false")
    world = ET.SubElement(xml, "worldbody")
    nodes = {}
    for name, spec in bones.items():
        require(re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_.-]{0,79}", name) and name != "world",
                "invalid bone name")
        parent = spec["parent"]
        require((parent in nodes if nodes else parent is None), "expected parent-first tree")
        offset = vector(spec["offset"], 3)
        if not nodes:
            require(not offset.any(), "set the root position on each frame")
        node = ET.SubElement(nodes.get(parent, world), "body", name=name,
                             pos=" ".join(map(str, offset)))
        nodes[name] = node
        ET.SubElement(node, "inertial", pos="0 0 0", mass="1", diaginertia="1 1 1")
        for axis, limit in zip(("1 0 0", "0 1 0", "0 0 1"), vector(spec["limits"], 3)):
            require(0 <= limit <= np.pi, "invalid correction limit")
            if limit:
                ET.SubElement(node, "joint", type="hinge", axis=axis, limited="true",
                              range=f"{-limit} {limit}")
    model = mj.MjModel.from_xml_string(ET.tostring(xml, encoding="unicode"))
    require(model.nq > 0, "no movable joints")
    return model


def fit(take):
    bones, frames, fps = take["bones"], take["frames"], take["fps"]
    require(type(fps) is int and 1 <= fps <= 120 and 2 <= len(frames) <= 36000,
            "invalid fps or frame count")
    tol, angle, speed = vector(take["thresholds"], 3)
    require(0 < tol <= .05 and 0 < angle <= .25 and speed > 0, "invalid thresholds")
    model = model_for(bones)
    ids = {name: model.body(name).id for name in bones}
    root = ids[next(iter(bones))]
    cost = np.full(model.nq, .02)
    for name, bid in ids.items():
        weight = bones[name].get("stiffness", 1)
        require(type(weight) in (float, int) and .1 <= weight <= 10, "invalid stiffness")
        cost[model.jnt_bodyid == bid] *= weight
    posture = mink.PostureTask(model, cost=cost)
    posture.set_target(np.zeros(model.nq))
    conf = mink.Configuration(model)
    result = []
    previous = None
    peak = np.zeros(3)
    for index, frame in enumerate(frames):
        source, goals = frame["local"], frame["targets"]
        require(source.keys() == bones.keys() and goals and goals.keys() == frames[0]["targets"].keys()
                and goals.keys() <= bones.keys(),
                f"frame {index}: missing pose or invalid contacts")
        model.body_pos[root] = vector(frame["root"], 3)
        for name, bid in ids.items():
            model.body_quat[bid] = rotation(source[name])
        conf.update()
        tasks = []
        for name, target in goals.items():
            pos = vector(target["position"], 3)
            rot = rotation(target["rotation"])
            task = mink.FrameTask(name, "body", position_cost=1., orientation_cost=.2)
            task.set_target(mink.SE3(np.r_[rot, pos]))
            tasks.append(task)
        for _ in range(20):
            velocity = mink.solve_ik(conf, [posture, *tasks], 1/fps, "daqp",
                                     damping=1e-7, safety_break=True)
            conf.integrate_inplace(velocity, 1/fps)
            if np.linalg.norm(velocity) < 1e-6:
                break
        q = conf.q.copy()
        require(np.all(np.abs(q) <= model.jnt_range[:, 1] + 1e-7), "joint limit")
        rate = 0 if previous is None else fps * np.max(np.abs(q - previous))
        previous = q
        errors = [task.compute_error(conf) for task in tasks]
        distance = max(np.linalg.norm(e[:3]) for e in errors)
        turn = max(np.linalg.norm(e[3:]) for e in errors)
        require(distance <= tol and turn <= angle and rate <= speed,
                f"frame {index} rejected: {distance:.6g} m, {turn:.6g} rad, {rate:.6g} rad/s")
        peak = np.maximum(peak, [distance, turn, rate])
        local = {}
        for name, bid in ids.items():
            inv = conf.data.xquat[model.body_parentid[bid]].copy()
            inv[1:] *= -1
            out = np.empty(4)
            mj.mju_mulQuat(out, inv, conf.data.xquat[bid])
            local[name] = np.roll(out, -1).tolist()
        result.append(dict(root=frame["root"], local=local))
    return dict(fps=fps, frames=result, peak=peak.tolist())


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "duplicate key")
    return obj


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("take", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        take = json.loads(args.take.read_text(encoding="utf-8"), object_pairs_hook=unique)
        data = json.dumps(fit(take), allow_nan=False)
        with tempfile.TemporaryDirectory(dir=args.output.parent) as tmp:
            candidate = Path(tmp) / "complete.json"
            candidate.write_text(data, encoding="utf-8")
            if os.name == "nt":
                candidate.rename(args.output)
            else:
                os.link(candidate, args.output)
    except (ValueError, KeyError, TypeError, AttributeError, OSError, mink.NoSolutionFound) as exc:
        sys.exit(f"Contact fit failed: {exc}")


if __name__ == "__main__":
    main()
