import json
import tempfile
import unittest
from pathlib import Path

import pysubs2
from captions import check_record, digest, export, fingerprints


def word(text, a=0, b=500):
    return dict(text=text, start_ms=a, end_ms=b)


class CaptionTests(unittest.TestCase):
    def test_closed_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            wav = root / "source.wav"
            wav.write_bytes(b"synthetic identity only")
            out = root / "proof"
            export([word("Küste")], 1000, out, digest(wav))
            video = out / "proof.mp4"
            video.write_bytes(b"sample")
            (out / "export.json").write_text(json.dumps(fingerprints(wav, out)), encoding="utf8")
            check_record(wav, out)
            video.write_bytes(b"stale")
            with self.assertRaises(ValueError):
                check_record(wav, out)
            video.write_bytes(b"sample")
            (out / "captions.ass").rename(out / "removed.ass")
            with self.assertRaises(FileNotFoundError):
                check_record(wav, out)


    def test_refusal_before_output(self):
        cases = [[], None, [{}], [word("")], [word("a"*33)], [word("{tag}")],
                 [word("a"), word("b", 490, 600)], [word("a", -10)],
                 [word("a", 500)], [word("a", 0, 1010)], [word("a", 1)]]
        for words in cases:
            with self.subTest(words=words), tempfile.TemporaryDirectory() as root:
                out = Path(root)/"new"
                with self.assertRaises(ValueError):
                    export(words, 1000, out)
                self.assertFalse(out.exists())

    def test_long_line_gap_and_highlights(self):
        words = [word("Überraschung"), word("wieder", 600, 900),
                 word("Untertitel", 900, 1100), word("fertig.", 1100, 1400)]
        with tempfile.TemporaryDirectory() as root:
            out = Path(root)/"new"
            export(words, 1500, out)
            for ext in ("srt", "vtt"):
                cues = pysubs2.load(str(out/f"captions.{ext}"))
                self.assertTrue(all(len(c.text) <= 32 for c in cues))
                self.assertEqual(" ".join(c.text for c in cues),
                                 "Überraschung wieder Untertitel fertig.")
            events = pysubs2.load(str(out/"captions.ass"))
            self.assertEqual([(e.start, e.end) for e in events if r"\1c" in e.text],
                             [(0,500),(600,900),(900,1100),(1100,1400)])
            self.assertEqual(json.loads((out/"words.json").read_text(encoding="utf8"))["words"], words)
            with self.assertRaises(FileExistsError):
                export(words, 1500, out)


if __name__ == "__main__":
    unittest.main()
