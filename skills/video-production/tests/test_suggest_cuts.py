from pathlib import Path
import runpy
import unittest

suggest = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/suggest-cuts.py"))["suggest"]


class Beats(unittest.TestCase):
    def test_move(self):
        plan = dict(fps=24, shots=[dict(start=12, frames=23), dict(start=35, frames=25)])
        report = dict(schema="agenthub.audio-analysis.v1", duration_seconds=3, beats_seconds=[1.5])
        self.assertEqual(suggest(plan, report, 1, -.5)["shots"],
                         [dict(start=12, frames=24), dict(start=36, frames=24)])
        self.assertEqual(suggest(plan, report, 0)["shots"], plan["shots"])
        plan["shots"][1]["start"] = 36
        with self.assertRaises(ValueError):
            suggest(plan, report, 1)


if __name__ == "__main__":
    unittest.main()
