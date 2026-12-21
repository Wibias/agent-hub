"""Offline contracts for the stereo marker review CLI."""
import copy
from importlib.util import find_spec
import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
SCRIPT = SCRIPTS / "motion-quality.py"


def take():
    points = [[[0, 0, 1800]] + [[side * 200 + i * 5, y, z]
              for y, z in [(0, 1500), (100, 1200), (0, 900), (0, 800),
                           (200, 400), (0, 0), (180, 0)] for side in (-1, 1)]
              for i in range(12)]
    return dict(format="stereo-15-v1", ids=[0, 11, 12, 13, 14, 15, 16, 23, 24,
                                          25, 26, 27, 28, 31, 32],
                start=128, fps=24, points=points)


@unittest.skipUnless(find_spec("movement"), "requires isolated motion quality wheels")
class Quality(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.audit = staticmethod(runpy.run_path(str(SCRIPT))["audit"])

    def test_constant_speed_and_units(self):
        src = take()
        original = copy.deepcopy(src)
        result = self.audit(src, units="mm", cuts=[])
        self.assertEqual(src, original)
        self.assertEqual(result["status"], "clear")
        self.assertEqual(result["confidence"], "absent")
        segment = result["segments"][0]
        self.assertAlmostEqual(segment["peak_m_s"], .12)
        self.assertAlmostEqual(segment["peak_m_s2"], 0)
        self.assertEqual(segment["observations"]["joints"]["left_hip"][0], [-.2, 0, .8])
        self.assertEqual(segment["start"], 128)
        self.assertEqual(segment["stop"], 140)

    def test_acceleration_includes_direction_change(self):
        src = take()
        src["points"][4][0][0] += 100
        result = self.audit(src, units="mm", cuts=[])
        self.assertAlmostEqual(result["segments"][0]["peak_m_s2"], .2 * src["fps"]**2)

    def test_gap_provenance_and_confidence(self):
        src = take()
        src["confidence"] = [[.6] * 15 for _ in range(12)]
        src["confidence"][2][5] = .59
        src["points"][2][5][0] = 9000
        src["confidence"][4][5] = None
        for i in (0, 6, 7, 11):
            src["points"][i][5] = None
        report = self.audit(src, units="mm", cuts=[], max_gap=1)
        self.assertEqual(report["status"], "review")
        seg = report["segments"][0]
        wrist = seg["observations"]["joints"]["left_wrist"]
        self.assertEqual([i for i, p in enumerate(wrist) if p is None], [0, 2, 4, 6, 7, 11])
        self.assertEqual([x["frame"] for x in seg["reconstructed"]], [2, 4])
        self.assertAlmostEqual(seg["reconstructed"][0]["xyz_m"][0], -.19)
        self.assertEqual([x["reason"] for x in seg["excluded"]],
                         ["missing", "low_confidence", "unknown_confidence",
                          "missing", "missing", "missing"])
        self.assertAlmostEqual(seg["peak_m_s"], .12)
        self.assertFalse(self.audit(src, units="mm", cuts=[], max_gap=0)["segments"][0]["reconstructed"])

    def test_no_interpolation_or_metrics_across_cut(self):
        src = take()
        src["points"][5][0] = None
        for row in src["points"][6:]:
            for point in row:
                point[0] += 3000
                point[2] *= 2
        a, b = self.audit(src, units="mm", cuts=[6])["segments"]
        self.assertEqual((a["stop"], b["start"]), (134, 134))
        self.assertFalse(a["reconstructed"])
        self.assertFalse(a["findings"] + b["findings"])
        self.assertAlmostEqual(b["peak_m_s"], .12)

    def test_jump_swap_and_bone_limits(self):
        src = take()
        src["points"][1][0][2] += 1000
        row = src["points"][5]
        row[5], row[6] = row[6], row[5]
        src["points"][9][11][2] -= 140
        seg = self.audit(src, units="mm", cuts=[])["segments"][0]
        found = {(f["kind"], f["frame"]) for f in seg["findings"]}
        self.assertTrue({("speed", 1), ("speed", 2), ("possible_swap", 5),
                         ("bone", 9)} <= found)
        self.assertEqual(seg["observations"]["joints"]["left_wrist"][5][0], .225)

    def test_insufficient_bone_support(self):
        src = take()
        for row in src["points"][2:]:
            row[3] = None
        seg = self.audit(src, units="mm", cuts=[])["segments"][0]
        self.assertIn("insufficient", [x["kind"] for x in seg["findings"]])

    def test_interpolation_can_collapse_a_bone(self):
        src = take()
        src["points"][4][5] = None
        for row in src["points"][5:]:
            row[5][1:] = [200, 1500]
        seg = self.audit(src, units="mm", cuts=[])["segments"][0]
        collapsed = [x for x in seg["findings"] if x.get("frame") == 4 and x["kind"] == "bone"]
        self.assertEqual(collapsed[0]["bone"], ["left_elbow", "left_wrist"])
        self.assertAlmostEqual(collapsed[0]["fraction"], 1.)
        self.assertIsNone(seg["observations"]["joints"]["left_wrist"][4])

    def test_input_limits(self):
        for opts in [dict(cuts=[2]), dict(cuts=[6, 6]), dict(cuts=[9, 3]),
                     dict(cuts=[10]), dict(cuts=[True]), dict(max_gap=4),
                     dict(min_confidence=float("nan")), dict(max_speed=0),
                     dict(bone_fraction=1), dict(units="px")]:
            with self.subTest(opts=opts), self.assertRaises(ValueError):
                self.audit(take(), **({"units": "mm", "cuts": []} | opts))
        for bad in [dict(points=take()["points"] * 151), dict(fps=True),
                    dict(confidence=[]), dict(confidence=[[1.1]*15]*12),
                    dict(ids=[0]*15), dict(cuts=[6]), dict(points=[[[0,0,0]]]*6)]:
            with self.assertRaises(ValueError):
                self.audit(take() | bad, units="mm", cuts=[])

    def test_cli_fresh_output_and_review(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp)/"source.json", Path(tmp)/"report.json"
            data = take()
            data["points"][3][11] = None
            raw = json.dumps(data).encode()
            src.write_bytes(raw)

            def invoke(path):
                return subprocess.run([sys.executable, "-IB", SCRIPT, src, path,
                                       "--units", "mm", "--cuts", "none"],
                                      capture_output=True, text=True, timeout=90)
            self.assertEqual(invoke(src).returncode, 2)
            result = invoke(dst)
            self.assertEqual(result.returncode, 1, result.stderr)
            seg = json.loads(dst.read_bytes())["segments"][0]
            self.assertEqual(len(seg["reconstructed"]), 1)
            self.assertIsNone(seg["observations"]["joints"]["left_ankle"][3])
            self.assertEqual(src.read_bytes(), raw)


if __name__ == "__main__":
    unittest.main()
