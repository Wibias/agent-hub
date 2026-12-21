"""Mark suspicious decoded intervals in a local SDR take for visual review."""
import argparse
import json
import math
import statistics
from pathlib import Path
import subprocess
import sys


def measure(path):
    # Limit the decoder to local file input. Normalize to 8-bit limited-range luma.
    command = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file",
               "-i", str(path.resolve(strict=True)), "-map", "0:v:0", "-an",
               "-vf", "scale=out_range=tv,format=yuv420p,signalstats,metadata=print:file=-",
               "-f", "null", "-"]
    result = subprocess.run(command, check=True, stdout=subprocess.PIPE, text=True)
    rows = []
    for line in result.stdout.splitlines():
        if line.startswith("frame:"):
            rows.append({"time": float(line.split("pts_time:", 1)[1].split()[0])})
        elif line.startswith(("lavfi.signalstats.YAVG=", "lavfi.signalstats.YDIF=")):
            key, value = line.split("=")
            rows[-1][key.rsplit(".", 1)[1]] = float(value)
    if not rows or any(len(row) != 3 or not all(map(math.isfinite, row.values())) for row in rows):
        raise ValueError("Missing signalstats or invalid timestamps")
    if any(b["time"] <= a["time"] for a, b in zip(rows, rows[1:])):
        raise ValueError("Non-increasing video timestamps")
    return rows


def review(rows, cuts, hold, jump, dark, still):
    if any(c <= 0 or c >= len(rows) for c in cuts):
        raise ValueError("Use zero-based first frames of incoming shots, excluding frame zero")
    marks = []

    def flag(kind, start, end):
        marks.append({"kind": kind, "first": start, "last": end, "seconds": rows[start]["time"]})

    def check_hold(first, stop):
        if first is None:
            return
        # Include the last displayed frame. Estimate only the final duration.
        end = (rows[stop]["time"] if stop < len(rows)
               else 2*rows[-1]["time"] - rows[-2]["time"])
        if end - rows[first]["time"] + 1e-9 >= hold:
            flag("hold", first, stop-1)

    for start, stop in zip([0, *sorted(cuts)], [*sorted(cuts), len(rows)]):
        dim = steady = None
        for i in range(start, stop):
            row = rows[i]
            if row["YAVG"] <= dark and dim is None:
                dim = i
            if row["YAVG"] > dark and dim is not None:
                flag("dark", dim, i-1)
                dim = None
            if i == start:
                continue
            if row["YDIF"] >= jump:
                flag("jump", i, i)
            if row["YDIF"] <= still:
                if steady is None:
                    steady = i-1
            elif steady is not None:
                check_hold(steady, i)
                steady = None
        if dim is not None:
            flag("dark", dim, stop-1)
        check_hold(steady, stop)
    return sorted(marks, key=lambda mark: mark["first"])


def motion_summary(rows, cuts):
    changes = [r["YDIF"] for i, r in enumerate(rows) if i and i not in cuts]
    if not changes:
        raise ValueError("No adjacent frames inside shots")
    return {"pairs": len(changes), "mean_abs_luma_change": statistics.fmean(changes),
            "median_abs_luma_change": statistics.median(changes), "peak_abs_luma_change": max(changes)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movie", type=Path)
    parser.add_argument("--compare", type=Path, help="Same-size, same-clock alternative encode")
    parser.add_argument("--cut", type=int, action="append", default=[])
    parser.add_argument("--hold", type=float, default=0.5, help="minimum elapsed seconds")
    parser.add_argument("--jump", type=float, default=28, help="large adjacent luma difference")
    parser.add_argument("--dark", type=float, default=18, help="low mean luma")
    parser.add_argument("--still", type=float, default=0.15, help="small adjacent luma difference")
    args = parser.parse_args()
    if not (math.isfinite(args.hold) and args.hold > 0 and
            0 <= args.still < args.jump <= 255 and 0 <= args.dark <= 255):
        parser.error("Invalid time or luma thresholds")
    try:
        rows = measure(args.movie)
        cuts = set(args.cut)
        flags = review(rows, cuts, args.hold, args.jump, args.dark, args.still)
        report = {"frames": len(rows), "review": flags}
        if args.compare:
            other = measure(args.compare)
            if [r["time"] for r in other] != [r["time"] for r in rows]:
                raise ValueError("Frame times differ")
            def size(path):
                return subprocess.check_output(["ffprobe", "-v", "error", "-protocol_whitelist",
                    "file", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                    "-of", "csv=p=0", str(path.resolve(strict=True))])
            if size(args.compare) != size(args.movie):
                raise ValueError("Frame sizes differ")
            report["source"] = motion_summary(rows, cuts)
            report["candidate"] = motion_summary(other, cuts)
            report["candidate_review"] = review(other, cuts, args.hold, args.jump, args.dark, args.still)
    except (OSError, ValueError, IndexError, subprocess.CalledProcessError) as error:
        parser.error(str(error))
    print(json.dumps(report))
    return int(bool(flags or report.get("candidate_review")))


if __name__ == "__main__":
    sys.exit(main())
