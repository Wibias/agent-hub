import runpy
import unittest
from pathlib import Path

import numpy as np

convert = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "shot-color.py"))["convert"]


class Color(unittest.TestCase):
    def test_linear_gray_and_roundtrip(self):
        image = np.array([[[0.18]*3, [0.2, 0.4, 0.8], [1.4, 1.2, 1.0]]])
        encoded = convert(image, "linear709", "srgb")
        np.testing.assert_allclose(encoded[0, 0], 0.461356, atol=2e-5)
        self.assertGreater(encoded.max(), 1)
        aces = convert(image, "linear709", "acescg")
        self.assertGreater(np.max(np.abs(image-aces)), 0.01)
        np.testing.assert_allclose(convert(aces, "acescg", "linear709"), image, atol=2e-5)
        for bad in (image[0], image.astype(int), image*np.nan):
            with self.assertRaises(ValueError):
                convert(bad, "linear709", "srgb")


if __name__ == "__main__":
    unittest.main()
