"""Check a fresh numbered PNG take before encoding a silent local review MP4."""
import argparse
import json
from pathlib import Path
import re
import subprocess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--fps", type=int, required=True)
    parser.add_argument("--frames", type=int, required=True)
    parser.add_argument("--start", type=int, default=0)
    args = parser.parse_args()
    if min(args.frames, args.fps) < 1 or args.start < 0:
        parser.error("Expected positive frames and fps and nonnegative start")
    if args.output.suffix.lower() != ".mp4" or args.output.exists():
        parser.error("Select a new .mp4 output")
    images = [p for p in args.folder.iterdir() if p.suffix.lower() == ".png"]
    if len(images) != args.frames:
        parser.error(f"Found {len(images)} PNGs, expected {args.frames}")
    match = re.fullmatch(r"([A-Za-z0-9._ -]*?)([0-9]+)\.png", min(images).name)
    if not match:
        parser.error("Expected a simple prefix and a fixed-width number before .png")
    prefix, number = match.groups()
    for i in range(args.start, args.start + args.frames):
        frame = args.folder / f"{prefix}{i:0{len(number)}d}.png"
        if frame.is_symlink() or not frame.is_file() or frame.stat().st_size == 0:
            parser.error(f"Missing, linked or empty frame {frame.name}")
    pattern = args.folder.resolve().as_posix().replace("%", "%%") + f"/{prefix}%0{len(number)}d.png"
    output = str(args.output.resolve())
    subprocess.run(["ffmpeg", "-nostdin", "-n", "-v", "error", "-xerror",
                    "-framerate", str(args.fps), "-start_number", str(args.start),
                    "-i", pattern, "-frames:v", str(args.frames), "-an",
                    "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", output], check=True)
    info = subprocess.check_output(["ffprobe", "-v", "error", "-count_frames",
                                    "-select_streams", "v:0", "-show_entries",
                                    "stream=codec_name,width,height,avg_frame_rate,nb_read_frames",
                                    "-of", "json", output])
    stream, = json.loads(info)["streams"]
    if int(stream["nb_read_frames"]) != args.frames or stream["avg_frame_rate"] != f"{args.fps}/1":
        raise SystemExit("Review file failed decoded frame count or rate check")
    print(json.dumps({"silent_review": output, "video": stream}))


if __name__ == "__main__":
    main()
