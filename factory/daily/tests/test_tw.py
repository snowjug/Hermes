"""bin/tw must run a command given as one quoted string (MISTAKES M183: it was taken for a program name and exited 127)."""
import os, subprocess, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
TW = Path(os.environ.get("DAILY_TEST_TW") or BIN / "tw")


class TwTests(unittest.TestCase):
    def test_a_quoted_command_line_runs(self):
        with tempfile.TemporaryDirectory() as tmp:
            fake = Path(tmp) / "fake"
            fake.mkdir()
            (Path(tmp) / "hermes-run").mkdir()
            (fake / "tmux").write_text("#!/bin/sh\nexit 0\n")
            (fake / "tmux").chmod(0o755)
            env = dict(os.environ, HOME=tmp, PATH=f"{fake}:{os.environ['PATH']}")
            r = subprocess.run(["bash", str(TW), "job", "echo one two"], capture_output=True, text=True, env=env, timeout=60)
            self.assertEqual(r.returncode, 0, r.stderr)
            subprocess.run(["bash", str(Path(tmp) / "hermes-run/logs/job.run.sh")], env=env, stdin=subprocess.DEVNULL, capture_output=True, timeout=60)
            log = (Path(tmp) / "hermes-run/logs/job.log").read_text()
            self.assertIn("one two", log)
            self.assertIn("[exit 0]", log)


if __name__ == "__main__":
    unittest.main()
