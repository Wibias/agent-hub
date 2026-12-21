"""Exercise the camera CLI with synthesized video, known controls and a frozen track."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import tomllib
import unittest

import cv2
import numpy as np
from scipy.spatial.transform import Rotation

TOOL = Path(__file__).resolve().parents[1] / "scripts/camera-validation.py"
SIZE = (960, 720)
K = np.array([[850., 0, 480], [0, 850., 360], [0, 0, 1]])
CENTRES = np.array([[0., 0, 0], [.24, 0, 0], [-.2, .03, 0]])
ROTATIONS = Rotation.from_euler("y", [[0], [13], [-11]], degrees=True).as_matrix()
IDS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]


def project(points, i):
    p = (points - CENTRES[i]) @ ROTATIONS[i].T @ K.T
    return p[:, :2] / p[:, 2:]


def videos(folder, offset=0, step=1):
    board = cv2.aruco.CharucoBoard((8, 6), .05, .0375,
                                  cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50))
    image = board.generateImage((1600, 1200))
    src = np.float32([[0, 0], [1600, 0], [1600, 1200], [0, 1200]]) - .5
    corners = np.array([[-.2, -.15, 0], [.2, -.15, 0], [.2, .15, 0], [-.2, .15, 0]])
    for i in range(3):
        rng = np.random.default_rng(872)
        writer = cv2.VideoWriter(str(folder / f"cam_{i}.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 10, SIZE)
        try:
            for frame in range(51):
                rot = Rotation.from_euler("xyz", rng.uniform(-1, 1, 3)*[34, 34, 24], degrees=True)
                z = rng.uniform(.72, 1.32)
                x, y = rng.uniform(-1, 1, 2)*[.31*z, .23*z]
                if frame >= 45:
                    x, y = .4*x, .4*y
                uv = project(rot.apply(corners) + [x, y, z], i)
                if i == 2 and frame >= 45:
                    uv[:, 0] += offset
                h = cv2.getPerspectiveTransform(src, uv.astype("float32"))
                gray = cv2.warpPerspective(image, h, SIZE, borderValue=210)
                for _ in range(step):
                    writer.write(cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR))
        finally:
            writer.release()


def cli(*args, expected=0):
    run = subprocess.run([sys.executable, "-IB", TOOL, *args], capture_output=True, text=True,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if run.returncode != expected:
        raise AssertionError(f"exit {run.returncode}\n{run.stdout}\n{run.stderr}")
    return run


class Cameras(unittest.TestCase):
    def test_rig_and_independent_controls(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            videos(root, step=2)
            out = root / "rig"
            cli("calibrate", root, out, "--square-cm", "5", "--step", "2", "--holdout-start", "90")
            cfg = tomllib.loads((out / "calibration.toml").read_text())
            report = json.loads((out / "report.json").read_text())
            self.assertEqual(report["held_frames"], list(range(90, 102, 2)))
            self.assertTrue(max(report["fit_frames"]) < 90)
            controls = np.random.default_rng(21).uniform([-.25, -.2, .9], [.25, .2, 1.7], (80, 3))
            a = cfg["cam_0"]
            world = (controls - a["translation"]) @ Rotation.from_rotvec(a["rotation"]).as_matrix()
            for i in range(3):
                name = f"cam_{i}"
                camera = cfg[name]
                self.assertEqual(camera["name"], name)
                self.assertEqual(camera["size"], list(SIZE))
                r, t, k, d = [np.array(camera[key]) for key in
                              ("rotation", "translation", "matrix", "distortions")]
                uv = cv2.projectPoints(world, r, t, k, d)[0][:, 0]
                error = np.linalg.norm(uv - project(controls, i), axis=1)
                print(name, "control p95 px", np.percentile(error, 95))
                self.assertLess(np.percentile(error, 95), 5)
                if i:
                    self.assertLess(report["validation"][name]["p95_px"], 3)
                    self.assertAlmostEqual(report["validation"][name]["baseline_m"],
                                           np.linalg.norm(CENTRES[i]), delta=.006)

    def test_shifted_holdout_cannot_publish(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            videos(root, offset=25)
            out = root / "rig"
            run = cli("calibrate", root, out, "--square-cm", "5", "--holdout-start", "45", expected=1)
            self.assertIn("cam_2", run.stderr)
            self.assertIn("Held-out", run.stderr)
            self.assertFalse(out.exists())

    def test_frozen_track_audit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rig, take, grid = (root / name for name in ("rig.toml", "track.json", "probe.npy"))
            xyz = np.random.default_rng(42).uniform([-.2, -.2, .95], [.2, .2, 1.4], (75, 3))
            take.write_text(json.dumps(dict(format="stereo-15-v1", ids=IDS, cameras=["cam_0", "cam_2"],
                                            start=1, fps=10, points=xyz.reshape(5, 15, 3).tolist())))
            data = np.zeros((3, 6, 33, 5))
            with rig.open("w") as stream:
                for i, rot in enumerate(ROTATIONS):
                    writer = cv2.VideoWriter(str(root / f"cam_{i}.mp4"), cv2.VideoWriter_fourcc(*"mp4v"),
                                             10, SIZE)
                    for _ in range(6):
                        writer.write(np.zeros((*SIZE[::-1], 3), np.uint8))
                    writer.release()
                    print(f'[cam_{i}]\nname="cam_{i}"\nsize={list(SIZE)}\nmatrix={K.tolist()}',
                          f'distortions=[0,0,0,0,0]\nrotation={Rotation.from_matrix(rot).as_rotvec().tolist()}',
                          f'translation={(-rot @ CENTRES[i]).tolist()}', sep="\n", file=stream)
                    data[i, 1:][:, IDS, :2] = project(xyz, i).reshape(5, 15, 2)
                    data[i, 1:][:, IDS, 3:] = 1
            np.save(grid, data)
            args = ["audit", rig, take, grid, root, "--p95-limit-px", "3", "--holdout"]
            rejected = cli(*args, "cam_2", root / "reuse", expected=1)
            self.assertIn("unused camera", rejected.stderr)
            self.assertFalse((root / "reuse").exists())
            cli(*args, "cam_1", root / "ok")
            good = json.loads((root / "ok/report.json").read_text())
            self.assertEqual(good["status"], "review")
            self.assertLess(good["independent"]["max_px"], 1e-6)
            data[1, 1:, :, 0] -= 18
            data[1, 1, IDS[0], 4] = .25
            np.save(grid, data)
            cli(*args, "cam_1", root / "shift", expected=3)
            bad = json.loads((root / "shift/report.json").read_text())
            self.assertEqual(bad["status"], "stop")
            self.assertEqual(bad["sources"], good["sources"])
            self.assertEqual(bad["independent"]["predicted_right"], 75)
            self.assertEqual(bad["independent"]["low_confidence"], 1)
            self.assertAlmostEqual(bad["independent"]["median_px"], 18)


if __name__ == "__main__":
    unittest.main()
