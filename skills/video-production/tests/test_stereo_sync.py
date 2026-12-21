"""Clock direction, overlap and ambiguity without media, downloads or CLI dependencies."""
from pathlib import Path
import runpy
import unittest

import numpy as np

api = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/stereo-prep.py"))
estimate, rate = api["estimate"], api["RATE"]


class Clock(unittest.TestCase):
    def setUp(self):
        self.x = np.random.default_rng(42).standard_normal(40*rate)

    def test_signed_clock(self):
        grid = np.arange(len(self.x))
        y = np.interp((grid + .75*rate)/.9995, grid, self.x, right=0)
        fit = estimate(self.x, y)
        self.assertAlmostEqual(fit["offset_s"], -.75, delta=.0003)
        self.assertAlmostEqual(fit["ppm"], -500, delta=10)

    def test_silence_repetition_and_cut(self):
        loop = np.tile(self.x[:rate], 40)
        silence = np.zeros_like(loop)
        cut = self.x.copy()
        cut[20*rate:] = np.roll(cut[20*rate:], 200)
        for a, b in [(silence, silence), (loop, loop), (self.x, cut)]:
            with self.assertRaises(ValueError):
                estimate(a, b)


if __name__ == "__main__":
    unittest.main()
