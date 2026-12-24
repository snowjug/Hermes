"""MISTAKES M104: two --log arguments kept only the last line. pair_status.py writes every one of them to the run's LOG.md."""
import os, subprocess, sys, tempfile, unittest
from pathlib import Path

PAIR_STATUS = Path(__file__).resolve().parents[2] / "bin/pair_status.py"


class PairStatusTests(unittest.TestCase):
    def test_every_log_line_is_written(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp) / "daily/runs/r1"
            run.mkdir(parents=True)
            r = subprocess.run([sys.executable, str(PAIR_STATUS), "stage=render", "--log", "first line", "--log", "second line", "--run", "r1"],
                               capture_output=True, text=True, env={**os.environ, "DAILY_HOME": tmp}, timeout=60)
            self.assertEqual(r.returncode, 0, r.stderr)
            log = (run / "LOG.md").read_text(encoding="utf-8").splitlines()
            self.assertEqual([line.split(") ", 1)[1] for line in log], ["first line", "second line"])


if __name__ == "__main__":
    unittest.main()
