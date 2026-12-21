"""Render a fresh, editable Windows Starter variant from the reviewed local ZIP."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile

PIN = "59217c675c8528a8ebcd5c2c71b4d9f5f5cad00d"
SHA256 = "c3bc895b806e10150b85e22fceff90c2f6504e4fedc09fa7a45d4d6bf7ed14c2"


def render():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("take", type=Path, help="New directory under a trusted local parent")
    cli.add_argument("--wide", type=int, default=34, help="Wide lens in mm (24-34)")
    cli.add_argument("--track", type=int, default=32, help="Tracking lens in mm (28-32)")
    cli.add_argument("--cut", type=int, default=48, help="First tracking frame (32-48)")
    a = cli.parse_args()
    if sys.platform != "win32" or not (24 <= a.wide <= 34 and 28 <= a.track <= 32 and 32 <= a.cut <= 48):
        cli.error("Requires Windows and lens/cut values within the documented ranges")
    take = a.take.absolute()
    if len(take.drive) != 2 or any(c in str(take) for c in '%!&^|<>"') or ".." in take.parts:
        cli.error("Use a simple local drive path safe for compile.cmd")
    archive = Path.home() / "AppData/Local" / "AgentHub/design-tools/director/cpp/source.zip"
    data = archive.read_bytes()
    if hashlib.sha256(data).hexdigest() != SHA256:
        cli.error("Unreviewed source.zip. Restore the pinned archive before rendering")
    take.mkdir()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        z.extractall(take)
    root = take / f"cpp-motion-guide-{PIN}"
    env = dict(os.environ, TEMP=str(take), TMP=str(take))

    def run(*args):
        subprocess.run([sys.executable, "-I", "-B", *args], cwd=root, env=env, check=True)

    run("doctor.py")
    run("guide.py", "--new", "variant")
    film = root / "films/variant/film.cpp"
    text = film.read_text(encoding="utf-8")
    for old, new in [(",34);", f",{a.wide});"), (",41);", f",{a.track});"),
                     ('"Wide",48', f'"Wide",{a.cut}'), ('"Track",48', f'"Track",{96-a.cut}')]:
        if text.count(old) != 1:
            raise ValueError(f"Unexpected starter template at {old}")
        text = text.replace(old, new)
    film.write_text(text, encoding="utf-8")
    movie = take / "variant.mp4"
    run("guide.py", "variant", "--out", movie)
    report = json.loads(movie.with_suffix(".json").read_text(encoding="utf-8"))
    if (report["mp4_sha256"] != hashlib.sha256(movie.read_bytes()).hexdigest()
            or [s["first"] for s in report["shots"]] != [0, a.cut]
            or report["frames"] != 96 or report["fps"] != 24 or not report["adapter"].strip()):
        raise ValueError("Invalid render receipt")
    print(f"Review {movie} at {a.cut-1}/{a.cut}. Editable source: {film}")


if __name__ == "__main__":
    try:
        render()
    except subprocess.CalledProcessError as error:
        print(error, file=sys.stderr)
        sys.exit(error.returncode)
    except (OSError, ValueError, KeyError) as error:
        sys.exit(str(error))
