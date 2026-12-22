import importlib.util
from pathlib import Path
import runpy
import unittest


@unittest.skipUnless(importlib.util.find_spec("ortools") and importlib.util.find_spec("shapely"),
                     "Optional planning packages")
class Interior(unittest.TestCase):
    def test_reserved_and_overlapping(self):
        tool = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/plan-interior.py"))
        item = {"size": [100, 100], "near": [120, 0]}
        spec = {"room": [300, 100], "clear": [[100, 0, 100, 100], [100, 0, 50, 50]],
                "items": {"a": item, "b": item}}
        self.assertEqual(sorted(tool["plan"](spec).values()), [[0, 0], [200, 0]])
        for pos in ([0, 0], [100, 0], [201, 0]):
            with self.assertRaises(ValueError):
                tool["check"](spec, {"a": [0, 0], "b": pos})
        spec["items"]["c"] = item
        with self.assertRaisesRegex(ValueError, "INFEASIBLE"):
            tool["plan"](spec)


if __name__ == "__main__":
    unittest.main()
