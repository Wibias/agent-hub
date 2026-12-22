import importlib.util
from pathlib import Path
import runpy
import unittest


@unittest.skipUnless(importlib.util.find_spec("ortools"), "Optional OR-Tools")
class Coverage(unittest.TestCase):
    def test_continuity(self):
        coverage = runpy.run_path(str(Path(__file__).resolve().parents[1] /
                                      "scripts/plan-coverage.py"))["coverage"]
        wide = dict(xz=[0, 3], screen_dx=10, visible=True, clear=True, size="wide", score=3)
        close = dict(wide, size="close", score=2)
        first = dict(before="staff", after="guest", views=[wide])
        second = dict(before="guest", after="guest", views=[wide, close])
        axis = [[-1, 0], [1, 0]]
        self.assertEqual(coverage([first, second], axis, "staff"), [wide, close])
        for change in (dict(visible=False), dict(clear=False), dict(xz=[0, -1]),
                       dict(screen_dx=-1), dict(size="wide")):
            with self.assertRaises(ValueError):
                coverage([first, dict(second, views=[dict(close, **change)])], axis, "staff")
        with self.assertRaisesRegex(ValueError, "owner"):
            coverage([first, first], axis, "staff")


if __name__ == "__main__":
    unittest.main()
