from pathlib import Path
import hashlib
import json
import runpy
import unittest

suggest = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/suggest-cuts.py"))["suggest"]


class Beats(unittest.TestCase):
    def test_move(self):
        report = dict(schema="agenthub.audio-analysis.v1", duration_seconds=3, beats_seconds=[1.5])
        raw = json.dumps(report).encode()
        plan = dict(fps=24, take_id="take-a", analysis_sha256=hashlib.sha256(raw).hexdigest(),
                    shots=[dict(start=12, frames=23, take_id="take-a"),
                           dict(start=35, frames=25, take_id="take-a")])
        self.assertEqual(suggest(plan, raw, 1, -.5)["shots"],
                         [dict(start=12, frames=24, take_id="take-a"), dict(start=36, frames=24, take_id="take-a")])
        self.assertEqual(suggest(plan, raw, 0)["shots"], plan["shots"])
        other = json.dumps(dict(report, beats_seconds=[1.25])).encode()
        with self.assertRaisesRegex(ValueError, "analysis"):
            suggest(plan, other, 1)
        for key in ("take_id", "analysis_sha256"):
            with self.assertRaises(ValueError):
                suggest({k: v for k, v in plan.items() if k != key}, raw, 1)
        for wrong in ("take-b", None):
            with self.assertRaisesRegex(ValueError, "take"):
                suggest(dict(plan, shots=[plan["shots"][0], dict(plan["shots"][1], take_id=wrong)]), raw, 1)
        plan["shots"][1]["start"] = 36
        with self.assertRaises(ValueError):
            suggest(plan, raw, 1)


if __name__ == "__main__":
    unittest.main()
