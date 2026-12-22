"""Suggest hard cuts near beats for one synchronized multi-camera take."""
import argparse
import hashlib
import json
from itertools import accumulate
from math import isfinite
from pathlib import Path


def suggest(plan, report_bytes, window, offset=0):
    take = plan.get("take_id")
    if not isinstance(take, str) or not take.strip() or any(
            shot.get("take_id") != take for shot in plan["shots"]):
        raise ValueError("Every shot must identify the approved take")
    if hashlib.sha256(report_bytes).hexdigest() != plan.get("analysis_sha256"):
        raise ValueError("Expected the pinned audio analysis for this take")
    analysis = json.loads(report_bytes.decode("utf-8-sig"))
    fps, shots = plan["fps"], plan["shots"]
    if (type(fps) is not int or fps <= 0 or type(window) is not int or window < 0
            or not isfinite(offset) or analysis["schema"] != "agenthub.audio-analysis.v1"
            or not shots):
        raise ValueError("Expected integer fps and tolerance, finite offset and a beat report")
    start = shots[0]["start"]
    if type(start) is not int or start < 0:
        raise ValueError("Invalid start")
    edges = list(accumulate((s["frames"] for s in shots), initial=0))
    for shot, frame in zip(shots, edges):
        if (type(shot["frames"]) is not int or shot["frames"] <= 0
                or type(shot["start"]) is not int or shot["start"] != start + frame):
            raise ValueError("Requires contiguous camera ranges on the same take")
    duration = analysis["duration_seconds"]
    beats = []
    if not isfinite(duration) or duration <= 0:
        raise ValueError("Invalid duration")
    for t in analysis["beats_seconds"]:
        if not 0 <= t < duration:
            raise ValueError("Invalid beat")
        beats.append(round((t + offset) * fps))
    choices = []
    for i, current in enumerate(edges[1:-1], 1):
        possible = [t for t in beats if abs(t-current) <= window and edges[i-1] < t < edges[i+1]]
        target = min(possible, key=lambda t: (abs(t-current), t), default=current)
        edges[i] = target
        choices.append(dict(before=current, proposed=target, matched=bool(possible)))
    return dict(cuts=choices, shots=[dict(s, start=start+edges[i], frames=edges[i+1]-edges[i])
                                     for i, s in enumerate(shots)])


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("plan", type=Path)
    cli.add_argument("analysis", type=Path)
    cli.add_argument("--window", type=int, required=True, help="maximum shift in frames")
    cli.add_argument("--offset", type=float, default=0, help="audio origin on timeline in seconds")
    args = cli.parse_args()
    print(json.dumps(suggest(json.loads(args.plan.read_text(encoding="utf-8-sig")),
                             args.analysis.read_bytes(),
                             args.window, args.offset), indent=2))
