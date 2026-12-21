"""Render a self-contained Cycles shot into a single-writer, verified EXR cache."""
import argparse
import hashlib
import itertools
import json
import os
from pathlib import Path
import runpy
import subprocess
import tempfile
import uuid

HERE = Path(__file__).resolve().parent
WORKER = HERE / "render-passes.py"
AUDITOR = HERE / "recompose-passes.py"
PROFILES = {"preview": (4, 0), "production": (64, 0.02), "quality": (256, 0.005)}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_json(path, obj):
    temp = path.with_name(uuid.uuid4().hex + ".tmp")
    temp.write_text(json.dumps(obj, sort_keys=True), encoding="utf8")
    temp.replace(path)


def regular(path):
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise ValueError(f"Unexpected cache entry {path}")
    return path.is_file()


def valid(folder, number, key):
    frame = folder / f"{number:06}.exr"
    record = frame.with_suffix(".json")
    if not regular(frame) or not regular(record):
        return False
    try:
        row = json.loads(record.read_text(encoding="utf8"))
    except ValueError:
        return False
    return (isinstance(row, dict) and row.get("take") == key and row.get("frame") == number
            and row.get("sha256") == digest(frame))


def ranges(numbers):
    for _, items in itertools.groupby(enumerate(numbers), lambda pair: pair[1]-pair[0]):
        group = [n for _, n in items]
        yield group[0], group[-1]


def bind(folder, spec, resume):
    manifest = folder / "take.json"
    if resume:
        if not regular(manifest) or json.loads(manifest.read_text(encoding="utf8")) != spec:
            raise ValueError("Take changed or missing. Use a fresh directory.")
    else:
        folder.mkdir()
        write_json(manifest, spec)
    return digest(manifest)


def produce(args, start, end, key, read):
    with tempfile.TemporaryDirectory(dir=args.out) as temp:
        dest = Path(temp) / "next"
        command = [args.blender, "-b", "-t", str(args.threads), "--factory-startup",
                   "--disable-autoexec", "--offline-mode", "--python-exit-code", "1",
                   args.scene, "-P", WORKER, "--", dest, str(start), str(end),
                   "--samples", str(args.samples), "--adaptive", str(args.threshold),
                   "--device", args.device, "--size", *map(str, args.size), "--self-contained"]
        expected = start
        device = None
        with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                              text=True, encoding="utf8", errors="replace") as job:
            try:
                for line in job.stdout:
                    print(line.rstrip(), flush=True)
                    if line.startswith("CYCLES_TARGET "):
                        device = json.loads(line.split(" ", 1)[1])
                        if device["backend"] != args.device:
                            raise ValueError("Unexpected device")
                    if not line.startswith("PASS_READY "):
                        continue
                    number = int(line.split()[1])
                    if not device or number != expected or number > end:
                        raise ValueError("Unexpected worker output")
                    src = dest / f"{number:06}.exr"
                    if read(src, args.layer, args.groups, args.subject)[1].shape != tuple(reversed(args.size)):
                        raise ValueError("Frame size mismatch")
                    row = dict(frame=number, take=key, sha256=digest(src), target=device)
                    out = args.out / src.name
                    for old in (out, out.with_suffix(".json")):
                        if regular(old):
                            old.rename(args.out / (old.name + "." + uuid.uuid4().hex + ".bad"))
                    src.replace(out)
                    write_json(out.with_suffix(".json"), row)
                    expected += 1
            except BaseException:
                job.kill()
                raise
            if job.wait() or expected != end + 1:
                raise RuntimeError(f"Incomplete worker, next frame {expected}, exit {job.returncode}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("blender", type=Path)
    parser.add_argument("scene", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("start", type=int)
    parser.add_argument("end", type=int)
    parser.add_argument("--device", choices=["CPU", "CUDA", "OPTIX"], required=True)
    parser.add_argument("--profile", choices=PROFILES, required=True)
    parser.add_argument("--size", type=int, nargs=2, required=True)
    parser.add_argument("--samples", type=int)
    parser.add_argument("--threads", type=int, default=8)
    parser.add_argument("--layer", required=True)
    parser.add_argument("--groups", nargs=2, required=True)
    parser.add_argument("--subject", required=True)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--limit", type=int, help="Bound new frames in this run. Partial returns 3.")
    args = parser.parse_args()
    default, args.threshold = PROFILES[args.profile]
    if args.samples is None:
        args.samples = default
    if not (1 <= args.start <= args.end <= 1048574 and 1 <= args.threads <= 1024
            and args.samples > 0 and min(args.size) >= 4 and len(set(args.groups)) == 2
            and (args.limit is None or args.limit > 0)):
        parser.error("Invalid range, settings or light groups")
    if args.out.is_symlink() or os.path.isjunction(args.out):
        parser.error("Use a private local cache")
    args.blender = args.blender.resolve(strict=True)
    args.scene = args.scene.resolve(strict=True)
    args.out = args.out.resolve()
    spec = {k: v for k, v in vars(args).items()
            if k not in ("scene", "blender", "out", "limit", "resume")}
    inputs = [args.scene, args.blender, WORKER, AUDITOR, Path(__file__)]
    spec["sources"] = [digest(p) for p in inputs]
    key = bind(args.out, spec, args.resume)
    pending = [n for n in range(args.start, args.end+1) if not valid(args.out, n, key)]
    print(f"Pending {len(pending)} of {args.end-args.start+1}", flush=True)
    read = runpy.run_path(str(AUDITOR))["load_passes"]
    for first, last in ranges(pending[:args.limit]):
        produce(args, first, last, key, read)
    if spec["sources"] != [digest(p) for p in inputs]:
        raise ValueError("Inputs changed during render. Discard this take.")
    if args.limit and len(pending) > args.limit:
        print("PARTIAL")
        return 3
    print("Complete")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
