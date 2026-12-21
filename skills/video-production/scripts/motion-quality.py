"""Audit one stereo-15-v1 take before contact work. Frame offsets count from zero."""
import argparse
from hashlib import sha256
from importlib.metadata import version
import json
import math
import os
from pathlib import Path
from statistics import median
import tempfile
import warnings

IDS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]
PAIRS = [(f"left_{joint}", f"right_{joint}") for joint in
         ("shoulder", "elbow", "wrist", "hip", "knee", "ankle", "foot_index")]
NAMES = ["nose"] + [name for pair in PAIRS for name in pair]
BONES = [(PAIRS[i][side], PAIRS[i+1][side]) for i in (0, 1, 3, 4, 5) for side in (0, 1)]
BONES += [PAIRS[0], PAIRS[3], *zip(PAIRS[0], PAIRS[3])]


def filters():
    if version("movement") != "0.18.0":
        raise ValueError("Use the pinned movement 0.18.0 environment")
    # movement configures a file logger under Path.home() at import.
    key = "USERPROFILE" if os.name == "nt" else "HOME"
    previous = os.environ.get(key)
    showwarning = warnings.showwarning
    with tempfile.TemporaryDirectory() as scratch:
        try:
            os.environ[key] = scratch
            import movement
            movement.logger.remove()
            from movement.filtering import filter_by_confidence, interpolate_over_time
            return filter_by_confidence, interpolate_over_time
        finally:
            warnings.showwarning = showwarning
            if previous is None:
                del os.environ[key]
            else:
                os.environ[key] = previous


def number(x):
    return type(x) in (float, int) and math.isfinite(x)


def validate(src, units, cuts, min_confidence, max_gap, max_speed, bone_fraction):
    if not isinstance(src, dict) or src.get("format") != "stereo-15-v1" or units not in ("m", "mm"):
        raise ValueError("Expected stereo-15-v1 and explicit m or mm")
    if set(src) - {"format", "ids", "fps", "start", "points", "confidence",
                   "cameras", "median_px", "max_px"}:
        raise ValueError("Unsupported fields. Supply every cut via --cuts")
    if src.get("ids") != IDS or any(type(i) is not int for i in src["ids"]):
        raise ValueError("Expected the original stereo-15 marker order")
    if (type(src.get("fps")) is not int or not 1 <= src["fps"] <= 120
            or type(src.get("start")) is not int or src["start"] < 0):
        raise ValueError("Check integer fps and source start")
    points = src.get("points")
    if not isinstance(points, list) or not 3 <= len(points) <= 1800:
        raise ValueError("Expected 3-1800 frames")
    if not isinstance(cuts, list) or any(type(c) is not int for c in cuts):
        raise ValueError("Expected integer cuts")
    bounds = [0, *cuts, len(points)]
    if any(b-a < 3 for a, b in zip(bounds, bounds[1:])):
        raise ValueError("Order cut offsets and allow at least three frames per segment")
    if not (number(min_confidence) and 0 <= min_confidence <= 1
            and type(max_gap) is int and 0 <= max_gap <= 3
            and number(max_speed) and max_speed > 0
            and number(bone_fraction) and 0 < bone_fraction < 1):
        raise ValueError("Check gap, confidence, speed and bone limits")
    for key in ("points", "confidence"):
        if key not in src:
            continue
        rows = src[key]
        if (not isinstance(rows, list) or len(rows) != len(points)
                or any(not isinstance(row, list) or len(row) != 15 for row in rows)):
            raise ValueError(f"Expected 15 entries per frame in {key}")
        for row in rows:
            for x in row:
                if x is None:
                    continue
                if key == "confidence":
                    if not number(x) or not 0 <= x <= 1:
                        raise ValueError("Expected normalized confidence or null")
                elif not (isinstance(x, list) and len(x) == 3
                          and all(number(v) and abs(v) <= 1e9 for v in x)):
                    raise ValueError("Expected finite XYZ or null")
    return bounds


def measure(tracks, candidate, fps, max_speed, bone_fraction):
    findings, peak, drift, acceleration = [], None, None, None
    for name, track in candidate.items():
        for a, b, c in zip(track, track[1:], track[2:]):
            if a is None or b is None or c is None:
                continue
            magnitude = math.hypot(*(x-2*y+z for x, y, z in zip(a, b, c))) * fps**2
            acceleration = max(acceleration or 0, magnitude)
        for i, (a, b) in enumerate(zip(track, track[1:]), 1):
            if a is None or b is None:
                continue
            speed = math.dist(a, b) * fps
            peak = max(peak or 0, speed)
            if speed > max_speed:
                findings.append(dict(kind="speed", frame=i, joint=name, m_s=speed))
    for left, right in PAIRS:
        pairs = list(zip(candidate[left], candidate[right]))
        for i, ((a, b), (c, d)) in enumerate(zip(pairs, pairs[1:]), 1):
            if None in (a, b, c, d):
                continue
            direct = math.dist(a, c) + math.dist(b, d)
            crossed = math.dist(a, d) + math.dist(b, c)
            if crossed < .5 * direct:
                findings.append(dict(kind="possible_swap", frame=i, pair=[left, right]))
    for a, b in BONES:
        baseline = [math.dist(x, y) for x, y in zip(tracks[a], tracks[b])
                    if x is not None and y is not None]
        reference = median(baseline) if baseline else 0
        if len(baseline) < 3 or reference < 1e-6:
            findings.append(dict(kind="insufficient", bone=[a, b], observed=len(baseline)))
            continue
        for i, (x, y) in enumerate(zip(candidate[a], candidate[b])):
            if x is None or y is None:
                continue
            length = math.dist(x, y)
            change = abs(length/reference - 1)
            drift = max(drift or 0, change)
            if change > bone_fraction:
                findings.append(dict(kind="bone", frame=i, bone=[a, b], length_m=length,
                                     median_m=reference, fraction=change))
    return dict(findings=findings, peak_m_s=peak, peak_m_s2=acceleration, peak_bone_fraction=drift)


