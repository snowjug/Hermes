"""Unit tests for bin/next_pair_slots.py (stdlib unittest):  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, sqlite3, sys, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"


def load(name):
    spec = importlib.util.spec_from_file_location(name, BIN / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# the 9 real jobs of Sat 19 Dec 22:48 IST (publish_at in UTC, as ytauto stores them)
REAL = [("20261218-b8582f", "2026-12-18T13:25:00+00:00", "done"), ("20261219-f5c5f8", "2026-12-19T14:30:00+00:00", "done"),
        ("20261219-57b963", "2026-12-19T16:30:00+00:00", "done"), ("20261219-8231bb", "2026-12-20T08:30:00+00:00", "done"),
        ("20261219-e40375", "2026-12-20T10:30:00+00:00", "done"), ("20261219-eb5c1f", "2026-12-20T14:30:00+00:00", "done"),
        ("20261219-4ad48a", "2026-12-20T16:30:00+00:00", "done"), ("20261219-58e9fa", "2026-12-21T14:30:00+00:00", "done"),
        ("20261219-df72bf", "2026-12-21T16:30:00+00:00", "done")]


class SlotTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        (root / "daily").mkdir()
        (root / "Hermes/yt-automation").mkdir(parents=True)
        os.environ["DAILY_HOME"] = str(root)
        os.environ["DAILY_FORMAT_FROM"] = "2099-01-01"  # the older calendars; the new-format tests drop it
        os.environ.pop("YTAUTO_DB", None)
        self.db = root / "Hermes/yt-automation/state.db"
        con = sqlite3.connect(self.db)
        con.execute("CREATE TABLE jobs (id TEXT PRIMARY KEY, status TEXT NOT NULL, publish_at TEXT)")
        con.executemany("INSERT INTO jobs VALUES (?,?,?)", [(i, s, p) for i, p, s in REAL])
        con.commit()
        con.close()
        self.m = load("next_pair_slots")

    def tearDown(self):
        os.environ.pop("DAILY_HOME", None)
        os.environ.pop("DAILY_FORMAT_FROM", None)
        self.tmp.cleanup()

    def add_job(self, jid, utc_iso, status="queued"):
        con = sqlite3.connect(self.db)
        con.execute("INSERT INTO jobs VALUES (?,?,?)", (jid, status, utc_iso))
        con.commit()
        con.close()

    def first(self, now, lead=150):
        return self.m.first_free(self.m.parse_ist(now), timedelta(minutes=lead), self.m.job_times(), self.m._load_res(self.m.parse_ist(now)))

    # acceptance criteria from the spec
    def test_sunday_morning_gives_monday_a(self):
        r = self.first("2026-12-20 10:00")
        self.assertEqual((r["day"], r["pair"], r["video_at"], r["short_at"]), ("2026-12-21", "A", "2026-12-21 14:00", "2026-12-21 16:00"))

    def test_monday_1pm_gives_tuesday_a(self):
        r = self.first("2026-12-21 13:00")
        self.assertEqual((r["day"], r["pair"], r["video_at"], r["short_at"]), ("2026-12-22", "A", "2026-12-22 14:00", "2026-12-22 16:00"))

    def test_runway_is_three_tonight(self):
        now = self.m.parse_ist("2026-12-19 23:00")
        rw = self.m.runway(now, timedelta(minutes=150), self.m.job_times(), [])
        self.assertEqual(rw["taken_pairs_ahead"], 3)  # Sun A, Sun B, Mon B
        self.assertEqual(rw["first_free"]["video_at"], "2026-12-21 14:00")

    def test_min_lead_boundary(self):
        self.assertEqual(self.first("2026-12-21 11:30")["video_at"], "2026-12-21 14:00")  # exactly 150 min ahead is fine
        self.assertEqual(self.first("2026-12-21 11:31")["video_at"], "2026-12-22 14:00")  # one minute short: next free pair

    def test_59_minute_window(self):
        self.add_job("x1", "2026-12-22T08:29:00+00:00")  # Tue 13:59 IST: 1 min before pair A's video slot
        self.assertEqual(self.first("2026-12-21 13:00")["video_at"], "2026-12-22 20:00")
        self.add_job("x2", "2026-12-22T14:30:00+00:00")  # Tue 20:00 takes pair B too
        self.assertEqual(self.first("2026-12-21 13:00")["video_at"], "2026-12-23 14:00")

    def test_a_job_an_hour_away_does_not_block(self):
        # 15:00 IST is 60 min after A's video slot and 60 min before its Short slot: outside the 59 min window of both
        self.add_job("x3", "2026-12-22T09:30:00+00:00")
        self.assertEqual(self.first("2026-12-21 13:00")["video_at"], "2026-12-22 14:00")
        # 14:59 IST is 59 min after the video slot: blocks
        self.add_job("x4", "2026-12-23T09:29:00+00:00")
        self.assertEqual(self.first("2026-12-22 15:00")["video_at"], "2026-12-22 20:00")

    def test_failed_and_cancelled_jobs_do_not_hold_a_slot(self):
        self.add_job("f1", "2026-12-22T08:30:00+00:00", "failed")
        self.add_job("c1", "2026-12-22T14:30:00+00:00", "cancelled")
        self.assertEqual(self.first("2026-12-21 13:00")["video_at"], "2026-12-22 14:00")

    def test_claims_are_exclusive_and_idempotent_and_expire(self):
        now = self.m.parse_ist("2026-12-20 10:00")
        lead = timedelta(minutes=150)
        a = self.m.claim("run-a", now, lead)
        b = self.m.claim("run-b", now, lead)
        self.assertEqual(a["video_at"], "2026-12-21 14:00")
        self.assertEqual(b["video_at"], "2026-12-22 14:00")  # Mon B is a job, so the next free pair is Tue A
        self.assertEqual(self.m.claim("run-a", now + timedelta(minutes=30), lead)["video_at"], "2026-12-21 14:00")  # same pair again
        c = self.m.claim("run-c", now, lead)
        self.assertEqual(c["video_at"], "2026-12-22 20:00")
        # a reservation expires after 4 h: run-b's slot is free again for a new run
        later = now + timedelta(hours=4, minutes=1)
        d = self.m.claim("run-d", later, lead)
        self.assertIn(d["video_at"], ("2026-12-22 14:00", "2026-12-22 20:00"))
        # release frees the pair at once
        self.assertEqual(self.m.release("run-a", later), 1)
        self.assertEqual(self.m.first_free(later, lead, self.m.job_times(), self.m._load_res(later))["video_at"], "2026-12-21 14:00")

    def test_reservation_taken_pairs_count_in_the_runway(self):
        now = self.m.parse_ist("2026-12-20 10:00")
        self.m.claim("run-a", now, timedelta(minutes=150))
        rw = self.m.runway(now, timedelta(minutes=150), self.m.job_times(), self.m._load_res(now))
        self.assertEqual(rw["taken_pairs_ahead"], 4)  # Sun A (job, still ahead at 10:00), Sun B, Mon A (reserved), Mon B
        self.assertEqual(rw["first_free"]["video_at"], "2026-12-22 14:00")

    # the slower pace (lead, 26 Dec 20:30): nothing before 30 Dec, then a video day every 3rd day (20:00 + 22:00) and one Short at 22:00 on the other days
    def test_after_the_pace_change_only_video_days_and_short_days_are_offered(self):
        self.assertEqual(self.first("2026-12-26 21:00"), {"day": "2026-12-30", "pair": "B", "video_at": "2026-12-30 20:00", "short_at": "2026-12-30 22:00"})
        now, lead = self.m.parse_ist("2026-12-26 21:00"), timedelta(minutes=150)
        self.assertEqual(self.m.claim("pair-1", now, lead)["video_at"], "2026-12-30 20:00")
        self.assertEqual(self.m.claim("pair-2", now, lead)["video_at"], "2027-01-02 20:00")
        shorts = [self.m.claim(f"short-{i}", now, lead, short=True) for i in range(3)]
        self.assertEqual([(s["video_at"], s["short_at"]) for s in shorts], [(None, "2026-12-31 22:00"), (None, "2027-01-01 22:00"), (None, "2027-01-03 22:00")])
        self.assertEqual(self.m.claim("short-0", now + timedelta(minutes=30), lead, short=True)["short_at"], "2026-12-31 22:00")  # asking again: the same day

    def test_a_short_only_run_claims_a_short_day(self):
        run = self.m.home() / "daily/runs/r-short"
        run.mkdir(parents=True)
        (run / "meta.json").write_text(json.dumps({"lane": "short"}))
        got = self.m.claim("r-short", self.m.parse_ist("2026-12-27 09:00"), timedelta(minutes=150))
        self.assertEqual((got["pair"], got["video_at"], got["short_at"]), ("S", None, "2026-12-31 22:00"))

    def test_runway_lists_the_free_slots_due_within_three_days(self):
        self.add_job("v", "2026-12-30T14:30:00+00:00")  # Wed 30 20:00 IST: that video day is booked
        rw = self.m.runway(self.m.parse_ist("2026-12-29 09:00"), timedelta(minutes=150), self.m.job_times(), [])
        self.assertEqual([(u["kind"], u["day"]) for u in rw["open"]], [("short", "2026-12-31"), ("short", "2027-01-01")])
        self.assertEqual(rw["taken_pairs_ahead"], 1)

    # NEW FORMAT (owner, 29 Dec; from 2 Jan): a long video Tue and Fri (and 2 Jan) at 20:00 + its cut Short 22:00 + a second Short 18:30 (growth, 1 Jan); one Short at 22:00 on the other days
    def test_new_format_long_days_carry_two_shorts(self):
        os.environ.pop("DAILY_FORMAT_FROM")
        now, lead = self.m.parse_ist("2027-01-01 09:00"), timedelta(minutes=150)
        units = lambda: [(d.day, p, v.strftime("%H:%M") if v else None, s.strftime("%H:%M")) for d, p, v, s in self.m.iter_units(now, days=5)]
        self.assertEqual(units(), [(1, "S", None, "22:00"), (2, "S", None, "18:30"), (2, "B", "20:00", "22:00"), (3, "S", None, "22:00"), (4, "S", None, "22:00"),
                                   (5, "S", None, "18:30"), (5, "B", "20:00", "22:00")])
        rw = self.m.runway(now, lead, self.m.job_times(), [])  # Shorts within 3 days, long videos within 5
        self.assertEqual([(u["day"][8:], u["kind"], u.get("long", False)) for u in rw["open"]],
                         [("01", "short", False), ("02", "short", False), ("02", "pair", True), ("03", "short", False), ("04", "short", False), ("05", "pair", True)])
        self.assertEqual(self.m.claim("long-1", now, lead)["video_at"], "2027-01-02 20:00")
        (self.m.home() / "daily/SUNDAY-LONG").write_text("")
        self.assertIn((3, "B", "20:00", "22:00"), units())

    def test_cli_prints_the_documented_json(self):
        import subprocess
        out = subprocess.run([sys.executable, str(BIN / "next_pair_slots.py"), "--now", "2026-12-20 10:00"], capture_output=True, text=True,
                             env={**os.environ, "DAILY_HOME": os.environ["DAILY_HOME"]})
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(json.loads(out.stdout), {"day": "2026-12-21", "pair": "A", "video_at": "2026-12-21 14:00", "short_at": "2026-12-21 16:00"})


if __name__ == "__main__":
    unittest.main()
