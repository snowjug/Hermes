"""Tests for bin/mistakes.py (the MISTAKES register, DAILY-ADDENDUM-learning.md section 3) in a sandbox DAILY_HOME, plus ONE integrity test on the real daily/MISTAKES.md: every guard it
names must exist, so that deleting or renaming a guard test fails the suite.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
MISTAKES = Path(os.environ.get("DAILY_TEST_MISTAKES") or (BIN / "mistakes.py"))  # DAILY_TEST_MISTAKES: a working copy (or a deliberately broken one)


def load(home=None):
    old = os.environ.get("DAILY_HOME")
    if home is None:
        os.environ.pop("DAILY_HOME", None)
    else:
        os.environ["DAILY_HOME"] = str(home)
    try:
        spec = importlib.util.spec_from_file_location("mistakes_under_test", MISTAKES)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod
    finally:
        if old is None:
            os.environ.pop("DAILY_HOME", None)
        else:
            os.environ["DAILY_HOME"] = old


class RegisterTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "daily/tests").mkdir(parents=True)
        (self.home / "bin").mkdir()
        self.env = {**os.environ, "DAILY_HOME": str(self.home)}

    def tearDown(self):
        self.tmp.cleanup()

    def cli(self, *args):
        r = subprocess.run([sys.executable, str(MISTAKES), *args], capture_output=True, text=True, env=self.env, timeout=60)
        return r

    def add(self, area="area", guard="", **kw):
        r = self.cli("add", "--area", area, "--what", kw.get("what", "what"), "--cause", "cause", "--fix", "fix", "--guard", guard, "--date", "2026-12-21")
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def test_rows_get_the_next_id_and_a_bar_in_a_cell_cannot_break_the_table(self):
        self.assertEqual(self.add(what="a | b")["added"], "M1")
        self.assertEqual(self.add()["added"], "M2")
        text = (self.home / "daily/MISTAKES.md").read_text()
        self.assertTrue(text.startswith("# MISTAKES"))  # the header was written with the first row
        rows = [l for l in text.splitlines() if l.startswith("| M")]
        self.assertEqual(len(rows), 2)
        self.assertIn("| a / b |", rows[0])
        self.assertTrue(all(len(l.strip("|").split("|")) == 7 for l in rows))
        m = load(self.home)
        self.assertEqual([r["id"] for r in m.rows()], ["M1", "M2"])
        self.assertEqual(m.rows()[0]["what"], "a / b")

    def test_a_row_is_open_until_it_has_a_guard_and_none_needs_a_written_reason(self):
        self.add()
        self.assertEqual(self.cli("status").stdout.strip(), "1 rows, 1 without a guard (OPEN): M1")
        for not_a_guard in ("", "TODO", "open", "NONE", "none:", "NONE: ", "-"):
            self.assertTrue(load(self.home).is_open({"guard": not_a_guard}), repr(not_a_guard))
        for a_guard in ("NONE: rq cannot tell an intended edit from a mistake", "RUNBOOK section 8", "bin/lint_publish.py"):
            self.assertFalse(load(self.home).is_open({"guard": a_guard}), a_guard)
        r = self.cli("guard", "M1", "--guard", "RUNBOOK section 8")
        self.assertEqual(json.loads(r.stdout), {"guarded": "M1", "open": False})
        self.assertEqual(self.cli("status").stdout.strip(), "1 rows, 0 without a guard (OPEN)")
        self.assertEqual(self.cli("guard", "M99", "--guard", "x").returncode, 2)
        listed = json.loads(self.cli("list", "--open", "--json").stdout)
        self.assertEqual(listed, [])

    def test_check_names_every_guard_that_does_not_exist(self):
        (self.home / "daily/tests/test_a.py").write_text("class T:\n    def test_real(self):\n        pass\n")
        (self.home / "bin/tool.py").write_text("")
        (self.home / "daily/RUNBOOK.md").write_text("# RUNBOOK\n## 9. Stage mux\n")
        self.add(guard="test_a.py::test_real and bin/tool.py and RUNBOOK section 9")
        self.assertEqual(self.cli("check").returncode, 0)
        (self.home / "Hermes/yt-automation/tests").mkdir(parents=True)
        (self.home / "Hermes/yt-automation/tests/test_robot.py").write_text("def test_robot():\n    pass\n")
        self.add(guard="test_robot.py::test_robot")  # the robot's own tests guard too
        self.assertEqual(self.cli("check").returncode, 0, self.cli("check").stdout)
        self.add(guard="test_a.py::test_missing")
        self.add(guard="test_nofile.py::test_x")
        self.add(guard="bin/nothing.py")
        self.add(guard="RUNBOOK section 4")
        r = self.cli("check")
        self.assertEqual(r.returncode, 1)
        for want in ("M3: test_a.py has no test test_missing", "M4: test_nofile.py does not exist", "M5: bin/nothing.py does not exist", "M6: RUNBOOK has no section 4"):
            self.assertIn(want, r.stdout)
        self.assertNotIn("M1:", r.stdout)
        self.assertNotIn("M2:", r.stdout)

    def test_parallel_adds_lose_no_row(self):
        procs = [subprocess.Popen([sys.executable, str(MISTAKES), "add", "--area", f"a{i}", "--what", "w", "--cause", "c", "--fix", "f", "--guard", "RUNBOOK section 1"],
                                  env=self.env, stdout=subprocess.PIPE, text=True) for i in range(8)]
        for p in procs:
            p.communicate(timeout=60)
            self.assertEqual(p.returncode, 0)
        ids = sorted(r["id"] for r in load(self.home).rows())
        self.assertEqual(ids, sorted(f"M{i}" for i in range(1, 9)))  # eight rows, eight different ids


class RealRegisterTests(unittest.TestCase):
    def test_every_guard_of_the_real_register_exists_and_no_row_is_open(self):
        m = load(None)  # the real ~/hermes-run/daily/MISTAKES.md
        rows = m.rows()
        self.assertGreaterEqual(len(rows), 17)  # the seeded incidents M1-M17 are all there
        self.assertEqual(m.check(rows), [])  # every named test, test function, script and RUNBOOK section exists
        self.assertEqual([r["id"] for r in rows if m.is_open(r)], [], "a mistake without a guard: add one (bin/mistakes.py guard) or write NONE: <why none is possible>")
        for r in rows:
            self.assertTrue(all(r[c] for c in m.COLS), f"{r['id']} has an empty cell")


if __name__ == "__main__":
    unittest.main()
