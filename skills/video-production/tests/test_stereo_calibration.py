"""Synthetic pinhole ground truth, independent of Caliscope's board extraction."""
from pathlib import Path
import subprocess
import sys
import tempfile
import tomllib
import unittest

import cv2
import numpy as np
from scipy.spatial.transform import Rotation

TOOL = Path(__file__).resolve().parents[1] / "scripts/stereo-prep.py"
SIZE = (960, 720)
K = np.array([[850., 0, 480], [0, 850., 360], [0, 0, 1]])
R = Rotation.from_euler("y", 13, degrees=True).as_matrix()
BASE = np.array([.24, 0., 0.])


def fixture(folder):
    dictionary = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    board = cv2.aruco.CharucoBoard((8, 6), .05, .0375, dictionary)
    image = board.generateImage((1600, 1200))
    source = np.float32([[0, 0], [1600, 0], [1600, 1200], [0, 1200]]) - .5
    corners = np.float64([[-.2, -.15, 0], [.2, -.15, 0], [.2, .15, 0], [-.2, .15, 0]])
    files = [folder / f"cam_{i}.mp4" for i in range(2)]
    writers = [cv2.VideoWriter(str(p), cv2.VideoWriter_fourcc(*"mp4v"), 10, SIZE) for p in files]
    rng = np.random.default_rng(872)
    try:
        for i in range(45):
            rot = Rotation.from_euler("xyz", rng.uniform(-1, 1, 3)*[34, 34, 24], degrees=True)
            z = rng.uniform(.72, 1.32)
            x, y = rng.uniform(-1, 1, 2)*[.31*z, .23*z]
            xyz = rot.apply(corners) + [x, y, z]
            for writer, points in zip(writers, (xyz, (xyz-BASE) @ R.T)):
                uv = points @ K.T
                H = cv2.getPerspectiveTransform(source, (uv[:, :2]/uv[:, 2:]).astype("float32"))
                frame = cv2.warpPerspective(image, H, SIZE, borderValue=210)
                writer.write(cv2.cvtColor(frame, cv2.COLOR_GRAY2BGR))
    finally:
        for w in writers:
            w.release()
    return files


class Calibration(unittest.TestCase):
    def test_metric_pair(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            fixture(folder)
            out = folder / "result"
            subprocess.run([sys.executable, "-IB", TOOL, "calibrate", folder, out,
                            "--square-cm", "5"], check=True)
            data = tomllib.loads((out / "calibration.toml").read_text())
            poses = []
            for name in ("cam_0", "cam_1"):
                c = data[name]
                self.assertEqual(c["name"], name)
                self.assertEqual(c["size"], list(SIZE))
                np.testing.assert_allclose(c["matrix"], K, atol=9)
                poses.append((Rotation.from_rotvec(c["rotation"]).as_matrix(), np.array(c["translation"])))
            (a, t), (b, u) = poses
            rel = b @ a.T
            np.testing.assert_allclose(rel, R, atol=.012)
            np.testing.assert_allclose(t-rel.T @ u, BASE, atol=.006)
            # Rays through a second, non-planar scene never submitted to calibration.
            xyz = np.random.default_rng(21).uniform([-.25, -.2, .9], [.25, .2, 1.7], (80, 3))
            true = (xyz-BASE) @ R.T @ K.T
            c = data["cam_1"]
            uv = cv2.projectPoints(xyz, cv2.Rodrigues(rel)[0], u-rel @ t,
                                   np.array(c["matrix"]), np.array(c["distortions"]))[0][:, 0]
            self.assertLess(np.linalg.norm(uv-true[:, :2]/true[:, 2:], axis=1).mean(), 8)


if __name__ == "__main__":
    unittest.main()
