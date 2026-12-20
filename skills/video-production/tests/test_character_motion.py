"""Verify failure handling without a Blender installation."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "character-motion.py"
spec = importlib.util.spec_from_file_location("motion", SCRIPT)
motion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(motion)


class MotionTests(unittest.TestCase):
    def test_retarget_requires_both_sides_and_intact_skin(self):
        limits = dict(drift=.004, floor=.001, clearance=.04, min=.5, max=1.5)
        rows = [dict(i=i, side=i, drift=.002, floor=0, swing=.05,
                     min=.7, p99=1.1, max=1.2) for i in range(2)]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "samples.json"
            path.write_text(json.dumps(rows))
            motion.audit_retarget(path, 2, 30, limits)
            for change, error in [({"side": False}, "Invalid"), ({"side": 0}, "bilateral"),
                                  ({"max": 2}, "deformation"), ({"drift": .02}, "drift"),
                                  ({"floor": -.01}, "ground"), ({"i": 0}, "Invalid")]:
                path.write_text(json.dumps([rows[0], {**rows[1], **change}]))
                with self.assertRaisesRegex(ValueError, error):
                    motion.audit_retarget(path, 2, 30, limits)

    def test_check_saved_take_probes_full_scene_without_rigging(self):
        with tempfile.TemporaryDirectory() as tmp:
            take = Path(tmp).resolve() / "Final take.blend"
            take.touch()
            out = take.parent / "review"
            argv = [str(SCRIPT), str(take), "--blender", str(SCRIPT), "--out", str(out), "--check-take"]

            def probe(cmd, **kwargs):
                self.assertEqual(Path(cmd[cmd.index("--python") + 1]).name, "locomotion_probes.py")
                self.assertIn("--disable-autoexec", cmd)
                self.assertEqual(cmd[cmd.index("--") + 1:], [take, "--json", out / "motion.json"])
                rows = {str(i): ["PASS", "measured"] for i in range(10)}
                rows["9"][0] = "REVISE"
                (out / "motion.json").write_text(json.dumps(rows))
                return motion.subprocess.CompletedProcess(cmd, 0)

            with (
                patch.object(motion.sys, "argv", argv),
                patch.object(motion, "verify_tools") as verify,
                patch.object(motion.subprocess, "run", side_effect=probe) as blender,
            ):
                with self.assertRaisesRegex(ValueError, "motion.json"):
                    motion.main()
                verify.assert_called_once()
                blender.assert_called_once()

    def test_check_saved_take_rejects_partial_range(self):
        with tempfile.TemporaryDirectory() as tmp:
            take = Path(tmp) / "shot.blend"
            take.touch()
            out = take.parent / "review"
            argv = [str(SCRIPT), str(take), "--blender", str(SCRIPT), "--out", str(out),
                    "--check-take", "--frames", "96"]
            with patch.object(motion.sys, "argv", argv), patch.object(motion.sys, "stderr"):
                with self.assertRaises(SystemExit) as exc:
                    motion.main()
            self.assertEqual(exc.exception.code, 2)
            self.assertFalse(out.exists())

    def test_require_complete_pass_even_on_zero_process_exit(self):
        with tempfile.TemporaryDirectory() as tmp:
            report = Path(tmp) / "probe.json"
            for bad in [{}, {"a": ["PASS"]}, {"a": ["PASS"], "b": ["REVISE"]},
                        {"a": "PASS", "b": []}, {"a": ["PASS"], "b": ["NOT_OBSERVED"]}]:
                with self.assertRaises(ValueError):
                    report.write_text(json.dumps(bad))
                    motion.passed(report, 2)
            report.write_text('{"a":["PASS","1 mm"],"b":["PASS","0 mm"]}')
            motion.passed(report, 2)

    def test_trust_only_pinned_scripts(self):
        with tempfile.TemporaryDirectory() as tmp:
            tools = Path(tmp)
            (tools / "humanoid_control_rig.py").write_text("print('changed')")
            with self.assertRaisesRegex(ValueError, "humanoid_control_rig"):
                motion.verify_tools(tools)

    def test_gait_options(self):
        self.assertEqual(motion.settings('{"step":0.65}'), {"step": 0.65})
        for config in ('[]', '{"step":true}', '{"lift":NaN}', '{"lift":"low"}'):
            with self.assertRaises(ValueError):
                motion.settings(config)


if __name__ == "__main__":
    unittest.main()
