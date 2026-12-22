"""Check a short captions.py proof plate against its source and reviewed timing."""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import pysubs2

from captions import check_record, export, groups, validate


def decode(path, *args):
    return subprocess.check_output(["ffmpeg", "-nostdin", "-v", "error", "-xerror",
                                    "-i", path, *args, "-"])


def audio(path):
    raw = decode(path, "-ar", "16000", "-ac", "1", "-f", "f32le")
    return np.frombuffer(raw, "<f4")


def check(wav, folder):
    record = check_record(wav, folder)
    video = folder / "proof.mp4"
    source, track = audio(wav), audio(video)
    length = min(len(source), len(track))
    correlation = np.corrcoef(source[:length], track[:length])[0, 1]
    if abs(len(source)-len(track)) > 640 or not correlation >= .98:
        raise ValueError("proof soundtrack does not match the mono source")
    doc = json.loads((folder / "words.json").read_text(encoding="utf8"))
    words = doc["words"]
    if doc["duration_ms"] != len(source) // 16:
        raise ValueError("duration mismatch")
    if doc.get("source_sha256") != record["source"]:
        raise ValueError("wrong source")
    validate(words, doc["duration_ms"])
    with tempfile.TemporaryDirectory() as tmp:
        expected_dir = Path(tmp) / "expected"
        export(words, doc["duration_ms"], expected_dir, record["source"])
        if (expected_dir / "captions.ass").read_bytes() != (folder / "captions.ass").read_bytes():
            raise ValueError("ASS styles or events do not match the word list")
    cues = [(line[0]["start_ms"], line[-1]["end_ms"], " ".join(w["text"] for w in line))
            for line in groups(words)]
    for ext in ("srt", "vtt"):
        file = pysubs2.load(str(folder / ("captions." + ext)))
        if [(e.start, e.end, e.text) for e in file] != cues:
            raise ValueError("drift in " + ext)
    raw = decode(video, "-vf", "crop=1280:180:0:540,scale=320:46",
                 "-pix_fmt", "rgb24", "-f", "rawvideo")
    frames = np.frombuffer(raw, np.uint8).reshape(-1, 46, 320, 3)
    if abs(len(frames)*640-len(source)) >= 640:
        raise ValueError("proof frame count")
    r, g, b = frames.transpose(3, 0, 1, 2)
    yellow = ((r > 175) & (g > 145) & (b < 140)).any(axis=(1, 2))
    expected = [any(w["start_ms"] <= 40*i < w["end_ms"] for w in words)
                for i in range(len(frames))]
    if not np.array_equal(expected, yellow):
        raise ValueError("unexpected highlight timing")
    print(json.dumps(dict(words=len(words), cues=len(cues), frames=len(frames),
                          highlighted=int(yellow.sum()), audioCorrelation=correlation)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wav", type=Path)
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    check(args.wav, args.folder)
