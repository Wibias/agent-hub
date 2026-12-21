"""CLI regression tests. Set KINEMIQ_DIR to the local CC0 pack root for real-rig tests."""
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "character-motion-audit.py"


class CLI(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)

    def cli(self, code, *args):
        p = subprocess.run([sys.executable, "-I", "-B", SCRIPT, *args],
                           cwd=self.work, capture_output=True, text=True, timeout=120)
        self.assertEqual(p.returncode, code, p.stderr + p.stdout[:300])
        return json.loads(p.stdout, parse_constant=self.fail)


class Invalid(CLI):
    def test_external_buffer_rejected(self):
        data = json.dumps({"buffers": [{"uri": "elsewhere.bin"}]}).encode()
        data += b" " * (-len(data) % 4)
        f = self.work / "external.glb"
        f.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(data), len(data), 0x4E4F534A)
                      + data + struct.pack("<II", 0, 0x004E4942))
        self.assertIn("embedded", self.cli(2, f)["error"])


class Pack:
    def setUp(self):
        if not os.environ.get("KINEMIQ_DIR"):
            self.skipTest("local KinemIQ pack required")
        super().setUp()
        self.root = Path(os.environ["KINEMIQ_DIR"]).resolve()
        self.rig = self.root / "KinemIQ_Mannequin.glb"
        self.out = self.work / "candidate.glb"


class Audit(Pack, CLI):
    def test_real_idle_and_loop(self):
        f = self.root / "GLB/Idle_relaxed.glb"
        idle = self.cli(0, f)
        self.assertEqual((idle["frames"], idle["joints"]), (76, 66))
        self.assertAlmostEqual(idle["checks"]["foot_slide_total"]["value"], .001196, places=5)
        self.assertIn("loop_seam", self.cli(1, f, "--loop")["failures"])

    def test_missing_contact_is_incomplete(self):
        report = self.cli(2, self.root / "GLB/Hit_knockback.glb")
        self.assertEqual(report["missing"], ["contact_l", "contact_r"])
        self.assertEqual(report["checks"]["foot_slide_moving"]["status"], "skipped")

    def test_off_grid_key(self):
        buf = bytearray(self.rig.read_bytes())
        n, = struct.unpack_from("<I", buf, 12)
        doc = json.loads(buf[20:20+n])
        time = doc["accessors"][doc["animations"][0]["samplers"][0]["input"]]
        view = doc["bufferViews"][time["bufferView"]]
        struct.pack_into("<f", buf, 28+n+view["byteOffset"]+time.get("byteOffset", 0)+4, 1/24)
        altered = self.work / "timing.glb"
        altered.write_bytes(buf)
        self.assertIn("30 Hz", self.cli(2, altered)["error"])

    def test_walk(self):
        f = self.root / "GLB/Walk_forwards.glb"
        walk = self.cli(1, f)
        self.assertEqual(walk["frames"], 40)
        self.assertIn("foot_slide_moving", walk["failures"])


class Polish(Pack, CLI):
    def test_refuse_overwrite_and_unnecessary_edit(self):
        self.out.write_bytes(b"keep")
        self.cli(2, self.rig, "--polish-to", self.out)
        self.assertEqual(self.out.read_bytes(), b"keep")
        fresh = self.work / "fresh.glb"
        self.cli(2, self.rig, "--polish-to", fresh)
        self.assertFalse(fresh.exists())

    def trial(self, biased):
        import motion_polish as mp
        import numpy as np

        m = mp.load(self.rig)
        t = np.arange(76)
        if biased:
            m.move_joint_world(m.carrier(), np.column_stack(
                [.024 * np.sin(2 * np.pi * t / 75)**2, t * 0, t * 0]))
        else:
            self.rotate(m, "thigh_l", 1.2 * np.sin(4 * np.pi * t / 75))
        self.rotate(m, "hand_l", np.where((t >= 10) & (t < 65), (-1.)**t * 4, 0))
        self.rotate(m, "hand_r", np.where(t == 36, 135., 0.))
        raw = self.work / "raw.glb"
        mp.write_glb(m, raw, template=self.rig)
        return raw

    @staticmethod
    def rotate(m, bone, degrees):
        import numpy as np
        from motion_polish import quat
        j = m.skeleton.names.index(bone)
        r = np.deg2rad(degrees) / 2
        q = np.column_stack([np.cos(r), np.sin(r), r * 0, r * 0])
        m.rotations[:, j] = quat.mul(m.rotations[:, j], q)

    def test_drifting_anchor(self):
        report = self.cli(2, self.trial(True), "--polish-to", self.out)
        self.assertIn("endpoint", report["error"])
        self.assertFalse(self.out.exists())

    def test_reimport_on_mannequin(self):
        import motion_audit as ma
        import numpy as np

        raw = self.trial(False)
        initial = raw.read_bytes()
        result = self.cli(0, raw, "--polish-to", self.out)
        self.assertEqual(initial, raw.read_bytes())
        self.assertEqual(set(result["before"]["failures"]), {"foot_slide_standing", "twist_flip"})
        self.assertEqual(result["after"], self.cli(0, self.out))
        self.assertLess(result["after"]["checks"]["foot_slide_total"]["value"], .001)
        ref = ma.load_gltf(self.rig)
        idle = ma.load_gltf(self.root / "GLB/Idle_relaxed.glb")
        order = [idle.joint_names.index(name) for name in ref.joint_names]
        np.testing.assert_allclose(ref.positions, idle.positions[:, order], atol=1e-6)
        np.testing.assert_allclose(ref.rotations, idle.rotations[:, order], atol=1e-6)
        self.assertLess(result["sole_l"]["mean_travel_mm"][1], 5)
        self.assertLess(result["endpoint_max_mm"], .2)
        before, after = map(ma.load_gltf, (raw, self.out))
        self.assertEqual(after.joint_names, ref.joint_names)
        self.assertEqual(after.positions.shape, (76, 66, 3))
        for clip, noisy in [(before, True), (after, False)]:
            dots = (clip.rotations * ref.rotations).sum(axis=(-1, -2))
            deg = np.degrees(np.arccos(np.clip((dots - 1) / 2, -1, 1)))
            jitter = np.mean(deg[:, ref.index("hand_l")]**2)**.5
            spike = deg[:, ref.index("hand_r")].max()
            if noisy:
                self.assertGreater(jitter, 3)
                self.assertGreater(spike, 130)
            else:
                self.assertLess(jitter, .3)
                self.assertLess(spike, .1)


if __name__ == "__main__":
    unittest.main()
