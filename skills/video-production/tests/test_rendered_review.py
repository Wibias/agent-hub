"""Optional LDR FLIP and decoded transition controls."""
import importlib.util
from pathlib import Path
import unittest

missing = [name for name in ("numpy", "cv2", "flip_evaluator")
           if importlib.util.find_spec(name) is None]

path = Path(__file__).resolve().parents[1] / "scripts" / "rendered-review.py"
spec = importlib.util.spec_from_file_location("rendered_review", path)
review = importlib.util.module_from_spec(spec)
if not missing:
    import numpy as np
    spec.loader.exec_module(review)


@unittest.skipIf(bool(missing), "Optional review packages: " + ", ".join(missing))
class RenderedReview(unittest.TestCase):
    def test_local_change(self):
        a = np.full((96,96,3), 140, np.uint8)
        b = a.copy()
        b[32:64,32:64] = 0
        item = dict(id="lips", maxMean=.001, mouth=dict(dark=80, fraction=.08))
        good, bad = [review.examine(a, x, item, 0, [0,0,96,96]) for x in (a,b)]
        self.assertFalse(good["review"] or good["open"])
        self.assertTrue(bad["review"] and bad["open"])

    def test_late_and_missing(self):
        item = dict(id="lips", mouth=dict(tolerance=.05,cues=[dict(time=.4,open=True)]))
        for onset in (10,14,30):
            rows = [dict(frame=f,open=f>=onset) for f in range(25)]
            self.assertEqual(review.transitions(item,rows,25)["review"], onset != 10)

    def test_lost_reference(self):
        a = np.zeros((64,64), np.uint8)
        with self.assertRaises(ValueError):
            review.follow(a, a, [0,0,32,32])


if __name__ == "__main__":
    unittest.main()
