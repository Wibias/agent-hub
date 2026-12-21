"""Contract checks without native capture tools or renderer plugins."""
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

SRC = Path(__file__).resolve().parents[1] / "scripts"
face = runpy.run_path(str(SRC / "face-capture.py"))
hand = runpy.run_path(str(SRC / "hand-capture.py"))


class Director(unittest.TestCase):
    def test_expression_requires_timed_complete_nonstatic_samples(self):
        track = dict(format=face["FORMAT"], model=face["MODEL"], frames=5,
                     channels=face["CHANNELS"], seconds=[0, .1, .2, .3, .4],
                     scores=[[v]*52 for v in [0, .1, .3, .6, .1]], head_matrices=[[0]*16]*5)
        face["validate"](track)
        for bad in (dict(seconds=[0, .1, .1, .3, .4]), dict(head_matrices=[]),
                    dict(scores=[[0]*52]*5), dict(scores=[[float("nan")]*52]*5)):
            with self.assertRaises(ValueError):
                face["validate"]({**track, **bad})

    def test_reject_missing_finger(self):
        row = dict(palm=.9, hand=.9, handedness=.8, points=[[i+1, 1, 0] for i in range(21)])
        data = dict(format="hand-21-v1", width=640, height=480, fps=30, frames=[row,row])
        hand["validate"](data)
        row["points"].pop()
        with self.assertRaisesRegex(ValueError, "21 landmarks"):
            hand["validate"](data)

    def test_camera_is_local_and_shared_assets_invalidate_all(self):
        with patch.dict("sys.modules", {"opentimelineio": object()}):
            plan = runpy.run_path(str(SRC / "shot-timeline.py"))["plan"]
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            asset, source = root / "take", root / "shots.json"
            asset.write_bytes(b"first")
            shots = [dict(id=name, camera=[0,.2], inputs=[], frames=24, start=0)
                     for name in ("wide", "close")]

            def keys():
                source.write_text(json.dumps(dict(fps=24, shared=["take"], shots=shots)))
                return dict((s["id"], key) for s, key in plan(source)[1])

            first = keys()
            shots.reverse()
            self.assertEqual(keys(), first)
            shots[0]["camera"] = [1,2]
            second = keys()
            self.assertEqual(first["wide"], second["wide"])
            self.assertNotEqual(first["close"], second["close"])
            asset.write_bytes(b"second")
            self.assertTrue(all(k != second[n] for n, k in keys().items()))
            shots[0]["inputs"] = ["../take"]
            with self.assertRaises(ValueError):
                keys()
            shots[0]["inputs"] = []
            shots[0]["id"] = "wide"
            with self.assertRaisesRegex(ValueError, "duplicate"):
                keys()


if __name__ == "__main__":
    unittest.main()
