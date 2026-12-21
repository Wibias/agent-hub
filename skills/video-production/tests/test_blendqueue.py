import hashlib
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest

from PIL import Image

ADAPTER = Path(__file__).resolve().parents[1] / "scripts/blendqueue.py"
FIXTURE = """
import bpy
import sys
from pathlib import Path

scene = bpy.context.scene
scene.name = "Probe"
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.render.threads_mode = "FIXED"
scene.render.threads = 2
scene.render.resolution_x = 160
scene.render.resolution_y = 90
scene.render.resolution_percentage = 100
scene.render.fps = 24
scene.render.filepath = "//disposable_"
scene.frame_start, scene.frame_end = 1, 12
scene.view_settings.view_transform = "Standard"
bpy.data.objects.remove(bpy.data.objects["Cube"], do_unlink=True)
scene.camera.location = (0, 0, 8)
scene.camera.rotation_euler = (0, 0, 0)
scene.camera.data.type = "ORTHO"
scene.camera.data.ortho_scale = 8
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.6)
ball = bpy.context.object
mat = bpy.data.materials.new("Amber")
if not mat.use_nodes:
    mat.use_nodes = True
shader = mat.node_tree.nodes.get("Principled BSDF")
shader.inputs["Base Color"].default_value = (1, 0.1, 0.01, 1)
shader.inputs["Emission Color"].default_value = (1, 0.1, 0.01, 1)
shader.inputs["Emission Strength"].default_value = 0.6
ball.data.materials.append(mat)
for f in range(1, 13):
    ball.location.x = -2.75 + 0.5 * (f - 1)
    ball.keyframe_insert(data_path="location", frame=f)
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[-1]).absolute()), check_existing=True)
"""


class FrameTests(unittest.TestCase):
    def test_require_log_and_intact_png(self):
        inspect_frames = runpy.run_path(str(ADAPTER))["inspect_frames"]
        with tempfile.TemporaryDirectory(dir=".") as scratch:
            file = Path(scratch).resolve() / "frame.png"
            Image.new("RGB", (160, 90)).save(file)
            done = {"status": "done", "outputs": [str(file)]}
            line = f"Saved: '{file}'"
            self.assertEqual(len(inspect_frames([file], done, line)), 1)
            for log in ("", line + "\n" + line):
                with self.assertRaisesRegex(RuntimeError, "save mismatch"):
                    inspect_frames([file], done, log)
            file.write_bytes(file.read_bytes()[:40])
            with self.assertRaises((OSError, SyntaxError)):
                inspect_frames([file], done, line)


def live(archive, blender, directory):
    root = Path(directory).resolve()
    root.mkdir()
    blend = root / "Ball.blend"
    win = os.environ["SYSTEMROOT"]
    env = dict(SYSTEMROOT=win, PATH=win + r"\System32")
    env.update(dict.fromkeys("APPDATA LOCALAPPDATA USERPROFILE HOME TEMP TMP BLENDER_USER_RESOURCES".split(),
                             str(root)))
    subprocess.run([blender, "-b", "--factory-startup", "--offline-mode", "--disable-autoexec",
                    "--python-exit-code", "1", "--python-expr", FIXTURE, "--", str(blend)],
                   env=env, cwd=root, creationflags=subprocess.CREATE_NO_WINDOW, check=True, timeout=90)
    command = [sys.executable, "-I", "-B", ADAPTER, archive, blender, blend]
    checks = unittest.TestCase()
    sequences = []
    for take, pause in (("clean", 0), ("restart", 2)):
        target = root / take
        raw = subprocess.check_output([*command, target, "--pause-after", str(pause)],
                                      creationflags=subprocess.CREATE_NO_WINDOW)
        report = json.loads(raw)
        checks.assertEqual(report["fps"], 24)
        if pause:
            checks.assertIn(report["resumed_from"], range(3, 13))
        pixels, centers = [], []
        for i in range(12):
            with Image.open(target / "frames" / f"Ball_Probe_{i+1:04}.png") as im:
                red = [j % 160 for j, (r, g, b) in enumerate(im.get_flattened_data())
                       if r > 150 and r > g + 60]
                checks.assertGreater(len(red), 400)
                centers.append(round(sum(red) / len(red), 3))
                checks.assertAlmostEqual(centers[-1], 24.5 + 10 * i, delta=1)
                pixels.append(hashlib.sha256(im.tobytes()).hexdigest())
        sequences.append(pixels)
        report.update(rgb=pixels, centers=centers)
        (root / f"{take}.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(take, report["render_s"], report["resumed_from"], centers, flush=True)
    checks.assertEqual(*sequences)
    reject = subprocess.run([*command, target], capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
    checks.assertNotEqual(reject.returncode, 0)
    checks.assertIn(b"FileExistsError", reject.stderr)
    print("12 RGB matches, existing take rejected")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--live"]:
        live(*sys.argv[2:])
    else:
        unittest.main()
