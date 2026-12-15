import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


class ProvenanceTest(unittest.TestCase):
    def run_git(self, *args):
        env = dict(os.environ, GIT_AUTHOR_NAME="Fixture", GIT_AUTHOR_EMAIL="test@example.invalid",
                   GIT_COMMITTER_NAME="Fixture", GIT_COMMITTER_EMAIL="test@example.invalid")
        subprocess.run(["git", "-C", str(self.repo), *args], env=env, check=True, capture_output=True)

    def verify(self, *args):
        return subprocess.run([sys.executable, str(SCRIPTS / "verify_workflow.py"), str(self.workflow), *args],
                              cwd=self.repo, capture_output=True, text=True, check=False)

    def setUp(self):
        fixture = tempfile.TemporaryDirectory()
        self.addCleanup(fixture.cleanup)
        self.repo = Path(fixture.name)
        self.run_git("init", "--initial-branch=main")
        self.run_git("-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "Fixture")
        self.run_git("switch", "-c", "work")
        self.run_git("remote", "add", "origin", "https://example.invalid/fixture")
        subprocess.run([sys.executable, str(SCRIPTS / "new_workflow.py"), "fixture"],
                       cwd=self.repo, check=True, capture_output=True)
        self.workflow = self.repo / ".workflow" / "fixture"
        (self.workflow / "packets" / "fixture.md").write_text("Fixture packet", encoding="utf-8")
        (self.workflow / "results" / "fixture.md").write_text("Fixture result", encoding="utf-8")

    def test_removed_origin_cannot_be_refreshed(self):
        self.assertEqual(self.verify().returncode, 0)
        state = (self.workflow / "state.json").read_bytes()
        self.run_git("remote", "remove", "origin")
        self.run_git("-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "Another head")
        result = self.verify("--refresh-provenance")
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertIn("origin remote", result.stdout)
        self.assertEqual((self.workflow / "state.json").read_bytes(), state)

    def test_missing_base_is_not_a_valid_resume(self):
        self.run_git("branch", "-D", "main")
        result = self.verify()
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertIn("base branch", result.stdout)


if __name__ == "__main__":
    unittest.main()
