"""CLI regression cases with analytical pinhole projections and blank CFR clips."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import cv2
import numpy as np

TOOL = Path(__file__).resolve().parents[1] / "scripts/camera-diagnosis.py"
IDS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]
START, COUNT = 2, 12


def pixels(xyz, i=1):
    return (xyz[..., :2] - [.2 * i, 0]) * 400 / xyz[..., 2:] + [320, 240]


class Diagnosis(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.rig, self.take, self.probe = (self.root / p for p in ("rig.toml", "track.json", "grid.npy"))
        rng = np.random.default_rng(42)
        self.xyz = rng.uniform([-.4, -.4, 1.5], [.4, .4, 2.5], (COUNT, 15, 3))
        self.grid = np.full((3, START + COUNT, 33, 5), np.nan)
        with self.rig.open("w") as stream:
            for i in range(3):
                name = f"cam_{i}"
                print(f'[{name}]\nname="{name}"\nsize=[640,480]',
                      'matrix=[[400,0,320],[0,400,240],[0,0,1]]',
                      'distortions=[0,0,0,0]\nrotation=[0,0,0]',
                      f'translation=[{-.2*i},0,0]', sep="\n", file=stream)
                video = cv2.VideoWriter(str(self.root / f"{name}.mp4"),
                                        cv2.VideoWriter_fourcc(*"mp4v"), 10, (640, 480))
                try:
                    for _ in range(START + COUNT + 2):
                        video.write(np.zeros((480, 640, 3), np.uint8))
                finally:
                    video.release()
                self.grid[i, START:][:, IDS] = [0, 0, 0, 1, 1]
                self.grid[i, START:][:, IDS, :2] = pixels(self.xyz, i)

    def check(self, case, expected=3, controls=None, holdout="cam_1"):
        self.take.write_text(json.dumps(dict(format="stereo-15-v1", ids=IDS, start=START,
                                            cameras=["cam_0", "cam_2"], fps=10, points=self.xyz.tolist())))
        np.save(self.probe, np.pad(self.grid, ((0, 0), (0, 2), (0, 0), (0, 0))))
        out = self.root / case
        files = [self.rig, self.take, self.probe]
        cmd = [sys.executable, "-IB", TOOL, *files, self.root, out, "--holdout", holdout,
               "--p95-limit-px", "5"]
        if controls is not None:
            path = self.root / "controls.json"
            digest = hashlib.sha256(self.probe.read_bytes()).hexdigest()
            path.write_text(json.dumps(dict(controls, probe_sha256=digest)))
            files.append(path)
            cmd.extend(["--controls", path])
        before = [p.read_bytes() for p in files]
        result = subprocess.run(cmd, capture_output=True, text=True,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        self.assertEqual(result.returncode, expected, result.stderr)
        self.assertEqual(before, [p.read_bytes() for p in files])
        if expected == 1:
            self.assertFalse(out.exists())
            return result.stderr
        self.assertEqual(list(out.iterdir()), [out / "report.json"])
        report = json.loads((out / "report.json").read_text())
        self.assertEqual(report["status"], "stop" if expected else "review")
        self.assertEqual(report["audit"]["sha256"]["probe"], hashlib.sha256(before[2]).hexdigest())
        print(case, report["status"], report["pattern"], "lag", report["observation_lag_frames"],
              "p95", report["audit"]["independent"]["p95_px"], "clock", report["clock"],
              "geometry", report["geometry"])
        return report

    def test_clean_and_crop(self):
        good = self.check("clean", 0)
        self.assertEqual(good["pattern"], "within_limit")
        self.grid[1, START:, :, 0] -= 40
        crop = self.check("crop")
        self.assertEqual(crop["pattern"], "uniform_bias")
        self.assertEqual(crop["audit"]["sources"], good["audit"]["sources"])
        self.assertEqual(crop["audit"]["independent"]["predicted_right"], 180)
        np.testing.assert_allclose(crop["audit"]["independent"]["median_dx_dy_px"], [40, 0], atol=1e-8)
        self.assertEqual(crop["cause"], "unresolved")

    def test_one_frame_and_ambiguous_motion(self):
        view = self.grid[1, START:]
        view[1:] = view[:-1].copy()
        late = self.check("delayed")
        self.assertEqual(late["pattern"], "one_frame_candidate")
        self.assertEqual(late["observation_lag_frames"], 1)
        self.assertEqual([row["points"] for row in late["lags"]], [150]*3)
        self.assertLess(late["lags"][2]["p95_px"], 1e-8)
        self.assertGreater(late["lags"][1]["median_px"], 5)
        self.assertEqual(late["cause"], "unresolved")

        # A constant-speed pan gives identical evidence for a shift and a crop.
        self.xyz[:, :, 2] = 2
        self.xyz[:, :, 1] = 0
        self.xyz[:, :, 0] = np.arange(COUNT)[:, None] * .06
        for i in range(3):
            self.grid[i, START:][:, IDS, :2] = pixels(self.xyz, i)
        view[:, IDS, 0] -= 12
        pan = self.check("confounded")
        self.assertEqual(pan["pattern"], "ambiguous")
        self.assertIsNone(pan["observation_lag_frames"])

    def test_occluded_and_invalid(self):
        self.grid[1, 5, IDS[3], 3] = .15
        self.grid[1, 5, IDS[3], 0] += 100
        report = self.check("occluded")
        self.assertEqual(report["pattern"], "low_confidence")
        self.assertEqual(report["audit"]["independent"]["points"], 180)
        self.assertEqual(report["frames"][3]["low_ids"], [IDS[3]])
        self.assertEqual(report["frames"][3]["frame"], 5)
        self.assertEqual(report["confident"]["points"], 179)
        self.assertEqual(report["lags"][0]["points"], 147)
        self.grid[1, START:, :, 3] = .15
        blind = self.check("blind")
        self.assertIsNone(blind["confident"])
        self.assertEqual(blind["lags"], [])
        self.assertEqual(blind["pattern"], "ambiguous")
        self.assertIn("unused camera", self.check("reuse", 1, holdout="cam_2"))
        self.grid[1, 5, IDS[3], 3] = np.nan
        self.assertIn("invalid observation", self.check("missing", 1))

    def controls(self):
        xyz = np.array([[x, y, 2.] for x in (-.6, 0., .6) for y in (-.45, 0., .45)])
        return dict(camera="cam_1", fps=10, rig_sha256=hashlib.sha256(self.rig.read_bytes()).hexdigest(),
                    clock=[[i, i] for i in (0, 3, 6, 9, 13)],
                    geometry=dict(frame=0, xyz_uv=np.column_stack([xyz, pixels(xyz)]).tolist()))

    def test_optical_clock(self):
        controls = self.controls()
        del controls["clock"]
        controls["flow"] = {}
        for i in (0, 1):
            events = [[j+i, 160, 140, 164] for j in (0, 3, 6, 9, 13)]
            controls["flow"][f"cam_{i}"] = events
            video = cv2.VideoWriter(str(self.root / f"cam_{i}.mp4"),
                                    cv2.VideoWriter_fourcc(*"mp4v"), 10, (640, 480))
            try:
                for j in range(16):
                    image = np.zeros((480, 640, 3), np.uint8)
                    x = 168 if j-1 in [event[0] for event in events] else 160
                    cv2.rectangle(image, (x, 140), (x+50, 180), (255, 255, 255), -1)
                    video.write(image)
            finally:
                video.release()
        report = self.check("flow", controls=controls)
        self.assertEqual(report["clock"]["state"], "offset")
        np.testing.assert_allclose(report["clock"]["first_last_offset_frames"], [1, 1], atol=.02)
        controls["flow"]["cam_1"][0][3] = 220
        self.assertIn("Ambiguous crossing", self.check("miss", 1, controls))

    def test_separate_controls(self):
        controls = self.controls()
        good = self.check("controls", 0, controls)
        self.assertEqual(good["clock"]["state"], "within_limit")
        self.assertEqual(good["geometry"]["state"], "within_limit")
        controls["clock"] = [[i, i*.9] for i in (0, 3, 6, 9, 13)]
        drift = self.check("drift", controls=controls)
        self.assertEqual(drift["clock"]["state"], "drift")
        self.assertAlmostEqual(drift["clock"]["drift_ppm"], -100000)
        self.assertEqual(drift["geometry"], good["geometry"])
        self.assertEqual(drift["audit"], good["audit"])
        del controls["geometry"]
        controls["clock"] = [[i, i+.5] for i in (0, 3, 6, 9, 13)]
        offset = self.check("offset", controls=controls)
        self.assertEqual(offset["clock"]["state"], "offset")
        self.assertEqual(offset["geometry"]["state"], "unmeasured")
        controls = self.controls()
        for row in controls["geometry"]["xyz_uv"]:
            row[3] += (row[3]-320)*.15
        bad = self.check("scale", controls=controls)
        self.assertEqual(bad["geometry"]["state"], "geometry_mismatch")
        self.assertEqual(bad["clock"], good["clock"])
        self.assertEqual(bad["audit"], good["audit"])
        controls["geometry"]["frame"] = START
        self.assertIn("outside", self.check("overlap", 1, controls))
        controls = self.controls()
        controls["clock"][2][1] += 1
        self.assertEqual(self.check("jitter", controls=controls)["clock"]["state"], "ambiguous")
        controls["camera"] = "cam_0"
        self.assertIn("control identity", self.check("wrong", 1, controls))


if __name__ == "__main__":
    unittest.main()
