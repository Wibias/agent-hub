"""Audit matched SDR regions and isolated sound events in a local edit."""
import json
import math
from pathlib import Path
import subprocess
import sys

import cv2
import numpy as np
from skimage.color import deltaE_ciede2000, rgb2lab
from skimage.metrics import structural_similarity


def frames(path, wanted):
    if not path.is_file() or not wanted or any(type(i) is not int or i < 0 for i in wanted):
        raise ValueError("Expected local film and nonnegative frame indices")
    cap = cv2.VideoCapture(str(path.resolve()), cv2.CAP_FFMPEG)
    try:
        for i in range(max(wanted)+1):
            if not cap.grab():
                raise ValueError(f"Decode stopped at {i}")
            if i in wanted:
                ok, image = cap.retrieve()
                if not ok:
                    raise ValueError(f"Missing frame {i}")
                yield i, cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    finally:
        cap.release()


def region(image, box):
    x,y,r,b = box
    h,w = image.shape[:2]
    if not (0 <= x < r <= w and 0 <= y < b <= h and min(r-x,b-y) >= 7):
        raise ValueError("Need aligned pixel boxes at least 7x7")
    return image[y:b,x:r]


def audio_events(path, events):
    for e in events:
        start, stop, expected, tolerance, threshold = (float(e[k]) for k in
            ("start","stop","expected","tolerance","threshold"))
        if not (0 <= start <= expected < stop and stop-start <= 10 and
                0 <= tolerance < stop-start and 0 < threshold <= 1):
            raise ValueError("Invalid event bounds")
        raw = subprocess.check_output(["ffmpeg","-v","error","-nostdin","-i",str(path.resolve()),
            "-ss",str(start),"-t",str(stop-start),"-map","0:a:0","-ac","1","-ar","16000",
            "-f","f32le","pipe:1"], timeout=120)
        signal = np.frombuffer(raw, dtype="<f4")
        if len(signal)+1 < (stop-start)*16000 or not np.isfinite(signal).all():
            raise ValueError("Incomplete audio window")
        samples = np.flatnonzero(np.abs(signal) >= threshold)
        offset = start + int(samples[0])/16000 - expected if len(samples) else None
        yield dict(id=e["id"], offsetSeconds=offset,
                   review=offset is None or abs(offset)>tolerance or samples[0].item()==0)


def mouth_events(track, cues):
    channel = track["channels"].index("jawOpen")
    times = np.asarray(track["seconds"],float)
    jaw = np.asarray([row[channel] for row in track["scores"]],float)
    if (times.ndim != 1 or len(times) != len(jaw) or len(times)<2 or
            not np.isfinite(times).all() or not np.all(np.diff(times)>0) or
            not np.all((0 <= jaw) & (jaw <= 1))):
        raise ValueError("Invalid jaw track")
    for e in cues:
        start, stop, expected, tolerance, threshold = (float(e[k]) for k in
            ("start","stop","expected","tolerance","threshold"))
        if not (times[0] <= start <= expected < stop <= times[-1] and
                0 <= tolerance < stop-start and 0 < threshold <= 1):
            raise ValueError("Invalid mouth cue")
        window = (times>=start) & (times<stop)
        indices = np.flatnonzero(window)
        if len(indices)<2:
            raise ValueError("Insufficient mouth samples")
        hits = np.flatnonzero(window & (jaw>=threshold))
        offset = float(times[hits[0]]-expected) if len(hits) else None
        yield dict(id=e["id"], jawOffsetSeconds=offset,
                   review=offset is None or abs(offset)>tolerance or bool(hits[0]==indices[0]))


def audit(movie, plan):
    checks = plan["regions"]
    if not checks:
        raise ValueError("No regions")
    ids = {c[k] for c in checks for k in ("reference","frame")}
    patches = {}
    for i, image in frames(movie,ids):
        for j,c in enumerate(checks):
            for key in ("reference","frame"):
                if i == c[key]:
                    patches[j,key] = region(image,c["box"]).copy()
    for j,c in enumerate(checks):
        a,b = patches[j,"reference"], patches[j,"frame"]
        score = float(structural_similarity(a,b,data_range=255,channel_axis=-1))
        color = float(np.mean(deltaE_ciede2000(rgb2lab(a),rgb2lab(b))))
        if not (-1 <= c["minSSIM"] <= 1 and math.isfinite(c["maxDeltaE"]) and c["maxDeltaE"] >= 0):
            raise ValueError("Invalid review limits")
        yield dict(id=c["id"], frame=c["frame"], ssim=score, deltaE=color,
                   review=score<c["minSSIM"] or color>c["maxDeltaE"])
    yield from audio_events(movie,plan.get("events",[]))
    if "mouth" in plan:
        yield from mouth_events(plan["track"], plan["mouth"])


if __name__ == "__main__":
    rows = list(audit(Path(sys.argv[1]),json.loads(Path(sys.argv[2]).read_text(encoding="utf-8-sig"))))
    print(json.dumps(rows,allow_nan=False))
    sys.exit(2 if any(row["review"] for row in rows) else 0)
