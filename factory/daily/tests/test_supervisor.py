"""Integration tests for bin/daily_supervisor.py in a sandbox: a temp DAILY_HOME, a throw-away tmux server (-L socket) and a fake builder
(a sleeping process whose command line contains 'pair builder <runid>').  Nothing here touches the real hermes session, crontab or runs.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, signal, sqlite3, subprocess, sys, tempfile, time, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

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
                    "DAILY_NO_CRON": "1", "DAILY_NO_RQ": "1", "DAILY_NO_TREND": "1", "DAILY_LAUNCH_GRACE_S": "0", "DAILY_DEAD_CONFIRM_S": "0", "DAILY_MIN_MEM_GB": "0", "DAILY_MIN_DISK_GB": "0",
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
        out = self.sup()
        self.assertIn("launch_decision", out)
        runs = self.runs()
        self.assertEqual(len(runs), 2)
        time.sleep(0.5)
        self.assertEqual(sorted(w for w in self.windows() if w.startswith("pair-")), sorted(f"pair-{r}" for r in runs))
        for r in runs:
            self.assertTrue(pgrep(f"fake pair builder {r}"), r)
            self.assertEqual(self.meta(r)["attempt"], 1)
            self.assertTrue((self.home / "daily/runs" / r / "STATUS.json").exists())
        self.sup()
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

    def test_runway_full_blocks_launch(self):
        now = datetime.now(timezone.utc)
        con = sqlite3.connect(self.db)
        for i in range(8):  # eight free-standing jobs two days ahead at 20:00 IST = 14:30Z on consecutive days -> 8 pairs taken
            day = (now + timedelta(days=1 + i)).replace(hour=14, minute=30, second=0, microsecond=0)
            con.execute("INSERT INTO jobs (id, status, publish_at) VALUES (?,?,?)", (f"j{i}", "done", day.isoformat()))
        con.commit()
        con.close()
        self.sup()
        self.assertEqual(self.runs(), [])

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
        self.sup()
        self.assertEqual(self.runs(), [])
        self.assertIn("sign-in", (self.home / "daily/ALERT.md").read_text())
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").unlink()
        self.sup()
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
        self.sup()
        runs = self.runs()
        (self.home / "daily/STOP").write_text("")
        self.sup()
        time.sleep(0.5)
        w = self.windows()
        self.assertIn("owner-project", w)
        self.assertFalse([x for x in w if x.startswith("pair-")])
        self.assertEqual(len(self.runs()), 2)  # no new runs while STOP
        (self.home / "daily/STOP").unlink()
        self.sup()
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

    def test_the_breaking_run_does_not_count_against_the_normal_builders(self):
        self.priority_file(("P1", "OPEN", "Alpha"))
        self.sup(DAILY_MAX_PARALLEL=1)
        self.sup(DAILY_MAX_PARALLEL=1)
        self.assertEqual(sorted(self.meta(r).get("lane", "evergreen") for r in self.runs()), ["breaking", "evergreen"])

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


if __name__ == "__main__":
    unittest.main()
