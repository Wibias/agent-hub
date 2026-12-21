"""Build a local, constant-rate cut from reviewed sources. No commands in JSON."""
import argparse
import hashlib
import json
from fractions import Fraction
from pathlib import Path
import re
import subprocess
import tempfile

import opentimelineio as otio


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def probe(path, fps, count):
    cmd = ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-f", "mov",
           "-count_frames", "-show_streams", "-show_frames", "-show_entries",
           "frame=pts:stream=codec_type,width,height,time_base,avg_frame_rate,r_frame_rate,nb_read_frames",
           "-of", "json", str(path)]
    result = subprocess.run(cmd, check=True, capture_output=True)
    if result.stderr:
        raise ValueError(f"{path}: {result.stderr.decode(errors='replace')}")
    metadata = json.loads(result.stdout)
    streams = metadata["streams"]
    if len(streams) != 1 or streams[0]["codec_type"] != "video":
        raise ValueError(f"{path}: expected a single silent video stream")
    video = streams[0]
    if (int(video["nb_read_frames"]) != count or Fraction(video["avg_frame_rate"]) != fps
            or Fraction(video["r_frame_rate"]) != fps):
        raise ValueError(f"{path}: unexpected frame count or rate")
    frames = metadata["frames"]
    unit = Fraction(video["time_base"])
    if len(frames) != count or any(abs(int(f["pts"]) * unit - Fraction(i, fps)) > unit / 2
                                   for i, f in enumerate(frames)):
        raise ValueError(f"{path}: timestamps drift or do not begin at zero")
    return video["width"], video["height"]


def positive(n):
    return type(n) is int and n > 0


def plan(source):
    data = json.loads(source.read_text(encoding="utf-8-sig"))
    fps = data["fps"]
    if (not positive(fps) or not isinstance(data["shots"], list) or not data["shots"]
            or not isinstance(data["shared"], list) or not data["shared"]):
        raise ValueError("Provide integer fps, shared inputs and shots")
    root = source.resolve().parent
    hashes = {}
    seen = set()
    jobs = []
    for shot in data["shots"]:
        name = shot["id"]
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,62}", name) or name in seen:
            raise ValueError("Unsafe or duplicate shot id")
        seen.add(name)
        if not positive(shot["frames"]) or type(shot["start"]) is not int or shot["start"] < 0:
            raise ValueError("Invalid source frame range")
        if not shot["camera"] or not isinstance(shot["inputs"], list):
            raise ValueError("Missing camera or shot input list")
        files = {}
        for rel in data["shared"] + shot["inputs"]:
            if not isinstance(rel, str) or Path(rel).anchor or ":" in rel or ".." in Path(rel).parts:
                raise ValueError("Expected a relative input inside the project")
            p = (root / rel).resolve(strict=True)
            if not p.is_relative_to(root) or not p.is_file():
                raise ValueError("Use regular local project files")
            if p not in hashes:
                hashes[p] = digest(p)
            files[rel] = hashes[p]
        payload = json.dumps([fps, files, shot], allow_nan=False, sort_keys=True).encode()
        key = hashlib.sha256(payload).hexdigest()
        jobs.append((shot, key))
    return fps, jobs


def build(source, output, render=None):
    """render(shot, fps, fresh_mp4) is trusted caller code, never loaded from the plan."""
    fps, jobs = plan(source)
    output = output.resolve()
    if render is not None:
        output.mkdir(parents=True, exist_ok=True)
    timeline = otio.schema.Timeline(name=source.stem)
    track = otio.schema.Track(kind=otio.schema.TrackKind.Video)
    timeline.tracks.append(track)
    dimensions = None
    status = {}
    movies = []
    for shot, key in jobs:
        name, count = shot["id"], shot["frames"]
        path = output / f"shot-{name}-{key}.mp4"
        stamp = path.with_suffix(".sha256")
        if path.is_symlink() or stamp.is_symlink():
            raise ValueError("Unexpected link in shot cache")
        if path.is_file() and stamp.is_file() and stamp.read_text() == digest(path):
            status[name] = "reuse"
        elif render is None:
            status[name] = "render"
            continue
        else:
            with tempfile.TemporaryDirectory(dir=output) as temp:
                fresh = Path(temp) / "take.mp4"
                render(shot, fps, fresh)
                probe(fresh, fps, count)
                fresh.replace(path)
                stamp.write_text(digest(path))
            status[name] = "rendered"
        size = probe(path, fps, count)
        if dimensions and size != dimensions:
            raise ValueError("Mismatched shot dimensions")
        dimensions = size
        span = otio.opentime.TimeRange(otio.opentime.RationalTime(0, fps),
                                       otio.opentime.RationalTime(count, fps))
        ref = otio.schema.ExternalReference(target_url=path.as_uri(), available_range=span)
        clip = otio.schema.Clip(name=name, media_reference=ref, source_range=span)
        clip.metadata["source_start"] = shot["start"]
        clip.metadata["camera"] = json.dumps(shot["camera"], sort_keys=True)
        track.append(clip)
        movies.append(path)
    if render is not None:
        if plan(source) != (fps, jobs):
            raise RuntimeError("Inputs changed during render. Rebuild from stable sources.")
        with tempfile.TemporaryDirectory(dir=output) as temp:
            path = Path(temp) / "cut.otio"
            otio.adapters.write_to_file(timeline, str(path), adapter_name="otio_json")
            path.replace(output / "cut.otio")
    return status, movies


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Inspect pending shots without executing a renderer.")
    parser.add_argument("plan", type=Path)
    parser.add_argument("cache", type=Path)
    args = parser.parse_args()
    print(json.dumps(build(args.plan, args.cache)[0]))
