"""Verify failure handling without a Blender installation."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "character-motion.py"
spec = importlib.util.spec_from_file_location("motion", SCRIPT)
motion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(motion)


class MotionTests(unittest.TestCase):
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
