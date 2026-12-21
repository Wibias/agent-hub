import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

CHECK = Path(__file__).resolve().parents[1] / "scripts" / "temporal-quality.py"


class Temporal(unittest.TestCase):
    def test_decoded_frames_and_known_cuts(self):
        with tempfile.TemporaryDirectory() as folder:
            movie = Path(folder) / "shot with spaces.mp4"
            subprocess.run([
                "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                "color=black:s=64x64:r=10:d=1.3,drawbox=color=white:t=fill:enable='between(n,3,7)'",
                "-c:v", "libx264", str(movie)
            ], check=True)
            result = subprocess.run([sys.executable, "-IB", str(CHECK), str(movie),
                                     "--cut", "3", "--hold", "0.5"], capture_output=True, text=True)
            self.assertEqual(result.returncode, 1, result.stderr)
            report = json.loads(result.stdout)
            self.assertEqual(report["frames"], 13)
            flags = {(e["kind"], e["first"]) for e in report["review"]}
            self.assertIn(("jump", 8), flags)
            self.assertNotIn(("jump", 3), flags)
            self.assertIn(("hold", 3), flags)
            self.assertIn(("hold", 8), flags)
            self.assertIn(("dark", 0), flags)
            self.assertIn(("dark", 8), flags)
            for args in (["--cut", "13"], ["--jump", "nan"]):
                result = subprocess.run([sys.executable, "-IB", str(CHECK), str(movie), *args],
                                        capture_output=True)
                self.assertEqual(result.returncode, 2)


if __name__ == "__main__":
    unittest.main()
