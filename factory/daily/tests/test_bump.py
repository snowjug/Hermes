"""Tests for bin/bump_slot.py (the slot bump of the breaking lane) with a fake job database and fake Studio commands:
python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, sqlite3, subprocess, sys, tempfile, unittest
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

BIN = Path(__file__).resolve().parents[2] / "bin"
IST = ZoneInfo("Asia/Kolkata")
SLOTS = {"A": ("14:00", "16:00"), "B": ("20:00", "22:00")}
FAKE_RESCHEDULE = '''
import json, os, sqlite3, sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
job, slot = sys.argv[1], sys.argv[2]
open(os.environ["FAKE_LOG"], "a").write(f"reschedule {job} {slot}\\n")
if f"{job}@{slot}" in os.environ.get("FAKE_FAIL_RESCHEDULE", "").split(","):
    print(json.dumps({"ok": False, "error": "simulated Studio failure"}))
    sys.exit(2)
at = datetime.strptime(slot, "%Y-%m-%d %H:%M").replace(tzinfo=ZoneInfo("Asia/Kolkata")).astimezone(timezone.utc).isoformat()
con = sqlite3.connect(os.environ["YTAUTO_DB"])
con.execute("UPDATE jobs SET publish_at=? WHERE id=?", (at, job))
con.commit()
print(json.dumps({"ok": True, "job": job, "want": slot}))
'''
FAKE_VERIFY = '''
import json, os, sqlite3, sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
vid, slot = sys.argv[1], sys.argv[3]
open(os.environ["FAKE_LOG"], "a").write(f"verify {vid} {slot}\\n")
row = sqlite3.connect(os.environ["YTAUTO_DB"]).execute("SELECT publish_at FROM jobs WHERE video_url LIKE ?", (f"%{vid}%",)).fetchone()
shown = datetime.fromisoformat(row[0]).astimezone(ZoneInfo("Asia/Kolkata")).strftime("%Y-%m-%d %H:%M") if row else None
ok = shown == slot and f"{vid}@{slot}" not in os.environ.get("FAKE_FAIL_VERIFY", "").split(",")
print(json.dumps({"video": vid, "date": shown, "ok": ok}))
sys.exit(0 if ok else 1)
'''
MON, TUE, WED = "2026-12-21", "2026-12-22", "2026-12-23"


def utc(day, hhmm):
    return datetime.strptime(f"{day} {hhmm}", "%Y-%m-%d %H:%M").replace(tzinfo=IST).astimezone(timezone.utc).isoformat()


class BumpTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "daily" / "runs").mkdir(parents=True)
        self.db = self.root / "state.db"
        con = sqlite3.connect(self.db)
        con.execute("CREATE TABLE jobs (id TEXT PRIMARY KEY, status TEXT, publish_at TEXT, video_url TEXT)")
        con.commit()
        con.close()
        (self.root / "fake_reschedule.py").write_text(FAKE_RESCHEDULE)
        (self.root / "fake_verify.py").write_text(FAKE_VERIFY)
        self.log = self.root / "studio.log"
        self.env = dict(os.environ, DAILY_HOME=str(self.root), YTAUTO_DB=str(self.db), FAKE_LOG=str(self.log), BUMP_BUSY_SLEEP="0", BUMP_BUSY_RETRIES="0", BUMP_VERIFY_RETRIES="1",
                        BUMP_RESCHEDULE_CMD=f"{sys.executable} {self.root / 'fake_reschedule.py'}", BUMP_VERIFY_CMD=f"{sys.executable} {self.root / 'fake_verify.py'}")
        self.topics = []
        self.n = 0
        self.breaking = "r-breaking"
        self.run_dir(self.breaking, lane="breaking")
        self.claim(self.breaking, "Hot Thing", "breaking")

    def tearDown(self):
        self.tmp.cleanup()

    # --- world building
    def run_dir(self, run, lane=None):
        d = self.root / "daily" / "runs" / run
        d.mkdir(parents=True, exist_ok=True)
        (d / "STATUS.json").write_text(json.dumps({"runid": run, "stage": "upload"}))
        (d / "LOG.md").write_text("")
        if lane:
            (d / "meta.json").write_text(json.dumps({"lane": lane}))

    def claim(self, run, name, lane):
        self.topics.append({"op": "claim", "ts": "2026-12-20T05:00:00+00:00", "run": run, "name": name, "names": [name.lower().replace(" ", "")], "repo": f"o/{run}",
                            "category": "creative", "ai": False, "lane": lane, "format": "other"})
        self.write_topics()

    def write_topics(self):
        (self.root / "daily" / "topics.jsonl").write_text("".join(json.dumps(e) + "\n" for e in self.topics))

    def pair(self, day, letter, name, lane="evergreen", status="done", run=True):
        """an uploaded pair: a video job and a Short job at the pair's slots; returns (video job id, short job id)"""
        self.n += 1
        vid, sid = f"{self.n:011d}"[:11].replace("0", "V"), f"{self.n:011d}"[:11].replace("0", "S")
        jv, js = f"job-{name}-v", f"job-{name}-s"
        v_at, s_at = SLOTS[letter]
        con = sqlite3.connect(self.db)
        con.execute("INSERT INTO jobs VALUES (?,?,?,?)", (jv, status, utc(day, v_at), f"https://youtu.be/{vid}"))
        con.execute("INSERT INTO jobs VALUES (?,?,?,?)", (js, status, utc(day, s_at), f"https://youtube.com/shorts/{sid}"))
        con.commit()
        con.close()
        if run:
            rid = f"r-{name}"
            self.run_dir(rid)
            self.claim(rid, name, lane)
            self.topics.append({"op": "publish", "ts": "2026-12-20T06:00:00+00:00", "run": rid, "video_url": f"https://youtu.be/{vid}",
                                "short_url": f"https://youtube.com/shorts/{sid}", "video_at": f"{day} {v_at}", "short_at": f"{day} {s_at}"})
            self.write_topics()
        return jv, js

    def bump(self, cmd, now, *extra, run=None):
        p = subprocess.run([sys.executable, str(BIN / "bump_slot.py"), cmd, "--run", run or self.breaking, "--now", now, *extra], capture_output=True, text=True, env=self.env)
        try:
            doc = json.loads(p.stdout)
        except ValueError:
            doc = {"raw": p.stdout, "err": p.stderr}
        return p.returncode, doc

    def jobs(self):
        con = sqlite3.connect(self.db)
        rows = dict((i, datetime.fromisoformat(a).astimezone(IST).strftime("%Y-%m-%d %H:%M")) for i, a in con.execute("SELECT id, publish_at FROM jobs"))
        con.close()
        return rows

    def studio_calls(self):
        return self.log.read_text().splitlines() if self.log.exists() else []

    def breaking_log(self):
        return (self.root / "daily" / "runs" / self.breaking / "LOG.md").read_text()

    def events(self):
        p = self.root / "daily" / "supervisor.log"
        return [json.loads(l) for l in p.read_text().splitlines()] if p.exists() else []

    def standard(self):
        """Mon A Stellarium (evergreen, with a run), Mon B Cloud Lab (no run: an old hand-made pair); Tue A is the first free pair"""
        self.stel = self.pair(MON, "A", "Stellarium")
        self.cloud = self.pair(MON, "B", "CloudLab", run=False)

    # --- plan
    def test_plan_takes_the_earliest_slot_and_moves_the_pair_behind_the_queue(self):
        self.standard()
        code, plan = self.bump("plan", f"{MON} 08:00")
        self.assertEqual(code, 0)
        self.assertTrue(plan["bump"], plan)
        self.assertEqual((plan["target"]["video_at"], plan["without_bump"]["video_at"], plan["gain_hours"]), (f"{MON} 14:00", f"{TUE} 14:00", 24.0))
        self.assertEqual((plan["displaced"]["name"], plan["displaced"]["run"], plan["displaced"]["lane"]), ("Stellarium", "r-Stellarium", "evergreen"))
        self.assertEqual((plan["new_slot"]["video_at"], plan["new_slot"]["short_at"]), (f"{TUE} 14:00", f"{TUE} 16:00"))
        # moving LATER: the Short goes first, so it never precedes its video
        self.assertEqual([(s["role"], s["from"], s["to"]) for s in plan["steps"]],
                         [("short", f"{MON} 16:00", f"{TUE} 16:00"), ("video", f"{MON} 14:00", f"{TUE} 14:00")])
        self.assertEqual(self.studio_calls(), [])  # plan never touches Studio

    def test_displaced_pair_goes_after_the_last_taken_pair_not_into_a_hole(self):
        self.standard()
        self.pair(TUE, "B", "Foo")  # Tue A is a hole between taken pairs
        code, plan = self.bump("plan", f"{MON} 08:00")
        self.assertTrue(plan["bump"], plan)
        self.assertEqual(plan["without_bump"]["video_at"], f"{TUE} 14:00")
        self.assertEqual(plan["new_slot"]["video_at"], f"{WED} 14:00")

    def test_no_bump_when_the_gain_is_under_12_hours(self):
        self.stel = self.pair(MON, "A", "Stellarium")  # Mon B is free: the breaking pair would only gain 6 h
        code, plan = self.bump("plan", f"{MON} 08:00")
        self.assertEqual((code, plan["bump"]), (0, False))
        self.assertIn("gain", plan["reason"])
        self.assertEqual(plan["first_free"]["video_at"], f"{MON} 20:00")

    def test_a_trend_or_breaking_pair_is_never_bumped(self):
        self.pair(MON, "A", "Trendy", lane="trend")
        self.pair(MON, "B", "CloudLab", run=False)
        code, plan = self.bump("plan", f"{MON} 08:00")
        self.assertTrue(plan["bump"], plan)
        self.assertEqual(plan["target"]["video_at"], f"{MON} 20:00")  # skipped the trend pair, took the next evergreen one
        self.assertIn("trend", plan["skipped"][0]["why"])

    def test_a_pair_less_than_3_hours_away_or_not_uploaded_is_not_bumped(self):
        self.pair(MON, "A", "Stellarium")
        self.pair(MON, "B", "Queued", status="queued")
        code, plan = self.bump("plan", f"{MON} 11:30")  # Mon A is 2.5 h away: allowed lead for a free slot, too close to bump
        self.assertFalse(plan["bump"], plan)
        reasons = " | ".join(s["why"] for s in plan["skipped"])
        self.assertIn("less than 3 h away", reasons)
        self.assertIn("not uploaded and Scheduled", reasons)

    def test_only_a_breaking_run_may_bump(self):
        self.standard()
        self.run_dir("r-plain")
        self.claim("r-plain", "Plain Tool", "evergreen")
        code, plan = self.bump("plan", f"{MON} 08:00", run="r-plain")
        self.assertFalse(plan["bump"])
        self.assertIn("not in the breaking lane", plan["reason"])

    def test_kill_switch(self):
        self.standard()
        (self.root / "daily" / "NO-BUMP").write_text("")
        code, plan = self.bump("plan", f"{MON} 08:00")
        self.assertFalse(plan["bump"])
        self.assertIn("NO-BUMP", plan["reason"])
        code, res = self.bump("apply", f"{MON} 08:00")
        self.assertEqual((code, res["bump"]), (0, False))
        self.assertEqual(self.studio_calls(), [])
        (self.root / "daily" / "NO-BUMP").unlink()
        (self.root / "daily" / "POLICY-HOLD").write_text("")  # no extra Studio sessions: nothing scheduled is moved
        code, plan = self.bump("apply", f"{MON} 08:00")
        self.assertEqual((plan["bump"], self.studio_calls()), (False, []))
        self.assertIn("POLICY-HOLD", plan["reason"])

    # --- apply
    def test_apply_moves_short_first_verifies_every_move_and_keeps_the_target_for_the_run(self):
        self.standard()
        before = self.jobs()
        code, res = self.bump("apply", f"{MON} 08:00", "--expect", f"{MON} 14:00")
        self.assertEqual(code, 0, res)
        self.assertTrue(res["bumped"])
        sv, ss = self.stel
        calls = self.studio_calls()
        resched = [c for c in calls if c.startswith("reschedule")]
        self.assertEqual(resched, [f"reschedule {ss} {TUE} 16:00", f"reschedule {sv} {TUE} 14:00"])
        # preflight first, then each move is followed by an independent read-back of its video
        self.assertEqual([c.split()[0] for c in calls], ["verify", "verify", "reschedule", "verify", "reschedule", "verify"])
        after = self.jobs()
        self.assertEqual((after[sv], after[ss]), (f"{TUE} 14:00", f"{TUE} 16:00"))
        self.assertEqual({k: v for k, v in after.items() if k not in self.stel}, {k: v for k, v in before.items() if k not in self.stel})
        res_file = json.loads((self.root / "daily" / "slot_reservations.json").read_text())["reservations"]
        self.assertEqual([(r["run"], r["video_at"]) for r in res_file], [(self.breaking, f"{MON} 14:00")])
        # the builder's next step, next_pair_slots --claim, returns the slot it now owns
        p = subprocess.run([sys.executable, str(BIN / "next_pair_slots.py"), "--claim", self.breaking, "--now", f"{MON} 08:05"], capture_output=True, text=True, env=self.env)
        self.assertEqual(json.loads(p.stdout)["video_at"], f"{MON} 14:00")
        # records
        ev = [e for e in self.events() if e["event"] == "bump_applied"]
        self.assertEqual(len(ev), 1)
        self.assertIn("BUMP done", self.breaking_log())
        self.assertIn("OWNER ACTION: FYI", self.breaking_log())
        status = json.loads((self.root / "daily" / "runs" / "r-Stellarium" / "STATUS.json").read_text())
        self.assertEqual(status["slots"], {"video_at": f"{TUE} 14:00", "short_at": f"{TUE} 16:00"})
        topic = [json.loads(l) for l in (self.root / "daily" / "topics.jsonl").read_text().splitlines() if '"publish"' in l][-1]
        self.assertEqual(topic["video_at"], f"{TUE} 14:00")

    def test_after_a_successful_bump_planning_again_is_a_no_op(self):
        self.standard()
        self.assertEqual(self.bump("apply", f"{MON} 08:00")[0], 0)
        code, plan = self.bump("plan", f"{MON} 08:10")
        self.assertFalse(plan["bump"], plan)
        self.assertEqual(plan["first_free"]["video_at"], f"{MON} 14:00")  # the run's own reservation is its slot

    def test_a_failed_video_move_puts_the_short_back_and_changes_nothing(self):
        self.standard()
        before = self.jobs()
        sv, ss = self.stel
        self.env["FAKE_FAIL_RESCHEDULE"] = f"{sv}@{TUE} 14:00"
        code, res = self.bump("apply", f"{MON} 08:00")
        self.assertEqual(code, 1, res)
        self.assertTrue(res["rolled_back"])
        self.assertEqual(self.jobs(), before)
        resched = [c for c in self.studio_calls() if c.startswith("reschedule")]
        self.assertEqual(resched, [f"reschedule {ss} {TUE} 16:00", f"reschedule {sv} {TUE} 14:00", f"reschedule {ss} {MON} 16:00"])
        self.assertFalse((self.root / "daily" / "slot_reservations.json").exists() and json.loads((self.root / "daily" / "slot_reservations.json").read_text())["reservations"])
        self.assertIn("rolled back", self.breaking_log())
        self.assertEqual([e["event"] for e in self.events()], ["bump_failed"])

    def test_a_move_that_studio_does_not_read_back_is_undone(self):
        self.standard()
        before = self.jobs()
        sv, ss = self.stel
        con = sqlite3.connect(self.db)
        short_vid = con.execute("SELECT video_url FROM jobs WHERE id=?", (ss,)).fetchone()[0].rsplit("/", 1)[1]
        con.close()
        self.env["FAKE_FAIL_VERIFY"] = f"{short_vid}@{TUE} 16:00"
        code, res = self.bump("apply", f"{MON} 08:00")
        self.assertEqual(code, 1, res)
        self.assertEqual(self.jobs(), before)
        self.assertIn("does not read back", res["error"])

    def test_preflight_failure_touches_nothing(self):
        self.standard()
        before = self.jobs()
        sv, ss = self.stel
        con = sqlite3.connect(self.db)
        short_vid = con.execute("SELECT video_url FROM jobs WHERE id=?", (ss,)).fetchone()[0].rsplit("/", 1)[1]
        con.close()
        self.env["FAKE_FAIL_VERIFY"] = f"{short_vid}@{MON} 16:00"
        code, res = self.bump("apply", f"{MON} 08:00")
        self.assertEqual(code, 1)
        self.assertIn("preflight", res["error"])
        self.assertEqual([c for c in self.studio_calls() if c.startswith("reschedule")], [])
        self.assertEqual(self.jobs(), before)

    def test_a_rollback_that_fails_is_reported_loudly(self):
        self.standard()
        sv, ss = self.stel
        self.env["FAKE_FAIL_RESCHEDULE"] = f"{sv}@{TUE} 14:00,{ss}@{MON} 16:00"
        code, res = self.bump("apply", f"{MON} 08:00")
        self.assertEqual(code, 3, res)
        self.assertTrue(res["rollback_problems"])
        self.assertIn("OWNER ACTION: URGENT", self.breaking_log())
        self.assertEqual([e["event"] for e in self.events()], ["bump_rollback_failed"])

    def test_expect_refuses_when_the_target_changed_and_dry_run_changes_nothing(self):
        self.standard()
        code, res = self.bump("apply", f"{MON} 08:00", "--expect", f"{TUE} 14:00")
        self.assertEqual(code, 2)
        self.assertIn("plan changed", res["refused"])
        before = self.jobs()
        code, res = self.bump("apply", f"{MON} 08:00", "--dry-run")
        self.assertEqual((code, res["dry_run"]), (0, True))
        self.assertEqual((self.jobs(), self.studio_calls()), (before, []))


if __name__ == "__main__":
    unittest.main()
