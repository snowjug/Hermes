"""Tests for bin/factory_snapshot.py (the factory source versioned in the Hermes repo through gitlock) in a throw-away home and repo:
python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        for d in ("bin/__pycache__", "daily/tests/__pycache__", "daily/tests/fixtures", "daily/runs", "Hermes"):
            (self.home / d).mkdir(parents=True)
        shutil.copy2(BIN / "gitlock", self.home / "bin/gitlock")
        shutil.copy2(Path(os.environ.get("DAILY_TEST_SNAPSHOT") or (BIN / "factory_snapshot.py")), self.home / "bin/factory_snapshot.py")  # DAILY_TEST_SNAPSHOT: a working copy
        self.write("bin/tool.py", "print('tool')\n")
        self.write("bin/rq", "#!/usr/bin/env python3\n")
        (self.home / "bin/rq").chmod(0o755)
        self.write("bin/tool.py.bak-20261220", "old\n")
        self.write("bin/tool.new.py", "work copy\n")
        self.write("bin/__pycache__/tool.pyc", "x")
        self.write("daily/README.md", "# readme\n")
        self.write("daily/RUNBOOK.md", "# runbook\n")
        self.write("daily/DAILY-ADDENDUM-demo.md", "# addendum\n")
        self.write("daily/MISTAKES.md", "# mistakes: knowledge, versioned\n")
        self.write("daily/PLAYBOOK.md", "# playbook: knowledge, versioned\n")
        self.write("daily/WEEKLY.md", "generated, never versioned\n")
        self.write("daily/ANALYTICS.md", "generated, never versioned\n")
        self.write("daily/retros/piece.md", "generated, never versioned\n")
        self.write("daily/vidiq/LATEST.md", "the owner's research, never versioned\n")
        self.write("daily/STATUS.md", "state, never versioned\n")
        self.write("daily/topics.jsonl", "{}\n")
        self.write("daily/runs/r1.txt", "state\n")
        self.write("daily/tests/test_a.py", "import unittest\n")
        self.write("daily/tests/fixtures/sample.html", "<html></html>\n")
        self.write("daily/tests/__pycache__/test_a.pyc", "x")
        self.write("batch/critics/sound_engineer.md", "# rubric\n")
        self.write("batch/notes.md", "not a rubric\n")
        self.repo = self.home / "Hermes"
        self.git("init", "-q", "-b", "daily")
        self.git("config", "user.email", "t@example.com")
        self.git("config", "user.name", "Test")
        self.write("Hermes/README.md", "repo\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "init")
        self.env = dict(os.environ, DAILY_HOME=str(self.home), GITLOCK_TRAILERS="Copilot-Session: test-session")

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, rel, text):
        p = self.home / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)

    def git(self, *args):
        return subprocess.run(["git", "-C", str(self.repo), *args], capture_output=True, text=True, check=True).stdout

    def snap(self, *args):
        return subprocess.run([sys.executable, str(self.home / "bin/factory_snapshot.py"), *args], capture_output=True, text=True, env=self.env)

    def tracked(self):
        return set(self.git("ls-files", "factory").split())

    def test_only_source_is_snapshotted_and_committed_with_both_trailers(self):
        p = self.snap("--commit")
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        self.assertEqual(self.tracked(), {"factory/README.md", "factory/bin/tool.py", "factory/bin/rq", "factory/bin/gitlock", "factory/bin/factory_snapshot.py",
                                          "factory/daily/README.md", "factory/daily/RUNBOOK.md", "factory/daily/DAILY-ADDENDUM-demo.md", "factory/daily/MISTAKES.md", "factory/daily/PLAYBOOK.md",
                                          "factory/daily/tests/test_a.py", "factory/daily/tests/fixtures/sample.html", "factory/critics/sound_engineer.md"})
        self.assertTrue(os.access(self.repo / "factory/bin/rq", os.X_OK))
        body = self.git("log", "-1", "--format=%B")
        trailers = [l for l in body.splitlines() if l.startswith(("Copilot-Session:", "Co-authored-by:"))]
        self.assertEqual(len(trailers), 2, body)
        self.assertEqual(self.git("log", "-1", "--format=%(trailers:key=Copilot-Session,valueonly)").strip(), "test-session")  # one trailer block, git parses both

    def test_a_second_run_changes_nothing_and_deleted_sources_leave_the_snapshot(self):
        self.snap("--commit")
        again = self.snap("--commit")
        self.assertIn("0 written, 0 removed", again.stdout)
        self.assertIn("nothing to commit", again.stdout)
        (self.home / "bin/tool.py").unlink()
        self.write("daily/RUNBOOK.md", "# runbook v2\n")
        p = self.snap("--commit")
        self.assertIn("- bin/tool.py", p.stdout)
        self.assertNotIn("factory/bin/tool.py", self.tracked())
        self.assertEqual((self.repo / "factory/daily/RUNBOOK.md").read_text(), "# runbook v2\n")

    def test_a_file_that_looks_like_a_secret_stops_everything(self):
        self.write("bin/oops.py", "TOKEN = 'ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6" + "'\n")
        p = self.snap("--commit")
        self.assertEqual(p.returncode, 2)
        self.assertIn("bin/oops.py", p.stderr)
        self.assertFalse((self.repo / "factory").exists())

    def test_dry_run_writes_nothing_and_other_work_in_the_repo_is_not_committed(self):
        self.write("Hermes/untouched.txt", "another builder's file\n")
        p = self.snap("--dry-run")
        self.assertIn("(dry run)", p.stdout)
        self.assertFalse((self.repo / "factory").exists())
        self.snap("--commit")
        self.assertNotIn("untouched.txt", self.git("show", "--name-only", "--format=", "HEAD"))
        self.assertIn("untouched.txt", self.git("status", "--short"))


if __name__ == "__main__":
    unittest.main()
