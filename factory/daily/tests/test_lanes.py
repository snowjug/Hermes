"""Tests for the breaking-lane plumbing outside the supervisor: render priorities (bin/rq) and the builder launcher (bin/start-pair.sh)
python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.machinery, importlib.util, os, stat, subprocess, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"


def load_rq():
    loader = importlib.machinery.SourceFileLoader("rq_under_test", str(BIN / "rq"))
    spec = importlib.util.spec_from_loader("rq_under_test", loader)
    mod = importlib.util.module_from_spec(spec)
    loader.exec_module(mod)
    return mod


class RenderPriorityTests(unittest.TestCase):
    def setUp(self):
        self.old = os.environ.pop("PAIR_LANE", None)
        self.rq = load_rq()

    def tearDown(self):
        os.environ.pop("PAIR_LANE", None)
        if self.old is not None:
            os.environ["PAIR_LANE"] = self.old

    def test_normal_runs_keep_their_priorities(self):
        self.assertEqual(self.rq.default_prio("2026-12-21-newtool"), 50)
        self.assertEqual(self.rq.default_prio("2026-12-21-newtool-short"), 51)
        self.assertEqual(self.rq.lane_prio(45), 45)

    def test_breaking_lane_renders_ahead_of_every_normal_run(self):
        normal = self.rq.default_prio("2026-12-21-newtool")
        os.environ["PAIR_LANE"] = "breaking"
        self.assertEqual(self.rq.default_prio("2026-12-21-rattle"), 30)
        self.assertEqual(self.rq.default_prio("2026-12-21-rattle-short"), 31)
        # whatever the builder asks for stays inside 30-39, so it can neither starve the day's pair (>= 40) nor be starved by it
        self.assertEqual(self.rq.lane_prio(5), 30)
        self.assertEqual(self.rq.lane_prio(60), 39)
        self.assertLess(self.rq.lane_prio(60), normal)
        os.environ["PAIR_LANE"] = "trend"
        self.assertEqual(self.rq.lane_prio(5), 5)


class StartPairTests(unittest.TestCase):
    """runs bin/start-pair.sh with a fake `copilot` and a throw-away HOME: nothing starts, we only read what would have been launched"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "hermes-run/Hermes").mkdir(parents=True)
        fake = self.home / ".local/bin/copilot"
        fake.parent.mkdir(parents=True)
        fake.write_text('#!/bin/sh\nprintf "%s\\n" "$@" > "$HOME/argv.txt"\nprintf "lane=%s entry=%s run=%s attempt=%s\\n" "$PAIR_LANE" "$PAIR_PRIORITY_ENTRY" "$PAIR_RUNID" "$PAIR_ATTEMPT" > "$HOME/env.txt"\n')
        fake.chmod(fake.stat().st_mode | stat.S_IEXEC)

    def tearDown(self):
        self.tmp.cleanup()

    def launch(self, run, **extra):
        env = {k: v for k, v in os.environ.items() if not k.startswith("PAIR_")}
        env.update(HOME=str(self.home), **extra)
        p = subprocess.run(["bash", str(BIN / "start-pair.sh"), run], capture_output=True, text=True, env=env, timeout=60)
        self.assertEqual(p.returncode, 0, p.stderr)
        argv = (self.home / "argv.txt").read_text().splitlines()
        prompt = argv[argv.index("-i") + 1]
        return argv, prompt, (self.home / "env.txt").read_text().strip()

    def test_breaking_builder_gets_its_lane_entry_and_instructions(self):
        argv, prompt, env = self.launch("r20261221-0900-1", PAIR_LANE="breaking", PAIR_PRIORITY_ENTRY="P7", PAIR_ATTEMPT="2")
        self.assertEqual(env, "lane=breaking entry=P7 run=r20261221-0900-1 attempt=2")
        self.assertIn("LANE: breaking", prompt)
        self.assertIn("priority entry P7", prompt)
        self.assertIn("DAILY-ADDENDUM-trend-formats.md", prompt)
        log = (self.home / "hermes-run/daily/runs/r20261221-0900-1/SUPERVISOR.log").read_text()
        self.assertIn("lane breaking P7", log)

    def test_normal_builder_gets_no_lane_and_every_builder_cannot_edit_the_priority_files(self):
        argv, prompt, env = self.launch("r20261221-1000-2")
        self.assertEqual(env, "lane= entry= run=r20261221-1000-2 attempt=1")
        self.assertNotIn("LANE: breaking", prompt)
        denied = [a for a in argv if a.startswith("--deny-tool=")]
        for path in ("PRIORITY-TOPICS.md", "bin/priority.py", "daily/NO-BUMP", "daily/NO-TREND-AUTO", "DAILY-ADDENDUM-trend-formats.md",
                     "bin/bump_slot.py", "bin/lint_format.py", "bin/short_craft.py", "bin/final_gate.sh", "bin/gate_report.py"):
            self.assertTrue(any(path in a for a in denied), path)


if __name__ == "__main__":
    unittest.main()
