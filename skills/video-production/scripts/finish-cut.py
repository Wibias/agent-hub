"""Finish a successful shot-timeline build in a fresh directory."""
import argparse
import json
from pathlib import Path
import math
import re
import runpy
import subprocess

import opentimelineio as otio


def read_cut(path, builder):
    helper = runpy.run_path(str(builder))
    timeline = otio.adapters.read_from_file(str(path), adapter_name="otio_json")
    stack = timeline.tracks
    track, = stack
    if (track.kind != "Video" or stack.source_range or track.source_range
            or stack.effects or track.effects or not track.enabled or not stack.enabled or not track):
        raise ValueError("Expected one unmodified video track")
    shots = []
    size = fps = None
    for clip in track:
        if not isinstance(clip, otio.schema.Clip) or clip.effects or not clip.enabled:
            raise ValueError("Only straight cuts are supported")
        ref = clip.media_reference
        span = clip.source_range
        rate, count = span.duration.rate, span.duration.value
        if (rate != int(rate) or count != int(count) or count <= 0 or rate <= 0
                or span.start_time.value or span.start_time.rate != rate
                or span != ref.available_range or fps and fps != rate):
            raise ValueError("Expected complete zero-based shots at a single integer rate")
        fps = int(rate)
        movie = Path.from_uri(ref.target_url)
        stamp = movie.with_suffix(".sha256")
        if (movie.parent != path.parent or not re.fullmatch(r"shot-[a-z][a-z0-9_-]*-[a-f0-9]{64}\.mp4", movie.name)
                or movie.is_symlink() or stamp.is_symlink()
                or helper["digest"](movie) != stamp.read_text()):
            raise ValueError("Expected intact local shot cache")
        dimensions = helper["probe"](movie, fps, int(count))
        if (size and size != dimensions) or any(x % 2 for x in dimensions):
            raise ValueError("Use matching even dimensions")
        size = dimensions
        shots.append((clip.name, str(movie), int(count)))
    return dict(shots=shots, fps=fps, size=size)


def verify(movie, job, frames):
    data = subprocess.check_output([
        "ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", movie])
    video, audio = json.loads(data)["streams"]
    fps = job["fps"]
    if (video["codec_name"] != "h264" or int(video["nb_read_frames"]) != frames
            or (video["width"], video["height"]) != job["size"]
            or video["avg_frame_rate"] != f"{fps}/1"
            or audio["codec_name"] != "aac" or audio["sample_rate"] != "48000"
            or abs(float(audio["duration"]) - frames / fps) > 1024 / 48000):
        raise ValueError("Unexpected output streams or duration")
    measured = subprocess.run([
        "ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-xerror", "-i", movie,
        "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"],
        stderr=subprocess.PIPE, check=True).stderr
    stats = json.loads(measured[measured.rindex(b"{"):measured.rindex(b"}")+1])
    loudness, peak = float(stats["input_i"]), float(stats["input_tp"])
    report = dict(frames=frames, fps=fps, size=job["size"], seconds=float(audio["duration"]),
                  integrated_lufs=stats["input_i"], true_peak_dbtp=stats["input_tp"])
    movie.with_suffix(".json").write_text(json.dumps(report, indent=2), encoding="utf8")
    print(json.dumps(report))
    if not (math.isfinite(peak) and peak <= -1 and abs(loudness + 16) <= 1):
        raise ValueError("Review loudness or peak in candidate.json before delivery")


def finish(args):
    job = read_cut(args.cut.resolve(strict=True), args.builder)
    if args.dip and (args.dip < 2 or any(length < args.dip * 2 for _, _, length in job["shots"])):
        raise ValueError("Dip must fit twice in every shot and last at least two frames")
    if args.duck and len(args.stems) != 2:
        raise ValueError("Ducking requires one bed and one voice stem")
    job["dip"] = args.dip
    out = args.output.resolve()
    out.mkdir()
    (out / "edit.json").write_text(json.dumps(job, indent=2), encoding="utf8")
    fps = job["fps"]
    frames = sum(n for _, _, n in job["shots"])
    samples = round(frames * 48000 / fps)
    ff = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-n"]
    inputs = []
    for stem in args.stems:
        inputs.extend(["-protocol_whitelist", "file", "-f", "wav", "-i", stem.resolve(strict=True)])
    filters = (f"amix=inputs={len(args.stems)}:normalize=0,aresample=48000,apad,atrim=end_sample={samples},"
               "aformat=sample_fmts=fltp")
    if args.duck:
        pad = f"aresample=48000,apad,atrim=end_sample={samples}"
        filters = (f"[0:a]{pad}[bed];[1:a]{pad},asplit[key][voice];"
                   "[bed][key]sidechaincompress=threshold=0.025:ratio=6:attack=15:release=250[soft];"
                   "[soft][voice]" + filters)
    target = ",loudnorm=I=-16:TP=-2:LRA=11"
    first = subprocess.run(ff + ["-hide_banner", "-nostats", "-v", "info"] + inputs
                           + ["-filter_complex", filters + target + ":print_format=json",
                              "-f", "null", "-"], stderr=subprocess.PIPE, check=True).stderr
    stats = json.loads(first[first.rindex(b"{"):first.rindex(b"}")+1])
    fields = {"measured_I": "input_i", "measured_TP": "input_tp", "measured_LRA": "input_lra",
              "measured_thresh": "input_thresh", "offset": "target_offset"}
    if not all(math.isfinite(float(stats[k])) for k in fields.values()):
        raise ValueError("Review loudness of input mix")
    filters += target + "".join(f":{k}={float(stats[v])}" for k, v in fields.items())
    filters += ":linear=true,aresample=48000"
    mix = out / "mix.wav"
    subprocess.run(ff + inputs + ["-filter_complex", filters, "-c:a", "pcm_s24le", mix], check=True)
    subprocess.run([args.blender, "-b", "--factory-startup", "--disable-autoexec",
                    "--python-exit-code", "1", "--python", Path(__file__).with_name("vse-render.py"),
                    "--", out], check=True)
    if not all((out / "frames" / f"frame_{i:04d}.png").is_file() for i in range(1, frames + 1)):
        raise ValueError("Incomplete render")
    subprocess.run(ff + ["-framerate", str(fps), "-start_number", "1", "-i",
                         out / "frames/frame_%04d.png", "-i", mix, "-c:v", "libx264",
                         "-pix_fmt", "yuv420p", "-crf", "17", "-c:a", "aac",
                         "-b:a", "192k", "-movflags", "+faststart", out / "candidate.mp4"], check=True)
    verify(out / "candidate.mp4", job, frames)
    (out / "candidate.json").rename(out / "final.json")
    (out / "candidate.mp4").rename(out / "final.mp4")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("cut", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("stems", type=Path, nargs="+")
    p.add_argument("--blender", default="blender")
    p.add_argument("--builder", type=Path, default=Path(__file__).with_name("shot-timeline.py"))
    p.add_argument("--duck", action="store_true", help="lower bed under voice")
    p.add_argument("--dip", type=int, default=0, help="frames to fade on each edge")
    finish(p.parse_args())
