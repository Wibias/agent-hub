"""Local media and backend policy checks. No browser, GPU or download required."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "blockreel.py"
spec = importlib.util.spec_from_file_location("video_blockreel", SCRIPT)
br = importlib.util.module_from_spec(spec)
spec.loader.exec_module(br)


class BlockReelTest(unittest.TestCase):
    def test_assets_stay_within_the_shot_and_renderer(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            project = root / "shot"
            project.mkdir()
            (project / "one two.json").touch()
            self.assertEqual(br.asset("/project/one%20two.json", project, root), project / "one two.json")
            for path in ("/project/../key.png", "/project/%2e%2e/key.png", "/project/C:/x.png",
                         "/project/x%5c..%5cy.png", "/.git/config", "/work/vanilla/entity/hero.png",
                         "/venv/setup.js", "/project/ignore.js", "/core/engine/../../../private.js"):
                with self.subTest(path=path):
                    self.assertIsNone(br.asset(path, project, root))

    def test_a_gpu_flag_is_not_evidence_of_hardware(self):
        for gpu, adapter in ((True, "SwiftShader"), (True, "Microsoft Basic Render Driver"),
                             (True, "ANGLE (unknown)"), (True, "NVIDIA software adapter"),
                             (True, ""), (True, None), (False, "ANGLE (NVIDIA, D3D11)")):
            with self.assertRaises(RuntimeError):
                br.check_adapter(adapter, gpu)
        br.check_adapter("ANGLE (NVIDIA, GeForce RTX 4070 Ti SUPER, D3D11)", True)
        br.check_adapter("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))", False)

    def test_only_local_audio(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp)
            (project / "voice.wav").touch()
            br.check_audio({"audio": {"dialogue": [{"file": "voice.wav"}]}}, project)
            for value in ("1,loudnorm", True, float("nan")):
                with self.assertRaises(ValueError):
                    br.check_audio({"audio": {"music": {"file": "voice.wav", "volume": value}}}, project)
            for name in ("../outside.wav", "https://example.com/song.wav", "playlist.m3u8", "//remote/media/a.wav"):
                with self.assertRaises(ValueError):
                    br.check_audio({"music": name}, project)

    def test_require_the_whole_movie_and_requested_sound(self):
        video = dict(codec_type="video", codec_name="h264", nb_read_frames="144",
                     width=640, height=360, avg_frame_rate="12/1")
        audio = dict(codec_type="audio", codec_name="aac")
        br.check_streams([video], (640, 360), 12, 144, False)
        br.check_streams([video, audio], (640, 360), 12, 144, True)
        for bad in ([], [audio], [video], [video, video, audio], [dict(video, nb_read_frames="143"), audio],
                    [dict(video, width=320), audio], [dict(video, avg_frame_rate="24/1"), audio]):
            with self.assertRaises(RuntimeError):
                br.check_streams(bad, (640, 360), 12, 144, True)


if __name__ == "__main__":
    unittest.main()
