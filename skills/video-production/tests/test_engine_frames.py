"""Exercise the actual review encoder on local synthetic frames."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "engine-frames.py"


class ReviewTake(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.output = self.root / "review.mp4"

    def run_take(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), str(self.root),
                               str(self.output), "--frames", "3", "--fps", "30",
                               *args], capture_output=True, text=True)

    def test_gap_with_same_count(self):
        for i in (0, 1, 3):
            (self.root / f"take{i:04d}.png").write_bytes(b"fixture")
        result = self.run_take()
        self.assertEqual(result.returncode, 2)
        self.assertIn("take0002.png", result.stderr)
        self.assertFalse(self.output.exists())

    def test_existing_destination(self):
        self.output.write_bytes(b"previous")
        self.assertIn("new .mp4", self.run_take().stderr)
        self.assertEqual(self.output.read_bytes(), b"previous")

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),
                         "Local media tools required")
    def test_nonzero_start(self):
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                        "testsrc=size=64x64:rate=30", "-frames:v", "3",
                        "-start_number", "7", str(self.root / "take%04d.png")], check=True)
        result = self.run_take("--start", "7")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('"nb_read_frames": "3"', result.stdout)


if __name__ == "__main__":
    unittest.main()
