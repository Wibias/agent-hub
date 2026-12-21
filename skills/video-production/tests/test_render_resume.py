"""Offline contract checks for signed-off cache inputs and preview handoff."""
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
resume = runpy.run_path(str(SCRIPTS / "render-resume.py"))
preview = runpy.run_path(str(SCRIPTS / "take-preview.py"))


class CacheTests(unittest.TestCase):
    def test_temporary_access_denial_and_preserved_pair(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp)/"stage", Path(tmp)/"published"
            src.mkdir()
            movie = src / "base.mp4"
            movie.write_bytes(b"checked")
            with patch.object(Path, "rename", side_effect=PermissionError), patch("time.sleep"):
                with self.assertRaises(PermissionError):
                    preview["publish"](src, dst)
            self.assertFalse(dst.exists())
            self.assertEqual(movie.read_bytes(), b"checked")
            preview["publish"](src, dst)
            self.assertEqual((dst / movie.name).read_bytes(), b"checked")

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name) / "take"
        self.spec = dict(size=[64, 64], start=1, end=9, layer="Test", device="CPU")
        self.key = resume["bind"](self.folder, self.spec, False)

    def test_existing_destination_or_changed_source(self):
        with self.assertRaises(FileExistsError):
            resume["bind"](self.folder, self.spec, False)
        with self.assertRaises(ValueError):
            resume["bind"](self.folder, dict(self.spec, device="CUDA"), True)
        self.assertEqual(self.key, resume["bind"](self.folder, self.spec, True))

    def test_orphan_corruption_reordering(self):
        frame = self.folder / "000001.exr"
        row = frame.with_suffix(".json")
        frame.write_bytes(b"first")
        valid = resume["valid"]
        self.assertFalse(valid(self.folder, 1, self.key))
        row.write_text("{", encoding="utf8")
        self.assertFalse(valid(self.folder, 1, self.key))
        resume["write_json"](row, dict(frame=1, take=self.key, sha256=resume["digest"](frame)))
        self.assertTrue(valid(self.folder, 1, self.key))
        self.assertFalse(valid(self.folder, 1, "other"))
        frame.write_bytes(b"wrong")
        self.assertFalse(valid(self.folder, 1, self.key))
        frame.rename(self.folder/"000002.exr")
        row.rename(self.folder/"000002.json")
        self.assertFalse(valid(self.folder, 2, self.key))

    def test_only_missing_ranges(self):
        self.assertEqual([(3, 5), (7, 7), (9, 10)], list(resume["ranges"]([3,4,5,7,9,10])))
        self.assertEqual([], list(resume["ranges"]([])))

    def test_missing_frame_does_not_publish(self):
        out = self.folder.parent / "preview"
        result = subprocess.run([sys.executable, "-IB", str(SCRIPTS / "take-preview.py"),
                                 str(self.folder), str(out), "--fps", "24"], capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"Missing or damaged frame 1", result.stderr)
        self.assertFalse(out.exists())

    def test_pair_from_nine_distinct_frames(self):
        import numpy as np
        import OpenEXR
        for n in range(1,10):
            frame = self.folder / f"{n:06}.exr"
            channel = np.full((64,64), n / 10, dtype=np.float32)
            OpenEXR.File({}, {"Test.Combined." + c: channel for c in "RGB"}).write(str(frame))
            resume["write_json"](frame.with_suffix(".json"), dict(
                frame=n, take=self.key, sha256=resume["digest"](frame)))
        command = [sys.executable, "-IB", str(SCRIPTS / "take-preview.py"),
                   "take", "preview", "--fps", "24"]
        subprocess.run(command, cwd=self.folder.parent, check=True)
        out = self.folder.parent / "preview"
        self.assertTrue((out / "filtered.mp4").stat().st_size)
        self.assertTrue((out / "base.mp4").stat().st_size)
        result = subprocess.run(command, cwd=self.folder.parent, capture_output=True)
        self.assertEqual(result.returncode, 2)


if __name__ == "__main__":
    unittest.main()
