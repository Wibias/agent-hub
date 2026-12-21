"""Check both clock directions with a local Align CLI, FFmpeg and visible timestamps."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import wave

import cv2
import numpy as np


def sources(folder):
    rng = np.random.default_rng(42)
    rate, duration = 24000, 120
    sound = rng.normal(size=rate*(duration+6)) * .008
    t = np.arange(rate)/rate
    for _ in range(610):
        a = rng.integers(0, len(sound)-rate)
        burst = rng.uniform(.12, .28)*np.exp(-t*rng.uniform(6, 18))
        sound[a:a+rate] += burst*np.sin(2*np.pi*t*(rng.uniform(190, 3500)+rng.uniform(-180, 380)*t))
    for j, (offset, speed) in enumerate([(0, 1), (1.2, 1.0008), (1.2, 1)]):
        idx = np.arange(duration*rate)/speed+(2-offset)*rate
        data = np.interp(idx, np.arange(len(sound)), sound)+rng.normal(size=len(idx))*.001
        with wave.open(str(folder/f'{j}.wav'), 'wb') as audio:
            audio.setparams((1, 2, rate, 0, 'NONE', ''))
            audio.writeframes((np.clip(data, -1, 1)*30000).astype('<i2').tobytes())
        cmd = ['ffmpeg', '-v', 'error', '-n', '-f', 'rawvideo', '-pix_fmt', 'gray',
               '-s', '320x180', '-r', '20', '-i', '-', '-i', f'{j}.wav', '-c:v', 'libx264',
               '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', f'{j}.mp4']
        with subprocess.Popen(cmd, cwd=folder, stdin=subprocess.PIPE) as encoder:
            for i in range(duration*20):
                frame = np.full((180, 320), 40+j*15, np.uint8)
                stamp = round((i/20/speed-offset+2)*1000)
                for k in range(18):
                    frame[10:30, 10+16*k:24+16*k] = 255*((stamp >> k) & 1)
                cv2.putText(frame, str(stamp), (15, 90), 0, 1.6, 230, 3)
                cv2.circle(frame, (20+(stamp//6) % 280, 140), 14, 255, -1)
                encoder.stdin.write(frame.tobytes())
        if encoder.returncode:
            raise RuntimeError("FFmpeg failed")


def timestamps(path, count):
    stream = cv2.VideoCapture(str(path))
    values = []
    try:
        for i in range(count):
            ok, frame = stream.read()
            if not ok or abs(stream.get(cv2.CAP_PROP_POS_MSEC)-i*50) >= 1:
                raise ValueError("Check timestamps")
            values.append(sum(1 << k for k in range(18) if frame[20, 16+16*k, 0] > 120))
        if stream.read()[0] or len(set(values)) < .99*count:
            raise ValueError("Check frame count or marker visibility")
    finally:
        stream.release()
    return np.array(values)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("align", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    tool = Path(__file__).resolve().parents[1]/"scripts/stereo-prep.py"
    folder = args.output.resolve()
    folder.mkdir()
    sources(folder)
    for left, right, offset, speed in [(0, 1, 1.20096, 1.0008), (1, 0, -1.2, 1/1.0008), (0, 2, 1.2, 1)]:
        out = folder/f"pair-{left}-{right}"
        subprocess.run([sys.executable, "-IB", tool, "sync", f"{left}.mp4", f"{right}.mp4",
                        out, "--align", args.align.resolve(strict=True)],
                       cwd=folder, stdout=subprocess.DEVNULL, check=True)
        report = json.loads((out/"report.json").read_text())
        for method in ("align", "scipy"):
            fit = report[method]
            if abs(fit["offset_s"]-offset) > .00025 or abs(fit["ppm"]-(speed-1)*1e6) > 8:
                raise ValueError(f"Bad clock estimate {method}")
        n = report["frames"]
        a, b = [timestamps(out/f"cam_{j}.mp4", n) for j in range(2)]
        worst = int(np.max(np.abs(b-a)))
        if n < 2374 or worst > (0 if speed == 1 else 25):
            raise ValueError("Check overlap and visible sync")
        print(out.name, n, "pairs, max error in ms", worst)


if __name__ == "__main__":
    main()
