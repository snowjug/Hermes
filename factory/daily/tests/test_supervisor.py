"""Integration tests for bin/daily_supervisor.py in a sandbox: a temp DAILY_HOME, a throw-away tmux server (-L socket) and a fake builder
(a sleeping process whose command line contains 'pair builder <runid>').  Nothing here touches the real hermes session, crontab or runs.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, signal, sqlite3, subprocess, sys, tempfile, time, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")

BIN = Path(__file__).resolve().parents[2] / "bin"
SUP = Path(os.environ.get("DAILY_TEST_SUP") or (BIN / "daily_supervisor.py"))  # DAILY_TEST_SUP: test a working copy before it replaces the live file


def pgrep(pattern):
    r = subprocess.run(["pgrep", "-f", pattern], capture_output=True, text=True)
    return [int(x) for x in r.stdout.split()]


class SupervisorTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "daily/runs").mkdir(parents=True)
        (self.home / "Hermes/yt-automation").mkdir(parents=True)
        (self.home / "Hermes/Motion_as_kit/episodes").mkdir(parents=True)
        (self.home / "queue/jobs").mkdir(parents=True)
        self.db = self.home / "Hermes/yt-automation/state.db"
        con = sqlite3.connect(self.db)
        con.execute("CREATE TABLE jobs (id TEXT PRIMARY KEY, status TEXT NOT NULL, publish_at TEXT, hints_json TEXT NOT NULL DEFAULT '{}')")
        con.commit()
        con.close()
        self.sock = f"dtest{os.getpid()}"
        self.session = "dtest"
        subprocess.run(["tmux", "-L", self.sock, "new-session", "-d", "-s", self.session, "-n", "main"], check=True)
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "DAILY_TMUX": f"tmux -L {self.sock}", "DAILY_TMUX_SESSION": self.session,
                    "DAILY_NO_CRON": "1", "DAILY_NO_RQ": "1", "DAILY_NO_TREND": "1", "DAILY_LAUNCH_GRACE_S": "0", "DAILY_DEAD_CONFIRM_S": "0", "DAILY_MIN_MEM_GB": "0", "DAILY_BREAKING_MIN_MEM_GB": "0", "DAILY_MIN_DISK_GB": "0",
                    "DAILY_DISK_TIER_A_GB": "0", "DAILY_DISK_TIER_B_GB": "0", "DAILY_DISK_TIER_C_GB": "0", "DAILY_RENDER_QUEUE_MIN_DISK_GB": "0",  # the real disk must not decide a test; the pressure tests raise these
                    "DAILY_NO_ANALYTICS": "1",  # the analytics digest (Studio) is off unless a test turns it on with a fake studio_stats
                    "DAILY_NO_REVIEW": "1",  # the daily review trigger and the Monday report (they would type into a tmux window named `agent`) are off unless a test turns them on
                    "DAILY_NO_VIDIQ": "1",  # the weekly vidIQ radar (it spends credits) is off unless a test turns it on with a fake client
                    "DAILY_NO_CHORES": "1",  # the Studio chores (a real browser session on YouTube) are off unless a test turns them on with a fake tool
                    "DAILY_PACE_SET": "2099-01-01 00:00",  # the old two-pairs-a-day calendar, so these tests do not depend on today's date; the slower-pace tests set their own
                    "DAILY_FORMAT_FROM": "2099-01-01",  # likewise for the NEW FORMAT calendar (from 2 Jan 2027); its test sets its own
                    "DAILY_TIMEBOX_H": "20", "DAILY_LATE_EXTRA_H": "10", "DAILY_BREAKING_TIMEBOX_H": "14", "DAILY_BREAKING_LATE_EXTRA_H": "6", "DAILY_BREAKING_HARD_CAP_H": "22",  # the time-box tests' own hours, whatever the machine's
                    "DAILY_COPILOT_STATE": str(self.home / "no-sessions"), "DAILY_TMP": str(self.home / "no-tmp"), "DAILY_USER_HOME": str(self.home / "no-user-home"),  # never look at the real ones
                    "DAILY_START_CMD": "bash -c 'exec -a \"fake pair builder {runid}\" sleep 900'"}

    def tearDown(self):
        subprocess.run(["tmux", "-L", self.sock, "kill-server"], capture_output=True)
        Path(f"/tmp/tmux-{os.getuid()}/{self.sock}").unlink(missing_ok=True)
        for pid in pgrep("fake pair builder r2"):
            try:
                os.kill(pid, signal.SIGKILL)
            except OSError:
                pass
        self.tmp.cleanup()

    def sup(self, *flags, **env):
        r = subprocess.run([sys.executable, str(SUP), "--once", "--no-housekeeping", *flags], capture_output=True, text=True, env={**self.env, **{k: str(v) for k, v in env.items()}}, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def sup_hk(self, *flags, **env):
        """one pass WITH housekeeping (sup() switches it off)"""
        r = subprocess.run([sys.executable, str(SUP), "--once", *flags], capture_output=True, text=True, env={**self.env, **{k: str(v) for k, v in env.items()}}, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def windows(self):
        r = subprocess.run(["tmux", "-L", self.sock, "list-windows", "-t", self.session, "-F", "#{window_name}"], capture_output=True, text=True)
        return r.stdout.split()

    def runs(self):
        return sorted(p.name for p in (self.home / "daily/runs").iterdir() if p.is_dir())

    def meta(self, run):
        return json.loads((self.home / "daily/runs" / run / "meta.json").read_text())

    def kill_builder(self, run):
        pids = pgrep(f"fake pair builder {run}")
        self.assertTrue(pids, f"no fake builder for {run}")
        for pid in pids:
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:  # the wrapper and the exec'd process can die together
                pass
        time.sleep(0.5)

    def test_launches_two_then_holds(self):
        out = self.sup(DAILY_MAX_PARALLEL=2)
        self.assertIn("launch_decision", out)
        runs = self.runs()
        self.assertEqual(len(runs), 2)
        time.sleep(0.5)
        self.assertEqual(sorted(w for w in self.windows() if w.startswith("pair-")), sorted(f"pair-{r}" for r in runs))
        for r in runs:
            self.assertTrue(pgrep(f"fake pair builder {r}"), r)
            self.assertEqual(self.meta(r)["attempt"], 1)
            self.assertTrue((self.home / "daily/runs" / r / "STATUS.json").exists())
        self.sup(DAILY_MAX_PARALLEL=2)
        self.assertEqual(self.runs(), runs)  # still 2 builders: MAX_PARALLEL
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("running", status)
        self.assertTrue((self.home / "daily/heartbeat.json").exists())

    def test_pause_blocks_launch_but_still_writes_status(self):
        (self.home / "daily/PAUSE").write_text("")
        out = self.sup()
        self.assertEqual(self.runs(), [])
        self.assertIn("PAUSE", (self.home / "daily/STATUS.md").read_text())
        self.assertNotIn("launch_decision", out)

    # the slower pace (26 Dec): a video day every 3rd day (video 20:00 + Short 22:00), one Short of its own at 22:00 on the other days
    def slow_pace(self, *taken):
        """env for the new calendar starting tomorrow (IST: video day, short, short, video day); `taken` = day offsets whose slot already holds a job"""
        today = datetime.now(IST).date()
        first = today + timedelta(days=1)
        con = sqlite3.connect(self.db)
        for off in taken:
            day = today + timedelta(days=off)
            at = datetime(day.year, day.month, day.day, 20 if (day - first).days % 3 == 0 else 22, 0, tzinfo=IST)
            con.execute("INSERT INTO jobs (id, status, publish_at) VALUES (?,?,?)", (f"taken{off}", "done", at.astimezone(timezone.utc).isoformat()))
        con.commit()
        con.close()
        return {"DAILY_PACE_SET": "2020-01-01 00:00", "DAILY_PACE_FROM": first.isoformat()}

    def test_slower_pace_builds_one_pair_for_the_next_video_day(self):
        env = dict(self.slow_pace(), DAILY_MAX_PARALLEL=1)
        self.sup(**env)
        (run,) = self.runs()  # one builder, not two
        self.assertNotIn("lane", self.meta(run))
        self.sup(**env)
        self.assertEqual(self.runs(), [run])

    def test_slower_pace_builds_a_short_of_its_own_for_a_short_day(self):
        env = self.slow_pace(1)  # tomorrow's video day is booked: the day after needs a Short of its own
        self.sup(**env)
        (run,) = self.runs()
        self.assertEqual(self.meta(run)["lane"], "short")
        self.assertEqual(json.loads((self.home / "daily/runs" / run / "STATUS.json").read_text())["lane"], "short")

    def test_new_format_builds_one_long_video_and_one_short_at_a_time(self):
        first = datetime.now(IST).date() + timedelta(days=1)  # within 5 days of it there is always a Tue or a Fri
        env = {"DAILY_PACE_SET": "2020-01-01 00:00", "DAILY_PACE_FROM": first.isoformat(), "DAILY_FORMAT_FROM": first.isoformat()}
        self.sup(**env)
        self.sup(**env)
        runs = self.runs()
        self.assertEqual(sorted(self.meta(r).get("lane") for r in runs), ["long", "short"])
        self.sup(**env, DAILY_MAX_PARALLEL=5)  # more room still gives no second long or Short builder
        self.assertEqual(self.runs(), runs)

    def test_status_notes_survive_every_pass(self):
        (self.home / "daily/STATUS-NOTES.md").write_text("- 30 Dec: channel description rewritten\n")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("- 30 Dec: channel description rewritten", (self.home / "daily/STATUS.md").read_text())

    def test_runway_full_blocks_launch(self):
        self.sup(**self.slow_pace(1, 2, 3))
        self.assertEqual(self.runs(), [])
        self.assertIn("runway full", (self.home / "daily/STATUS.md").read_text())

    def test_a_breaking_topic_is_only_queued_when_a_pair_is_needed_anyway(self):
        trends = {"ok": True, "stale": False, "generated_utc": datetime.now(timezone.utc).isoformat(),
                  "candidates": [{"repo": "o/newthing", "breaking": ["HN 900 points"], "score": 9, "why": ["front page"], "spdx": "MIT"}]}
        (self.home / "daily/trends.json").write_text(json.dumps(trends))
        prio = self.home / "daily/PRIORITY-TOPICS.md"
        env = dict(self.slow_pace(1), DAILY_NO_TREND="0", DAILY_MAX_PARALLEL="0")  # the runway's video day booked
        self.sup(**env)
        self.assertNotIn("o/newthing", prio.read_text() if prio.exists() else "")
        con = sqlite3.connect(self.db)
        con.execute("DELETE FROM jobs WHERE id='taken1'")
        con.commit()
        con.close()
        self.sup(**env)
        self.assertIn("o/newthing", prio.read_text())

    def test_a_dead_builder_is_restarted_three_times_then_fails_and_frees_its_topic(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        (self.home / "daily/topics.jsonl").write_text("")
        subprocess.run([sys.executable, str(BIN / "topic_claim.py"), "claim", "--run", run, "--name", "Test Topic Xyz", "--repo", "t/xyz", "--category", "education"],
                       env=self.env, capture_output=True, check=True)
        for attempt in (2, 3):
            self.kill_builder(run)
            self.sup(DAILY_MAX_PARALLEL=1)
            time.sleep(0.5)
            self.assertEqual(self.meta(run)["attempt"], attempt)
            self.assertTrue(pgrep(f"fake pair builder {run}"))
        self.kill_builder(run)
        self.sup(DAILY_MAX_PARALLEL=1)
        d = self.home / "daily/runs" / run
        self.assertTrue((d / "FAILED").exists())
        self.assertIn("exited 3 times", (d / "REASON.txt").read_text())
        self.assertNotIn(f"pair-{run}", self.windows())
        live = [json.loads(l) for l in (self.home / "daily/topics.jsonl").read_text().splitlines()]
        self.assertEqual([e["op"] for e in live], ["claim", "release"])  # the failed run freed its topic

    def test_done_closes_the_window(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        (self.home / "daily/runs" / run / "DONE").write_text("ok")
        self.sup(DAILY_MAX_PARALLEL=1)
        time.sleep(0.5)
        self.assertNotIn(f"pair-{run}", self.windows())
        self.assertFalse(pgrep(f"fake pair builder {run}"))

    def test_time_box_fails_the_run(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        m = self.meta(run)
        m["first_launch_utc"] = (datetime.now(timezone.utc) - timedelta(hours=21)).isoformat()
        (self.home / "daily/runs" / run / "meta.json").write_text(json.dumps(m))
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertTrue((self.home / "daily/runs" / run / "FAILED").exists())
        self.assertIn("time-box", (self.home / "daily/runs" / run / "REASON.txt").read_text())
        self.assertNotIn(f"pair-{run}", self.windows())

    def test_a_run_past_the_render_stage_may_exceed_the_time_box_up_to_the_cap(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        d = self.home / "daily/runs" / run

        def age(hours, stage):
            m = self.meta(run)
            m["first_launch_utc"] = (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()
            (d / "meta.json").write_text(json.dumps(m))
            (d / "STATUS.json").write_text(json.dumps({"stage": stage}))

        age(21, "render")
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertFalse((d / "FAILED").exists())  # past the 20 h box, but it is rendering/uploading: failing it would throw the work away
        age(21, "critics1")
        (self.home / "queue/jobs" / "ep-x.json").write_text(json.dumps({"episode": "ep-x", "status": "running"}))
        (d / "STATUS.json").write_text(json.dumps({"stage": "critics1", "episodes": ["ep-x"]}))
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertFalse((d / "FAILED").exists())  # an earlier stage, but one of its renders is running in the queue
        age(31, "upload")
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertTrue((d / "FAILED").exists())  # the cap (20 + 10 h) still ends it
        self.assertIn("time-box of 30 h", (d / "REASON.txt").read_text())

    def test_two_failures_in_24h_raise_an_alert_and_stop_launching(self):
        now = datetime.now(timezone.utc).isoformat()
        for i in (1, 2):
            d = self.home / "daily/runs" / f"rold-{i}"
            d.mkdir()
            (d / "meta.json").write_text(json.dumps({"runid": f"rold-{i}", "created_utc": now, "attempt": 3, "first_launch_utc": now}))
            (d / "FAILED").write_text(now)
        self.sup()
        self.assertTrue((self.home / "daily/ALERT.md").exists())
        self.assertEqual(sorted(self.runs()), ["rold-1", "rold-2"])  # nothing new

    def test_needs_login_alerts_and_blocks(self):
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").write_text("expired")
        self.sup(DAILY_MAX_PARALLEL=2)
        self.assertEqual(self.runs(), [])
        self.assertIn("sign-in", (self.home / "daily/ALERT.md").read_text())
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").unlink()
        self.sup(DAILY_MAX_PARALLEL=2)
        self.assertFalse((self.home / "daily/ALERT.md").exists())  # cleared (archived), launches resume
        self.assertEqual(len(self.runs()), 2)

    def test_stuck_builder_is_nudged_then_restarted(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        d = self.home / "daily/runs" / run
        old = time.time() - 4 * 3600
        for f in d.iterdir():
            os.utime(f, (old, old))
        os.utime(d, (old, old))
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_STUCK_H=3)
        time.sleep(0.5)
        pane = subprocess.run(["tmux", "-L", self.sock, "capture-pane", "-p", "-t", f"{self.session}:pair-{run}"], capture_output=True, text=True).stdout
        self.assertIn("SUPERVISOR NUDGE", pane)
        self.assertIsNotNone(self.meta(run)["nudged_at_utc"])
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_STUCK_H=3, DAILY_NUDGE_GRACE_MIN=0)  # still no progress: restart
        time.sleep(0.5)
        self.assertEqual(self.meta(run)["attempt"], 2)
        self.assertTrue(pgrep(f"fake pair builder {run}"))

    def test_a_queued_render_is_not_stuck(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        d = self.home / "daily/runs" / run
        (d / "STATUS.json").write_text(json.dumps({"stage": "render", "episodes": ["2026-12-30-foo"]}))
        (self.home / "queue/jobs/2026-12-30-foo.json").write_text(json.dumps({"status": "running"}))
        old = time.time() - 5 * 3600
        for f in d.iterdir():
            os.utime(f, (old, old))
        os.utime(d, (old, old))
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_STUCK_H=3)
        self.assertIsNone(self.meta(run)["nudged_at_utc"])

    def test_stop_kills_only_pair_windows_and_resumes_without_burning_an_attempt(self):
        subprocess.run(["tmux", "-L", self.sock, "new-window", "-d", "-t", f"{self.session}:", "-n", "owner-project", "sleep 900"], check=True)
        self.sup(DAILY_MAX_PARALLEL=2)
        runs = self.runs()
        (self.home / "daily/STOP").write_text("")
        self.sup(DAILY_MAX_PARALLEL=2)
        time.sleep(0.5)
        w = self.windows()
        self.assertIn("owner-project", w)
        self.assertFalse([x for x in w if x.startswith("pair-")])
        self.assertEqual(len(self.runs()), 2)  # no new runs while STOP
        (self.home / "daily/STOP").unlink()
        self.sup(DAILY_MAX_PARALLEL=2)
        time.sleep(0.5)
        for r in runs:
            self.assertEqual(self.meta(r)["attempt"], 1)
            self.assertTrue(pgrep(f"fake pair builder {r}"))

    def test_a_missing_builder_is_restarted_only_after_a_second_sighting(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        time.sleep(0.5)
        self.kill_builder(run)
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_DEAD_CONFIRM_S=300)  # first sighting: only noted
        self.assertEqual(self.meta(run)["attempt"], 1)
        self.assertIsNotNone(self.meta(run)["dead_seen_utc"])
        self.assertFalse(pgrep(f"fake pair builder {run}"))
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_DEAD_CONFIRM_S=300)  # same minute: still waiting
        self.assertEqual(self.meta(run)["attempt"], 1)
        m = self.meta(run)
        m["dead_seen_utc"] = (datetime.now(timezone.utc) - timedelta(minutes=11)).isoformat()
        (self.home / "daily/runs" / run / "meta.json").write_text(json.dumps(m))
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_DEAD_CONFIRM_S=300)  # confirmed: restart
        time.sleep(0.5)
        self.assertEqual(self.meta(run)["attempt"], 2)
        self.assertTrue(pgrep(f"fake pair builder {run}"))
        self.assertIsNone(self.meta(run)["dead_seen_utc"])

    def test_a_builder_whose_command_line_mentions_the_supervisor_is_still_alive(self):
        # regression: start-pair.sh puts --deny-tool='write(.../daily_supervisor.py)' on the copilot command line; the supervisor once took that for itself and restarted live builders
        fake = "bash -c 'exec -a \"fake pair builder {runid} --deny-tool=write(~/hermes-run/bin/daily_supervisor.py)\" sleep 900'"
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_START_CMD=fake)
        (run,) = self.runs()
        time.sleep(0.8)
        pid_before = pgrep(f"fake pair builder {run}")
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_START_CMD=fake)
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_START_CMD=fake)
        self.assertEqual(self.meta(run)["attempt"], 1)
        self.assertEqual(pgrep(f"fake pair builder {run}"), pid_before)

    def test_trust_prompt_of_a_fresh_session_is_answered(self):
        fake = "bash -c 'echo \"Do you trust the files in this folder?\"; echo \"1. Yes\"; echo \"2. Yes, and remember\"; read -r x; echo ANSWERED; exec -a \"fake pair builder {runid}\" sleep 900'"
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_START_CMD=fake)
        (run,) = self.runs()
        time.sleep(1.0)
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_START_CMD=fake)
        time.sleep(1.0)
        pane = subprocess.run(["tmux", "-L", self.sock, "capture-pane", "-p", "-t", f"{self.session}:pair-{run}"], capture_output=True, text=True).stdout
        self.assertIn("ANSWERED", pane)

    def test_janitor_closes_only_idle_helper_windows(self):
        t = ["tmux", "-L", self.sock, "new-window", "-d", "-t", f"{self.session}:", "-n"]
        subprocess.run([*t, "gate-old", "bash"], check=True)
        subprocess.run([*t, "busy-job", "sleep 900"], check=True)
        subprocess.run([*t, "rq", "bash"], check=True)
        time.sleep(1.2)
        self.sup(DAILY_IDLE_WINDOW_H=0, DAILY_MAX_PARALLEL=0)
        w = self.windows()
        self.assertNotIn("gate-old", w)  # idle bash, not protected
        self.assertIn("busy-job", w)  # has a running child
        self.assertIn("rq", w)  # protected
        self.assertIn("main", w)

    def test_housekeeping_prunes_only_old_sessions_of_finished_builder_runs(self):
        state = self.home / "state"
        state.mkdir()
        now = time.time()

        def run_dir(name, done_age_days=None):
            d = self.home / "daily/runs" / name
            d.mkdir()
            (d / "meta.json").write_text(json.dumps({"runid": name, "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds")}))
            if done_age_days is not None:
                (d / "DONE").write_text("x")
                os.utime(d / "DONE", (now - done_age_days * 86400,) * 2)

        def session(name, text, age_days=10, lock_pid=None):
            d = state / name
            d.mkdir()
            (d / "events.jsonl").write_text(text)
            (d / "big.bin").write_bytes(b"x" * 1000)
            if lock_pid:
                (d / f"inuse.{lock_pid}.lock").write_text("")
            for p in (d / "events.jsonl", d):
                os.utime(p, (now - age_days * 86400,) * 2)

        def prompt(run):
            return '{"type":"user.message","data":{"content":"You are pair builder %s for the Tool Man channel. Read ..."}}\n' % run

        run_dir("r20261201-0100-1", done_age_days=9)  # finished 9 days ago
        run_dir("r20261217-0100-2", done_age_days=2)  # finished 2 days ago
        run_dir("r20261219-0100-3")                    # still running
        session("old-done", prompt("r20261201-0100-1"))
        session("old-done-2nd-attempt", prompt("r20261201-0100-1"))
        session("recent-activity", prompt("r20261201-0100-1"), age_days=1)
        session("finished-recently", prompt("r20261217-0100-2"))
        session("unfinished-run", prompt("r20261219-0100-3"))
        session("other-agent", '{"type":"user.message","data":{"content":"You are an independent reviewer in the Beekeeper swarm"}}\n')
        session("live-process", prompt("r20261201-0100-1"), lock_pid=os.getpid())
        (self.home / "daily/PAUSE").write_text("")
        env = dict(DAILY_COPILOT_STATE=state, DAILY_SESSION_KEEP_DAYS=7, DAILY_MAX_PARALLEL=0, DAILY_TMP=self.home / "tmp")
        self.sup_hk("--dry-run", **env)
        self.assertEqual(len(list(state.iterdir())), 7)  # a dry run deletes nothing
        self.sup_hk(**env)
        self.assertEqual(sorted(p.name for p in state.iterdir()), sorted(["recent-activity", "finished-recently", "unfinished-run", "other-agent", "live-process"]))
        self.assertIn("old-done", (self.home / "daily/supervisor.log").read_text())

    def test_owner_todo_collects_owner_actions_and_standing_chores(self):
        stamp = lambda days: (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")

        def run(name, log="", status=None, done=False, failed=False, meta=None):
            d = self.home / "daily/runs" / name
            d.mkdir()
            (d / "meta.json").write_text(json.dumps({"runid": name, "created_utc": stamp(0), **(meta or {})}))
            (d / "LOG.md").write_text(log)
            (d / "STATUS.json").write_text(json.dumps(status or {}))
            if done:
                (d / "DONE").write_text("x")
            if failed:
                (d / "FAILED").write_text("x")

        run("r20261219-0100-1", log="- 2026-12-19T19:44:10+00:00 (critics1) fact check; OWNER ACTION: email the video URL to trademark@example.org within 7 days\n- (x) OWNER ACTION: none\n")
        run("r20261219-0100-2", log="- (done) OWNER ACTION: tick the box in the licence form\n", done=True,
            status={"topic": {"name": "Foo"}, "urls": {"video": "https://youtu.be/AAAAAAAAAAA", "short": "https://youtu.be/BBBBBBBBBBB"}, "slots": {"video_at": "2026-12-21 14:00", "short_at": "2026-12-21 16:00"}})
        run("r20261219-0100-3", log="- OWNER ACTION: acked item\n", done=True)
        run("r20261219-0100-4", log="- OWNER ACTION: failed run item\n", failed=True)
        run("r20261201-0100-5", log="- OWNER ACTION: stale item\n", done=True, meta={"done_seen": stamp(20)})
        (self.home / "daily/OWNER-TODO.done").write_text("# comment\nr20261219-0100-3\n")
        self.sup(DAILY_MAX_PARALLEL=0)
        todo = (self.home / "daily/OWNER-TODO.md").read_text()
        self.assertIn("email the video URL to trademark@example.org within 7 days", todo)
        self.assertIn("tick the box in the licence form", todo)
        self.assertIn("video https://youtu.be/AAAAAAAAAAA at 2026-12-21 14:00 IST", todo)
        for hidden in ("acked item", "failed run item", "stale item", "OWNER ACTION: none"):
            self.assertNotIn(hidden, todo)
        self.assertEqual(todo.count("Related video"), 1)  # only the finished, fresh, not acknowledged pair gets the standing Studio chore
        self.assertIn("Owner to-do: 4 open item(s)", (self.home / "daily/STATUS.md").read_text())  # the 3 of the runs + the standing Instagram item
        for needle in ("## Instagram Reels (optional; the factory posts nothing to Instagram until you say so)", "YT_LOGIN_NO_LOGIN=1 ~/hermes-run/bin/yt-login.sh", "flock .ytauto.lock env DISPLAY=$(cat ~/hermes-run/run/yt-login.display) .venv/bin/ytauto ig-login",
                       ".venv/bin/ytauto instagram --dry-run <ytauto job id of a Short>", "`--instagram` added to the `ytauto add` command of bin/upload_piece.py", "append `instagram-login`"):
            self.assertIn(needle, todo)
        with open(self.home / "daily/OWNER-TODO.done", "a") as f:
            f.write("instagram-login\n")  # the owner has read it (or does not want Reels)
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertNotIn("Instagram Reels", (self.home / "daily/OWNER-TODO.md").read_text())
        self.assertIn("Owner to-do: 3 open item(s)", (self.home / "daily/STATUS.md").read_text())

    def test_after_a_reboot_the_session_is_recreated_and_builders_resume(self):
        run = "r20261219-0100-1"
        d = self.home / "daily/runs" / run
        d.mkdir()
        old = (datetime.now(timezone.utc) - timedelta(hours=5)).isoformat(timespec="seconds")
        (d / "meta.json").write_text(json.dumps({"runid": run, "attempt": 3, "created_utc": old, "first_launch_utc": old, "last_launch_utc": old}))
        (d / "STATUS.json").write_text(json.dumps({"stage": "plates"}))
        subprocess.run(["tmux", "-L", self.sock, "kill-server"], check=True)  # what a reboot does to tmux and to the builders
        self.assertEqual(self.windows(), [])
        out = self.sup(DAILY_MAX_PARALLEL=0)
        time.sleep(0.5)
        self.assertIn("create_session", out)
        self.assertIn(f"pair-{run}", self.windows())
        self.assertIn("main", self.windows())
        self.assertFalse((d / "FAILED").exists())  # it had used 3 attempts, but it ran for 5 h before the reboot: that is not a crash loop
        self.assertEqual(self.meta(run)["attempt"], 1)
        self.assertEqual(self.meta(run)["history"][-1]["reason"], "window missing")
        self.assertTrue(pgrep(f"fake pair builder {run}"))

    def test_status_lists_the_pairs_the_factory_has_scheduled(self):
        topics = self.home / "daily/topics.jsonl"
        topics.write_text("\n".join(json.dumps(e) for e in (
            {"op": "claim", "ts": "2026-12-20T01:00:00+00:00", "run": "r1", "name": "Foo", "names": ["foo"], "repo": "o/foo", "category": "hardware-maker", "ai": False},
            {"op": "publish", "ts": "2026-12-20T09:00:00+00:00", "run": "r1", "video_url": "https://youtu.be/AAAAAAAAAAA", "short_url": "https://youtube.com/shorts/BBBBBBBBBBB",
             "video_at": "2026-12-21 14:00", "short_at": "2026-12-21 16:00"})) + "\n")
        self.sup(DAILY_MAX_PARALLEL=0)
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("- Foo (hardware-maker): video https://youtu.be/AAAAAAAAAAA at 2026-12-21 14:00 IST; Short https://youtube.com/shorts/BBBBBBBBBBB at 2026-12-21 16:00 IST", status)

    def priority_file(self, *entries):
        text = "# PRIORITY TOPICS (test)\n# header comment\n\n"
        for eid, status, name in entries:
            text += (f"## {eid} | {status} | {name}\nsource: test\nlane: breaking      format: transformation (the reference)      category: dev-tools      ai: no\n"
                     f"repo: o/{name.lower()}\n\n### Facts\n1. a fact with a | pipe\n\n")
        (self.home / "daily/PRIORITY-TOPICS.md").write_text(text)

    def age_run(self, run, hours, stage):
        d = self.home / "daily/runs" / run
        m = self.meta(run)
        m["first_launch_utc"] = (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()
        (d / "meta.json").write_text(json.dumps(m))
        (d / "STATUS.json").write_text(json.dumps({"stage": stage}))

    def test_an_open_priority_entry_starts_one_breaking_builder_outside_max_parallel(self):
        self.priority_file(("P1", "OPEN", "Alpha"), ("P2", "OPEN", "Beta"))
        out = self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("launch_breaking", out)
        (run,) = self.runs()  # one breaking builder although normal launches are switched off
        m = self.meta(run)
        self.assertEqual((m["lane"], m["priority_entry"]), ("breaking", "P1"))
        text = (self.home / "daily/PRIORITY-TOPICS.md").read_text()
        self.assertIn(f"## P1 | CLAIMED {run} | Alpha", text)
        self.assertIn("1. a fact with a | pipe", text)  # the body of the entry is untouched
        time.sleep(0.5)
        env = Path(f"/proc/{pgrep(f'^fake pair builder {run}')[0]}/environ").read_bytes().split(b"\0")  # the exec'd builder itself, not the tmux shell around it
        self.assertTrue(b"PAIR_LANE=breaking" in env and b"PAIR_PRIORITY_ENTRY=P1" in env, "the builder did not get its lane in the environment")  # never print the environment
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertEqual(self.runs(), [run])  # P2 waits: one breaking run at a time
        self.assertIn("## P2 | OPEN | Beta", (self.home / "daily/PRIORITY-TOPICS.md").read_text())
        (self.home / "daily/runs" / run / "DONE").write_text("x")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertEqual(len(self.runs()), 2)  # the next entry starts when the first breaking run is finished
        self.assertRegex((self.home / "daily/PRIORITY-TOPICS.md").read_text(), r"## P2 \| CLAIMED r\S+ \| Beta")

    def test_the_breaking_run_takes_the_one_builder_seat_and_the_normal_run_waits(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=1)
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        self.assertEqual(self.meta(run)["lane"], "breaking")
        (self.home / "daily/runs" / run / "DONE").write_text("x")
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertEqual(len(self.runs()), 2)  # now the normal builder
        self.priority_file(("P2", "OPEN", "Beta"))
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertEqual(len(self.runs()), 2)  # and a new entry waits for it
        self.assertIn("breaking lane waiting: a builder is running", (self.home / "daily/STATUS.md").read_text())

    def test_a_short_only_run_has_the_shorter_box(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        (self.home / "daily/runs" / run / "meta.json").write_text(json.dumps(dict(self.meta(run), lane="short")))
        self.age_run(run, 21, "plates")
        self.sup(DAILY_MAX_PARALLEL=0, DAILY_TIMEBOX_H=30)  # a pair would still have 9 h
        self.assertIn("time-box of 20 h", (self.home / "daily/runs" / run / "REASON.txt").read_text())

    def test_a_long_video_run_has_the_longer_box(self):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        (self.home / "daily/runs" / run / "meta.json").write_text(json.dumps(dict(self.meta(run), lane="long")))
        self.age_run(run, 40, "voice")
        self.sup(DAILY_MAX_PARALLEL=0)  # DAILY_TIMEBOX_H is 20 here: a pair would have failed long ago
        self.assertFalse((self.home / "daily/runs" / run / "FAILED").exists())
        self.age_run(run, 49, "voice")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("time-box of 48 h", (self.home / "daily/runs" / run / "REASON.txt").read_text())

    def test_a_failed_breaking_run_gives_its_entry_back_once_then_it_is_skipped(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=0)
        (r1,) = self.runs()
        self.age_run(r1, 15, "plates")  # past the 14 h box
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertTrue((self.home / "daily/runs" / r1 / "FAILED").exists())
        self.assertIn("time-box of 14 h", (self.home / "daily/runs" / r1 / "REASON.txt").read_text())
        (r2,) = [r for r in self.runs() if r != r1]  # re-opened and started again: attempt 2 of 2
        self.assertIn(f"## P1 | CLAIMED {r2} | Alpha", (self.home / "daily/PRIORITY-TOPICS.md").read_text())
        self.age_run(r2, 15, "plates")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertEqual(len(self.runs()), 2)  # no third run
        self.assertRegex((self.home / "daily/PRIORITY-TOPICS.md").read_text(), r"## P1 \| SKIPPED [^|]*failed 2 times\) \| Alpha")
        self.assertFalse((self.home / "daily/ALERT.md").exists())  # breaking failures have their own rule: no 2-failures alert

    def test_a_breaking_run_in_a_late_stage_or_with_a_render_queued_may_pass_its_14_hour_box(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=0)
        (run,) = self.runs()
        d = self.home / "daily/runs" / run
        self.age_run(run, 15, "render")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertFalse((d / "FAILED").exists())  # 15 h > 14 h, but it is rendering: failing it would throw the night's renders away
        self.age_run(run, 15, "critics1")
        (d / "STATUS.json").write_text(json.dumps({"stage": "critics1", "episodes": ["ep-b"]}))
        self.queue_job("ep-b", "queued", 30)
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertFalse((d / "FAILED").exists())  # an early stage, but one of its renders is in the queue
        self.age_run(run, 20.5, "render")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("time-box of 20 h", (d / "REASON.txt").read_text())  # 14 h + 6 h in a late stage

    def test_an_early_stage_keeps_the_hard_14_hour_box(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=0)
        (run,) = self.runs()
        self.age_run(run, 14.5, "look")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("time-box of 14 h", (self.home / "daily/runs" / run / "REASON.txt").read_text())

    def test_the_upload_grace_comes_on_top_of_the_late_extension_and_the_cap_holds(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=0)
        (run,) = self.runs()
        d = self.home / "daily/runs" / run
        self.age_run(run, 21.5, "upload")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertFalse((d / "FAILED").exists())  # 14 + 6 + 2 = 22 h while it is uploading
        # a bigger late extension cannot push the box past the hard cap of 22 h
        self.sup(DAILY_MAX_PARALLEL=0, DAILY_BREAKING_LATE_EXTRA_H=40)
        self.assertFalse((d / "FAILED").exists())
        self.age_run(run, 22.5, "upload")
        self.sup(DAILY_MAX_PARALLEL=0, DAILY_BREAKING_LATE_EXTRA_H=40)
        self.assertIn("time-box of 22 h", (d / "REASON.txt").read_text())

    def test_status_shows_the_effective_box_of_a_breaking_run(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=0)
        (run,) = self.runs()
        self.age_run(run, 3, "plates")
        self.sup(DAILY_MAX_PARALLEL=0)
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn(f"- breaking run {run} for P1: stage plates, age 3.0 h of 14 h", status)
        self.assertIn(f"box ends", status)
        self.age_run(run, 3, "render")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("age 3.0 h of 20 h", (self.home / "daily/STATUS.md").read_text())

    # --- box guard: a normal run close to the end of its time-box must not starve behind the breaking lane in the render queue
    def queue_job(self, episode, status="queued", prio=50):
        (self.home / "queue/jobs" / f"{episode}.json").write_text(json.dumps({"episode": episode, "status": status, "prio": prio, "added": "2026-12-20T10:00:00+0530", "note": ""}))

    def job(self, episode):
        return json.loads((self.home / "queue/jobs" / f"{episode}.json").read_text())

    def box_events(self):
        p = self.home / "daily/supervisor.log"
        return [json.loads(l) for l in p.read_text().splitlines() if '"box_guard"' in l] if p.exists() else []

    def normal_run_with_renders(self, hours, stage="render", jobs=(("ep-a", "running", 50), ("ep-a-short", "queued", 51))):
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = [r for r in self.runs() if self.meta(r).get("lane", "evergreen") == "evergreen"]
        self.age_run(run, hours, stage)
        (self.home / "daily/runs" / run / "STATUS.json").write_text(json.dumps({"stage": stage, "episodes": [j[0] for j in jobs]}))
        for ep, status, prio in jobs:
            self.queue_job(ep, status, prio)
        return run

    def test_box_guard_lifts_the_renders_of_a_normal_run_with_less_than_8_hours_left(self):
        self.queue_job("ep-other", "queued", 50)  # somebody else's job
        run = self.normal_run_with_renders(23)  # a late stage: box 30 h, 7 h left
        out = self.sup(DAILY_MAX_PARALLEL=1)
        self.assertIn("box_guard", out)
        self.assertEqual((self.job("ep-a")["prio"], self.job("ep-a-short")["prio"], self.job("ep-other")["prio"]), (29, 29, 50))  # the running job is protected too
        self.assertIn("box_guard prio 50->29", self.job("ep-a")["note"])
        (ev,) = self.box_events()
        self.assertEqual((ev["run"], ev["limit_h"], ev["prio"], sorted(m["episode"] for m in ev["moved"])), (run, 30.0, 29, ["ep-a", "ep-a-short"]))
        self.assertIn("box_guard", (self.home / "daily/runs" / run / "SUPERVISOR.log").read_text())
        self.assertNotIn("box_guard", self.sup(DAILY_MAX_PARALLEL=1))  # at 29 nothing changes: one log line per job
        self.assertEqual(len(self.box_events()), 1)

    def test_box_guard_leaves_a_run_alone_while_it_has_time_or_nothing_to_render(self):
        run = self.normal_run_with_renders(10)  # 20 h left
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertEqual((self.job("ep-a")["prio"], self.job("ep-a-short")["prio"]), (50, 51))
        self.age_run(run, 23, "render")
        (self.home / "daily/runs" / run / "STATUS.json").write_text(json.dumps({"stage": "render", "episodes": ["ep-a", "ep-a-short"]}))
        self.queue_job("ep-a", "done", 50)
        self.queue_job("ep-a-short", "held", 51)  # a job that is finished or held has no queued parts
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertEqual((self.job("ep-a")["prio"], self.job("ep-a-short")["prio"]), (50, 51))
        self.assertEqual(self.box_events(), [])

    def test_box_guard_never_touches_the_breaking_lane(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=0)
        (run,) = self.runs()
        self.age_run(run, 19, "render")  # 1 h of its 20 h box left
        (self.home / "daily/runs" / run / "STATUS.json").write_text(json.dumps({"stage": "render", "episodes": ["ep-b"]}))
        self.queue_job("ep-b", "queued", 30)
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertEqual(self.job("ep-b")["prio"], 30)
        self.assertEqual(self.box_events(), [])

    def test_the_breaking_lane_waits_for_memory_and_for_pause(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        out = self.sup(DAILY_MAX_PARALLEL=0, DAILY_BREAKING_MIN_MEM_GB=99999)
        self.assertEqual(self.runs(), [])
        self.assertIn("breaking_blocked", out)
        (self.home / "daily/PAUSE").write_text("")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertEqual(self.runs(), [])
        self.assertIn("breaking lane waiting: PAUSE", (self.home / "daily/STATUS.md").read_text())

    def test_status_shows_the_quotas_and_the_kill_switches(self):
        (self.home / "daily/NO-BUMP").write_text("")
        self.sup(DAILY_MAX_PARALLEL=0)
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("quotas: claims by lane in the last 24 h", status)
        self.assertIn("the next builder owes a TREND topic and a TRANSFORMATION video", status)
        self.assertIn("kill switches set: NO-BUMP", status)

    def test_status_and_owner_todo_follow_the_sound_remix(self):
        self.sup(DAILY_MAX_PARALLEL=0)
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("sound re-mix of the scheduled pieces: not started (no daily/replace.json); SOUND-READY not yet", status)
        (self.home / "daily/SOUND-READY").write_text("ready")
        recent = (datetime.now(timezone.utc) - timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
        old = (datetime.now(timezone.utc) - timedelta(hours=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
        (self.home / "daily/replace.json").write_text(json.dumps({"version": 1, "uploads": [recent, recent, old], "fails_in_a_row": 1, "pieces": {
            "a": {"state": "done"}, "b": {"state": "done"}, "c": {"state": "scheduled_new"}, "d": {"state": "pending"}, "e": {"state": "skipped"}}}))
        (self.home / "daily/NO-REPLACE").write_text("")
        (self.home / "daily/SOUND-OWNER-TODO.md").write_text("- ladybird: delete the PRIVATE duplicates in Studio when you like: -KoOo8d6u10 (video) and 7UDBRMDV_Vo (Short).\nnot an item\n")
        self.sup(DAILY_MAX_PARALLEL=0)
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("sound re-mix of the scheduled pieces: 2 of 5 replaced by their sparse version, 1 in between, left as they were: e; 2 of 8 replacement uploads in the last 24 h, 1 failure(s) in a row; STOPPED (daily/NO-REPLACE); SOUND-READY yes", status)
        self.assertIn("kill switches set: NO-REPLACE", status)
        todo = (self.home / "daily/OWNER-TODO.md").read_text()
        self.assertIn("## Sound re-mix", todo)
        self.assertIn("- ladybird: delete the PRIVATE duplicates in Studio when you like: -KoOo8d6u10 (video) and 7UDBRMDV_Vo (Short).", todo)
        self.assertNotIn("not an item", todo)

    def test_low_memory_closes_idle_helper_windows_but_nothing_else(self):
        t = ["tmux", "-L", self.sock, "new-window", "-d", "-t", f"{self.session}:", "-n"]
        subprocess.run([*t, "gate-old", "bash"], check=True)
        subprocess.run([*t, "busy-job", "sleep 900"], check=True)
        subprocess.run([*t, "rq", "bash"], check=True)
        time.sleep(1.2)
        self.sup(DAILY_MAX_PARALLEL=0)  # enough memory: nothing is closed
        self.assertIn("gate-old", self.windows())
        self.sup(DAILY_MAX_PARALLEL=0, DAILY_LOW_MEM_GB=99999, DAILY_LOW_MEM_IDLE_MIN=0)
        w = self.windows()
        self.assertNotIn("gate-old", w)
        self.assertIn("busy-job", w)
        self.assertIn("rq", w)
        self.assertIn("main", w)

    def trend_env(self, world="world"):
        import sys as _sys
        _sys.path.insert(0, str(Path(__file__).resolve().parent))
        import trend_world as W
        W.build_world(self.home / "world", datetime.now(timezone.utc))
        return dict(DAILY_NO_TREND=0, TREND_OFFLINE_DIR=self.home / world, DAILY_MAX_PARALLEL=0)

    def test_the_trend_scan_runs_at_once_then_every_three_hours_and_a_breaking_top_candidate_becomes_an_entry(self):
        env = self.trend_env()
        out = self.sup(**env)
        self.assertIn('"event": "trend_scan"', out)
        self.assertIn('"event": "auto_priority"', out)
        trends = json.loads((self.home / "daily/trends.json").read_text())
        self.assertEqual(trends["candidates"][0]["repo"], "alpha/breaker")
        self.assertTrue((self.home / "daily/TRENDS.md").exists())
        text = (self.home / "daily/PRIORITY-TOPICS.md").read_text()
        self.assertRegex(text, r"## P1 \| CLAIMED r\S+ \| breaker \(alpha/breaker\)")  # appended OPEN, launched by the breaking lane in the same pass
        self.assertIn("auto: true", text)
        self.assertIn("HN 722 points", text)
        self.assertNotIn("RADIO / SPECTRUM", text)  # an ordinary project carries no radio rule
        (run,) = self.runs()
        self.assertEqual(self.meta(run)["lane"], "breaking")
        again = self.sup(**env)
        self.assertNotIn('"event": "trend_scan"', again)  # fresh: no second scan within 3 h
        old = time.time() - 4 * 3600
        os.utime(self.home / "daily/trends.json", (old, old))
        third = self.sup(**env)
        self.assertIn('"event": "trend_scan"', third)  # three hours are over
        self.assertNotIn('"event": "auto_priority"', third)  # a breaking run started less than 24 h ago, and the repo already has its entry
        self.assertEqual((self.home / "daily/PRIORITY-TOPICS.md").read_text().count("## P"), 1)  # still one entry: no second one for the same repo or within 24 h

    def test_auto_priority_respects_its_kill_switch_and_an_open_entry(self):
        env = self.trend_env()
        (self.home / "daily/NO-TREND-AUTO").write_text("")
        out = self.sup(**env)
        self.assertIn('"event": "trend_scan"', out)
        self.assertFalse((self.home / "daily/PRIORITY-TOPICS.md").exists())  # no entry, nothing launched
        self.assertEqual(self.runs(), [])
        (self.home / "daily/NO-TREND-AUTO").unlink()
        self.priority_file(("P1", "OPEN", "Waiting"))
        (self.home / "daily/PAUSE").write_text("")  # keeps the open entry open
        self.sup(**env)
        self.assertEqual((self.home / "daily/PRIORITY-TOPICS.md").read_text().count("## P"), 1)  # an OPEN entry already waits: nothing is added
        self.assertIn("## P1 | OPEN | Waiting", (self.home / "daily/PRIORITY-TOPICS.md").read_text())

    def test_an_auto_priority_for_a_radio_project_carries_the_radio_rule(self):
        env = self.trend_env()
        hn = json.loads((self.home / "world/hn.json").read_text())
        hn["hits"][0]["title"] = "Alpha Breaker: LTE on a $5 ESP32-S3, no modem chip, no SIM card"  # the breaking top candidate of the offline world now mentions LTE
        (self.home / "world/hn.json").write_text(json.dumps(hn))
        self.sup(**env)
        text = (self.home / "daily/PRIORITY-TOPICS.md").read_text()
        self.assertRegex(text, r"## P1 \| CLAIMED r\S+ \| breaker \(alpha/breaker\)")  # still launched: the builder decides, the entry carries the rule
        self.assertIn("RADIO / SPECTRUM project (it can transmit): RUNBOOK section 3 step 3a", text)
        self.assertIn("SKIP this entry if it cannot be framed safely", text)

    def test_a_dead_network_does_not_hurt_the_supervisor(self):
        out = self.sup(DAILY_NO_TREND=0, TREND_OFFLINE_DIR=self.home / "no-world", DAILY_MAX_PARALLEL=0)
        self.assertIn('"event": "trend_scan"', out)
        self.assertIn('"ok": false', out)
        self.assertFalse((self.home / "daily/PRIORITY-TOPICS.md").exists())
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("trend scan", status)
        self.assertIn("errors this pass: none", status)

    def test_dry_run_changes_nothing(self):
        out = self.sup("--dry-run")
        self.assertIn("would_launch_run", out)
        self.assertEqual(self.runs(), [])
        self.assertFalse([w for w in self.windows() if w.startswith("pair-")])

    def test_factory_view_window_is_kept_alive(self):
        (self.home / "bin").mkdir()
        (self.home / "bin/factory_view.sh").write_text("#!/usr/bin/env bash\necho factory view\n")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("factory", self.windows())
        subprocess.run(["tmux", "-L", self.sock, "kill-window", "-t", f"{self.session}:factory"], check=True)
        self.assertNotIn("factory", self.windows())
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("factory", self.windows())  # re-created on the next pass

    def test_the_sound_replace_driver_is_kept_alive_while_a_pair_is_unfinished(self):
        marker, switch = self.home / "daily/REPLACE-DRIVER", self.home / "daily/NO-REPLACE"
        journal = self.home / "daily/replace.json"
        journal.write_text(json.dumps({"pieces": {"ep-a": {"pair": "cloudlab", "state": "pending"}, "ep-b": {"pair": "ladybird", "state": "done"}}}))
        fake = {"DAILY_REPLACE_CMD": "bash -c 'exec -a \"bash /fake/replace_pairs.sh cloudlab\" sleep 900'", "DAILY_MAX_PARALLEL": 0}

        def driver():
            return pgrep(r"^bash /fake/replace_pairs\.sh cloudlab 900$")  # the sleeper's own command line: the window's shell also names the script

        try:
            self.sup(**fake)
            self.assertNotIn("replace", self.windows())  # no marker: nobody asked for a driver
            marker.write_text("ladybird cloudlab")
            self.sup(**fake)
            self.assertIn("replace", self.windows())
            first = driver()
            self.assertEqual(len(first), 1)  # only the pair that is unfinished is the driver's business, and one copy of it
            self.sup(**fake)
            self.assertEqual(driver(), first)  # alive: not started again
            os.kill(first[0], signal.SIGKILL)
            time.sleep(0.5)
            self.sup(**fake)
            again = driver()
            self.assertEqual(len(again), 1)
            self.assertNotEqual(again, first)  # died (a reboot, a kill): started again
            os.kill(again[0], signal.SIGKILL)
            time.sleep(0.5)
            switch.write_text("stop")
            self.sup(**fake)
            self.assertEqual(driver(), [])  # the kill switch of the operation wins
            switch.unlink()
            journal.write_text(json.dumps({"pieces": {"ep-a": {"pair": "cloudlab", "state": "done"}}}))
            self.sup(**fake)
            self.assertEqual(driver(), [])
            self.assertFalse(marker.exists())  # nothing left to do: the request goes away by itself
        finally:
            for pid in pgrep(r"^bash /fake/replace_pairs\.sh cloudlab 900$"):
                os.kill(pid, signal.SIGKILL)

    def test_an_upload_the_channel_guard_postponed_is_shown_and_alerted_after_an_hour(self):
        con = sqlite3.connect(self.db)
        con.execute("ALTER TABLE jobs ADD COLUMN last_error TEXT")
        con.execute("CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT, ts TEXT, status TEXT, message TEXT)")
        con.execute("INSERT INTO jobs (id, status, last_error) VALUES ('20261222-aaaaaa', 'ready', 'upload postponed: the browser is on channel UCx')")
        ago = lambda minutes: (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()
        for minutes, message in ((200, "queued"), (80, "uploading, scheduled for X"), (80, "upload postponed: first"),
                                 (10, "uploading, scheduled for X"), (10, "upload postponed: again")):
            con.execute("INSERT INTO events (job_id, ts, status, message) VALUES ('20261222-aaaaaa', ?, 'ready', ?)", (ago(minutes), message))
        con.commit()
        self.sup(DAILY_MAX_PARALLEL=0)
        status, alert = self.home / "daily/STATUS.md", self.home / "daily/ALERT.md"
        self.assertIn("channel guard: 1 upload(s) waiting since", status.read_text())
        self.assertIn("CHANNEL GUARD: 1 upload(s) (20261222-aaaaaa)", alert.read_text())  # waiting since the first postponement, 80 min ago
        con.execute("DELETE FROM events WHERE id <= 3")  # only the episode that started 10 minutes ago is left
        con.commit()
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("channel guard: 1 upload(s) waiting since", status.read_text())
        self.assertFalse(alert.exists(), alert.exists() and alert.read_text())  # a short wait is reported, not alerted
        con.execute("UPDATE jobs SET status = 'done', last_error = NULL")
        con.commit()
        con.close()
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("channel guard (every write goes to Tool Man): no upload is waiting", status.read_text())

    # --- disk-pressure cleanup: the free-space thresholds are forced from outside (DAILY_DISK_TIER_A_GB=1e9 means "the disk is always below it"); the base env switches the tiers off
    TIERS_A = dict(DAILY_DISK_TIER_A_GB=1e9)
    TIERS_AB = dict(DAILY_DISK_TIER_A_GB=1e9, DAILY_DISK_TIER_B_GB=1e9)
    TIERS_ABC = dict(DAILY_DISK_TIER_A_GB=1e9, DAILY_DISK_TIER_B_GB=1e9, DAILY_DISK_TIER_C_GB=1e9)
    LEFTOVERS = ("out/picture_parts", "frames", "out/final_v2.mp4", "out/picture_v2.mp4")

    def pressure_world(self):
        """a sandbox with everything the tiers may or may not take: builder transcripts, runs with scratch, pieces with render leftovers and ytauto jobs, /tmp junk, a research cache
        and (outside ~/hermes-run) a model cache that nothing may touch. Returns the env that points the supervisor at it."""
        h, now = self.home, time.time()
        state, tmp, uhome = h / "state", h / "tmp", h / "uhome"
        for d in (state, tmp, uhome / ".cache/huggingface/hub", uhome / ".npm/_cacache", uhome / "precious"):
            d.mkdir(parents=True)
        con = sqlite3.connect(self.db)

        def age(p, hours):
            os.utime(p, (now - hours * 3600,) * 2)

        def blob(path, mb):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b"x" * int(mb * 1_000_000))

        def run_dir(name, done_h=None, failed_h=None, episodes=()):
            d = h / "daily/runs" / name
            d.mkdir()
            (d / "meta.json").write_text(json.dumps({"runid": name, "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds")}))
            (d / "STATUS.json").write_text(json.dumps({"stage": "done" if done_h is not None else "render", "episodes": list(episodes)}))
            for keep in ("FACTS.md", "LOG.md", "reviews/critic.md", "publish/title.txt"):
                (d / keep).parent.mkdir(exist_ok=True)
                (d / keep).write_text("keep")
            blob(d / "scratch/frames.bin", 3)
            blob(d / "scratch2/more.bin", 1)
            for flag, hours in (("DONE", done_h), ("FAILED", failed_h)):
                if hours is not None:
                    (d / flag).write_text("x")
                    age(d / flag, hours)

        def session(name, text, age_h, lock=False):
            d = state / name
            d.mkdir()
            (d / "events.jsonl").write_text(text)
            blob(d / "big.bin", 3)
            if lock:
                (d / f"inuse.{os.getpid()}.lock").write_text("")
            for p in (d / "events.jsonl", d):
                age(p, age_h)

        def prompt(run):
            return '{"type":"user.message","data":{"content":"You are pair builder %s for the Tool Man channel. Read ..."}}\n' % run

        def piece(ep, job, verify, hours_ago, work_copy=True):  # hours_ago > 0: public that long, < 0: scheduled that far ahead
            e = h / "Hermes/Motion_as_kit/episodes" / ep
            (e / "publish").mkdir(parents=True)
            (e / "publish/metadata.json").write_text(json.dumps({"title": f"Title of {ep}"}))
            for rel in self.LEFTOVERS:
                blob(e / rel, 1)
            blob(e / "out/final.mp4", 2)
            wd = h / "Hermes/yt-automation/work" / job
            wd.mkdir(parents=True)
            (wd / "metadata.json").write_text(json.dumps({"title": f"Title of {ep}"}))
            if work_copy:
                blob(wd / "final.mp4", 2)
            at = datetime.now(timezone.utc) - timedelta(hours=hours_ago)
            con.execute("INSERT INTO jobs (id, status, publish_at, hints_json) VALUES (?,?,?,?)", (job, "done", at.isoformat(), json.dumps({"_verify": {"state": verify}})))

        run_dir("r20261201-0100-1", done_h=10, episodes=["ep-public8"])
        run_dir("r20261201-0100-2", done_h=10, episodes=["ep-sched", "ep-sched-nocopy"])
        run_dir("r20261220-0100-4", done_h=3, episodes=["ep-public3"])
        run_dir("r20261201-0100-5", failed_h=10)
        run_dir("r20261219-0100-3", episodes=["ep-live"])
        session("s-done-old", prompt("r20261201-0100-1"), 8)
        session("s-done-old2", prompt("r20261201-0100-2"), 9)
        session("s-failed-old", prompt("r20261201-0100-5"), 8)
        session("s-done-recent", prompt("r20261220-0100-4"), 8)  # its run finished only 3 h ago
        session("s-recent-activity", prompt("r20261201-0100-1"), 2)
        session("s-live", prompt("r20261219-0100-3"), 20)
        session("s-lock", prompt("r20261201-0100-1"), 20, lock=True)  # a process still holds it
        session("s-producer", '{"type":"user.message","data":{"content":"You are the autonomous producer for the Tool Man (@tooladay) channel on this VM."}}\n', 20)
        session("s-tailgate", '{"type":"user.message","data":{"content":"You are the Tailgate release agent"}}\n', 20)
        piece("ep-public8", "j-pub8", "Public", 8)
        piece("ep-public3", "j-pub3", "Public", 3)
        piece("ep-sched", "j-sched", "Scheduled", -20)
        piece("ep-sched-nocopy", "j-nocopy", "Scheduled", -20, work_copy=False)
        piece("ep-live", "j-live", "Scheduled", -20)  # belongs to a run that is still building
        piece("ep-orphan", "j-orphan", "Scheduled", -20)  # belongs to no run
        piece("ep-rerender", "j-rerender", "Public", 8)  # public long enough, but a fix is rendering right now
        self.queue_job("ep-rerender", "running", 30)
        con.commit()
        con.close()
        for name, hours in (("st_old", 8), ("st_busy", 8), ("rehearsal", 8), ("pytest-of-bob", 8), ("node-compile-cache", 8), ("pm_old", 8), ("unrelated", 8), ("st_new", 1)):
            blob(tmp / name / "f.bin", 1)
            age(tmp / name / "f.bin", hours)
            if name == "st_busy":
                blob(tmp / name / "live.bin", 1)  # touched just now: somebody works in it
            age(tmp / name, hours)
        blob(uhome / "precious/irreplaceable.bin", 1)
        (tmp / "pm_link").symlink_to(uhome / "precious")
        os.utime(tmp / "pm_link", (now - 8 * 3600,) * 2, follow_symlinks=False)  # as old as the junk, but a link into somebody's data
        blob(h / "daily/cache/old/r.json", 1)
        age(h / "daily/cache/old", 30)
        blob(h / "daily/cache/fresh/r.json", 1)
        blob(uhome / ".cache/huggingface/hub/model.bin", 12)
        blob(uhome / ".npm/_cacache/x", 2)
        (h / "daily/PAUSE").write_text("")
        return dict(DAILY_MAX_PARALLEL=0, DAILY_COPILOT_STATE=state, DAILY_TMP=tmp, DAILY_USER_HOME=uhome)

    def assertGone(self, *paths):
        for p in paths:
            self.assertFalse(os.path.lexists(p), f"should be gone: {p}")

    def assertKept(self, *paths):
        for p in paths:
            self.assertTrue(os.path.lexists(p), f"should still exist: {p}")

    def pressure_events(self, kind="disk_pressure"):
        p = self.home / "daily/supervisor.log"
        return [e for e in (json.loads(l) for l in p.read_text().splitlines()) if e.get("event") == kind] if p.exists() else []

    def pressure_paths(self):
        """(tier A items, tier B items, what must never go) of pressure_world()"""
        h = self.home
        S = lambda n: h / "state" / n
        EP = lambda n, *rel: [h / "Hermes/Motion_as_kit/episodes" / n / r for r in (rel or self.LEFTOVERS)]
        T = lambda n: h / "tmp" / n
        R = lambda r, *n: h / "daily/runs" / r / Path(*n)
        a = [S("s-done-old"), S("s-done-old2"), S("s-failed-old"), R("r20261201-0100-1", "scratch"), R("r20261201-0100-1", "scratch2"), R("r20261201-0100-2", "scratch"),
             R("r20261220-0100-4", "scratch"), *EP("ep-public8")]
        b = [*EP("ep-sched"), T("st_old"), T("rehearsal"), T("pytest-of-bob"), T("node-compile-cache"), T("pm_old"), h / "daily/cache/old"]
        never = [S("s-done-recent"), S("s-recent-activity"), S("s-live"), S("s-lock"), S("s-producer"), S("s-tailgate"),  # too young, alive, or somebody else's agent
                 R("r20261219-0100-3", "scratch"), R("r20261201-0100-5", "scratch"),  # scratch of a live and of a FAILED run
                 *EP("ep-public3"), *EP("ep-sched-nocopy"), *EP("ep-live"), *EP("ep-orphan"), *EP("ep-rerender"), T("st_new"), T("st_busy"), T("unrelated"), T("pm_link"), h / "uhome/precious/irreplaceable.bin",
                 h / "daily/cache/fresh", h / "uhome/.cache/huggingface/hub/model.bin", h / "uhome/.npm/_cacache/x",
                 *[x for n in ("ep-public8", "ep-public3", "ep-sched", "ep-sched-nocopy", "ep-live", "ep-orphan") for x in EP(n, "out/final.mp4")],  # the finals
                 *[h / "Hermes/yt-automation/work" / j / "final.mp4" for j in ("j-pub8", "j-sched", "j-live", "j-orphan")],  # the uploaded copies
                 *[R(r, k) for r in ("r20261201-0100-1", "r20261201-0100-2", "r20261220-0100-4") for k in ("FACTS.md", "LOG.md", "STATUS.json", "reviews/critic.md", "publish/title.txt")]]
        return a, b, never

    def test_the_pressure_tiers_escalate_and_take_only_what_the_owner_listed(self):
        env = self.pressure_world()
        a, b, never = self.pressure_paths()
        self.sup_hk(**env)  # plenty of disk (thresholds 0): nothing at all is taken although it is all old enough
        self.assertKept(*a, *b, *never)
        self.assertEqual(self.pressure_events(), [])
        self.sup_hk(**env, **self.TIERS_A)  # TIER A
        self.assertGone(*a)
        self.assertKept(*b, *never)
        (ev,) = self.pressure_events()
        self.assertEqual(ev["tiers"], "A")
        self.assertEqual({i["tier"] for i in ev["items"]}, {"A"})
        self.assertEqual(ev["freed_mb"], sum(i["mb"] for i in ev["items"]))
        by_item = {Path(i["item"]).name: i for i in ev["items"]}
        self.assertEqual(by_item["s-done-old"]["mb"], 3)  # MB freed per item
        self.assertIn("r20261201-0100-1", by_item["s-done-old"]["why"])
        self.assertEqual(by_item["picture_parts"]["mb"], 1)
        self.assertEqual(by_item["scratch"]["mb"], 3)
        self.assertIn("free_gb_before", ev)
        self.assertIn("free_gb_after", ev)
        self.assertIn('"tiers": "A"', (self.home / "daily/STATUS.md").read_text())
        self.sup_hk(**env, **self.TIERS_AB)  # TIER B on top
        self.assertGone(*a, *b)
        self.assertKept(*never)
        ev = self.pressure_events()[-1]
        self.assertEqual((ev["tiers"], {i["tier"] for i in ev["items"]}), ("AB", {"B"}))
        self.assertTrue(any(i["item"].endswith("daily/cache") and "1 research cache entries" in i["why"] for i in ev["items"]))  # the cache files are one line
        self.assertTrue(any("ep-sched-nocopy" in s for s in ev["skipped"]))  # no ytauto copy of the upload: left alone, and said so
        self.sup_hk(**env, **self.TIERS_AB)
        self.assertEqual(len(self.pressure_events()), 2)  # nothing left to take: no new event every ten minutes

    def test_under_pressure_the_upload_copy_of_a_long_public_piece_goes_and_its_final_stays(self):
        env = self.pressure_world()
        h = self.home
        con = sqlite3.connect(self.db)
        for ep, job, copy in (("ep-old", "j-old", b"x"), ("ep-differs", "j-differs", b"y")):  # public 40 h; the second copy is not its final
            e = h / "Hermes/Motion_as_kit/episodes" / ep
            (e / "publish").mkdir(parents=True)
            (e / "publish/metadata.json").write_text(json.dumps({"title": f"Title of {ep}"}))
            (e / "out").mkdir()
            (e / "out/final.mp4").write_bytes(b"x" * 2_000_000)
            wd = h / "Hermes/yt-automation/work" / job
            wd.mkdir(parents=True)
            (wd / "metadata.json").write_text(json.dumps({"title": f"Title of {ep}"}))
            (wd / "final.mp4").write_bytes(copy * 2_000_000)
            at = datetime.now(timezone.utc) - timedelta(hours=40)
            con.execute("INSERT INTO jobs (id, status, publish_at, hints_json) VALUES (?,?,?,?)", (job, "done", at.isoformat(), json.dumps({"_verify": {"state": "Public"}})))
        con.commit()
        con.close()
        self.sup_hk(**env, **self.TIERS_A)
        W = lambda j, f: h / "Hermes/yt-automation/work" / j / f
        self.assertGone(W("j-old", "final.mp4"))
        self.assertKept(h / "Hermes/Motion_as_kit/episodes/ep-old/out/final.mp4", W("j-old", "metadata.json"), W("j-differs", "final.mp4"), W("j-pub8", "final.mp4"))  # 8 h public: kept

    def test_tier_c_puts_the_top_10_space_users_into_alert_md_and_it_clears_again(self):
        env = self.pressure_world()
        a, b, never = self.pressure_paths()
        self.sup_hk(**env, **self.TIERS_ABC)
        self.assertGone(*a, *b)
        self.assertKept(*never)
        top = json.loads((self.home / "daily/disk-top.json").read_text())["top"]
        self.assertTrue(0 < len(top) <= 10)
        self.assertEqual([t["mb"] for t in top], sorted((t["mb"] for t in top), reverse=True))
        self.assertEqual(top[0]["path"], str(self.home / "uhome/.cache/huggingface"))
        self.assertGreaterEqual(top[0]["mb"], 12)
        alert = (self.home / "daily/ALERT.md").read_text()
        self.assertIn("DISK CRITICAL", alert)
        self.assertIn("~/.cache/huggingface 12", alert)
        self.assertNotIn("disk_top", (self.home / "daily/STATUS.md").read_text())  # the status line stays short
        self.assertIn("C", self.pressure_events()[-1]["tiers"])
        self.sup_hk(**env)  # the disk is fine again: the alert goes away and the end of the pressure is logged
        self.assertFalse((self.home / "daily/ALERT.md").exists())
        self.assertEqual(len(self.pressure_events("disk_pressure_over")), 1)

    def test_a_dry_run_of_the_pressure_tiers_lists_everything_and_removes_nothing(self):
        env = self.pressure_world()
        a, b, never = self.pressure_paths()
        out = self.sup_hk("--dry-run", **env, **self.TIERS_ABC)
        self.assertKept(*a, *b, *never)
        (line,) = [l for l in out.splitlines() if l.startswith("[dry-run]") and '"event": "disk_pressure"' in l]
        ev = json.loads(line[len("[dry-run] "):])
        listed = {i["item"] for i in ev["items"]}
        self.assertTrue(all(str(p) in listed for p in a if p.name in ("s-done-old", "scratch", "picture_parts")))
        self.assertTrue(any(str(p) in listed for p in b if p.name == "st_old"))
        self.assertFalse((self.home / "daily/disk-top.json").exists())
        self.assertFalse((self.home / "daily/disk-state.json").exists())

    def pressure_without_job_info(self, ruin):
        env = self.pressure_world()
        a, b, never = self.pressure_paths()
        ruin()
        self.sup_hk(**env, **self.TIERS_AB)
        episode_leftovers = [p for p in (*a, *b) if "episodes" in str(p)]
        self.assertGone(*[p for p in (*a, *b) if p not in episode_leftovers])  # transcripts, scratch, /tmp junk and the cache go anyway
        self.assertKept(*episode_leftovers, *never)  # but without the jobs nobody can tell which pieces are public or scheduled
        return self.pressure_events()[-1]

    def test_the_pressure_cleanup_does_not_need_the_ytauto_database(self):
        self.pressure_without_job_info(self.db.unlink)

    def test_an_unreadable_ytauto_database_only_protects_the_pieces(self):
        ev = self.pressure_without_job_info(lambda: self.db.write_bytes(b"this is not a sqlite database" * 50))
        self.assertTrue(any("unreadable" in s for s in ev["skipped"]))

    def test_new_builders_need_12_gb_while_the_render_queue_has_work(self):
        self.queue_job("ep-q", "queued", 50)
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_RENDER_QUEUE_MIN_DISK_GB=1e9)  # the queue raises the minimum (here beyond any disk)
        self.assertEqual(self.runs(), [])
        self.assertRegex((self.home / "daily/supervisor.log").read_text(), r'"event": "no_launch", "why": "disk [0-9.]+ GB < 1e\+09 GB"')  # says which minimum applies
        self.assertIn("while renders are queued", (self.home / "daily/STATUS.md").read_text())
        self.assertIn("no new builders", (self.home / "daily/ALERT.md").read_text())
        self.queue_job("ep-q", "done", 50)  # the queue is empty again: only DAILY_MIN_DISK_GB (0 here) applies
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_RENDER_QUEUE_MIN_DISK_GB=1e9)
        self.assertEqual(len(self.runs()), 1)

    # --- analytics digest: bin/stats_digest.py once a day from 14:30 IST (08:50Z = 14:20 IST, 09:05Z = 14:35 IST), a fake studio_stats stands in for Studio
    def analytics_env(self, mode="ok", **extra):
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import test_stats_digest as D
        stats = self.home / "fake_stats.py"
        stats.write_text(D.FAKE)
        con = sqlite3.connect(self.db)
        if "video_url" not in [r[1] for r in con.execute("PRAGMA table_info(jobs)")]:
            con.execute("ALTER TABLE jobs ADD COLUMN video_url TEXT")
        publish = (datetime.now(timezone.utc) - timedelta(hours=30)).isoformat()  # the digest reads the real clock: 30 h public = due
        con.execute("INSERT OR REPLACE INTO jobs (id, status, publish_at, video_url, hints_json) VALUES ('j-a', 'done', ?, 'https://youtu.be/WF1TVUDHgpE', '{}')", (publish,))
        con.commit()
        con.close()
        self.digest_log = self.home / "digest-calls.log"
        return dict(DAILY_NO_ANALYTICS=0, DAILY_MAX_PARALLEL=0, DIGEST_STATS_CMD=f"{sys.executable} {stats}", DIGEST_BUSY_WAIT_S=0, FAKE_FX=D.FX, FAKE_LOG=self.digest_log, FAKE_MODE=mode,
                    FAKE_MAP=json.dumps({"WF1TVUDHgpE": "studio_reach_video.txt"}), **extra)

    def digest_calls(self):
        return len(self.digest_log.read_text().splitlines()) if self.digest_log.exists() else 0

    def analytics_state(self):
        return json.loads((self.home / "daily/analytics-state.json").read_text())

    def test_analytics_waits_for_14_30_ist_runs_once_a_day_and_runs_again_the_next_day(self):
        env = self.analytics_env()
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T08:50:00+00:00")  # 14:20 IST
        self.assertEqual(self.digest_calls(), 0)
        self.assertEqual(self.analytics_state()["state"], "waits for 14:30 IST")
        self.assertFalse((self.home / "daily/ANALYTICS.md").exists())
        out = self.sup(**env, DAILY_FAKE_NOW="2026-12-21T09:05:00+00:00")  # 14:35 IST
        self.assertEqual(self.digest_calls(), 1)
        self.assertIn('"event": "analytics"', out)
        self.assertIn("DeskDive video", (self.home / "daily/ANALYTICS.md").read_text())
        st = self.analytics_state()
        self.assertEqual((st["ok"], st["date"], st["tries"]), (True, "2026-12-21", 1))
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("analytics (daily/ANALYTICS.md, read by the topic stage): refreshed Mon 21 Dec 14:35 IST: 1 read, 0 failed", status)
        self.assertIn("errors this pass: none", status)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T09:15:00+00:00")  # the same IST day: nothing more
        self.assertEqual(self.digest_calls(), 1)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T11:00:00+00:00")  # 16:30 IST: long after the retry interval, still done for today
        self.assertEqual(self.digest_calls(), 1)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-22T09:05:00+00:00")  # the next IST day, 14:35: the supervisor runs the digest again (the piece is still inside the digest's 24-48 h window)
        self.assertEqual(self.digest_calls(), 2)
        self.assertEqual(self.analytics_state()["date"], "2026-12-22")
        self.assertEqual(len(self.pressure_events("analytics")), 2)

    def test_analytics_is_postponed_while_a_run_uploads_and_runs_when_it_is_over(self):
        env = self.analytics_env()
        self.sup(DAILY_MAX_PARALLEL=1, DAILY_NO_ANALYTICS=1)
        (run,) = self.runs()
        for stage in ("upload", "verify"):
            self.age_run(run, 1, stage)
            self.sup(**{**env, "DAILY_MAX_PARALLEL": 1}, DAILY_FAKE_NOW="2026-12-21T09:05:00+00:00")
            self.assertEqual(self.digest_calls(), 0, stage)
            self.assertIn(f"postponed: {run} is uploading", self.analytics_state()["state"])
        self.assertEqual(len(self.pressure_events("analytics_postponed")), 1)  # said once, not every ten minutes
        self.age_run(run, 1, "metadata")
        self.sup(**{**env, "DAILY_MAX_PARALLEL": 1}, DAILY_FAKE_NOW="2026-12-21T09:15:00+00:00")
        self.assertEqual(self.digest_calls(), 1)
        self.assertTrue(self.analytics_state()["ok"])

    def test_analytics_retries_a_busy_robot_after_20_minutes_and_gives_up_after_the_limit(self):
        env = self.analytics_env("busy", DAILY_ANALYTICS_MAX_TRIES=2)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T09:05:00+00:00")
        self.assertEqual((self.digest_calls(), self.analytics_state()["tries"]), (1, 1))
        self.assertIn("the robot is busy", self.analytics_state()["state"])
        self.assertFalse((self.home / "daily/ANALYTICS.md").exists())
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T09:15:00+00:00")  # 10 minutes later: too early for another try
        self.assertEqual(self.digest_calls(), 1)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T09:30:00+00:00")  # 25 minutes later
        self.assertEqual((self.digest_calls(), self.analytics_state()["tries"]), (2, 2))
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T10:00:00+00:00")  # the limit is reached
        self.assertEqual(self.digest_calls(), 2)
        self.assertIn("gave up for today after 2 tries", self.analytics_state()["state"])
        self.sup(**{**env, "FAKE_MODE": "ok"}, DAILY_FAKE_NOW="2026-12-22T09:05:00+00:00")  # tomorrow it tries again, and now the robot is free
        self.assertTrue(self.analytics_state()["ok"])
        self.assertTrue((self.home / "daily/ANALYTICS.md").exists())

    def test_analytics_respects_its_switches_and_a_lost_login_but_not_pause(self):
        env = self.analytics_env()
        late = dict(DAILY_FAKE_NOW="2026-12-21T09:05:00+00:00")
        self.sup(**{**env, "DAILY_NO_ANALYTICS": 1}, **late)  # the environment switch (what the test base uses) works like the file
        self.assertEqual(self.digest_calls(), 0)
        (self.home / "daily/NO-ANALYTICS").write_text("")
        self.sup(**env, **late)
        self.assertEqual(self.digest_calls(), 0)
        self.assertIn("analytics (daily/ANALYTICS.md, read by the topic stage): switched off", (self.home / "daily/STATUS.md").read_text())
        self.assertIn("kill switches set: NO-ANALYTICS", (self.home / "daily/STATUS.md").read_text())
        (self.home / "daily/NO-ANALYTICS").unlink()
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").write_text("")
        self.sup(**env, **late)
        self.assertEqual(self.digest_calls(), 0)
        self.assertIn("blocked: NEEDS_LOGIN", self.analytics_state()["state"])
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").unlink()
        (self.home / "daily/PAUSE").write_text("")  # PAUSE only stops new builders; reading numbers is harmless
        self.sup(**env, **late)
        self.assertEqual(self.digest_calls(), 1)

    def test_status_shows_the_open_mistakes_and_the_age_of_the_playbook(self):
        head = "# MISTAKES\n\n| id | date | piece or area | what happened | root cause | fix | GUARD |\n|--|--|--|--|--|--|--|\n"
        reg = self.home / "daily/MISTAKES.md"
        reg.write_text(head + "| M1 | 2026-12-20 | a | w | c | f | RUNBOOK section 8 |\n| M2 | 2026-12-21 | b | w | c | f |  |\n")
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("- learning loop: mistakes: 2 rows, 1 without a guard (OPEN): M2; PLAYBOOK.md updated missing", (self.home / "daily/STATUS.md").read_text())
        reg.write_text(head + "| M1 | 2026-12-20 | a | w | c | f | RUNBOOK section 8 |\n| M2 | 2026-12-21 | b | w | c | f | NONE: nothing can see this from code |\n")
        pb = self.home / "daily/PLAYBOOK.md"
        pb.write_text("# PLAYBOOK\n")
        os.utime(pb, (time.time() - 3 * 3600,) * 2)
        self.sup(DAILY_MAX_PARALLEL=0)
        self.assertIn("- learning loop: mistakes: 2 rows, 0 without a guard (OPEN); PLAYBOOK.md updated 3.0 h ago", (self.home / "daily/STATUS.md").read_text())
        os.utime(pb, (time.time() - 5 * 86400,) * 2)
        self.sup(DAILY_MAX_PARALLEL=0)
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("PLAYBOOK.md updated 5 d ago", status)
        self.assertIn("errors this pass: none", status)

    # ---- the learning loop's daily review trigger and the Monday report (retro.py; learning addendum section 3) ------------------------------------------------------------
    REVIEW_LINE = ("REVIEW DUE: read daily/ANALYTICS.md, daily/retros/, daily/MISTAKES.md and daily/vidiq/LATEST.md, update daily/PLAYBOOK.md, then delete daily/REVIEW-DUE; no reply needed.")
    MON_1450, MON_1505, MON_1525 = "2026-12-21T09:20:00+00:00", "2026-12-21T09:35:00+00:00", "2026-12-21T09:55:00+00:00"  # Mon 21 Dec, IST
    TUE_1505 = "2026-12-22T09:35:00+00:00"

    def add_reading(self, vid, kind="video", name="Alpha", views=500):
        """a reading as bin/stats_digest.py would have written it into daily/analytics.json"""
        p = self.home / "daily/analytics.json"
        pieces = (json.loads(p.read_text()) if p.exists() else {"pieces": {}})
        pieces["pieces"][vid] = {"video_id": vid, "job": f"j-{vid}", "kind": kind, "name": name, "title": f"{name}: a free tool for things", "episode": None, "run": None, "lane": "batch", "format": "-",
                                 "published_utc": "2026-12-19T14:00:00+00:00", "measured_utc": "2026-12-21T09:00:00+00:00", "age_h": 30.0, "ok": True, "impressions": 9000 if kind == "video" else None,
                                 "ctr": 4.0 if kind == "video" else None, "views": views, "unique_viewers": 100, "avd": None, "duration": None, "search_share": 50.0, "search_total": None,
                                 "sources": [["YouTube search", 50.0]], "search_terms": []}
        p.write_text(json.dumps(pieces))

    def window(self, name):
        """a tmux window that records everything typed into it in typed-<name>.txt (a stand-in for a Copilot session)"""
        subprocess.run(["tmux", "-L", self.sock, "new-window", "-d", "-t", self.session, "-n", name, f"cat >> {self.home}/typed-{name}.txt"], check=True)

    def typed(self, name="agent", lines=None):
        """what was typed into the window (waits for `lines` lines; otherwise gives a typed line half a second to arrive)"""
        path = self.home / f"typed-{name}.txt"
        end = time.time() + (5 if lines else 0.6)
        while time.time() < end:
            got = path.read_text().splitlines() if path.exists() else []
            if lines and len(got) >= lines:
                return got
            time.sleep(0.1)
        return path.read_text().splitlines() if path.exists() else []

    def review(self, at, **env):
        return self.sup(DAILY_NO_REVIEW=0, DAILY_MAX_PARALLEL=0, DAILY_FAKE_NOW=at, **env)

    def review_state(self):
        return json.loads((self.home / "daily/review-state.json").read_text())

    def test_the_review_waits_for_15_00_ist_then_writes_retros_the_file_and_ONE_line_to_the_agent_window_only(self):
        self.add_reading("AAAAAAAAAAA", name="Alpha", views=500)
        self.add_reading("BBBBBBBBBBB", kind="short", name="Beta", views=80)
        self.window("agent")
        self.window("voice")  # a bystander: nothing but `agent` may ever be typed into
        self.review(self.MON_1450)
        self.assertEqual(self.review_state()["state"], "waits for 15:00 IST")
        self.assertFalse((self.home / "daily/REVIEW-DUE").exists())
        self.assertFalse((self.home / "daily/retros").exists())
        self.assertEqual(self.typed(), [])
        out = self.review(self.MON_1505)
        self.assertIn('"event": "review_due"', out)
        self.assertIn('"event": "review_line"', out)
        self.assertEqual(self.typed(lines=1), [self.REVIEW_LINE])  # exactly the owner's line, once
        due = (self.home / "daily/REVIEW-DUE").read_text()
        self.assertIn("REVIEW DUE since Mon 21 Dec 15:05 IST", due)
        self.assertIn("2 reading(s) not reviewed yet", due)
        self.assertIn("- Alpha video, 24-48 h reading: 500 views [NO BASELINE] -> daily/retros/video-AAAAAAAAAAA.md", due)
        self.assertIn("- Beta Short, 24-48 h reading: 80 views [NO BASELINE] -> daily/retros/short-BBBBBBBBBBB.md", due)
        self.assertIn("DELETE this file", due)
        self.assertIn("vidiq.py status", due)  # the review asks for vidIQ only when the key is accepted
        self.assertTrue((self.home / "daily/retros/video-AAAAAAAAAAA.md").exists())
        self.assertTrue((self.home / "daily/retros/INDEX.md").exists())
        self.assertEqual(self.typed("voice"), [])  # the bystander window got nothing
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("review: 2 reading(s) waiting in daily/REVIEW-DUE since Mon 21 Dec 15:05 IST; line sent to dtest:agent at Mon 21 Dec 15:05 IST", status)
        self.assertIn("- results: hit rate of the last 2 pieces: no verdict yet (2 without a baseline", status)
        self.assertIn("errors this pass: none", status)
        before = (self.home / "daily/REVIEW-DUE").stat().st_mtime_ns
        self.review(self.MON_1525)  # twenty minutes later, nothing new: nothing typed, the file untouched
        self.review(self.TUE_1505)  # and the next day: the same two readings are still waiting, no second line
        self.assertEqual(self.typed(), [self.REVIEW_LINE])
        self.assertEqual((self.home / "daily/REVIEW-DUE").stat().st_mtime_ns, before)
        self.assertEqual(len(self.pressure_events("review_line")), 1)

    def test_a_late_reading_joins_the_file_at_once_but_its_line_goes_out_once_a_day_and_deleting_the_file_ends_the_review(self):
        self.add_reading("AAAAAAAAAAA")
        self.window("agent")
        self.review(self.MON_1505)
        self.assertEqual(self.typed(lines=1), [self.REVIEW_LINE])
        self.add_reading("BBBBBBBBBBB", name="Beta", views=900)
        self.review(self.MON_1525)  # a second reading arrives the same day: it is in the file now ...
        self.assertIn("2 reading(s) not reviewed yet", (self.home / "daily/REVIEW-DUE").read_text())
        self.assertIn("REVIEW DUE since Mon 21 Dec 15:05 IST", (self.home / "daily/REVIEW-DUE").read_text())  # the file keeps saying since when the first reading has been waiting
        self.assertEqual(self.typed(), [self.REVIEW_LINE])  # ... but the main agent is not typed at twice in one day
        self.assertIn("the next line goes out tomorrow", (self.home / "daily/STATUS.md").read_text())
        self.review(self.TUE_1505)  # tomorrow its line is typed
        self.assertEqual(self.typed(lines=2), [self.REVIEW_LINE, self.REVIEW_LINE])
        (self.home / "daily/REVIEW-DUE").unlink()  # the review was done
        self.add_reading("CCCCCCCCCCC", name="Gamma", views=40)
        out = self.review("2026-12-22T09:55:00+00:00")  # still Tuesday: the done review is noticed, the new reading is the only one waiting
        self.assertIn('"event": "review_done"', out)
        due = (self.home / "daily/REVIEW-DUE").read_text()
        self.assertIn("1 reading(s) not reviewed yet", due)
        self.assertNotIn("Alpha", due)
        self.assertNotIn("Beta", due)
        self.assertEqual(sorted(self.review_state()["reviewed"]), ["AAAAAAAAAAA:d1", "BBBBBBBBBBB:d1"])
        self.assertEqual(self.typed(), [self.REVIEW_LINE, self.REVIEW_LINE])  # Tuesday's line was already sent
        self.review("2026-12-23T09:35:00+00:00")
        self.assertEqual(self.typed(lines=3), [self.REVIEW_LINE] * 3)

    def test_without_an_agent_window_nothing_is_typed_anywhere_and_the_line_follows_when_it_exists(self):
        self.add_reading("AAAAAAAAAAA")
        self.window("voice")
        out = self.review(self.MON_1505)
        self.assertIn('"event": "review_line_failed"', out)
        self.assertTrue((self.home / "daily/REVIEW-DUE").exists())  # the file is there for whoever looks
        self.assertEqual(self.typed("voice"), [])
        self.assertIn("the line was NOT delivered: no tmux window 'agent' in session 'dtest'", (self.home / "daily/STATUS.md").read_text())
        out = self.review(self.MON_1525)
        self.assertNotIn("review_line_failed", out)  # said once, not every ten minutes
        self.window("agent")
        self.review("2026-12-21T10:05:00+00:00")
        self.assertEqual(self.typed(lines=1), [self.REVIEW_LINE])
        self.assertIsNone(self.review_state()["line_error"])

    def test_no_reading_no_review_and_the_switches_stop_it(self):
        self.window("agent")
        self.review(self.MON_1505)
        self.assertEqual(self.review_state()["state"], "nothing new since the last review")
        self.assertFalse((self.home / "daily/REVIEW-DUE").exists())
        self.assertEqual(self.typed(), [])
        (self.home / "daily/WEEKLY.md").unlink()  # the enabled pass above wrote this week's report (a Monday after 09:00): it must not come back while the loop is switched off
        self.add_reading("AAAAAAAAAAA")
        self.sup(DAILY_NO_REVIEW=1, DAILY_MAX_PARALLEL=0, DAILY_FAKE_NOW=self.MON_1525)  # the environment switch
        (self.home / "daily/NO-REVIEW").write_text("")
        self.review(self.MON_1525)  # and the file switch
        self.assertFalse((self.home / "daily/REVIEW-DUE").exists())
        self.assertFalse((self.home / "daily/WEEKLY.md").exists())
        self.assertEqual(self.typed(), [])
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("review: switched off", status)
        self.assertIn("kill switches set: NO-REVIEW", status)
        (self.home / "daily/NO-REVIEW").unlink()
        self.review(self.MON_1525)
        self.assertEqual(self.typed(lines=1), [self.REVIEW_LINE])  # back on: the reading that waited is reviewed

    def test_the_monday_report_is_written_once_per_week_after_09_00_ist_and_late_when_the_supervisor_was_down(self):
        self.review("2026-12-20T06:30:00+00:00")  # Sun 20 Dec 12:00 IST: the first pass ever catches up with the last Monday (14 Dec)
        self.assertEqual(self.review_state()["weekly"]["for"], "2026-12-14")
        weekly = self.home / "daily/WEEKLY.md"
        self.assertTrue(weekly.read_text().startswith("# WEEKLY: Mon 07 Dec to Sun 13 Dec 2026"))
        self.review("2026-12-21T03:29:00+00:00")  # Mon 08:59 IST: not yet
        self.assertEqual(self.review_state()["weekly"]["for"], "2026-12-14")
        out = self.review("2026-12-21T03:30:00+00:00")  # Mon 09:00 IST
        self.assertIn('"event": "weekly_written"', out)
        self.assertTrue(weekly.read_text().startswith("# WEEKLY: Mon 14 Dec to Sun 20 Dec 2026"))
        self.assertIn("Written Mon 21 Dec 09:00 IST", weekly.read_text())
        mtime = weekly.stat().st_mtime_ns
        self.review("2026-12-21T09:55:00+00:00")
        self.review("2026-12-22T09:35:00+00:00")
        self.assertEqual(weekly.stat().st_mtime_ns, mtime)  # once a week
        self.assertEqual(len(self.pressure_events("weekly_written")), 2)
        self.review("2026-12-28T03:35:00+00:00")  # the next Monday
        self.assertTrue(weekly.read_text().startswith("# WEEKLY: Mon 21 Dec to Sun 27 Dec 2026"))
        (self.home / "daily/review-state.json").write_text(json.dumps({"weekly": {"for": "2026-12-28"}}))  # the supervisor was down all Monday: Wednesday 06 Jan 10:00 IST is its first pass
        self.review("2027-01-06T04:30:00+00:00")
        self.assertTrue(weekly.read_text().startswith("# WEEKLY: Mon 28 Dec to Sun 03 Jan 2027"))
        self.assertIn("Written Wed 06 Jan 10:00 IST", weekly.read_text())
        self.assertIn("WEEKLY.md written 0.0 h ago", (self.home / "daily/STATUS.md").read_text())

    def test_a_broken_retro_never_takes_the_supervisor_down(self):
        (self.home / "daily/analytics.json").write_text('{"pieces": {"X": {"video_id": "X", "ok": true, "views": "many", "kind": "video", "published_utc": "garbage"}}}')
        self.window("agent")
        self.sup(DAILY_NO_REVIEW=0, DAILY_MAX_PARALLEL=0, DAILY_FAKE_NOW=self.MON_1505)  # asserts rc 0 inside sup()
        self.assertTrue((self.home / "daily/STATUS.md").exists())  # the status report was still written

    # ---- the weekly vidIQ radar (P2 of the spend plan in bin/vidiq_digest.py) ---------------------------------------------------------------------------------------------
    def vidiq_env(self, **extra):
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import test_vidiq_digest as VD
        (self.home / "fake_vidiq.py").write_text(VD.FAKE)
        self.vlog, self.vstatus = self.home / "vidiq-calls.log", self.home / "vidiq-status.log"
        env = dict(DAILY_NO_VIDIQ=0, DAILY_MAX_PARALLEL=0, VIDIQ_CMD=f"{sys.executable} {self.home / 'fake_vidiq.py'}", FAKE_FX=VD.FX, FAKE_LOG=self.vlog, FAKE_STATE=self.home / "vidiq-state-fake.json",
                   FAKE_STATUS_LOG=self.vstatus, FAKE_LEFT=25)
        env.update(extra)
        return env

    def vidiq_calls(self):
        return len(self.vlog.read_text().splitlines()) if self.vlog.exists() else 0

    def vidiq_status_calls(self):
        return len(self.vstatus.read_text().splitlines()) if self.vstatus.exists() else 0

    def vidiq_state(self):
        return json.loads((self.home / "daily/vidiq-state.json").read_text())

    def test_the_vidiq_radar_is_asked_once_a_week_from_monday_06_30_ist_and_the_status_line_says_so(self):
        env = self.vidiq_env()
        (self.home / "daily/vidiq-state.json").write_text(json.dumps({"week": "2026-12-14", "done": True}))  # last Monday's radar is done
        (self.home / "daily/vidiq").mkdir(parents=True)
        (self.home / "daily/vidiq/usage.json").write_text(json.dumps({"days": {"2026-12-21": {"spent": 10, "calls": 2}}, "balance": {"credits": 184, "reset": "2026-12-27"}}))
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T00:50:00+00:00")  # Mon 06:20 IST: not yet
        self.assertEqual(self.vidiq_calls(), 0)
        out = self.sup(**env, DAILY_FAKE_NOW="2026-12-21T01:00:00+00:00")  # Mon 06:30 IST
        self.assertEqual(self.vidiq_calls(), 1)
        self.assertIn('"event": "vidiq"', out)
        st = self.vidiq_state()
        self.assertEqual((st["week"], st["done"], st["tries"]), ("2026-12-21", True, 0))
        self.assertRegex(st["state"], r"^weekly radar asked \((rising|x)\) on Mon 21 Dec 06:30 IST$")
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("- vidIQ: weekly radar: weekly radar asked", status)
        self.assertIn("balance 184 credits (reset 2026-12-27), spent today 10; LATEST.md updated", status)
        self.assertIn("errors this pass: none", status)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T09:55:00+00:00")  # the same Monday, later
        later = self.sup(**env, DAILY_FAKE_NOW="2026-12-21T09:55:00+00:00")  # and once more: a done week is not even looked at (no digest run, no log line, the state text stays)
        self.assertNotIn('"event": "vidiq"', later)
        self.assertEqual(self.vidiq_state()["state"], st["state"])
        self.sup(**env, DAILY_FAKE_NOW="2026-12-23T09:55:00+00:00")  # Wednesday
        self.assertEqual(self.vidiq_calls(), 1)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-28T00:59:00+00:00")  # next Monday 06:29 IST: still last week's
        self.assertEqual(self.vidiq_state()["week"], "2026-12-21")
        (self.home / "daily/vidiq/keywords.json").unlink()  # the digest's own cache is on the REAL clock, which has not moved a week
        self.sup(**env, DAILY_FAKE_NOW="2026-12-28T01:00:00+00:00")  # next Monday 06:30 IST
        self.assertEqual((self.vidiq_state()["week"], self.vidiq_calls()), ("2026-12-28", 2))

    def test_without_a_key_the_vidiq_phase_is_silent_and_looks_again_after_six_hours(self):
        env = self.vidiq_env(FAKE_KEY="missing")
        out = self.sup(**env, DAILY_FAKE_NOW="2026-12-21T01:00:00+00:00")
        self.assertEqual((self.vidiq_calls(), self.vidiq_status_calls()), (0, 1))
        self.assertNotIn('"event": "vidiq"', out)  # nothing in the log: the factory works without vidIQ
        self.assertEqual((self.vidiq_state()["done"], self.vidiq_state()["tries"]), (False, 0))  # a missing key is not a failed try
        self.assertIn("no key yet: silent", (self.home / "daily/STATUS.md").read_text())
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T05:00:00+00:00")  # 4 hours later: not asked again
        self.assertEqual(self.vidiq_status_calls(), 1)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T07:05:00+00:00")  # 6 hours later
        self.assertEqual(self.vidiq_status_calls(), 2)
        env["FAKE_KEY"] = "accepted"  # the owner stores the key
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T13:10:00+00:00")
        self.assertEqual(self.vidiq_calls(), 1)
        self.assertTrue(self.vidiq_state()["done"])

    def test_an_empty_budget_waits_for_tomorrow_and_a_failed_call_is_retried_after_six_hours_at_most_three_times(self):
        env = self.vidiq_env(FAKE_LEFT=3)
        out = self.sup(**env, DAILY_FAKE_NOW="2026-12-21T01:00:00+00:00")
        self.assertEqual(self.vidiq_calls(), 0)
        self.assertEqual(self.vidiq_state()["state"], "no credits left today: tries again Tue 22 Dec 06:30 IST")
        self.assertIn('"status": "no_budget"', out)
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T12:00:00+00:00")  # the same day: not asked again
        self.assertEqual(self.vidiq_status_calls(), 1)
        env["FAKE_LEFT"] = 25
        self.sup(**env, DAILY_FAKE_NOW="2026-12-22T01:00:00+00:00")  # tomorrow
        self.assertEqual(self.vidiq_calls(), 1)
        (self.home / "daily/vidiq-state.json").unlink()
        (self.home / "daily/vidiq/keywords.json").unlink()
        fail = self.vidiq_env(FAKE_RC=5)
        for hours, tries in ((1, 1), (3, 1), (7, 2), (14, 3), (21, 3)):
            self.sup(**fail, DAILY_FAKE_NOW=(datetime(2026, 12, 21, 0, 0, tzinfo=timezone.utc) + timedelta(hours=hours)).isoformat())
            self.assertEqual(self.vidiq_state()["tries"], tries, hours)
        self.assertIn("gave up for this week after 3 failed tries", self.vidiq_state()["state"])
        self.assertEqual(self.vidiq_calls() - 1, 3)  # the three failed tries, no fourth

    def test_a_radar_that_was_asked_by_hand_this_week_counts_as_done_and_costs_nothing_more(self):
        env = self.vidiq_env()
        by_hand = subprocess.run([sys.executable, str(BIN / "vidiq_digest.py"), "--json", "radar"], capture_output=True, text=True, env={**self.env, **{k: str(v) for k, v in env.items()}}, timeout=120)
        self.assertEqual(by_hand.returncode, 0, by_hand.stderr)
        self.assertEqual(self.vidiq_calls(), 1)  # the owner's own call
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T01:00:00+00:00")
        self.assertEqual(self.vidiq_calls(), 1)  # the digest answered from its cache: nothing spent
        st = self.vidiq_state()
        self.assertEqual((st["done"], st["tries"]), (True, 0))  # a cache hit is a success, not a failed try
        self.assertRegex(st["state"], r"^weekly radar cached")

    # ---- the Studio chores of a public piece (bin/studio_chores.py; the tests replace it with a fake through DAILY_CHORES_CMD) -------------------------------------------------
    FAKE_CHORES = '''import json, os, subprocess, sys, time
args = sys.argv[1:]
with open(os.environ["FAKE_CHORES_LOG"], "a") as f:
    f.write(" ".join(args) + "\\n")
mode = os.environ.get("FAKE_CHORES_MODE", "ok")
if "--due" in args:
    print(os.environ["FAKE_CHORES_DUE"])
    sys.exit(0)
if "--status" in args:
    print("chores: on; 3 piece(s) done, 0 given up (-); dry-run passed: video ok, short ok")
    sys.exit(0)
vid, dry = args[-1], "--dry-run" in args
if mode == "busy":
    print(json.dumps({"busy": True}))
    sys.exit(75)
if mode == "signed_out":
    print(json.dumps({"signed_out": True}))
    sys.exit(4)
if mode == "off":
    print(json.dumps({"switched_off": True}))
    sys.exit(3)
if mode == "hang":
    subprocess.Popen(["sleep", "307"])
    time.sleep(300)
if mode == "fail":
    print(json.dumps({"video": vid, "kind": "video", "dry_run": dry, "ok": False, "error": "no comment box on the watch page", "attempts": 2}))
    sys.exit(1)
if mode == "gave_up":
    print(json.dumps({"video": vid, "kind": "video", "dry_run": dry, "ok": False, "error": "Pin was clicked but the comment is not pinned afterwards", "attempts": 3, "gave_up": "Pin was clicked"}))
    sys.exit(1)
print(json.dumps({"video": vid, "kind": "video", "dry_run": dry, "ok": True, "steps": ["comment: posted and read back", "pin: pinned and read back"]}))
'''
    VID, SHT = "VIDEO000001", "SHORT000001"

    def chores_env(self, due=None, mode="ok", **extra):
        (self.home / "fake_chores.py").write_text(self.FAKE_CHORES)
        self.clog = self.home / "chores-calls.log"
        env = dict(DAILY_NO_CHORES=0, DAILY_MAX_PARALLEL=0, DAILY_CHORES_CMD=f"{sys.executable} {self.home / 'fake_chores.py'}", FAKE_CHORES_LOG=self.clog,
                   FAKE_CHORES_DUE=json.dumps({"due": due or []}), FAKE_CHORES_MODE=mode)
        env.update(extra)
        return env

    def chores_calls(self):
        return [l for l in (self.clog.read_text().splitlines() if self.clog.exists() else []) if l != "--status"]

    def test_a_due_piece_gets_its_chores_one_piece_per_pass_and_the_first_piece_of_a_kind_a_dry_run(self):
        due = [{"video": self.VID, "kind": "video", "mode": "dry-run"}, {"video": self.SHT, "kind": "short", "mode": "real"}]
        out = self.sup(**self.chores_env(due))
        self.assertEqual(self.chores_calls(), ["--due", f"--dry-run {self.VID}"])  # only the first piece, and as a dry-run
        self.assertIn('"event": "chores_dry_ok"', out)
        self.assertIn(f'"video": "{self.VID}"', out)
        out = self.sup(**self.chores_env([{"video": self.SHT, "kind": "short", "mode": "real"}]))
        self.assertEqual(self.chores_calls(), ["--due", f"--dry-run {self.VID}", "--due", self.SHT])  # a real run has no --dry-run
        self.assertIn('"event": "chores_done"', out)
        self.assertIn("comment: posted and read back", out)
        events = [json.loads(l)["event"] for l in (self.home / "daily/supervisor.log").read_text().splitlines() if '"chores_' in l]
        self.assertEqual(events, ["chores_dry_ok", "chores_done"])
        self.sup(**self.chores_env([]))  # nothing due: the browser tool is not started at all
        self.assertEqual(self.chores_calls()[-1], "--due")
        self.assertIn("errors this pass: none", (self.home / "daily/STATUS.md").read_text())

    def test_a_failed_chores_run_is_logged_with_its_error_and_attempts_and_a_given_up_one_says_so(self):
        due = [{"video": self.VID, "kind": "video", "mode": "real"}]
        out = self.sup(**self.chores_env(due, "fail"))
        self.assertIn('"event": "chores_failed"', out)
        self.assertIn("no comment box on the watch page", out)
        self.assertIn('"attempts": 2', out)
        self.assertNotIn("gave_up", out)
        out = self.sup(**self.chores_env(due, "gave_up"))
        self.assertIn('"gave_up": "Pin was clicked"', out)

    def test_a_busy_robot_is_silent_and_a_signed_out_browser_is_one_line_in_the_chores(self):
        due = [{"video": self.VID, "kind": "video", "mode": "real"}]
        out = self.sup(**self.chores_env(due, "busy"))
        self.assertEqual(len([c for c in self.chores_calls() if c == self.VID]), 1)  # it did try
        self.assertNotIn('"event": "chores', out)
        out = self.sup(**self.chores_env(due, "off"))  # the switch was set between --due and the run
        self.assertEqual(len([c for c in self.chores_calls() if c == self.VID]), 2)
        self.assertNotIn('"event": "chores', out)
        out = self.sup(**self.chores_env(due, "signed_out"))
        self.assertIn('"event": "chores_signed_out"', out)
        self.assertIn("errors this pass: none", (self.home / "daily/STATUS.md").read_text())

    def test_the_chores_wait_for_uploads_a_lost_login_stop_and_the_switches(self):
        due = [{"video": self.VID, "kind": "video", "mode": "real"}]
        env = self.chores_env(due)
        self.sup(DAILY_MAX_PARALLEL=1)
        (run,) = self.runs()
        for stage in ("upload", "verify"):
            self.age_run(run, 1, stage)
            self.sup(**{**env, "DAILY_MAX_PARALLEL": 1})
            self.assertEqual(self.chores_calls(), [], stage)  # the browser and its lock are the uploader's
        self.age_run(run, 1, "metadata")
        self.sup(**{**env, "DAILY_MAX_PARALLEL": 1})
        self.assertEqual(self.chores_calls(), ["--due", self.VID])
        self.clog.unlink()
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").write_text("")
        self.sup(**env)
        self.assertEqual(self.chores_calls(), [])
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").unlink()
        (self.home / "daily/STOP").write_text("")
        self.sup(**env)
        self.assertEqual(self.chores_calls(), [])
        (self.home / "daily/STOP").unlink()
        (self.home / "daily/NO-CHORES").write_text("")
        self.sup(**env)
        self.assertEqual(self.chores_calls(), [])
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("- chores (the pinned comment and the Short's Related video): switched off (daily/NO-CHORES)", status)
        self.assertIn("kill switches set: NO-CHORES", status)
        (self.home / "daily/NO-CHORES").unlink()
        self.sup(**{**env, "DAILY_NO_CHORES": 1})  # the environment switch
        self.assertEqual(self.chores_calls(), [])
        (self.home / "daily/PAUSE").write_text("")  # PAUSE only stops new builders: pinning a comment is harmless
        self.sup(**env)
        self.assertEqual(self.chores_calls(), ["--due", self.VID])

    def test_the_chores_browser_command_is_niced_under_xvfb_in_the_ytauto_venv_while_due_and_status_are_plain_python(self):
        import importlib.util
        from unittest import mock
        env = {k: v for k, v in os.environ.items() if k != "DAILY_CHORES_CMD"}
        env["DAILY_HOME"] = str(self.home)
        with mock.patch.dict(os.environ, env, clear=True):
            spec = importlib.util.spec_from_file_location("supervisor_under_test", SUP)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            browser, plain = mod.chores_cmd(True), mod.chores_cmd(False)
        tool = str(BIN / "studio_chores.py")
        self.assertEqual(browser, ["nice", "-n", "10", "xvfb-run", "-a", str(self.home / "Hermes/yt-automation/.venv/bin/python"), tool])  # the robot's browser: its venv, a virtual screen, low priority
        self.assertEqual((plain[0].endswith("python3"), plain[1:]), (True, [tool]))  # --due and --status need neither a browser nor the venv

    def test_a_supervisor_dry_run_only_says_which_chores_it_would_do(self):
        out = self.sup("--dry-run", **self.chores_env([{"video": self.VID, "kind": "video", "mode": "dry-run"}]))
        self.assertIn('"event": "would_chores"', out)
        self.assertEqual(self.chores_calls(), ["--due"])  # asked what is due, started nothing

    def test_a_hung_chores_session_is_killed_with_everything_it_started(self):
        due = [{"video": self.VID, "kind": "video", "mode": "real"}]
        t0 = time.time()
        out = self.sup(**self.chores_env(due, "hang", DAILY_CHORES_TIMEOUT_S=2))
        self.assertLess(time.time() - t0, 60)
        self.assertIn('"event": "chores_failed"', out)
        self.assertIn('"rc": 124', out)
        time.sleep(0.5)
        self.assertEqual(pgrep("sleep 307"), [])  # the browser group is gone, not only the wrapper

    def test_the_chores_owner_todo_drops_the_builders_own_pin_and_related_video_lines_while_the_factory_does_them(self):
        d = self.home / "daily/runs/r20261219-0100-2"
        d.mkdir()
        (d / "meta.json").write_text(json.dumps({"runid": "r20261219-0100-2", "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds")}))
        (d / "STATUS.json").write_text(json.dumps({"topic": {"name": "Foo"}, "urls": {"video": "https://youtu.be/VIDEO000001", "short": "https://youtube.com/shorts/SHORT000001"}}))
        (d / "DONE").write_text("x")
        (d / "LOG.md").write_text("- OWNER ACTION: Foo: once the video is public pin the comment from publish/pinned_comment.txt, and in Studio set the Short's Related video to the video\n"
                                  "- OWNER ACTION: email the video URL to trademark@example.org within 7 days\n"
                                  "- OWNER ACTION: Foo is scheduled; In Studio set the Short's 'Related video' to the video; once the video is public (14:00) pin the comment\n"
                                  "- OWNER ACTION: pin the comment from publish/pinned_comment.txt on the Short\n"
                                  "- OWNER ACTION: In Studio set the Short's Related video to the video\n"
                                  "- OWNER ACTION: listen once to the Short at 16.4 s (the Whisper check hears 'spikes')\n"
                                  "- OWNER ACTION: check that the Related video card of the Short shows the right title\n"
                                  "- OWNER ACTION: pin the licence note to the trademark folder\n")
        self.sup(**self.chores_env())
        todo = (self.home / "daily/OWNER-TODO.md").read_text()
        for gone in ("once the video is public pin the comment", "is scheduled; In Studio set", "pin the comment from publish/pinned_comment.txt on the Short", "- In Studio set the Short's Related video to the video"):
            self.assertNotIn(gone, todo)  # the factory does both chores
        self.assertIn("email the video URL to trademark@example.org within 7 days", todo)  # every other line stays
        self.assertIn("listen once to the Short at 16.4 s", todo)
        self.assertIn("check that the Related video card of the Short shows the right title", todo)  # about a chore, but not asking for one
        self.assertIn("pin the licence note to the trademark folder", todo)  # a pin that is not the comment
        self.assertIn("The factory pins the comment and sets the Short's Related video by itself", todo)
        (self.home / "daily/NO-CHORES").write_text("")  # switched off: the owner does them again, so the builders' lines are back
        self.sup(**self.chores_env())
        todo = (self.home / "daily/OWNER-TODO.md").read_text()
        self.assertIn("once the video is public pin the comment", todo)
        self.assertIn("is scheduled; In Studio set", todo)

    def test_the_chores_status_line_is_the_tools_own_and_the_owner_todo_follows_what_the_factory_did(self):
        stamp = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat(timespec="seconds")
        d = self.home / "daily/runs/r20261219-0100-2"
        d.mkdir()
        (d / "meta.json").write_text(json.dumps({"runid": "r20261219-0100-2", "created_utc": stamp}))
        (d / "STATUS.json").write_text(json.dumps({"topic": {"name": "Foo"}, "urls": {"video": "https://youtu.be/VIDEO000001", "short": "https://youtube.com/shorts/SHORT000001"}, "slots": {}}))
        (d / "DONE").write_text("x")
        env = self.chores_env()
        self.sup(**env)
        self.assertIn("- chores: on; 3 piece(s) done, 0 given up (-); dry-run passed: video ok, short ok", (self.home / "daily/STATUS.md").read_text())
        todo = (self.home / "daily/OWNER-TODO.md").read_text()
        self.assertIn("The factory pins the comment and sets the Short's Related video by itself", todo)  # nothing recorded yet: pending
        self.assertIn("Play both once", todo)
        self.assertNotIn("In Studio set the Short's", todo)
        chores = {"videos": {"VIDEO000001": {"done_utc": stamp}, "SHORT000001": {"done_utc": stamp}}}
        (self.home / "daily/chores.json").write_text(json.dumps(chores))
        self.sup(**env)
        todo = (self.home / "daily/OWNER-TODO.md").read_text()
        self.assertNotIn("The factory pins the comment", todo)  # both done
        self.assertIn("Play both once", todo)
        chores["videos"]["SHORT000001"] = {"attempts": 3, "gave_up": {"reason": "the Related video dialog shows 0 cards"}}
        (self.home / "daily/chores.json").write_text(json.dumps(chores))
        self.sup(**env)
        todo = (self.home / "daily/OWNER-TODO.md").read_text()
        self.assertIn("STUDIO CHORE GIVEN UP after 3 attempts for the short SHORT000001 (the Related video dialog shows 0 cards)", todo)
        self.assertIn("set the Short's Related video to the video", todo)
        self.assertIn("studio_chores.py --reset SHORT000001", todo)
        self.assertNotIn("VIDEO000001 (", todo)  # the video's chores are done
        (self.home / "daily/NO-CHORES").write_text("")  # switched off: the owner does it all by hand again
        self.sup(**env)
        self.assertIn("In Studio set the Short's \"Related video\" to the video", (self.home / "daily/OWNER-TODO.md").read_text())

    def test_the_vidiq_switch_stops_the_radar_and_is_shown(self):
        env = self.vidiq_env()
        (self.home / "daily/NO-VIDIQ").write_text("")
        self.sup(**env, DAILY_FAKE_NOW="2026-12-21T01:00:00+00:00")
        self.assertEqual((self.vidiq_calls(), self.vidiq_status_calls()), (0, 0))
        status = (self.home / "daily/STATUS.md").read_text()
        self.assertIn("weekly radar: switched off", status)
        self.assertIn("kill switches set: NO-VIDIQ", status)
        (self.home / "daily/NO-VIDIQ").unlink()
        self.sup(**{**env, "DAILY_NO_VIDIQ": 1}, DAILY_FAKE_NOW="2026-12-21T01:00:00+00:00")  # the environment switch
        self.assertEqual(self.vidiq_calls(), 0)


if __name__ == "__main__":
    unittest.main()
