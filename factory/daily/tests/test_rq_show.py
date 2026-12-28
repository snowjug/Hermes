"""MISTAKES M21: `rq show <episode>` prints the job's JSON and then a '--- log tail' block, so a render waiter that parsed the whole output as JSON read an unparsable answer as 'still running' and two
finished renders went unnoticed for 1.5 to 2 hours. `rq show --json <episode>` prints only the job's JSON (null when there is no job).  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
RQ = Path(os.environ.get("DAILY_TEST_RQ") or BIN / "rq")  # DAILY_TEST_RQ: a working copy of rq before it replaces the live file


class ShowTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "hermes-run/queue/jobs").mkdir(parents=True)
        (self.home / "hermes-run/logs/rq").mkdir(parents=True)
        self.job = {"episode": "ep-a", "status": "done", "prio": 50, "note": "finished"}
        (self.home / "hermes-run/queue/jobs/ep-a.json").write_text(json.dumps(self.job), encoding="utf-8")
        (self.home / "hermes-run/logs/rq/ep-a.log").write_text("part 0 done\npart 1 done\n", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def rq(self, *args):
        return subprocess.run([sys.executable, str(RQ), *args], capture_output=True, text=True, env={**os.environ, "HOME": str(self.home)}, timeout=60)

    def test_the_plain_form_is_json_plus_a_log_tail_that_is_not_one_document(self):
        out = self.rq("show", "ep-a").stdout
        self.assertIn("--- log tail", out)
        with self.assertRaises(ValueError):
            json.loads(out)
        self.assertEqual(json.JSONDecoder().raw_decode(out)[0], self.job)  # what the waiters had to do

    def test_json_prints_only_the_job(self):
        r = self.rq("show", "--json", "ep-a")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), self.job)
        self.assertNotIn("log tail", r.stdout)

    def test_json_says_null_when_there_is_no_job_and_the_plain_form_still_says_no_job(self):
        self.assertIsNone(json.loads(self.rq("show", "--json", "ep-none").stdout))
        self.assertIn("no job", self.rq("show", "ep-none").stdout)

    def test_add_warns_when_the_samples_map_raises_far_more_than_it_lists(self):
        ep = self.home / "hermes-run/Hermes/Motion_as_kit/episodes/ep-short"
        ep.mkdir(parents=True)
        (ep / "episode.json").write_text("{}", encoding="utf-8")
        wipes = ",".join(f"{t}-{t + 0.3}:16" for t in (2, 7, 12, 17, 22))
        add = ["add", "ep-short", "--no-typecheck", "--no-critics-check"]
        self.assertIn("raises 5 whole parts of 5 s", self.rq(*add, "--samples-map", wipes).stdout)
        self.assertNotIn("WARNING", self.rq(*add, "--samples-map", wipes, "--part-sec", "1").stdout)
        self.assertNotIn("WARNING", self.rq(*add, "--samples-map", "6-30:8").stdout)


if __name__ == "__main__":
    unittest.main()
