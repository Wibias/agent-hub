"""Select one visible NVIDIA backend for render-resume and sample board memory."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

PROBE = """
import bpy, json
prefs = bpy.context.preferences.addons['cycles'].preferences
result = {}
for kind in ['OPTIX','CUDA']:
    try:
        result[kind] = [d.name for d in prefs.get_devices_for_type(kind) if d.type == kind]
    except (TypeError, RuntimeError):
        result[kind] = []
print('AVAILABLE_CYCLES', json.dumps(result))
"""


def choose(devices):
    for kind in ("OPTIX", "CUDA"):
        if len(devices[kind]) == 1:
            return kind
    raise ValueError("No unambiguous NVIDIA backend. Review devices or use explicit CPU.")


def memory():
    raw = subprocess.check_output(["nvidia-smi", "--query-gpu=memory.used,memory.total",
                                   "--format=csv,noheader,nounits"], text=True, timeout=10)
    used, total = map(int, raw.strip().split(","))
    return used, total


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--reserve", type=int, required=True, help="Minimum free MiB before launch")
    parser.add_argument("blender", type=Path)
    parser.add_argument("shot", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    blender = args.blender.resolve(strict=True)
    if args.reserve < 1 or not args.shot or any(s.startswith("--device") for s in args.shot):
        parser.error("Provide a positive reserve and shot arguments without a device")
    probe = subprocess.check_output([blender, "-b", "--factory-startup", "--disable-autoexec",
        "--offline-mode", "--python-exit-code", "1", "--python-expr", PROBE], text=True,
        encoding="utf8", errors="replace", timeout=90)
    info, = [line.split(" ", 1)[1] for line in probe.splitlines() if line.startswith("AVAILABLE_CYCLES ")]
    devices = json.loads(info)
    kind = choose(devices)
    used, total = memory()
    print(json.dumps(dict(devices=devices, selected=kind, used_mib=used, total_mib=total)), flush=True)
    if total-used < args.reserve:
        parser.error("Insufficient free GPU memory for requested reserve")
    worker = Path(__file__).with_name("render-resume.py")
    peak = used
    with subprocess.Popen([sys.executable, "-IB", worker, blender, *args.shot, "--device", kind]) as job:
        while True:
            try:
                status = job.wait(timeout=2)
                break
            except subprocess.TimeoutExpired:
                try:
                    peak = max(peak, memory()[0])
                except (ValueError, OSError, subprocess.SubprocessError) as err:
                    print(f"Memory sampling interrupted: {err}", file=sys.stderr)
                    status = job.wait()
                    peak = None
                    break
    print(json.dumps(dict(sampled_board_peak_mib=peak, worker_exit=status)))
    return status


if __name__ == "__main__":
    raise SystemExit(main())
