import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("sync_gd", Path(__file__).resolve().parents[2] / "scripts/sync-github-delivery.py")
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)

class ReleaseSyncTests(unittest.TestCase):
    def fixture(self, folder, name="SKILL.md", content=b"skill\n", extra=None, mode=0o644):
        manifest = {"schemaVersion": 1, "kind": "github-delivery/distribution-manifest",
                    "name": "github-delivery", "version": "1.10.2", "sourceCommit": "a"*40,
                    "files": [{"path": name, "bytes": 6, "mode": "0644",
                               "sha256": hashlib.sha256(b"skill\n").hexdigest()}]}
        raw = json.dumps(manifest).encode()
        archive = Path(folder) / "test.zip"
        with zipfile.ZipFile(archive, "w") as z:
            for member, data, bits in [(name, content, mode), ("manifest.json", raw, 0o644)] + ([extra] if extra else []):
                info = zipfile.ZipInfo("github-delivery/" + member)
                info.create_system = 3
                info.external_attr = bits << 16
                z.writestr(info, data)
        return archive, raw

    def test_verified_payload(self):
        with tempfile.TemporaryDirectory() as temp:
            a, m = self.fixture(temp)
            _, files = sync.archive_files(a, m, "1.10.2")
            self.assertEqual(files["SKILL.md"], (b"skill\n", "0644"))

    def test_reject_tamper_traversal_link_extra(self):
        for kwargs in ({"content": b"other\n"}, {"name": "../outside"}, {"mode": 0o120644},
                       {"extra": ("unlisted", b"x", 0o644)}):
            with self.subTest(kwargs=kwargs), tempfile.TemporaryDirectory() as temp:
                a, m = self.fixture(temp, **kwargs)
                with self.assertRaises(ValueError):
                    sync.archive_files(a, m, "1.10.2")

    def test_stable_version_only(self):
        self.assertGreater(sync.version("1.10.2"), sync.version("1.10.1"))
        for tag in ("1.10.2-rc", "01.2.3", "v1.2.3"):
            with self.assertRaises(ValueError):
                sync.version(tag)

if __name__ == "__main__":
    unittest.main()
