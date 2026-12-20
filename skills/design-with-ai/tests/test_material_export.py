"""Local regression checks for the optional Windows material pipeline."""
from pathlib import Path
import runpy
import tempfile
import unittest

from PIL import Image

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
check_log = runpy.run_path(str(SCRIPTS / "material-export.py"))["check_log"]
validate = runpy.run_path(str(SCRIPTS / "material-validation.py"))["validate"]
OK = "MM_DEVICE_READY 150\nDone\n"


class ExportChecks(unittest.TestCase):
    def test_shutdown(self):
        self.assertEqual(check_log(0, OK + "ERROR: 1 resources still in use at exit (details)"), 150)

    def test_failed_process(self):
        for code in (17, 0xC0000005):
            with self.assertRaises(RuntimeError):
                check_log(code, OK)

    def test_incomplete(self):
        for log in ("Done", "MM_DEVICE_READY 150", OK + OK):
            with self.assertRaises(ValueError):
                check_log(0, log)

    def test_false_success(self):
        for line in ("SCRIPT ERROR: null", "ERROR: shader compilation failed",
                     "Using target Godot 3/CanvasItem (and not GLTF/Plane)"):
            with self.assertRaises(RuntimeError):
                check_log(0, line + "\n" + OK)


class MapChecks(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.orm = self.root / "material_orm.png"
        for name, rgb in (("normal", (128, 128, 255)), ("albedo", (90, 85, 30)), ("orm", (255, 75, 0))):
            Image.new("RGB", (4, 4), rgb).save(self.root / f"material_{name}.png")

    def test_channel_order(self):
        channels = validate(self.root, 4)["channels"]
        for key, value in zip(("ao", "roughness", "metallic"), (255, 75, 0)):
            self.assertEqual(channels[key]["range"], (value, value))
        with self.assertRaises(ValueError):
            validate(self.root, 4, ["roughness"])

    def test_wrong_size(self):
        with self.assertRaises(ValueError):
            validate(self.root, 4096)

    def test_duplicate(self):
        self.orm.write_bytes((self.root / "material_albedo.png").read_bytes())
        with self.assertRaises(ValueError):
            validate(self.root, 4)

    def test_corruption(self):
        data = bytearray(self.orm.read_bytes())
        data[data.index(b"IDAT") + 4] ^= 1
        self.orm.write_bytes(data)
        with self.assertRaises((OSError, SyntaxError)):
            validate(self.root, 4)

    def test_missing(self):
        self.orm.unlink()
        with self.assertRaises(ValueError):
            validate(self.root, 4)

    def test_invalid_normal(self):
        Image.new("RGB", (4, 4), (0, 0, 0)).save(self.root / "material_normal.png")
        with self.assertRaises(ValueError):
            validate(self.root, 4)


if __name__ == "__main__":
    unittest.main()
