"""bin/stills.sh must read the requested times however they are written (MISTAKES M50: "1 2 3" rendered one still)."""
import os, subprocess, sys, tempfile, unittest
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


class ShortfallTests(unittest.TestCase):
    def test_a_run_that_writes_fewer_frames_than_asked_fails(self):
        """MISTAKES M196: 1 of 4 stills looked like success."""
        with tempfile.TemporaryDirectory() as tmp:
            hr = Path(tmp) / "hermes-run"
            for d in ("bin", "venv-media/bin", "Hermes/Motion_as_kit/app"):
                (hr / d).mkdir(parents=True)
            os.symlink(sys.executable, hr / "venv-media/bin/python")
            (hr / "bin/sheet.py").write_text("print('sheet.jpg')\n")
            (hr / "bin/runslot").write_text("import sys, pathlib\nout = pathlib.Path(sys.argv[sys.argv.index('--out') + 1])\nout.mkdir(parents=True)\n"
                                            "(out / 'f_0001.00.png').write_bytes(b'png')\n")  # a render that writes one frame whatever was asked
            r = subprocess.run(["bash", str(STILLS), "some-episode", "1,2,3,4"], capture_output=True, text=True, env=dict(os.environ, HOME=tmp), timeout=60)
            self.assertNotEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("only 1 of 4", r.stdout.strip().splitlines()[-1])


if __name__ == "__main__":
    unittest.main()
