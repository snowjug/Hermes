"""MISTAKES M22: a YouTube video id may START WITH '-' (the alphabet is base64url) and argparse reads such an id as an option, so upload_piece.py's Studio check failed for the Ladybird video -KoOo8d6u10
('studio_schedule.py: error: the following arguments are required: video') and studio_chores.py would have failed the same way. bin/ytid.py's dash_ids() reads such a token as a value; every tool that takes
a video id uses it, upload_piece.py puts the id behind a '--'.  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import argparse, json, os, re, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
sys.path.insert(0, str(BIN))
from ytid import dash_ids  # noqa: E402

CHORES = Path(os.environ.get("DAILY_TEST_CHORES") or BIN / "studio_chores.py")
DASH = "-KoOo8d6u10"


def parser():
    ap = argparse.ArgumentParser(prog="tool")
    ap.add_argument("video", nargs="?")
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--expect")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--reset", metavar="VIDEO_ID")
    return ap


class DashIdTests(unittest.TestCase):
    def parse(self, *argv):
        ap = parser()
        return ap.parse_args(dash_ids(list(argv), ap))

    def test_plain_argparse_cannot_read_such_an_id(self):
        with self.assertRaises(SystemExit):
            parser().parse_args(["--expect", "2026-12-24 14:00", DASH])  # the failure of M22 (nothing positional is found)

    def test_a_dash_id_is_a_positional_wherever_it_stands(self):
        for argv in ((DASH, "--expect", "2026-12-24 14:00"), ("--expect", "2026-12-24 14:00", DASH), ("--dry-run", DASH)):
            a = self.parse(*argv)
            self.assertEqual(a.video, DASH, argv)
        self.assertEqual(self.parse("--expect", "x", DASH).expect, "x")  # the option keeps its own value
        self.assertTrue(self.parse("--dry-run", DASH).dry_run)

    def test_it_is_the_value_of_an_option_that_takes_one(self):
        self.assertEqual(self.parse("--reset", DASH).reset, DASH)
        self.assertEqual(self.parse("--reset", DASH, "abcdefghijk").video, "abcdefghijk")

    def test_nothing_else_is_touched(self):
        ap = parser()
        for argv in (["abcdefghijk"], ["--dry-run", "abcdefghijk"], ["--expect", "-5"], ["--", DASH], ["-h"]):
            self.assertEqual(dash_ids(argv, ap), argv, argv)  # ordinary ids, options, negative numbers, an explicit '--' and -h stay exactly as they are
        self.assertEqual(dash_ids(["--dry-run", DASH], ap), ["--dry-run", "--", DASH])


class ToolTests(unittest.TestCase):
    def chores(self, *argv):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "daily").mkdir()
            return subprocess.run([sys.executable, str(CHORES), *argv], capture_output=True, text=True, env={**os.environ, "DAILY_HOME": tmp}, timeout=60)

    def test_studio_chores_takes_such_an_id_as_a_positional_and_as_the_reset_value(self):
        for argv in ((DASH,), ("--dry-run", DASH), ("--reset", DASH)):
            r = self.chores(*argv)
            self.assertNotIn("usage:", r.stdout + r.stderr, argv)
            self.assertNotIn("expected one argument", r.stdout + r.stderr, argv)
            self.assertEqual(json.loads(r.stdout.strip().splitlines()[-1])["video"], DASH, argv)

    def test_every_tool_that_takes_a_video_id_uses_the_helper(self):
        for name in ("studio_schedule.py", "studio_read.py", "studio_chores.py", "studio_retire.py"):
            f = BIN / name
            if f.exists():  # studio_retire.py is the main agent's newest tool
                self.assertRegex(f.read_text(encoding="utf-8"), r"parse_args\(dash_ids\([^\n]*, ap\)", f"{name} must parse its arguments with ytid.dash_ids (MISTAKES M22)")

    def test_upload_piece_puts_the_id_behind_a_double_dash(self):
        src = (BIN / "upload_piece.py").read_text(encoding="utf-8")
        self.assertTrue(re.search(r'"--expect", a\.at, "--", vid\.group\(1\)', src), "the Studio check of upload_piece.py must call studio_schedule.py with the id behind '--'")


if __name__ == "__main__":
    unittest.main()
