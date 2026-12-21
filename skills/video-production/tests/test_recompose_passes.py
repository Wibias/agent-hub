"""Check saved EXR contracts and selective grading without launching Blender."""
import importlib.util
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import OpenEXR

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "recompose-passes.py"
SPEC = importlib.util.spec_from_file_location("recompose", SCRIPT)
comp = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(comp)


class PassTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.file = Path(temp.name) / "sample.exr"

    def fixture(self, missing=None):
        # Original 2x2 fixture. The second sample contains the target in rank 3.
        header = {
            "cryptomatte/1234567/name": "Shot.CryptoObject",
            "cryptomatte/1234567/conversion": "uint32_to_float32",
            "cryptomatte/1234567/manifest": '{"Hat":"3f800000"}',
            "colorInteropID": "lin_rec709_scene",
        }
        channels = {"Shot.Depth.Z": np.array([[2, 4], [6, 8]], np.float32)}
        for name in ("Combined", "Combined_Key", "Combined_Sign"):
            for c in "RGB":
                channels[f"Shot.{name}.{c}"] = np.ones((2, 2), np.float32)
        channels["Shot.Combined.G"][0, 0] = 0
        channels["Shot.Combined.B"][0, 0] = 0
        channels["Shot.Combined.A"] = np.ones((2, 2), np.float32)
        for i in range(3):
            for c in "rgba":
                channels[f"Shot.CryptoObject{i:02}.{c}"] = np.zeros((2, 2), np.float32)
        channels["Shot.CryptoObject00.r"][0, 0] = 1
        channels["Shot.CryptoObject00.g"][0, 0] = 1
        channels["Shot.CryptoObject01.b"][0, 1] = 1
        channels["Shot.CryptoObject01.a"][0, 1] = 0.25
        if missing:
            del channels["Shot." + missing]
        OpenEXR.File(header, channels).write(str(self.file))

    def test_bad_second_frame_allows_retry(self):
        folder = self.file.parent
        target = folder / "result"
        for number in (1, 2):
            self.file = folder / f"{number:06}.exr"
            self.fixture("Depth.Z" if number == 2 else None)
            mask = np.array([[65535, 16384], [0, 0]], np.uint16)
            self.assertTrue(comp.oiio.ImageBuf(mask[:, :, None]).write(str(self.file.with_suffix(".png"))))
        cmd = [sys.executable, "-IB", SCRIPT, folder, folder, target, "1", "2",
               "--layer", "Shot", "--object", "Hat", "--groups", "Key", "Sign", "--depth", "2", "8"]
        bad = subprocess.run(cmd, capture_output=True, text=True)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn("Missing channel Shot.Depth.Z", bad.stderr)
        self.assertFalse(target.exists())
        self.fixture()
        subprocess.run(cmd, check=True)
        self.assertEqual(len(list(target.glob("*.png"))), 6)
        log = (target / "audit.jsonl").read_bytes()
        self.assertEqual(len(log.splitlines()), 2)
        self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
        self.assertEqual((target / "audit.jsonl").read_bytes(), log)

    def test_fractional_coverage_and_depth(self):
        self.fixture()
        _, z, _, mask = comp.load_passes(self.file, "Shot", ["Key", "Sign"], "Hat")
        np.testing.assert_array_equal(mask, [[1, .25], [0, 0]])
        np.testing.assert_array_equal(z, [[2, 4], [6, 8]])

    def test_missing_channels(self):
        for name in ("Depth.Z", "Combined_Key.B", "CryptoObject02.a", "Combined.G"):
            with self.subTest(name=name):
                self.fixture(name)
                with self.assertRaisesRegex(ValueError, "Missing channel"):
                    comp.load_passes(self.file, "Shot", ["Key", "Sign"], "Hat")

    def test_local_grade_and_leak_detection(self):
        original = np.array([[[1., 0, 0], [1., 0, 0]]], np.float32)
        mask = np.array([[.25, 0]], np.float32)
        graded = comp.selective(original, mask)
        np.testing.assert_array_equal(graded, [[[.75, 0, .25], [1, 0, 0]]])
        self.assertEqual(comp.audit_selective(original, graded, mask), (0, 1))
        graded[0, 1, 1] = .00001
        with self.assertRaisesRegex(ValueError, "leaked"):
            comp.audit_selective(original, graded, mask)

    def test_grade_protects_orange_and_gold_inside_matte(self):
        original = np.array([[[.82, .38, .16], [1., .49, .032], [.95, .095, .113]]], np.float32)
        result = comp.selective(original, np.ones((1, 3), np.float32))
        np.testing.assert_array_equal(result[0, :2], original[0, :2])
        np.testing.assert_allclose(result[0, 2], [.113, .095, .95], atol=1e-6)

    def test_reject_wrong_matte_dimensions_and_content(self):
        mask = self.file.with_suffix(".png")
        self.assertTrue(comp.oiio.ImageBuf(np.zeros((3, 5, 1), np.uint16)).write(str(mask)))
        with self.assertRaisesRegex(ValueError, "Wrong matte size"):
            comp.compare_matte(mask, np.ones((6, 10), np.float32))
        with self.assertRaisesRegex(ValueError, "differs"):
            comp.compare_matte(mask, np.ones((3, 5), np.float32))

    def test_relight_retains_residual_and_adds_far_haze(self):
        source = np.full((1, 2, 3), .6, np.float32)
        actual = comp.relight(source, np.array([[1, 10]], np.float32),
                               source / 3, source / 6, 2, 6)
        np.testing.assert_allclose(actual[0, 0], [.471, .399, .374], atol=1e-6)
        np.testing.assert_allclose(actual[0, 1], [.34588, .31612, .38232], atol=1e-6)


if __name__ == "__main__":
    unittest.main()
