"""Exercise the CLI on a moving support with three simultaneous contacts."""
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

TOOL = Path(__file__).resolve().parents[1] / "scripts/fit_contacts.py"


def take():
    offsets = {"left": [-.1, -1, 0], "right": [.1, -1, 0], "hand": [.6, .3, 0]}
    bones = {"hips": dict(parent=None, offset=[0, 0, 0], limits=[0, 0, .2])}
    for name, offset in offsets.items():
        bones[name] = dict(parent="hips", offset=offset, limits=[0, 0, 0])
    frames = []
    for i in range(6):
        x = i / 30
        local = {name: [0, 0, 0, 1] for name in bones}
        a = .02 + i*.005
        local["hips"] = [0, 0, math.sin(a), math.cos(a)]
        targets = {name: dict(position=[x+u, 1+v, w], rotation=[0, 0, 0, 1])
                   for name, (u, v, w) in offsets.items()}
        frames.append(dict(root=[x, 1, 0], local=local, targets=targets))
    return dict(bones=bones, frames=frames, fps=30, thresholds=[.002, .01, 2.5])


class Contacts(unittest.TestCase):
    def run_fit(self, source, expected):
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp)/"source.json", Path(tmp)/"fit.json"
            src.write_text(json.dumps(source))
            result = subprocess.run([sys.executable, "-IB", TOOL, src, dst],
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, expected, result.stderr)
            self.assertEqual(dst.exists(), not expected)
            if not expected:
                return json.loads(dst.read_text())

    def test_platform(self):
        source = take()
        output = self.run_fit(source, 0)
        self.assertEqual(len(output["frames"]), 6)
        for before, after in zip(source["frames"], output["frames"]):
            self.assertEqual(before["root"], after["root"])
            self.assertLess(abs(after["local"]["hips"][2]), .001)
            for name in before["targets"]:
                self.assertAlmostEqual(abs(after["local"][name][3]), 1.)

    def test_reject(self):
        for fault in ("unreachable", "rate", "partial", "limit", "missing"):
            with self.subTest(fault=fault):
                src = take()
                last = src["frames"][-1]
                if fault == "unreachable":
                    last["targets"]["hand"]["position"][0] += 1
                elif fault == "rate":
                    src["thresholds"][2] = .01
                elif fault == "partial":
                    del last["local"]["right"]
                elif fault == "limit":
                    src["bones"]["hips"]["limits"][2] = .01
                else:
                    last["targets"] = {}
                self.run_fit(src, 1)

    def test_existing_take_is_untouched(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp)/"source.json", Path(tmp)/"fit.json"
            src.write_text(json.dumps(take()))
            dst.write_text("original")
            result = subprocess.run([sys.executable, "-IB", TOOL, src, dst],
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(dst.read_text(), "original")
            self.assertEqual(set(Path(tmp).iterdir()), {src, dst})


if __name__ == "__main__":
    unittest.main()
