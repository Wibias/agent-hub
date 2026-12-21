"""Run the native fixture or the pinned addon in a fresh Godot project."""
import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import unittest
import zipfile

HERE = Path(__file__).resolve().parent
DLL = "libgdmotionmatching.windows.template_debug.x86_64.dll"
ARCHIVE_HASH = "dbbc5c6e4210c89d9ff8af5909f8301666981e53bd8ba414087f59a1c8105956"
DLL_HASH = "557c11883dfcf60d591331a688768fdc0e7ef2c1fca5872713e3aa1e8d2db5e0"
DESCRIPTOR_HASH = "d246ab451e680b6eacdad1262d1910fb062f67dd4a2599bd94a200b11611338b"
PROJECT = """config_version=5
[application]
config/name="Synthetic motion"
run/main_scene="res://run.tscn"
config/use_custom_user_dir=false
[display]
window/size/viewport_width=640
window/size/viewport_height=360
[rendering]
renderer/rendering_method="gl_compatibility"
environment/defaults/default_clear_color=Color(0.035,0.06,0.115,1)
"""
SCENE = """[gd_scene format=3]

[ext_resource type="Script" path="res://run.gd" id="1"]

[node name="Lab" type="Node3D"]
script = ExtResource("1")
"""


def checked(data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("Unexpected addon SHA-256")
    return data


def install(project, archive, descriptor):
    # Read a single member. Neither the archive nor a caller controls output paths.
    with zipfile.ZipFile(io.BytesIO(checked(archive.read_bytes(), ARCHIVE_HASH))) as z:
        binary = checked(z.read("windows/" + DLL), DLL_HASH)
    config = checked(descriptor.read_bytes().replace(b"\r\n", b"\n"), DESCRIPTOR_HASH)
    folder = project / "addons/motion_matching"
    (folder / "bin/windows").mkdir(parents=True)
    (folder / "bin/windows" / DLL).write_bytes(binary)
    (folder / "gdmotionmatching.gdextension").write_bytes(config)
    (project / ".godot").mkdir()
    (project / ".godot/extension_list.cfg").write_text(
        "res://addons/motion_matching/gdmotionmatching.gdextension\n", encoding="utf-8"
    )


def records(log, label):
    return [json.loads(line[len(label):]) for line in log.splitlines() if line.startswith(label)]


def verify_native(log):
    test = unittest.TestCase()
    frames = records(log, "FRAME ")
    test.assertEqual([f["tick"] for f in frames], list(range(1, 145)))
    test.assertEqual(log.splitlines().count("RELEASE true"), 1)
    for f in frames:
        tick = f["tick"]
        test.assertEqual(f["bound"], [0, 1])
        falling = 56 <= tick < 128
        test.assertEqual(f["moving"], [falling, falling])
        test.assertEqual(f["simulation"], falling)
        test.assertEqual(f["active"], not falling)
        for key in ("x", "y", "link_x", "link_y", "pose", "modified_y"):
            test.assertTrue(math.isfinite(f[key]), (tick, key))
        if 12 <= tick <= 42:
            test.assertAlmostEqual(f["pose"], -1.5 + (tick - 12) / 10, delta=0.001)
        if falling:
            gap = math.hypot(f["link_x"] - f["x"], f["link_y"] - f["y"])
            test.assertLessEqual(gap, 0.74, tick)
    test.assertEqual(frames[9]["state"], "From")
    test.assertAlmostEqual(frames[9]["pose"], -1.5, delta=0.001)
    test.assertEqual(frames[26]["fade"], "From")
    test.assertEqual(frames[54]["state"], "To")
    test.assertEqual(frames[54]["fade"], "")
    test.assertAlmostEqual(frames[55]["x"], 1.5, delta=0.01)
    test.assertAlmostEqual(frames[55]["y"], 2.35, delta=0.01)
    test.assertLess(frames[79]["link_x"], frames[79]["x"] - 0.2)
    for f in frames[119:127]:
        for key in ("y", "link_y", "modified_y"):
            test.assertAlmostEqual(f[key], 0.21, delta=0.07)
    test.assertEqual(frames[-1]["state"], "From")
    test.assertAlmostEqual(frames[-1]["link_y"], 3.05, delta=0.01)
    test.assertAlmostEqual(frames[-1]["x"], -1.5, delta=0.01)
    test.assertAlmostEqual(frames[-1]["modified_y"], 2, delta=0.01)


def verify_matching(log):
    test = unittest.TestCase()
    matches = records(log, "MATCH ")
    poses = {p["tick"]: p for p in records(log, "POSE ")}
    for start, end, name, direction in [(1, 39, "left", -1), (40, 90, "right", 1)]:
        results = [m for m in matches if start <= m["tick"] <= end]
        test.assertGreaterEqual(len(results), 2)
        for m in results:
            test.assertEqual(m["animation"], "moves/" + name)
            test.assertEqual(m["feature"], direction)
            test.assertEqual(m["time"], 0)
            test.assertTrue(0 <= m["cost"] < 0.001)
    test.assertEqual(sorted(poses), list(range(10, 91, 10)))
    test.assertAlmostEqual(poses[30]["tip"], -0.3, delta=0.001)
    test.assertAlmostEqual(poses[90]["tip"], 0.3, delta=0.001)
    test.assertLess(poses[40]["root"] - poses[10]["root"], -0.8)
    test.assertGreater(poses[90]["root"] - poses[50]["root"], 1.0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("engine", type=Path, help="Trusted Godot 4.8 console executable")
    parser.add_argument("output", type=Path, help="New directory for fixture and logs")
    parser.add_argument("--addon", type=Path, nargs=2, metavar=("CI_ZIP", "GDEXTENSION"))
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir()
    project = output / "project"
    project.mkdir()
    (project / "project.godot").write_text(PROJECT, encoding="utf-8")
    (project / "run.tscn").write_text(SCENE, encoding="utf-8")
    if args.addon:
        install(project, *args.addon)
    route = "matching" if args.addon else "native"
    script = "godot-motion-matching.gd" if args.addon else "godot-motion.gd"
    shutil.copyfile(HERE.parent / "scripts" / script, project / script)
    shutil.copyfile(HERE / f"godot-motion-{route}-fixture.gd", project / "run.gd")
    result = subprocess.run(
        [args.engine.resolve(strict=True), "--headless", "--path", project,
         "--fixed-fps", "60", "--quit-after", "150", "--log-file", output / "engine.log"],
        cwd=output, env=dict(os.environ, APPDATA=str(output)), timeout=45,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace"
    )
    log = result.stdout
    (output / "trace.log").write_text(log, encoding="utf-8")
    result.check_returncode()
    if "ERROR:" in log or "WARNING:" in log or "v4.8.stable.official" not in log:
        raise RuntimeError(f"Check Godot version and diagnostics in {output}")
    (verify_matching if args.addon else verify_native)(log)
    print(f"PASS {route} {output / 'trace.log'}")


if __name__ == "__main__":
    main()
