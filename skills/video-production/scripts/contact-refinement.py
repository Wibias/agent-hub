"""Refine two-link marker chains in metres on an existing shot clock."""
import argparse
from copy import deepcopy
import json
import math
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares


def solve(points, target, tolerance, limit):
    """Fit bounded direction changes. Normalization preserves both measured lengths."""
    root, mid, end = points
    bones = np.diff(points, axis=0)
    lengths = np.linalg.norm(bones, axis=1)
    if min(lengths) < 1e-6:
        raise ValueError("Degenerate bone")
    if math.dist(end, target) > limit + tolerance:
        return points, "edit_limit"
    reach = math.dist(root, target)
    if reach > sum(lengths) + tolerance or reach < abs(lengths[0]-lengths[1]) - tolerance:
        return points, "unreachable"

    axes = bones / lengths[:, None]
    seed = np.eye(3)[np.argmin(abs(axes), axis=1)]
    u = np.cross(axes, seed)
    u /= np.linalg.norm(u, axis=1)[:, None]
    v = np.cross(axes, u)

    def pose(delta):
        a, b = delta.reshape(2, 2)
        direction = axes + a[:, None]*u + b[:, None]*v
        return root + np.cumsum(direction * (lengths / np.linalg.norm(direction, axis=1))[:, None], axis=0)

    def residual(delta):
        knee, tip = pose(delta)
        return np.concatenate((tip-target, .04*(knee-mid), .04*(tip-end)))

    fit = least_squares(residual, np.zeros(4), bounds=(-.6, .6), loss="soft_l1",
                        f_scale=tolerance, max_nfev=80, gtol=1e-10)
    if not fit.success:
        return points, "no_convergence"
    knee, tip = pose(fit.x)
    if max(math.dist(knee, mid), math.dist(tip, end)) > limit:
        # Back off along the fitted rotation path, retaining both bone lengths.
        low, high = 0., 1.
        for _ in range(40):
            scale = (low+high)/2
            k, t = pose(fit.x*scale)
            if max(math.dist(k, mid), math.dist(t, end)) <= limit:
                low = scale
            else:
                high = scale
        knee, tip = pose(fit.x*low)
        if math.dist(tip, target) > tolerance:
            return points, "edit_limit"
    if math.dist(tip, target) > math.dist(end, target):
        return points, "no_gain"
    return np.array([root, knee, tip]), "fit"


def stats(errors):
    if not errors:
        return None
    return dict(rms=float(np.sqrt(np.mean(np.square(errors)))),
                p95=float(np.percentile(errors, 95)), max=max(errors))


def number(x):
    return type(x) in (float, int) and math.isfinite(x)


def xyz(p):
    return isinstance(p, list) and len(p) == 3 and all(number(x) for x in p)


def validate(shot):
    if not isinstance(shot, dict) or shot.get("units") != "m":
        raise ValueError("Expected a shot in metres")
    fps = shot.get("fps")
    if type(fps) is not int or not 1 <= fps <= 120:
        raise ValueError("Expected integer fps")
    tol, limit = shot.get("tolerance_m"), shot.get("max_edit_m")
    if not (number(tol) and number(limit) and 0 < tol <= limit):
        raise ValueError("Check tolerance and edit limit")
    joints = shot.get("joints")
    if not isinstance(joints, dict) or not joints:
        raise ValueError("Missing joints")
    count = None
    for name, track in joints.items():
        if not (isinstance(name, str) and name.strip() and isinstance(track, list)
                and 2 <= len(track) <= 36000 and count in (None, len(track))
                and all(p is None or xyz(p) for p in track)):
            raise ValueError(f"Check shot grid and coordinates for {name}")
        count = len(track)
    contacts = shot.get("contacts")
    if not isinstance(contacts, list) or not contacts:
        raise ValueError("Expected contact windows")
    readers, writers = set(), set()
    for c in contacts:
        if not isinstance(c, dict):
            raise ValueError("Expected contact object")
        chain = c.get("chain")
        if not (isinstance(chain, list) and len(chain) == 3
                and all(isinstance(n, str) and n in joints for n in chain) and len(set(chain)) == 3):
            raise ValueError("Expected three distinct joint names")
        followers = c.get("followers", [])
        if not (isinstance(followers, list)
                and all(isinstance(n, str) and n in joints and n not in chain for n in followers)
                and len(set(followers)) == len(followers)):
            raise ValueError("Check attached markers")
        a, b = c.get("start"), c.get("stop")
        if not (type(a) is type(b) is int and 0 <= a < b <= count):
            raise ValueError("Expected a nonempty half-open frame range")
        if "target" in c:
            if "targets" in c or not xyz(c["target"]):
                raise ValueError("Specify one static target or a moving track")
        else:
            goals = c.get("targets")
            if not (isinstance(goals, list) and len(goals) == b-a
                    and all(p is None or xyz(p) for p in goals)):
                raise ValueError("Expected one target per contact frame")
        for i in range(a, b):
            fixed = (chain[0], i)
            edits = {(n, i) for n in chain[1:] + followers}
            if fixed in writers or edits & writers or edits & readers:
                raise ValueError(f"Joint conflict at frame {i}")
            readers.add(fixed)
            writers.update(edits)


