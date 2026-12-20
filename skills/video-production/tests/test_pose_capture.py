import json
import os
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "pose-capture.py"
MODULE = runpy.run_path(str(SCRIPT))


class CaptureTests(unittest.TestCase):
    def test_symmetric_filter(self):
        import numpy as np
        sample = np.zeros((9, 33, 2))
        sample[:, :, 0] = 100
        sample[4, 15, 1] = 16
        actual = MODULE["smooth"](sample)
        np.testing.assert_array_equal(actual[:, 15, 1], [0, 0, 1, 4, 6, 4, 1, 0, 0])
        np.testing.assert_array_equal(actual[:, :, 0], sample[:, :, 0])

    def test_wrong_model_rejected_before_loading(self):
        with tempfile.TemporaryDirectory() as folder:
            import hashlib
            from unittest.mock import patch
            pins = MODULE["PINS"]
            self.assertEqual(set(pins), {"mp_pose.py", "mp_persondet.py",
                "person_detection_mediapipe_2023mar.onnx", "pose_estimation_mediapipe_2023mar.onnx"})
            for name in pins:
                (Path(folder) / name).write_bytes(name.encode())
            fake = {name: hashlib.sha256(name.encode()).hexdigest() for name in pins}
            with patch.dict(pins, fake):
                self.assertEqual(len(MODULE["checked_paths"](Path(folder))), 4)
                for name in fake:
                    with self.subTest(name=name):
                        path = Path(folder) / name
                        path.write_bytes(b"pointer")
                        with self.assertRaisesRegex(ValueError, "SHA256"):
                            MODULE["models"](Path(folder))
                        path.write_bytes(name.encode())

    @unittest.skipUnless(os.getenv("POSE_BLENDER"), "Set POSE_BLENDER for evaluated rig test")
    def test_screen_right_raise_and_plant(self):
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            points = [[0, 0] for _ in range(33)]
            points[11:17] = [[360,180],[240,180],[450,180],[240,270],[540,180],[240,360]]
            points[23:25] = [[330,330],[270,330]]
            track = dict(fps=15, xy=[points], anchors=[[385,560],[255,560]], leg_pixels=230)
            (work/"track.json").write_text(json.dumps(track))
            blender = [os.environ["POSE_BLENDER"], "-b", "--factory-startup",
                       "--disable-autoexec", "--python-exit-code", "1"]
            subprocess.run(blender + ["-P", str(SCRIPT), "--", "track.json", "take"],
                           cwd=work, check=True)
            audit = """
import bpy
scene = bpy.context.scene
scene.frame_set(1)
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
assert arm.location.x < -.05
assert arm.pose.bones['ForearmL'].tail.x > .8
assert arm.pose.bones['ForearmR'].tail.z < 1
for side, x in [('L', 65), ('R', -65)]:
    ankle = arm.matrix_world @ arm.pose.bones['Shin'+side].tail
    assert abs(ankle.x - x*.87/230) < .003 and abs(ankle.z-.1) < .003
"""
            subprocess.run(blender + ["take/proxy.blend", "--python-expr", audit],
                           cwd=work, check=True)


if __name__ == "__main__":
    unittest.main()
