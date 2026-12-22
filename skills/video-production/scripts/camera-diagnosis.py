"""Describe frozen camera residuals and check independent controls without repairing the take."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import tomllib

import cv2
import numpy as np
from scipy.stats import theilslopes

validation = runpy.run_path(str(Path(__file__).with_name("camera-validation.py")))
local, require = validation["local"], validation["require"]


def summary(delta):
    radius = np.linalg.norm(delta, axis=-1)
    centre = np.median(delta.reshape(-1, 2), axis=0)
    return dict(points=radius.size, median_dx_dy_px=centre.tolist(),
                median_px=float(np.median(radius)), p95_px=float(np.percentile(radius, 95)),
                spread_p95_px=float(np.percentile(np.linalg.norm(delta-centre, axis=-1), 95)))


def lag_table(predicted, observed, confident):
    shared = confident[:-2] & confident[1:-1] & confident[2:]
    if not shared.any():
        return []
    return [dict(lag_frames=i-1, **summary((predicted[1:-1] - observed[i:i+len(shared)])[shared]))
            for i in range(3)]


def classify(audit, stats, confident, lags):
    held, limit = audit["independent"], audit["p95_limit_px"]
    if audit["status"] == "review":
        return "within_limit", None
    if held["projected_outside"] or any(
            row["low_confidence"] or row["projected_outside"] or row["p95_px"] >= limit
            for row in audit["sources"].values()):
        return "ambiguous", None
    if held["low_confidence"]:
        if confident and confident["p95_px"] < limit:
            return "low_confidence", None
        return "ambiguous", None
    uniform = stats["median_px"] >= limit and stats["spread_p95_px"] <= limit/2
    matches = [row for row in lags if row["p95_px"] < limit]
    if lags and lags[1]["median_px"] >= limit and matches:
        if (len(matches) == 1 and stats["spread_p95_px"] >= limit
                and matches[0]["p95_px"] < limit/2):
            return "one_frame_candidate", matches[0]["lag_frames"]
        return "ambiguous", None
    return ("uniform_bias" if uniform else "ambiguous"), None


def clock_check(events, start, end, length):
    pairs = np.asarray(events)
    require(pairs.dtype.kind in "iuf", "Use numeric clock pairs")
    pairs = pairs.astype(float)
    require(pairs.ndim == 2 and pairs.shape[1] == 2 and 5 <= len(pairs) <= 256
            and np.isfinite(pairs).all() and (pairs >= 0).all() and (pairs < length).all()
            and (np.diff(pairs, axis=0) > 0).all()
            and pairs[0, 0] <= start and pairs[-1, 0] >= end,
            "Need 5–256 ordered independent clock pairs spanning the take")
    reference = pairs[:, 0]
    offset = pairs[:, 1] - reference
    slope, intercept, _, _ = theilslopes(offset, reference, method="joint")
    jitter = float(np.max(np.abs(offset - slope*reference - intercept)))
    change = float(slope * np.ptp(reference))
    state = "ambiguous"
    if jitter <= .125:
        if abs(change) >= .5:
            state = "drift"
        elif np.max(np.abs(offset)) < .25:
            state = "within_limit"
        elif np.ptp(offset) < .25 and np.min(np.abs(offset)) >= .25:
            state = "offset"
    return dict(state=state, events=len(pairs), drift_ppm=float(slope*1e6),
                first_last_offset_frames=offset[[0, -1]].tolist(),
                change_frames=change, max_deviation_frames=jitter)


def geometry_check(control, camera, start, end, length, limit):
    frame = control["frame"]
    require(type(frame) is int and 0 <= frame < length and not start <= frame <= end,
            "Use a separate control frame outside the frozen take")
    data = np.asarray(control["xyz_uv"])
    require(data.dtype.kind in "iuf", "Use numeric geometry controls")
    data = data.astype(float)
    require(data.ndim == 2 and data.shape[1] == 5 and 6 <= len(data) <= 512
            and len(np.unique(data[:, :3], axis=0)) == len(data) and np.isfinite(data).all(),
            "Need 6–512 distinct surveyed XYZ controls with observed pixels")
    uv = data[:, 3:]
    area = cv2.contourArea(cv2.convexHull(uv.astype(np.float32)))
    require(area >= .05*np.prod(camera["size"]), "Spread controls across the image")
    rows = np.column_stack((uv, np.ones((len(data), 3))))
    scores = validation["score"](camera, data[:, :3].copy(), rows)
    failed = scores["projected_outside"] or scores["p95_px"] >= limit
    return dict(state="geometry_mismatch" if failed else "within_limit", frame=frame, **scores)


def crossings(path, events):
    """Interpolate the time a common physical marker crosses a surveyed line."""
    video = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG)
    times = []
    try:
        require(video.isOpened(), "Cannot open sync recording")
        previous = None
        index = 0
        for frame, x, y, line in events:
            require(type(frame) is int and frame >= index and
                    all(type(v) in (float, int) and np.isfinite(v) for v in (x, y, line)),
                    "Expected ordered frame, corner x/y and crossing x")
            while index <= frame:
                ok, image = video.read()
                require(ok, "Missing crossing frame")
                previous = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
                index += 1
            ok, image = video.read()
            require(ok, "Missing next frame")
            current = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            index += 1
            h, w = previous.shape
            require(12 <= x < w-12 and 12 <= y < h-12 and 0 <= line < w, "Corner near edge")
            point = np.float32([[x, y]])
            next_xy, valid, error = cv2.calcOpticalFlowPyrLK(previous, current, point, None)
            require(valid.item() and error.item() < 12, "Unreliable marker")
            back, valid, _ = cv2.calcOpticalFlowPyrLK(current, previous, next_xy, None)
            u, v = next_xy[0]
            require(valid.item() and np.linalg.norm(point-back) < .5 and
                    12 <= u < w-12 and 12 <= v < h-12 and abs(u-x) >= 3 and
                    min(x, u) <= line <= max(x, u), "Ambiguous crossing")
            times.append(frame + (line-x)/float(u-x))
    finally:
        video.release()
    return times


def check_controls(path, audit, camera, length, videos):
    checks = dict(clock={"state": "unmeasured"}, geometry={"state": "unmeasured"})
    if path is None:
        return checks
    raw = local(path).read_bytes()
    data = json.loads(raw)
    require(data["camera"] == audit["holdout"] and data["fps"] == audit["fps"]
            and data["rig_sha256"] == audit["sha256"]["rig"]
            and data["probe_sha256"] == audit["sha256"]["probe"], "Check control identity")
    require(set(data) <= {"camera", "fps", "rig_sha256", "probe_sha256", "clock", "geometry", "flow"}
            and set(data).intersection({"clock", "geometry", "flow"})
            and not ("clock" in data and "flow" in data), "Supply one clock source or geometry")
    start = audit["start"]
    end = start + audit["frames"] - 1
    if "clock" in data:
        checks["clock"] = clock_check(data["clock"], start, end, length)
    if "flow" in data:
        reference, probe = data["flow"].items()
        if reference[0] == audit["holdout"]:
            reference, probe = probe, reference
        require(reference[0] in audit["sources"] and probe[0] == audit["holdout"]
                and 5 <= len(reference[1]) == len(probe[1]) <= 256, "Check flow views and pairs")
        paths = sorted(local(videos).glob("*.mp4"), key=lambda p: p.stem)
        pairs = [crossings(paths[int(name[4:])], events) for name, events in (reference, probe)]
        checks["clock"] = dict(clock_check(np.column_stack(pairs), start, end, length),
                               reference=reference[0], crossings=np.column_stack(pairs).tolist())
    if "geometry" in data:
        checks["geometry"] = geometry_check(data["geometry"], camera, start, end, length,
                                            audit["p95_limit_px"])
    return dict(controls_sha256=hashlib.sha256(raw).hexdigest(), **checks)


def diagnose(args, dest):
    audit = validation["audit"](args, dest)
    take = json.loads(local(args.take).read_text("utf8"))
    camera = tomllib.loads(local(args.rig).read_text("utf8"))[args.holdout]
    grid = np.load(local(args.probe), mmap_mode="r", allow_pickle=False)
    start, count = audit["start"], audit["frames"]
    rows = grid[int(args.holdout[4:]), start:start+count][:, take["ids"]]
    k, d, r, t = [np.array(camera[key], float) for key in
                  ("matrix", "distortions", "rotation", "translation")]
    xyz = np.array(take["points"], float).reshape(-1, 3)
    predicted = cv2.projectPoints(xyz, r, t, k, d)[0].reshape(count, -1, 2)
    delta = predicted - rows[:, :, :2]
    stats = summary(delta)
    mask = rows[:, :, 3:].min(axis=2) >= .5
    confident = summary(delta[mask]) if mask.any() else None
    lags = lag_table(predicted, rows[:, :, :2], mask)
    pattern, lag = classify(audit, stats, confident, lags)
    checks = check_controls(args.controls, audit, camera, grid.shape[1], args.videos)
    reasons = list(audit["reasons"])
    for key in ("clock", "geometry"):
        state = checks[key]["state"]
        if state not in ("unmeasured", "within_limit"):
            reasons.append(f"{key}: {state}")
    ids = np.array(take["ids"])
    frames = [dict(frame=start+i, low_ids=ids[~mask[i]].tolist(), **summary(values))
              for i, values in enumerate(delta)]
    markers = [dict(id=marker, low_count=int((~mask[:, i]).sum()), **summary(delta[:, i]))
               for i, marker in enumerate(take["ids"])]
    return dict(status="stop" if reasons else "review", reasons=reasons, audit=audit,
                pattern=pattern, cause="unresolved", observation_lag_frames=lag, lags=lags,
                residuals=stats, confident=confident, frames=frames, markers=markers, **checks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("rig", "take", "probe", "videos", "out"):
        parser.add_argument(key, type=Path)
    parser.add_argument("--holdout", required=True)
    parser.add_argument("--p95-limit-px", type=float, required=True)
    parser.add_argument("--controls", type=Path)
    parser.set_defaults(action=diagnose)
    if validation["stereo"]["publish"](parser.parse_args())["status"] == "stop":
        raise SystemExit(3)


if __name__ == "__main__":
    main()
