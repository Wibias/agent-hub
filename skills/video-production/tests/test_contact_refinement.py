"""Known world-space contacts, in metres. No footage or models required."""
import copy
from importlib.util import find_spec
import json
import math
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/contact-refinement.py"


def take():
    joints = {"hip": [[0, 0, .8]] * 6, "knee": [[0, .2, .4]] * 6,
              "ankle": [[.02 * (-1)**i, 0, 0] for i in range(6)]}
    return dict(units="m", fps=24, joints=joints, tolerance_m=.002, max_edit_m=.08,
                contacts=[dict(chain=list(joints), start=1, stop=5, target=[0, 0, 0])])


@unittest.skipUnless(find_spec("numpy") and find_spec("scipy"), "requires NumPy and SciPy")
class ContactTest(unittest.TestCase):
    def test_contact_near_edit_limit(self):
        src = take()
        src["contacts"][0].update(stop=2, target=[.061, 0, 0])
        sample = refine(src)["audit"][0]["samples"][0]
        self.assertAlmostEqual(sample["before_m"], .081)
        self.assertLessEqual(sample["edit_m"], .08)
        self.assertLessEqual(sample["after_m"], .002)

    def test_plant_and_release(self):
        src = take()
        original = copy.deepcopy(src)
        result = refine(src)
        self.assertEqual(src, original)
        out = result["joints"]
        for i in (0, 5):
            for name in out:
                self.assertEqual(out[name][i], src["joints"][name][i])
        for i in range(1, 5):
            self.assertLess(math.dist(out["ankle"][i], [0, 0, 0]), .002)
            for a, b in (("hip", "knee"), ("knee", "ankle")):
                self.assertAlmostEqual(math.dist(out[a][i], out[b][i]),
                                       math.dist(src["joints"][a][i], src["joints"][b][i]), places=10)
        self.assertEqual(out["hip"], src["joints"]["hip"])
        audit = result["audit"][0]
        self.assertAlmostEqual(audit["before_m"]["rms"], .02)
        self.assertLess(audit["after_m"]["max"], .002)
        self.assertEqual(result["status"], "within_tolerance")


    def test_moving_grip_gaps_and_other_tracks(self):
        src = take()
        src["joints"] = dict(zip(("arm", "elbow", "hand"), src["joints"].values()))
        src["joints"]["elbow"][2] = None
        goals = [[0, .02, 0], [0, .04, 0], None, [.01, .01, 0]]
        src["contacts"] = [dict(chain=list(src["joints"]), start=1, stop=5, targets=goals)]
        src["joints"]["face"] = [[0, 0, 1]] * 6
        result = refine(src)
        out = result["joints"]
        self.assertEqual(result["status"], "review")
        self.assertEqual(out["face"], src["joints"]["face"])
        for i in [1, 4]:
            self.assertLess(math.dist(out["hand"][i], goals[i-1]), .002)
        for i in [2, 3, 5]:
            for name in out:
                self.assertEqual(out[name][i], src["joints"][name][i])
        report = result["audit"][0]
        self.assertEqual(report["observed"], 2)
        self.assertIsNone(report["max_relative_step_m"])
        self.assertEqual([s["reason"] for s in report["samples"]], ["fit", "gap", "gap", "fit"])

    def test_attached_markers_and_writer_conflicts(self):
        src = take()
        src["joints"]["toe"] = [[.2, 0, 0]] * 6
        src["joints"]["toe"][2] = None
        src["contacts"][0]["followers"] = ["toe"]
        result = refine(src)
        out = result["joints"]
        self.assertIsNone(out["toe"][2])
        for i in [1, 3, 4]:
            self.assertAlmostEqual(math.dist(out["toe"][i], out["ankle"][i]),
                                   math.dist(src["joints"]["toe"][i], src["joints"]["ankle"][i]))
        for followers in (["knee"], ["toe", "toe"], ["absent"]):
            src["contacts"][0]["followers"] = followers
            with self.assertRaises(ValueError):
                refine(src)

    def test_cli_writes_review_once(self):
        with tempfile.TemporaryDirectory() as folder:
            src, dst = Path(folder)/"take.json", Path(folder)/"fit.json"
            cmd = [sys.executable, "-B", str(SCRIPT), str(src), str(dst)]
            shot = take()
            shot["joints"]["ankle"][2] = None
            src.write_text(json.dumps(shot))
            self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 1)
            saved = dst.read_bytes()
            self.assertEqual(json.loads(saved)["status"], "review")
            src.write_text(json.dumps(take()))
            self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 2)
            self.assertEqual(dst.read_bytes(), saved)

    def test_unreachable_and_outlier_never_pass(self):
        src = take()
        src["max_edit_m"] = .2
        for target, reason in (([0, 0, -.12], "unreachable"), ([0, 1, 0], "edit_limit")):
            src["contacts"][0]["target"] = target
            result = refine(src)
            self.assertEqual(result["joints"], src["joints"])
            self.assertEqual(result["status"], "review")
            self.assertEqual(result["audit"][0]["samples"][0]["reason"], reason)
        src["joints"]["ankle"] = [None] * 6
        result = refine(src)
        self.assertIsNone(result["audit"][0]["after_m"])
        self.assertEqual(result["status"], "review")

    def test_invalid_contracts(self):
        for patch in (dict(fps=True), dict(units="mm"), dict(max_edit_m=-1),
                      dict(tolerance_m=float("inf")), dict(contacts=[])):
            with self.assertRaises(ValueError):
                refine(take() | patch)
        for patch in (dict(stop=7), dict(start=-1), dict(start=5), dict(start=1.5),
                      dict(target=[0, False, 1]), dict(targets=[[0, 0, 0]]*4),
                      dict(chain=["hip", "ankle", "hip"]), dict(chain=["hip", "elbow", "hand"])):
            src = take()
            src["contacts"][0].update(patch)
            with self.assertRaises(ValueError):
                refine(src)
        src = take()
        src["contacts"] *= 2
        with self.assertRaises(ValueError):
            refine(src)
        for value in ([None], [[0, 0, float("nan")]]*6, src["joints"]["hip"]):
            src = take()
            src["joints"]["knee"] = value
            with self.assertRaises(ValueError):
                refine(src)


def refine(src):
    return runpy.run_path(str(SCRIPT))["refine"](src)


if __name__ == "__main__":
    unittest.main()
