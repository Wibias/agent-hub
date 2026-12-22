"""Generate owned synthetic picture and sound using the real shot builder."""
import json
import numpy as np
import os
from pathlib import Path
import runpy
import subprocess
import sys

scripts = Path(__file__).resolve().parents[1] / "scripts"
root = Path(sys.argv[1]).resolve()
if not __debug__:
    raise RuntimeError("Enable assertions")
root.mkdir()
builder = Path(sys.argv[2]) if len(sys.argv) > 2 else scripts / "shot-timeline.py"
build = runpy.run_path(str(builder))["build"]


def generate(source, *args):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", source,
                    *args], check=True)


def render(shot, fps, dest):
    generate(f"color={shot['id']}:s=320x180:r={fps}", "-frames:v", str(shot["frames"]),
             "-vf", "drawbox=x=10:y=10:w=30:h=30:c=white:t=fill", "-c:v", "libx264", dest)


plan = root / "plan.json"
plan.write_text(json.dumps(dict(fps=24, shared=["plan.json"], shots=[
    dict(id=color, start=i*24, frames=24, camera=[i], inputs=[])
    for i, color in enumerate(["red", "lime", "blue"])])))
build(plan, root / "cache", render)
for hz in (440, 880):
    generate(f"sine=f={hz}:r=48000:d=3", "-af",
             "adelay=1000:all=1" if hz == 880 else "anull", root / f"{hz}.wav")

cut = root / "cache/cut.otio"
out = root / "post"
movie = out / "final.mp4"
subprocess.run([sys.executable, scripts / "finish-cut.py", cut, out, root / "440.wav",
                root / "880.wav", "--builder", builder, "--blender", os.getenv("BLENDER", "blender")],
               check=True)


def verify(file, status, expected):
    result = subprocess.run([sys.executable, scripts / "check-cuts.py", cut, file],
                            stdout=subprocess.PIPE, text=True)
    print(result.stdout)
    assert result.returncode == status
    report = json.loads(result.stdout)
    assert report["frames"] == 72 and report["observed"] == expected


verify(movie, 0, [24, 48])
bad = root / "shifted.mp4"
# Duplicate the last red frame, drop the first green one, keep total length.
subprocess.run(["ffmpeg", "-v", "error", "-i", movie, "-vf",
                "shuffleframes=" + " ".join(str(i if i != 24 else 23) for i in range(72)),
                "-an", "-c:v", "libx264", bad], check=True)
verify(bad, 1, [25, 48])


def decode(*args):
    return subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-i", movie, *args, "-"])


rgb = np.frombuffer(decode("-pix_fmt", "rgb24", "-f", "rawvideo"), np.uint8)
centers = rgb.reshape(72, 180, 320, 3)[:, 90, 160]
assert np.max(abs(centers - np.eye(3).repeat(24, axis=0)*255)) < 10
pcm = np.frombuffer(decode("-ac", "1", "-f", "f32le"), "<f4")
assert 144000 <= len(pcm) < 145024
bins = abs(np.fft.rfft(pcm[:144000].reshape(30, 4800))) / 4800
assert min(bins[:, 44]) > .01
assert max(bins[:10, 88]) < .005 and min(bins[10:, 88]) > .01
generate("anullsrc=r=48000:cl=stereo:d=3", root / "silent.wav")
silent = root / "silent"
rejected = subprocess.run([sys.executable, scripts / "finish-cut.py", cut, silent,
                           root / "silent.wav", "--builder", builder,
                           "--blender", os.getenv("BLENDER", "blender")],
                          capture_output=True, text=True)
assert rejected.returncode == 1 and "Review loudness" in rejected.stderr, rejected.stderr
assert not (silent / "final.mp4").exists()
print("PASS: silent mix rejected")
print("PASS: all frames, continuous 440 Hz, 880 Hz cue at first cut")


fade = root / "fade"
subprocess.run([sys.executable, scripts / "finish-cut.py", cut, fade, root / "440.wav",
                root / "880.wav", "--builder", builder, "--blender", os.getenv("BLENDER", "blender"),
                "--duck", "--dip", "6"], check=True)
pixels = subprocess.check_output(["ffmpeg", "-v", "error", "-i", fade / "final.mp4",
                                  "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
levels = np.frombuffer(pixels, np.uint8).reshape(3, 24, 180, 320, 3).mean(axis=(2, 3, 4))
assert np.all(levels[:, (0, -1)] < 3) and np.all(levels[:, 5:-5] > 70)
assert np.all(np.diff(levels[:, :6]) > 0) and np.all(np.diff(levels[:, -6:]) < 0)
sound = subprocess.check_output(["ffmpeg", "-v", "error", "-i", fade / "final.mp4",
                                 "-vn", "-ac", "1", "-f", "f32le", "-"])
bed = abs(np.fft.rfft(np.frombuffer(sound, "<f4")[:144000].reshape(30, 4800)))[:, 44]
assert bed[14:28].mean() < bed[1:9].mean() * .65
print("PASS: decoded dips and ducking")
