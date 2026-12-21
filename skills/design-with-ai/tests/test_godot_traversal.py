"""Run the pinned Windows trial in a new local directory."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import statistics
import subprocess
import zipfile

SKILL = Path(__file__).resolve().parents[1]
PIN = "4caa8cd5a7d3ebedc2605b92b284a16c519a4c7a"
SOURCE = "7eb26b1dcfbc1e11c944e1185a7571552e2050905f13063e5cffa941b737ee4c"
ENGINE = "77434f7784af1cdec189904028a8ba1fe491c101d95eed480f9fe09d960eb33c06bd1115b03f5ad70a644315973b869296eb1cc9b8be45940b0acce4a0dd9b7a"
TEMPLATES = "1a9f118018565249d83751c9278940b08c1c00bf5c02951a55741a122cefed497fe7178832ec3818b3887f7adab03b0e4f07b0526080325292d2a08679f7e307"
RELEASE = "582330ed96d4981bc408e6db5cf2c46033c5e46c43254f229a6ab1ee1711f9eb"
ASSETS = {
    "KinemIQ_Mannequin": "3d1306e089f6374dc48fa6eb1354e94bd2ef4a8b1a90886ae23821cbfda93d3d",
    "Idle_relaxed": "b17c79cd81730ac55c99d8adb53ad37d32bc270a9b7e4dd248f0d02d81add7cb",
    "Walk_forwards": "24413d093c5affdfd60706282bcfcace7a4aa6446f8d2ccc4513d1e7e2bacc45",
    "Run_jog_forwards": "f0c256c391a014cac5f88e0eef32d846a238697b66910621824af53c74161d90",
    "Jump_in_the_air": "9d06a413a8f196a51b96bde20d41344f8a51c03b6a014582aab862f266e91de2",
    "Jump_landing": "17bc8dc499983f1de5bd4117bcab42810e63a51dd27ac526911a73d54dfa1621",
    "Jump_take_off": "a210e6bff6e9de6571d08b96c4c6797992a5d3cb7f77fb9191a0a6775452e642",
}
PROJECT = '''config_version=5
[application]
config/name="Traversal"
run/main_scene="res://trial.tscn"
[rendering]
renderer/rendering_method="gl_compatibility"
'''
SCENE = '''[gd_scene load_steps=2 format=3]

[ext_resource path="res://godot-traversal-fixture.gd" type="Script" id="1"]

[node name="Trial" type="Node3D"]
script = ExtResource("1")
'''
PRESET = '''[preset.0]
name="Win64"
platform="Windows Desktop"
runnable=true
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="../bin/trial.exe"
script_export_mode=2
[preset.0.options]
custom_template/release="RELEASE_PATH"
binary_format/architecture="x86_64"
application/modify_resources=false
debug/export_console_wrapper=0
'''


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def verify(path, expected):
    algorithm = "sha512" if len(expected) == 128 else "sha256"
    with path.open("rb") as file:
        require(hashlib.file_digest(file, algorithm).hexdigest() == expected, f"Hash mismatch: {path}")


def provision(args, root):
    project = root / "project"
    project.mkdir()
    engine = root / "Godot_v4.8-stable_win64.exe"
    verify(args.engine, ENGINE)
    with zipfile.ZipFile(args.engine) as archive:
        archive.extract(engine.name, root)
    (root / "_sc_").touch()
    verify(args.source, SOURCE)
    prefix = f"godot-motion-matching-{PIN}/"
    with zipfile.ZipFile(args.source) as archive:
        for entry in archive.namelist():
            if entry.startswith(prefix + "addons/motion_matching/") and not entry.endswith("/"):
                target = project / entry.removeprefix(prefix)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(archive.read(entry))
    for name, digest in ASSETS.items():
        path = args.kin / ("" if name == "KinemIQ_Mannequin" else "GLB") / (name + ".glb")
        verify(Path(shutil.copyfile(path, project / path.name)), digest)
    shutil.copy(SKILL / "scripts/godot-traversal.gd", project)
    shutil.copy(SKILL / "tests/godot-traversal-fixture.gd", project)
    (project / "project.godot").write_text(PROJECT, encoding="utf8")
    (project / "trial.tscn").write_text(SCENE, encoding="utf8")
    if args.templates:
        verify(args.templates, TEMPLATES)
        with zipfile.ZipFile(args.templates) as archive:
            template = Path(archive.extract("templates/windows_release_x86_64.exe", root))
        verify(template, RELEASE)
        (root / "bin").mkdir()
        preset = PRESET.replace("RELEASE_PATH", template.as_posix())
        (project / "export_presets.cfg").write_text(preset, encoding="utf8")
    return engine


def check_bake(log):
    require("BAKE 142 31" in log and log.count("CHECK ") == 6, "Incomplete pose check or bake")
    segments = [line.split()[1:] for line in log.splitlines() if line.startswith("SEG ")]
    require(len(segments) == 3, "Missing gait")
    for segment, expected in zip(segments, [("Idle_relaxed", 0), ("Walk_forwards", 1.043), ("Run_jog_forwards", 6.020)]):
        name, count, distance, left, right = segment
        require(name == expected[0] and abs(float(distance) - expected[1]) < 0.01, segment)
        require(0 < min(int(left), int(right)) <= max(int(left), int(right)) <= int(count), segment)
    print(*segments, sep="\n")


def check_run(log, release):
    require(("BUILD false true" if release else "BUILD true false") in log, "Wrong engine mode")
    rows = [json.loads(line[5:]) for line in log.splitlines() if line.startswith("POSE ")]
    require([r[0] for r in rows] == list(range(1, 641)), "Missing physics sample")
    for r in rows:
        require(len(r) == 18 and all(math.isfinite(x) for x in r[2:]), f"Bad pose at {r[0]}")
        require(abs(r[11] - r[2]) < 0.4 and 0.3 < r[10] - r[3] < 1.3, "Pelvis detached")
    for tick, key in [(50, "Idle_relaxed"), (180, "Walk_forwards"), (330, "Run_jog_forwards"),
                      (470, "Idle_relaxed"), (490, "Jump_take_off"), (510, "Jump_in_the_air"),
                      (535, "Jump_landing"), (639, "Idle_relaxed")]:
        require(rows[tick - 1][1] == key, f"Expected {key} at {tick}")
    require(76 <= rows[179][7] < 115 <= rows[329][7] < 142, "No walk/jog matches")
    require(15 < rows[-1][2] < 15.3 and abs(rows[-1][2] - rows[469][2]) < 0.01, "Travel or stop")
    require(log.count("JUMP ") == log.count("LAND ") == 1 and "JUMP 480" in log, "Jump count")
    landing = next(line.split() for line in log.splitlines() if line.startswith("LAND "))
    require(landing[1] == "517" and landing[-1] == "land" and 6 < float(landing[2]) < 7, landing)
    apex = max(r[3] for r in rows)
    require(0.94 < apex < 0.96 and abs(float(landing[3]) - apex) < 0.005, "Apex")
    for r in rows:
        flying = 480 <= r[0] < 517
        require(r[4] != flying and (flying or abs(r[3]) < 0.005), "Wrong floor state")
        if flying:
            require(not (r[5] or r[6]) and min(r[13], r[16]) > 0.1, "False airborne contact")
    print("Travel", rows[-1][2], "apex", apex, "landing", landing)
    for start, end in [(150, 239), (300, 359), (60, 479)]:
        window = rows[start - 1:end]
        for flag, i in [(5, 12), (6, 15)]:
            speeds = [60 * math.hypot(a[i] - b[i], a[i+2] - b[i+2])
                      for a, b in zip(window, window[1:]) if a[flag] and b[flag]]
            require(len(speeds) >= (4 if start == 300 else 30), "Missing contact pairs")
            if start == 150:
                require(statistics.median(speeds) < 0.01, "Walking foot drift")
            print(start, end, "L" if flag == 5 else "R", len(speeds),
                  "median/peak horizontal m/s", statistics.median(speeds), max(speeds))
    return rows


def main():
    parser = argparse.ArgumentParser()
    for arg in ("engine", "source", "kin", "output", "--templates"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    root = args.output.resolve()
    root.mkdir()
    engine = provision(args, root)
    cache = root / "cache"
    cache.mkdir()
    env = dict(os.environ, APPDATA=str(cache), LOCALAPPDATA=str(cache), TEMP=str(cache), TMP=str(cache))

    def run(label, *options, binary=engine):
        command = [binary, "--headless"]
        if binary == engine:
            command += ["--path", root / "project"]
        path = root / (label + ".log")
        with path.open("wb") as stream:
            result = subprocess.run(command + list(options), cwd=binary.parent, env=env,
                                    creationflags=subprocess.CREATE_NO_WINDOW, timeout=120,
                                    stdout=stream, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
        log = path.read_text(encoding="utf8", errors="replace")
        require(result.returncode == 0 and "ERROR:" not in log and "WARNING:" not in log, path)
        return log

    run("import", "--import")
    check_bake(run("bake", "--quit-after", "10", "--", "--bake"))
    play = ["--fixed-fps", "60", "--quit-after", "660"]
    baseline = check_run(run("editor", *play), False)
    if args.templates:
        run("export", "--export-release", "Win64")
        binary = root / "bin/trial.exe"
        verify(binary, RELEASE)
        require(binary.with_suffix(".pck").stat().st_size > 0, "Missing PCK")
        actual = check_run(run("release", *play, binary=binary), True)
        require(actual == baseline, "Release pose trace differs")
    print("PASS", "including release" if args.templates else "editor binary only")


if __name__ == "__main__":
    main()
