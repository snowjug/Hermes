"""bin/lesson.py: lessons are appended to the shared daily/LESSONS.md under a lock (MISTAKES M31: the instructions told builders to write it with `printf >>`, a shell write)."""
import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
TOOL = Path(os.environ.get("DAILY_TEST_LESSON") or BIN / "lesson.py")


class LessonTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "daily").mkdir()
        self.file = self.home / "daily/LESSONS.md"
        self.env = {**os.environ, "DAILY_HOME": str(self.home)}

    def tearDown(self):
        self.tmp.cleanup()

    def run_tool(self, *args):
        return subprocess.run([sys.executable, str(TOOL), *args], capture_output=True, text=True, env=self.env, timeout=60)

    def test_lines_are_appended_cleaned_and_never_duplicated(self):
        self.file.write_text("# LESSONS\n- old lesson", encoding="utf-8")  # a file without a final newline
        r = self.run_tool("first one", "- already marked", "two\nlines   in one", "  ", "first one")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), {"added": 3, "skipped": 2})  # the blank argument and the repeated line are skipped
        self.assertEqual(self.file.read_text(encoding="utf-8").splitlines(), ["# LESSONS", "- old lesson", "- first one", "- already marked", "- two lines in one"])
        again = self.run_tool("two lines in one")
        self.assertEqual(json.loads(again.stdout), {"added": 0, "skipped": 1})  # the same lesson from another run adds nothing

    def test_builders_that_finish_together_lose_no_line(self):
        procs = [subprocess.Popen([sys.executable, str(TOOL), *[f"builder {b} lesson {i}" for i in range(5)]], env=self.env, stdout=subprocess.DEVNULL) for b in range(8)]
        for p in procs:
            self.assertEqual(p.wait(timeout=60), 0)
        lines = self.file.read_text(encoding="utf-8").splitlines()
        self.assertEqual(sorted(lines), sorted(f"- builder {b} lesson {i}" for b in range(8) for i in range(5)))  # 40 whole lines, none lost, none cut in two

    def test_without_an_argument_it_says_how_it_is_used(self):
        r = self.run_tool()
        self.assertEqual(r.returncode, 2)
        self.assertIn("LESSONS.md", r.stdout)
        self.assertFalse(self.file.exists())


if __name__ == "__main__":
    unittest.main()