def audit(src, *, units, cuts, min_confidence=.6, max_gap=1, max_speed=5., bone_fraction=.2):
    """Return separate observed tracks, proposals and review findings per segment."""
    bounds = validate(src, units, cuts, min_confidence, max_gap, max_speed, bone_fraction)
    mask, interpolate = filters()
    import numpy as np
    import xarray as xr

    fps = src["fps"]
    confidence = src.get("confidence")
    scale = .001 if units == "mm" else 1.
    segments = []
    for lo, hi in zip(bounds, bounds[1:]):
        rows = src["points"][lo:hi]
        xyz = np.array([[p if p is not None else [np.nan]*3 for p in row]
                        for row in rows], dtype=float) * scale
        data = xr.DataArray(xyz, dims=("time", "keypoints", "space"),
                            coords={"time": range(hi-lo)})
        if confidence is not None:
            scores = xr.DataArray(np.array(confidence[lo:hi], dtype=float),
                                  dims=("time", "keypoints"))
            data = mask(data, scores, threshold=min_confidence,
                        keep_points_with_nan_confidence=False)
        filled = interpolate(data, max_gap=max_gap) if max_gap else data
        tracks, candidate = {}, {}
        excluded, reconstructed = [], []
        for j, name in enumerate(NAMES):
            track = tracks[name] = []
            review = candidate[name] = []
            for i, point in enumerate(data.values[:, j]):
                if np.isfinite(point).all():
                    track.append(point.tolist())
                    review.append(track[-1])
                    continue
                track.append(None)
                reason = "missing"
                if rows[i][j] is not None:
                    reason = ("unknown_confidence" if confidence[lo+i][j] is None
                              else "low_confidence")
                excluded.append(dict(frame=i, joint=name, reason=reason))
                guess = filled.values[i, j]
                if np.isfinite(guess).all():
                    reconstructed.append(dict(frame=i, joint=name, xyz_m=guess.tolist()))
                    review.append(guess.tolist())
                else:
                    review.append(None)
        metrics = measure(tracks, candidate, fps, max_speed, bone_fraction)
        segments.append(dict(start=src["start"]+lo, stop=src["start"]+hi,
                             observations=dict(units="m", fps=fps, joints=tracks),
                             excluded=excluded, reconstructed=reconstructed, **metrics))
    review = any(s["findings"] or s["excluded"] for s in segments)
    return dict(status="review" if review else "clear", segments=segments,
                confidence="absent" if confidence is None else "supplied",
                source_units=units, cuts=cuts, min_confidence=min_confidence,
                max_gap=max_gap, max_speed=max_speed, bone_fraction=bone_fraction)


def unique(items):
    result = dict(items)
    if len(result) != len(items):
        raise ValueError("Duplicate JSON key")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--units", required=True, choices=["m", "mm"])
    parser.add_argument("--cuts", required=True, help="none or comma-separated new segment offsets")
    parser.add_argument("--max-gap", type=int, default=1)
    parser.add_argument("--min-confidence", type=float, default=.6)
    parser.add_argument("--max-speed", type=float, default=5.)
    parser.add_argument("--bone-fraction", type=float, default=.2)
    args = parser.parse_args()
    try:
        if args.output.exists() or args.output.is_symlink():
            raise ValueError("Choose a fresh output")
        if not args.source.is_file() or args.source.stat().st_size > 8 * 1024**2:
            raise ValueError("Expected local JSON up to 8 MiB")
        raw = args.source.read_bytes()
        src = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique)
        cuts = [] if args.cuts == "none" else [int(c) for c in args.cuts.split(",")]
        report = audit(src, units=args.units, cuts=cuts, min_confidence=args.min_confidence,
                       max_gap=args.max_gap, max_speed=args.max_speed, bone_fraction=args.bone_fraction)
        report["source_sha256"] = sha256(raw).hexdigest()
        payload = json.dumps(report, allow_nan=False)
        with args.output.open("x", encoding="utf-8") as file:
            file.write(payload)
    except (ValueError, ImportError, OSError, OverflowError, RecursionError) as error:
        parser.error(str(error))
    print(report["status"])
    return int(report["status"] == "review")


if __name__ == "__main__":
    raise SystemExit(main())