def window(source, out, c, tol, limit):
    root, mid, end = c["chain"]
    before, after, steps, samples = [], [], [], []
    previous = None
    drift = 0.
    for i in range(c["start"], c["stop"]):
        row = [source[name][i] for name in c["chain"]]
        goal = c["target"] if "target" in c else c["targets"][i-c["start"]]
        if goal is None or None in row:
            samples.append(dict(frame=i, reason="gap"))
            previous = None
            continue
        points = np.array(row, dtype=float)
        target = np.array(goal, dtype=float)
        fitted, reason = solve(points, target, tol, limit)
        out[mid][i], out[end][i] = fitted[1:].tolist()
        # Preserve the measured world-space offsets of attached toes or fingers.
        for name in c.get("followers", []):
            marker = source[name][i]
            if marker is not None:
                out[name][i] = (marker + (fitted[2]-points[2])).tolist()
                old = math.dist(marker, points[2])
                drift = max(drift, abs(math.dist(out[name][i], fitted[2])-old))
        for j in (0, 1):
            change = math.dist(fitted[j], fitted[j+1]) - math.dist(points[j], points[j+1])
            drift = max(drift, abs(change))
        before.append(math.dist(points[2], target))
        after.append(math.dist(fitted[2], target))
        error = fitted[2]-target
        if previous is not None:
            steps.append(math.dist(error, previous))
        previous = error
        samples.append(dict(frame=i, reason=reason, before_m=before[-1], after_m=after[-1],
                            edit_m=max(math.dist(a, b) for a, b in zip(points, fitted))))
    ok = (len(after) == len(samples) and max(after) <= tol and drift <= 1e-9
          and all(s["reason"] == "fit" for s in samples))
    return dict(chain=[root, mid, end], followers=c.get("followers", []).copy(),
                observed=len(after), complete=ok, samples=samples,
                before_m=stats(before), after_m=stats(after), max_bone_change_m=drift if after else None,
                max_relative_step_m=max(steps, default=None))


def refine(shot):
    """Return a separate marker track and diagnostics. All indices are zero-based."""
    validate(shot)
    source = shot["joints"]
    out = {name: list(track) for name, track in deepcopy(source).items()}
    tol, limit = shot["tolerance_m"], shot["max_edit_m"]
    audits = [window(source, out, c, tol, limit) for c in shot["contacts"]]
    status = "within_tolerance" if all(a["complete"] for a in audits) else "review"
    return dict(units="m", fps=shot["fps"], joints=out, status=status, audit=audits,
                tolerance_m=tol, max_edit_m=limit)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        result = refine(json.loads(args.source.read_text(encoding="utf-8-sig")))
        payload = json.dumps(result, allow_nan=False)
        with args.output.open("x", encoding="utf-8") as file:
            file.write(payload)
    except (OSError, ValueError, OverflowError) as exc:
        parser.error(str(exc))
    print(result["status"])
    return 0 if result["status"] == "within_tolerance" else 1


if __name__ == "__main__":
    raise SystemExit(main())
