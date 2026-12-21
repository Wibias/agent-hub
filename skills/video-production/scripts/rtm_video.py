"""Extract time-indexed RTM world landmarks offline from a local CFR MP4."""

import argparse
import hashlib
import json
import subprocess
import sys
import types
from fractions import Fraction
from pathlib import Path


def check(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected SHA-256 for {path}")
    return data


def extract(repo, model, video, output):
    import cv2
    import mediapipe as mp

    if mp.__version__ != "1.2.3":
        raise ValueError("Expected MediaPipe 1.2.3")
    directory = repo.resolve() / "Tools/Mocap"
    tracker_bytes = check(
        directory / "tracker.py",
        "88e5830287880d1cb7e9ca02bee4f434a7f1ea774ef6c77fb3102e59c0c8755a",
    )
    snapshot = check(
        directory / "tracker_snapshot.py",
        "c1969312c6accd4c124c9b1fa9842393101610579b0b32158d9d880707f068e8",
    )
    check(model, "e2dab61191e2dcd0a15f943d8e3ed1dce13c82dfa597b9dd39f562975a50c3f8")
    # Execute only pinned bytes, without adding the checkout to the import path.
    for name, raw in (("tracker_snapshot", snapshot), ("tracker", tracker_bytes)):
        module = types.ModuleType(name)
        module.__file__ = str(directory / (name + ".py"))
        sys.modules[name] = module
        exec(compile(raw, module.__file__, "exec"), module.__dict__)
    tracker = sys.modules["tracker"]

    tracker.MODEL = str(model.resolve())
    if not video.is_file() or video.suffix.lower() != ".mp4":
        raise ValueError("Expected a local MP4")
    path = str(video.resolve())
    probe = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-protocol_whitelist",
                "file",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=avg_frame_rate,nb_frames:stream_side_data=rotation:frame=best_effort_timestamp_time",
                "-of",
                "json",
                path,
            ]
        )
    )
    stream = probe["streams"][0]
    if any(item.get("rotation") for item in stream.get("side_data_list", [])):
        raise ValueError("Use upright footage without rotation metadata")
    fps = Fraction(stream["avg_frame_rate"])
    times = [float(f["best_effort_timestamp_time"]) for f in probe["frames"]]
    if (
        fps.denominator != 1
        or not 1 <= fps <= 120
        or len(times) != int(stream["nb_frames"])
        or not 2 <= len(times) <= 1800
        or any(abs(t - i / fps) > 1e-5 for i, t in enumerate(times))
    ):
        raise ValueError("Need zero-based integer CFR at 1-120 fps and 2-1800 frames")
    capture = cv2.VideoCapture(path, cv2.CAP_FFMPEG)
    frames = []
    try:
        with tracker.make_landmarker("video") as detector:
            for i, t in enumerate(times):
                ok, image = capture.read()
                if not ok:
                    raise ValueError(f"Decode failed at {i}")
                result = detector.detect_for_video(
                    tracker.mp_image(image), round(t * 1000)
                )
                row, swapped = tracker.to_frame(result, i, t, image.shape[1::-1])
                frames.append(
                    dict(
                        seq=i,
                        t=t,
                        swapped=bool(swapped),
                        **{k: row[k] for k in ("pose", "lh", "rh")},
                    )
                )
    finally:
        capture.release()
    counts = {
        key: sum(bool(f[key]) for f in frames)
        for key in ("pose", "lh", "rh", "swapped")
    }
    print(video.name, len(frames), counts, flush=True)
    if not counts["pose"] or not (counts["lh"] or counts["rh"]):
        raise ValueError("No body or hand coverage")
    data = {"source": video.name, "fps": int(fps), "frames": frames}
    with output.open("x", encoding="utf-8") as file:
        json.dump(data, file, allow_nan=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("repo", "model", "video", "output"):
        parser.add_argument(key, type=Path)
    args = parser.parse_args()
    if any(p.as_posix().startswith("//") for p in vars(args).values()) or args.output.exists():
        raise ValueError("Use local paths and fresh output")
    extract(**vars(args))
