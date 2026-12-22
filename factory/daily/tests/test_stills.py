"""bin/stills.sh must read the requested times however they are written (MISTAKES M50: "1 2 3" rendered one still)."""
import os, subprocess, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
STILLS = Path(os.environ.get("DAILY_TEST_STILLS") or (BIN / "stills.sh"))


def run(times):
    return subprocess.run(["bash", str(STILLS), "some-episode", times], capture_output=True, text=True, env=dict(os.environ, STILLS_DRY="1"), timeout=60)


class TimesTests(unittest.TestCase):
    def test_spaces_and_commas_both_separate_the_times(self):
        for given in ("1.5,23,40", "1.5 23 40", " 1.5, 23 ,  40,"):
            r = run(given)
            self.assertEqual((r.returncode, r.stdout.strip()), (0, "times: 1.5,23,40"), given)

    def test_anything_else_is_refused(self):
        for given in ("", "--t 1,2", "1,2s"):
            r = run(given)
            self.assertEqual(r.returncode, 2, given)
            self.assertIn("seconds", r.stderr)


if __name__ == "__main__":
    unittest.main()
