"""Compare synchronized world markers against an independent Y-up reference."""
import argparse
import csv
import json
import math
from pathlib import Path

import numpy as np


def unity_samples(path, root):
    rows = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for record in csv.DictReader(stream):
            t, name = float(record["t"]), record["name"]
            row = rows.setdefault(t, dict(t=t, points={}, rotations={}, stance=[]))
            if not name or name in row["points"] or None in record:
                raise ValueError("Invalid Unity bone row")
            row["points"][name] = [float(record[k]) for k in ("x", "y", "z")]
            row["rotations"][name] = [float(record[k]) for k in ("qx", "qy", "qz", "qw")]
    for row in rows.values():
        row["root"] = row["points"][root]
    return list(rows.values())


def vector(values, size=3):
    v = np.asarray(values, dtype=float)
    if v.shape != (size,) or not np.isfinite(v).all():
        raise ValueError("Invalid vector")
    return v


def compare(reference, candidate, radius, tolerance, degrees, joints_only=False):
    if not isinstance(reference, list) or len(reference) < 2 or not isinstance(candidate, list):
        raise ValueError("Need sampled arrays")
    if not joints_only:
        import coal
        floor = coal.Halfspace(np.array([0., 1., 0.]), 0.)
        sphere = coal.Sphere(radius)
        request = coal.DistanceRequest()
        request.enable_signed_distance = True
    anchors = {}
    points = set(reference[0]["points"])
    joints = set(reference[0].get("rotations", {}))
    if not points:
        raise ValueError("Missing markers")
    previous = -math.inf
    rows = []
    for expected, actual in zip(reference, candidate, strict=True):
        t = expected["t"]
        if not math.isfinite(t) or t <= previous or not math.isclose(t, actual["t"], abs_tol=1e-6, rel_tol=0):
            raise ValueError("Check timestamps and sample grid")
        previous = t
        stance = set(expected["stance"])
        if joints_only and (stance or points != joints):
            raise ValueError("Expected world rotations for every joint and no stance")
        if not stance <= points:
            raise ValueError("Unknown stance marker")
        for sample in (expected, actual):
            if set(sample["points"]) != points or set(sample.get("rotations", {})) != joints:
                raise ValueError("Marker or joint set changed")
        metrics, flags = {}, []

        def record(key, value, limit):
            if not math.isfinite(value):
                raise ValueError(key)
            metrics[key] = float(value)
            if value > limit:
                flags.append(key)

        root = vector(actual["root"])
        record("root", math.dist(root, vector(expected["root"])), tolerance)
        for joint in sorted(joints):
            a, b = [vector(row["rotations"][joint], 4) for row in (expected, actual)]
            if any(abs(np.linalg.norm(q)-1) > .0001 for q in (a, b)):
                raise ValueError("Expected unit quaternions")
            dot = abs(np.dot(a, b) / (np.linalg.norm(a)*np.linalg.norm(b)))
            record("angle:"+joint, math.degrees(2*math.acos(min(1., dot))), degrees)
        for name in sorted(points):
            pos = vector(actual["points"][name])
            record("position:"+name, math.dist(pos, vector(expected["points"][name])), tolerance)
            if joints_only:
                continue
            gap = coal.distance(sphere, coal.Transform3s(pos), floor, coal.Transform3s(),
                                request, coal.DistanceResult())
            record("penetration:"+name, max(-gap, 0.), tolerance)
            if name in stance:
                record("lift:"+name, max(gap, 0.), tolerance)
                xz = pos[[0, 2]]
                record("slide:"+name, math.dist(xz, anchors.setdefault(name, xz)), tolerance)
            else:
                anchors.pop(name, None)
        rows.append(dict(t=t, metrics=metrics, flags=flags, root=root.tolist()))
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("candidate", type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--joints-only", action="store_true")
    mode.add_argument("--radius", type=float)
    for option in ("tolerance", "degrees"):
        parser.add_argument("--"+option, type=float, required=True)
    parser.add_argument("--unity-root")
    args = parser.parse_args()
    if args.unity_root and not args.joints_only:
        parser.error("Unity CSV requires --joints-only")
    if not all(math.isfinite(x) and x > 0 for x in (args.radius, args.tolerance, args.degrees) if x is not None):
        parser.error("Expected positive finite limits and radius")
    data = [json.loads(args.reference.read_text(encoding="utf-8-sig")),
            unity_samples(args.candidate, args.unity_root) if args.unity_root else
            json.loads(args.candidate.read_text(encoding="utf-8-sig"))]
    rows = compare(*data, args.radius, args.tolerance, args.degrees, args.joints_only)
    print(json.dumps(rows, allow_nan=False))
    raise SystemExit(2 if any(row["flags"] for row in rows) else 0)
