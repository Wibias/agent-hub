"""Public CLI checks, using original generated WAV fixtures and no network."""
import importlib.util
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
import wave

CLI = Path(__file__).resolve().parents[1] / "scripts" / "audio_analysis.py"
RATE = 22050


def run(*arguments):
    return subprocess.run(
        [sys.executable, "-B", str(CLI), *map(str, arguments)],
        capture_output=True,
        text=True,
        check=False,
        timeout=120,
    )


def wav(path, samples, channels=1, rate=RATE):
    with wave.open(str(path), "wb") as stream:
        stream.setparams((channels, 2, rate, 0, "NONE", "not compressed"))
        stream.writeframes(struct.pack(f"<{len(samples)}h", *samples))


class CliTests(unittest.TestCase):
    def test_usage_without_optional_packages(self):
        help_result = subprocess.run(
            [sys.executable, "-S", str(CLI), "--help"],
            capture_output=True, text=True, check=False,
        )
        self.assertEqual(help_result.returncode, 0, help_result.stderr)
        self.assertIn("seconds", help_result.stdout)
        missing = run("https://example.invalid/sound.wav")
        self.assertEqual(missing.returncode, 2)
        self.assertIn("local audio file", missing.stderr)
        self.assertFalse(missing.stdout)


@unittest.skipUnless(importlib.util.find_spec("librosa"), "optional audio wheels not installed")
class AnalysisTests(unittest.TestCase):
    def test_click_track_beats_and_onsets(self):
        with tempfile.TemporaryDirectory() as work:
            clip = Path(work) / "steady.wav"
            samples = [0] * (RATE * 8)
            starts = [0.25 + 0.5 * n for n in range(16)]
            for seconds in starts:
                for i in range(220):
                    samples[round(seconds * RATE) + i] = round(
                        28000 * (1 - i / 220) * math.cos(2 * math.pi * 1700 * i / RATE)
                    )
            wav(clip, samples)
            proc = run(clip, "--window-seconds", 2)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            data = json.loads(proc.stdout)
            self.assertEqual(data["schema"], "agenthub.audio-analysis.v1")
            self.assertEqual(data["librosa_version"], "1.0.1")
            self.assertLess(abs(data["tempo_bpm"] - 120), 4)
            self.assertGreaterEqual(len(data["beats_seconds"]), 12)
            self.assertGreaterEqual(len(data["onsets_seconds"]), 14)
            for seconds in data["beats_seconds"] + data["onsets_seconds"]:
                self.assertLess(min(abs(seconds - start) for start in starts), 0.08)
            self.assertEqual(len(data["windows"]), 4)
            self.assertEqual(data["windows"][-1]["end_seconds"], 8)
            self.assertTrue(all(w["centroid_hz"] > 900 for w in data["windows"]))

    def test_stereo_silence_has_no_timing_events(self):
        with tempfile.TemporaryDirectory() as work:
            clip = Path(work) / "silence.wav"
            wav(clip, [0] * 96000, channels=2, rate=48000)
            proc = run(clip)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            data = json.loads(proc.stdout)
            self.assertEqual(data["duration_seconds"], 1)
            self.assertEqual(data["input_sample_rate_hz"], 48000)
            self.assertEqual(data["input_channels"], 2)
            self.assertIsNone(data["tempo_bpm"])
            self.assertEqual(data["beats_seconds"], [])
            self.assertEqual(data["onsets_seconds"], [])
            self.assertEqual(data["windows"][0]["rms"], 0)

    def test_invalid_audio_has_no_partial_report(self):
        with tempfile.TemporaryDirectory() as work:
            clip = Path(work) / "not-a-wav.wav"
            clip.write_text("not audio", encoding="utf-8")
            proc = run(clip)
            self.assertEqual(proc.returncode, 1)
            self.assertFalse(proc.stdout)
            self.assertIn("audio analysis:", proc.stderr)


if __name__ == "__main__":
    unittest.main()
