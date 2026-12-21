"""Encode a verified single shot twice for SDR temporal denoising review."""
import argparse
from fractions import Fraction
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import time

import numpy as np
import OpenImageIO as oiio

cache = runpy.run_path(str(Path(__file__).with_name("render-resume.py")))


def rgb(path, spec):
    image = oiio.ImageInput.open(str(path))
    if not image:
        raise ValueError(f"Cannot open {path}")
    expected = tuple(f"{spec['layer']}.Combined.{c}" for c in "RGB")
    try:
        part = 0
        while image.spec().channelnames[:3] != expected:
            part += 1
            if not image.seek_subimage(part, 0):
                raise ValueError(f"Missing Combined RGB in {path}")
        linear = image.read_image(part, 0, 0, 3, oiio.FLOAT)
    finally:
        image.close()
    if linear is None or linear.shape != (*reversed(spec["size"]), 3) or not np.isfinite(linear).all():
        raise ValueError(f"Unexpected image {path}")
    x = np.clip(linear, 0, 1)
    return np.rint(255 * np.where(x < .018, x * 4.5, 1.099*x**.45 - .099)).astype("uint8")


def check(path, size, fps, count):
    data = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", str(path)]))
    stream, = data["streams"]
    if (stream["codec_name"] != "h264" or int(stream["nb_read_frames"]) != count
            or [stream["width"], stream["height"]] != size
            or Fraction(stream["avg_frame_rate"]) != fps
            or abs(float(stream["duration"]) - count/fps) > .001
            or any(stream[k] != "bt709" for k in ("color_space", "color_transfer", "color_primaries"))
            or stream["color_range"] != "tv"):
        raise ValueError(f"Check movie {path}")


def encode(folder, dest, fps, wait):
    manifest = folder / "take.json"
    key = cache["digest"](manifest)
    spec = json.loads(manifest.read_text(encoding="utf8"))
    width, height = spec["size"]
    count = spec["end"] - spec["start"] + 1
    if width % 2 or height % 2 or count < 9 or not 1 <= fps <= 120 or not 0 <= wait <= 3600:
        raise ValueError("Expected even dimensions, at least nine frames and a valid clock")
    graph = ("scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,"
             "split[base][input];[input]atadenoise=s=9[filtered]")
    command = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-n", "-f", "rawvideo",
               "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-framerate", str(fps),
               "-i", "pipe:0", "-filter_complex_threads", "3", "-filter_complex", graph]
    outputs = []
    for label in ("base", "filtered"):
        output = dest / (label + ".mp4")
        outputs.append(output)
        command += ["-map", f"[{label}]", "-an", "-c:v", "libx264", "-threads", "4", "-crf", "16",
                    "-preset", "veryfast", "-colorspace", "bt709", "-color_trc", "bt709",
                    "-color_primaries", "bt709", "-color_range", "tv", "-movflags", "+faststart",
                    str(output)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        try:
            for n in range(spec["start"], spec["end"]+1):
                until = time.monotonic() + wait
                while not cache["valid"](folder, n, key):
                    if time.monotonic() >= until:
                        raise ValueError(f"Missing or damaged frame {n}")
                    time.sleep(.5)
                pixels = rgb(folder / f"{n:06}.exr", spec)
                encoder.stdin.write(memoryview(pixels))
                if n % 12 == 0:
                    print(f"Encoded input {n}", flush=True)
            encoder.stdin.close()
            if encoder.wait() or cache["digest"](manifest) != key:
                raise RuntimeError("Encoder failed or manifest changed")
        except BaseException:
            encoder.kill()
            raise
    for output in outputs:
        check(output, spec["size"], fps, count)


def publish(dest, out):
    for delay in (0, .1, .25, .5, 1, 2, 4):
        time.sleep(delay)
        if out.exists() or out.is_symlink():
            raise FileExistsError(out)
        try:
            dest.rename(out)
            return
        except PermissionError:
            if delay == 4:
                raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("take", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--fps", type=int, required=True)
    parser.add_argument("--wait", type=float, default=0, help="Seconds to wait per missing frame")
    args = parser.parse_args()
    if args.out.exists() or args.out.is_symlink():
        parser.error("Use a new preview folder")
    out = args.out.absolute()
    dest = Path(tempfile.mkdtemp(dir=out.parent, prefix=".preview-"))
    print(f"Staging {dest}", flush=True)
    encode(args.take, dest, args.fps, args.wait)
    try:
        publish(dest, out)
    except OSError:
        print(f"Both movies passed. Publication failed. Retained in {dest}", flush=True)
        raise


if __name__ == "__main__":
    main()
