"""Compare aligned SDR film takes and measure visible mouth transitions in tracked crops."""
from contextlib import ExitStack
import json
from pathlib import Path
import subprocess
import sys
import cv2
import flip_evaluator as flip
import numpy as np


def crop(image, box):
    x, y, w, h = box
    height, width = image.shape[:2]
    if not (0 <= x <= width-w and 0 <= y <= height-h and min(w,h) >= 16):
        raise ValueError("Check full-resolution x,y,width,height crop")
    return image[y:y+h, x:x+w]


def follow(before, after, box):
    x, y, w, h = box
    corners = cv2.goodFeaturesToTrack(crop(before, box), 32, .02, 4)
    if corners is None:
        raise ValueError("No reference texture")
    points = corners + np.float32([x, y])
    moved, ok, _ = cv2.calcOpticalFlowPyrLK(before, after, points, None)
    back, valid, _ = cv2.calcOpticalFlowPyrLK(after, before, moved, None)
    mask = (ok & valid).ravel().astype(bool) & (np.linalg.norm(back-points, axis=2).ravel() < 1)
    delta = (moved-points)[mask, 0]
    if len(delta) < 3:
        raise ValueError("Lost reference track")
    shift = np.median(delta, axis=0)
    if np.count_nonzero(np.linalg.norm(delta-shift, axis=1) < 2) <= len(delta)/2:
        raise ValueError("Inconsistent reference motion")
    return [x+float(shift[0]), y+float(shift[1]), w, h]


def examine(ref, actual, item, frame, box):
    a, b = crop(ref, box), crop(actual, box)
    rgb = [np.ascontiguousarray(img[:, :, ::-1], dtype=np.float32)/255 for img in (a, b)]
    errors, mean, _ = flip.evaluate(*rgb, "LDR", applyMagma=False)
    if not np.isfinite(errors).all() or not np.isfinite(mean):
        raise ValueError("Invalid FLIP result")
    peak = np.unravel_index(errors.argmax(), errors.shape)
    result = dict(frame=frame, id=item["id"], box=box, mean=float(mean),
                  peakXY=[box[0]+int(peak[1]), box[1]+int(peak[0])],
                  review=bool(mean > item["maxMean"]))
    if "mouth" in item:
        config = item["mouth"]
        if not 0 < config["dark"] < 255 or not 0 < config["fraction"] < 1:
            raise ValueError("Calibrate mouth segmentation")
        darkness = cv2.cvtColor(b, cv2.COLOR_BGR2GRAY) < config["dark"]
        result["open"] = bool(darkness.mean() >= config["fraction"])
    return result


def transitions(item, rows, fps):
    config = item["mouth"]
    hits = [b for a,b in zip(rows, rows[1:]) if a["open"] != b["open"]]
    cues = config["cues"]
    if not cues or not 0 <= config["tolerance"] < len(rows)/fps:
        raise ValueError("Invalid mouth cues")
    previous = rows[0]["frame"]/fps
    for cue in cues:
        if type(cue["open"]) is not bool or not previous < cue["time"] <= rows[-1]["frame"]/fps:
            raise ValueError("Expected ordered transitions in shot")
        previous = cue["time"]
    if len(hits) != len(cues):
        return dict(id=item["id"], review=True, observedFrames=[h["frame"] for h in hits],
                    expectedCount=len(cues))
    offsets = [h["frame"]/fps-c["time"] for h,c in zip(hits,cues)]
    return dict(id=item["id"], offsets=offsets, review=any(
        h["open"] != c["open"] or abs(dt) > config["tolerance"]
        for h,c,dt in zip(hits,cues,offsets)))


def check_clock(path, fps, count):
    command = ["ffprobe", "-v", "error", "-select_streams", "v",
               "-show_entries", "stream=index:stream_side_data=rotation:frame=best_effort_timestamp_time",
               "-of", "json", str(path.resolve())]
    timing = json.loads(subprocess.check_output(command, timeout=180))
    stream, = timing["streams"]
    if any(side.get("rotation", 0) for side in stream.get("side_data_list", [])):
        raise ValueError("Normalize rotation before comparison")
    if len(timing["frames"]) != count:
        raise ValueError("Unexpected frame count")
    for index, frame in enumerate(timing["frames"]):
        pts = float(frame["best_effort_timestamp_time"])
        if not np.isfinite(pts) or abs(pts-index/fps) > .001:
            raise ValueError("Expected zero-based constant presentation intervals")


def audit(paths, plan):
    checks = plan["checks"]
    if not checks or len({c["id"] for c in checks}) != len(checks):
        raise ValueError("Need distinct check IDs")
    fps, count = plan["fps"], plan["frames"]
    if not 0 < fps <= 240 or type(count) is not int or count < 1:
        raise ValueError("Invalid time base")
    tracks = {}
    for c in checks:
        if (not all(type(n) is int for n in (c["start"], c["stop"], *c["box"])) or
                not 0 <= c["start"] < c["stop"] <= count or not 0 <= c["maxMean"] <= 1):
            raise ValueError("Invalid interval or limits")
        tracks[c["id"]] = []
    with ExitStack() as stack:
        sources = []
        for path in paths:
            if not path.is_file():
                raise ValueError("Local movie required")
            check_clock(path, fps, count)
            cap = cv2.VideoCapture(str(path.resolve()), cv2.CAP_FFMPEG)
            stack.callback(cap.release)
            if not cap.isOpened() or not np.isclose(cap.get(cv2.CAP_PROP_FPS), fps, rtol=1e-6):
                raise ValueError("Check FPS")
            sources.append(cap)
        previous, boxes = None, {}
        for i in range(count):
            ref, actual = [cap.read()[1] for cap in sources]
            if ref is None or actual is None or ref.shape != actual.shape:
                raise ValueError(f"Decode or registration failed at {i}")
            gray = cv2.cvtColor(ref, cv2.COLOR_BGR2GRAY)
            for c in checks:
                if c["start"] <= i < c["stop"]:
                    key = c["id"]
                    if i == c["start"]:
                        boxes[key] = list(c["box"])
                    elif c.get("follow"):
                        rounded = [round(x) for x in boxes[key]]
                        moved = follow(previous, gray, rounded)
                        for axis in (0,1):
                            boxes[key][axis] += moved[axis]-rounded[axis]
                    box = [round(x) for x in boxes[key]]
                    tracks[key].append(examine(ref, actual, c, i, box))
            previous = gray
        if any(cap.grab() for cap in sources):
            raise ValueError("Extra frames")
    events = [transitions(c, tracks[c["id"]], fps) for c in checks if "mouth" in c]
    return dict(tracks=tracks, events=events,
                review=any(r["review"] for rows in tracks.values() for r in rows)
                or any(e["review"] for e in events))


if __name__ == "__main__":
    ref, movie, plan = map(Path, sys.argv[1:])
    report = audit((ref,movie), json.loads(plan.read_text(encoding="utf-8-sig")))
    print(json.dumps(report, allow_nan=False))
    sys.exit(2 if report["review"] else 0)
