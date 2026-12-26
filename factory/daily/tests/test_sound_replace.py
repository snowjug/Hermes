"""Tests for bin/sound_replace.py, the replacement of the 10 scheduled pieces by their sparse re-mixes (DAILY-ADDENDUM-sound.md section 3), against a fake Studio, fake upload/retire/ytauto tools
(fixtures/replace_fake.py) and a throw-away home: the order of the steps, that nothing is retired before BOTH new uploads read back Scheduled, what a failure leaves behind, the limits and the registries.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, shutil, sqlite3, subprocess, sys, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
TOOL = Path(os.environ.get("DAILY_TEST_REPLACE") or BIN / "sound_replace.py")
FAKE = Path(__file__).resolve().parent / "fixtures/replace_fake.py"
UTC = timezone.utc
IST = timezone(timedelta(hours=5, minutes=30))
PAIRS = {"alpha": ["ep-alpha", "ep-alpha-short", "r-alpha"], "beta": ["ep-beta", "ep-beta-short", "r-beta"]}
IDS = {"ep-alpha": "-OLDV000001", "ep-alpha-short": "OLDS0000002", "ep-beta": "OLDV0000003", "ep-beta-short": "OLDS0000004"}  # the first one starts with '-': a legal YouTube id
JOBS = {"ep-alpha": "20261220-aa0001", "ep-alpha-short": "20261220-aa0002", "ep-beta": "20261220-bb0001", "ep-beta-short": "20261220-bb0002"}
TITLES = {"ep-alpha": "Alpha: A Free Tool That Does Things", "ep-alpha-short": "Alpha: One Thing, Fast", "ep-beta": "Beta: A Free Tool For Others", "ep-beta-short": "Beta: Two Things, Faster"}


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True, capture_output=True)


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "needs ffmpeg")
class ReplaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.media = tempfile.TemporaryDirectory()
        m = Path(cls.media.name)
        ffmpeg("-f", "lavfi", "-i", "testsrc=size=160x120:rate=25:duration=2", "-pix_fmt", "yuv420p", "-an", str(m / "v.mp4"))
        for name, hz in (("dense", 440), ("sparse", 660)):
            ffmpeg("-f", "lavfi", "-i", f"sine=frequency={hz}:duration=2", str(m / f"{name}.wav"))
            ffmpeg("-i", str(m / "v.mp4"), "-i", str(m / f"{name}.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", str(m / f"{name}.mp4"))
        ffmpeg("-f", "lavfi", "-i", "testsrc=size=160x120:rate=25:duration=2", "-pix_fmt", "yuv420p", "-an", "-crf", "40", str(m / "other.mp4"))  # another video stream

    @classmethod
    def tearDownClass(cls):
        cls.media.cleanup()

    def setUp(self, hours_ahead=48):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.fake_dir = self.home / "fake"
        self.fake_dir.mkdir()
        self.kit = self.home / "Hermes/Motion_as_kit"
        self.yt = self.home / "Hermes/yt-automation"
        self.yt.mkdir(parents=True)
        (self.home / "daily/runs").mkdir(parents=True)
        self.base = datetime.now(UTC).replace(second=0, microsecond=0) + timedelta(hours=hours_ahead)
        con = sqlite3.connect(str(self.yt / "state.db"))
        con.execute("create table jobs (id text primary key, source_name text, video_path text, status text, publish_at text, hints_json text, approved int, attempts int, next_attempt_at text, last_error text, video_url text, created_at text, updated_at text)")
        rows, topics = [], []
        for pair, (vep, sep, run) in PAIRS.items():
            topics.append(json.dumps({"op": "claim", "ts": "2026-12-20T00:00:00+00:00", "run": run, "name": pair.title(), "names": [pair], "repo": f"o/{pair}", "category": "other", "ai": False, "lane": "evergreen", "format": "other"}))
            (self.home / "daily/runs" / run).mkdir()
            (self.home / "daily/runs" / run / "STATUS.json").write_text(json.dumps({"stage": "done", "urls": {"video": f"https://youtu.be/{IDS[vep]}", "short": f"https://youtube.com/shorts/{IDS[sep]}"}}))
            for k, ep in enumerate((vep, sep)):
                at = self.base + timedelta(hours=2 * k + (0 if pair == "alpha" else 6))
                url = f"https://youtu.be/{IDS[ep]}" if k == 0 else f"https://youtube.com/shorts/{IDS[ep]}"
                con.execute("insert into jobs values (?,?,?,?,?,?,?,?,?,?,?,?,?)", (JOBS[ep], "final.mp4", "x", "done", at.strftime("%Y-%m-%dT%H:%M:%S+00:00"), json.dumps({"_verify": {"state": "Scheduled"}}), 1, 0, None, None, url, "t", "t"))
                (self.yt / "work" / JOBS[ep]).mkdir(parents=True)
                (self.yt / "work" / JOBS[ep] / "metadata.json").write_text(json.dumps({"title": TITLES[ep]}))
                self.studio_set(IDS[ep], "Scheduled", at.astimezone(IST).strftime("%Y-%m-%d %H:%M"))
                self.make_episode(ep, k == 1)
        con.commit()
        con.close()
        (self.home / "daily/topics.jsonl").write_text("\n".join(topics) + "\n")
        rows = []
        for pair, (vep, sep, run) in PAIRS.items():
            rows.append(f"| 24 Dec 2026 | [{TITLES[vep]}](https://youtu.be/{IDS[vep]}) | [{TITLES[sep]}](https://youtube.com/shorts/{IDS[sep]}) | [{pair.title()}](https://github.com/o/{pair}) · "
                        f"[video episode](Motion_as_kit/episodes/{vep}/) · [Short episode](Motion_as_kit/episodes/{sep}/) |")
        (self.home / "Hermes/README.md").write_text("# x\n\n## Published\n\n| Date | Video | Short | Tool |\n|---|---|---|---|\n" + "\n".join(rows) + "\n\n## Gallery\n")
        self.readme_before = (self.home / "Hermes/README.md").read_text()
        py = f"{sys.executable} {FAKE}"
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "REPLACE_KIT": str(self.kit), "REPLACE_YT": str(self.yt), "README_MD": str(self.home / "Hermes/README.md"),
                    "REPLACE_PAIRS": json.dumps(PAIRS), "REPLACE_UPLOAD_CMD": f"{py} upload", "REPLACE_SCHEDULE_CMD": f"{py} schedule", "REPLACE_RETIRE_CMD": f"{py} retire",
                    "REPLACE_YTAUTO": f"{py} ytauto", "REPLACE_RESCHEDULE_CMD": f"{py} reschedule", "REPLACE_XVFB": "", "FAKE_DIR": str(self.fake_dir), "REPLACE_NO_COMMIT": "1", "REPLACE_RETRY_SLEEP_S": "0"}

    def tearDown(self):
        self.tmp.cleanup()

    # ---- the world
    @staticmethod
    def live_meta(short_ep):
        return json.dumps({"title": TITLES[short_ep], "description": f"Full breakdown: https://youtu.be/{IDS[short_ep[:-len('-short')]]}"})

    def make_episode(self, ep, short):
        m = Path(self.media.name)
        out = self.kit / "episodes" / ep / "out"
        (out / "resound").mkdir(parents=True)
        (self.kit / "episodes" / ep / "publish").mkdir(parents=True)
        (self.kit / "episodes" / ep / "publish/metadata.json").write_text(json.dumps({"title": TITLES[ep], "description": "d"}))
        if short:  # the metadata the scheduled Short went up with (studio_read compares the live Short with this file)
            (self.kit / "episodes" / ep / "publish/metadata.upload.json").write_text(self.live_meta(ep))
        shutil.copy(m / "dense.mp4", out / "final.dense.mp4")
        shutil.copy(m / "sparse.mp4", out / "final.mp4")
        import hashlib
        sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
        (out / "gates.json").write_text(json.dumps({"pass": True, "sound": {"sfx_density": "PASS", "voice>sfx": "PASS"}}))
        (out / "sound_report.json").write_text(json.dumps({"profile": "sparse"}))
        (out / "resound/report.json").write_text(json.dumps({"ok": True, "old": {"final_sha256": sha(out / "final.dense.mp4"), "hits_per_min": 240.0, "voice_over_sfx": {"median": 18.0, "p10": 5.0}},
                                                             "new": {"final_sha256": sha(out / "final.mp4"), "hits_per_min": 21.0, "voice_over_sfx": {"median": 23.0, "p10": 9.0}}}))

    def studio_set(self, vid, state, slot):
        f = self.fake_dir / "studio.json"
        d = json.loads(f.read_text()) if f.exists() else {}
        d[vid] = {"state": state, "slot": slot}
        f.write_text(json.dumps(d))

    def studio(self):
        return json.loads((self.fake_dir / "studio.json").read_text())

    def config(self, **kw):
        (self.fake_dir / "config.json").write_text(json.dumps(kw))

    def tool(self, *args):
        return subprocess.run([sys.executable, str(TOOL), *args], capture_output=True, text=True, env=self.env, timeout=600)

    def calls(self):
        f = self.fake_dir / "calls.log"
        return [json.loads(l) for l in f.read_text().splitlines()] if f.exists() else []

    def journal(self):
        return json.loads((self.home / "daily/replace.json").read_text())

    def jobs(self):
        con = sqlite3.connect(str(self.yt / "state.db"))
        d = {r[0]: (r[1], r[2]) for r in con.execute("select id, status, video_url from jobs")}
        con.close()
        return d

    def init(self):
        r = self.tool("init")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_init_matches_every_piece_to_its_job_by_the_title_and_refuses_a_public_one(self):
        self.init()
        j = self.journal()
        self.assertEqual({ep: (p["old"]["job"], p["old"]["video_id"], p["state"]) for ep, p in j["pieces"].items()}, {ep: (JOBS[ep], IDS[ep], "pending") for ep in IDS})
        self.assertEqual(self.tool("init").returncode, 3)  # an existing journal is not overwritten
        con = sqlite3.connect(str(self.yt / "state.db"))
        con.execute("update jobs set hints_json=? where id=?", (json.dumps({"_verify": {"state": "Public"}}), JOBS["ep-beta"]))
        con.commit()
        con.close()
        (self.home / "daily/replace.json").unlink()
        r = self.tool("init")
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertIn("a public piece is never touched", r.stdout)

    def test_a_pair_is_replaced_in_the_right_order_and_every_id_moves(self):
        self.init()
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        calls = self.calls()
        names = [c["tool"] + ":" + (c["argv"][0] if c["tool"] in ("upload", "ytauto") else c["argv"][-1]) for c in calls]
        first_destructive = min(i for i, n in enumerate(names) if n.startswith(("ytauto:cancel", "retire:")))
        uploads = [i for i, n in enumerate(names) if n.startswith("upload:")]
        self.assertEqual(len(uploads), 2)
        self.assertTrue(max(uploads) < first_destructive, names)  # both new uploads exist before anything old is touched
        between = names[max(uploads) + 1:first_destructive]
        self.assertIn("schedule:NEWVID00001", between)  # and both are read back once more right before the old ones go
        self.assertIn("schedule:NEWSHT00002", between)
        up_video, up_short = [c for c in calls if c["tool"] == "upload"]
        self.assertEqual(up_video["argv"][0], "ep-alpha")
        self.assertEqual(up_short["argv"][0], "ep-alpha-short")
        self.assertEqual(up_video["argv"][up_video["argv"].index("--replace-of") + 1], JOBS["ep-alpha"])
        slot = self.studio()["NEWVID00001"]["slot"]
        self.assertEqual(up_video["argv"][up_video["argv"].index("--at") + 1], slot)
        self.assertEqual(up_short["argv"][up_short["argv"].index("--video-url") + 1], "https://youtu.be/NEWVID00001")  # the Short's description links the NEW video
        retires = [c for c in calls if c["tool"] == "retire"]
        self.assertEqual([c["argv"][-1] for c in retires], [IDS["ep-alpha"], IDS["ep-alpha-short"]])
        for c in [c for c in calls if c["tool"] in ("schedule", "retire")]:
            self.assertEqual(c["argv"][-2], "--", c)  # an id that starts with '-' is passed behind '--'
        cancels = [i for i, n in enumerate(names) if n.startswith("ytauto:cancel")]
        retire_at = [i for i, n in enumerate(names) if n.startswith("retire:")]
        self.assertTrue(cancels[0] < retire_at[0] and cancels[1] < retire_at[1], names)  # the DB cancel comes first: the verifier must not repair a Private video
        st = self.studio()
        self.assertEqual((st[IDS["ep-alpha"]]["state"], st[IDS["ep-alpha-short"]]["state"], st["NEWVID00001"]["state"], st["NEWSHT00002"]["state"]), ("Private", "Private", "Scheduled", "Scheduled"))
        jobs = self.jobs()
        self.assertEqual((jobs[JOBS["ep-alpha"]][0], jobs[JOBS["ep-alpha-short"]][0], jobs[JOBS["ep-beta"]][0]), ("cancelled", "cancelled", "done"))  # the other pair is untouched
        self.assertEqual({p["state"] for ep, p in self.journal()["pieces"].items() if p["pair"] == "alpha"}, {"done"})
        self.assertEqual({p["state"] for ep, p in self.journal()["pieces"].items() if p["pair"] == "beta"}, {"pending"})
        readme = (self.home / "Hermes/README.md").read_text().split("\n")
        row = next(l for l in readme if "ep-alpha/" in l)
        self.assertIn("https://youtu.be/NEWVID00001", row)
        self.assertIn("https://youtube.com/shorts/NEWSHT00002", row)
        self.assertNotIn(IDS["ep-alpha"], row)
        self.assertEqual([l for l in readme if "ep-beta/" in l], [l for l in self.readme_before.split("\n") if "ep-beta/" in l])
        topics = [json.loads(l) for l in (self.home / "daily/topics.jsonl").read_text().splitlines()]
        self.assertEqual(topics[-1]["op"], "publish")
        self.assertEqual((topics[-1]["run"], topics[-1]["video_url"], topics[-1]["short_url"]), ("r-alpha", "https://youtu.be/NEWVID00001", "https://youtube.com/shorts/NEWSHT00002"))
        self.assertEqual(json.loads((self.home / "daily/runs/r-alpha/STATUS.json").read_text())["urls"], {"video": "https://youtu.be/NEWVID00001", "short": "https://youtube.com/shorts/NEWSHT00002"})
        remix = (self.home / "daily/SOUND-REMIX.md").read_text()
        self.assertIn("240.0 -> 21.0", remix)
        self.assertIn(f"{IDS['ep-alpha']} -> NEWVID00001", remix)
        self.assertIn(IDS["ep-alpha"], (self.home / "daily/SOUND-OWNER-TODO.md").read_text())  # the owner is told which private duplicates to delete
        self.assertIn("https://youtu.be/NEWVID00001", self.meta_file().read_text())  # once the pair is done the new Short's own upload metadata stays
        self.assertNotIn("meta_backup", self.journal()["pieces"]["ep-alpha-short"])

    def test_nothing_is_retired_until_both_new_uploads_are_verified_and_a_rerun_resumes(self):
        self.init()
        self.config(fail_upload=["ep-alpha-short"])
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertFalse([c for c in self.calls() if c["tool"] == "retire" or (c["tool"] == "ytauto")])
        j = self.journal()
        self.assertEqual((j["pieces"]["ep-alpha"]["state"], j["pieces"]["ep-alpha-short"]["state"], j["fails_in_a_row"]), ("scheduled_new", "pending", 1))
        self.assertEqual(self.jobs()[JOBS["ep-alpha"]][0], "done")  # the originals are untouched and still watched
        self.config()
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(len([c for c in self.calls() if c["tool"] == "upload" and c["argv"][0] == "ep-alpha"]), 1)  # the new video was not uploaded a second time
        self.assertEqual(self.journal()["fails_in_a_row"], 0)

    def test_a_retire_that_fails_puts_the_old_job_back_and_warns_the_owner(self):
        self.init()
        self.config(fail_retire=[IDS["ep-alpha-short"]])
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 1, r.stdout)
        jobs = self.jobs()
        self.assertEqual(jobs[JOBS["ep-alpha"]][0], "cancelled")  # that old video is Private now
        self.assertEqual(jobs[JOBS["ep-alpha-short"]][0], "done")  # this one is still scheduled: the verifier must keep watching it
        todo = (self.home / "daily/SOUND-OWNER-TODO.md").read_text()
        self.assertIn("DUPLICATE RISK", todo)
        self.assertIn(IDS["ep-alpha-short"], todo)
        self.assertEqual(self.journal()["pieces"]["ep-alpha"]["state"], "retired_old")

    def test_a_slot_less_than_3_hours_away_is_left_alone(self):
        self.tearDown()
        self.setUp(hours_ahead=1)
        self.init()
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertFalse([c for c in self.calls() if c["tool"] in ("upload", "retire", "ytauto")])
        self.assertEqual(self.journal()["pieces"]["ep-alpha"]["state"], "skipped")

    def test_the_kill_switch_and_a_public_old_upload_stop_everything(self):
        self.init()
        (self.home / "daily/NO-REPLACE").write_text("stop")
        self.assertEqual(self.tool("run", "alpha").returncode, 2)
        self.assertEqual(self.calls(), [])
        (self.home / "daily/NO-REPLACE").unlink()
        self.studio_set(IDS["ep-alpha"], "Public", self.studio()[IDS["ep-alpha"]]["slot"])
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertFalse([c for c in self.calls() if c["tool"] in ("upload", "retire", "ytauto")])

    def test_a_policy_hold_refuses_every_replacement_upload(self):
        self.init()
        (self.home / "daily/POLICY-HOLD").write_text("hold")
        self.assertEqual(self.tool("run", "alpha").returncode, 2)
        self.assertEqual(self.calls(), [])
        r = subprocess.run([sys.executable, str(BIN / "upload_piece.py"), "ep-alpha", "--at", "2027-01-01 10:00", "--replace-of", "job"], capture_output=True, text=True, env=self.env, timeout=60)
        self.assertEqual((r.returncode, "POLICY-HOLD" in r.stdout), (9, True), r.stdout + r.stderr)

    def test_a_sparse_file_that_changed_more_than_the_effects_is_refused_without_counting_as_a_failure(self):
        self.init()
        out = self.kit / "episodes/ep-alpha/out"
        shutil.copy(Path(self.media.name) / "other.mp4", out / "final.mp4")  # another video stream
        import hashlib
        rep = json.loads((out / "resound/report.json").read_text())
        rep["new"]["final_sha256"] = hashlib.sha256((out / "final.mp4").read_bytes()).hexdigest()
        (out / "resound/report.json").write_text(json.dumps(rep))
        os.utime(out / "gates.json", (os.path.getmtime(out / "final.mp4") + 5,) * 2)
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertIn("video stream", r.stdout)
        self.assertEqual(self.journal().get("fails_in_a_row"), 0)
        self.assertFalse([c for c in self.calls() if c["tool"] == "upload"])
        for mutate, text in ((lambda: (out / "gates.json").write_text(json.dumps({"pass": True, "sound": {"sfx_density": "FAIL", "voice>sfx": "PASS"}})), "gates.json"),
                             (lambda: (out / "sound_report.json").write_text(json.dumps({"profile": "dense"})), "sparse")):
            shutil.copy(Path(self.media.name) / "sparse.mp4", out / "final.mp4")
            rep["new"]["final_sha256"] = hashlib.sha256((out / "final.mp4").read_bytes()).hexdigest()
            (out / "resound/report.json").write_text(json.dumps(rep))
            (out / "gates.json").write_text(json.dumps({"pass": True, "sound": {"sfx_density": "PASS", "voice>sfx": "PASS"}}))
            (out / "sound_report.json").write_text(json.dumps({"profile": "sparse"}))
            os.utime(out / "gates.json", (os.path.getmtime(out / "final.mp4") + 5,) * 2)
            mutate()
            os.utime(out / "gates.json", (os.path.getmtime(out / "final.mp4") + 5,) * 2)
            r = self.tool("run", "alpha")
            self.assertEqual(r.returncode, 2, (text, r.stdout))
            self.assertIn(text, r.stdout)

    def test_at_most_8_uploads_in_24_hours_and_2_failures_in_a_row_stop_the_run(self):
        self.init()
        j = self.journal()
        j["uploads"] = [(datetime.now(UTC) - timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M:%SZ")] * 8
        (self.home / "daily/replace.json").write_text(json.dumps(j))
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertIn("limit 8", r.stdout)
        j["uploads"] = []
        j["fails_in_a_row"] = 0
        (self.home / "daily/replace.json").write_text(json.dumps(j))
        self.config(fail_upload=["ep-alpha"])
        self.assertEqual(self.tool("run", "alpha").returncode, 1)
        self.assertEqual(self.tool("run", "alpha").returncode, 1)
        third = self.tool("run", "alpha")
        self.assertEqual(third.returncode, 2)
        self.assertIn("2 failures in a row", third.stdout)
        self.assertEqual(len([c for c in self.calls() if c["tool"] == "upload"]), 2)  # the third attempt did not even start
        self.assertEqual(self.tool("reset").returncode, 0)
        self.config()
        self.assertEqual(self.tool("run", "alpha").returncode, 0)

    def test_a_pair_is_not_started_when_its_two_uploads_would_pass_the_limit(self):
        self.init()
        j = self.journal()
        recent = (datetime.now(UTC) - timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M:%SZ")
        j["uploads"] = [recent] * 7
        (self.home / "daily/replace.json").write_text(json.dumps(j))
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertIn("7 replacement uploads in the last 24 h and this pair needs 2 more (limit 8)", r.stdout)
        self.assertFalse([c for c in self.calls() if c["tool"] == "upload"])  # not even the video: a half-done pair would leave two copies scheduled until the window rolls
        self.assertEqual(self.journal()["pieces"]["ep-alpha"]["state"], "pending")
        j["uploads"] = [recent] * 6
        (self.home / "daily/replace.json").write_text(json.dumps(j))
        self.assertEqual(self.tool("run", "alpha").returncode, 0)  # 6 + 2 = 8 is allowed

    def test_a_pair_that_cannot_be_completed_is_rolled_back_to_its_originals(self):
        self.init()
        self.config(fail_retire=[IDS["ep-alpha"]])
        self.assertEqual(self.tool("run", "alpha").returncode, 1)  # both new uploads are scheduled, the first retire fails
        r = self.tool("rollback", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        st = self.studio()
        self.assertEqual((st["NEWVID00001"]["state"], st["NEWSHT00002"]["state"], st[IDS["ep-alpha"]]["state"]), ("Private", "Private", "Scheduled"))  # the originals stay
        self.assertEqual({p["state"] for p in self.journal()["pieces"].values() if p["pair"] == "alpha"}, {"rolled_back"})
        jobs = self.jobs()
        self.assertEqual((jobs["20261222-000001"][0], jobs[JOBS["ep-alpha"]][0]), ("cancelled", "done"))

    def test_a_rollback_is_refused_once_an_old_upload_is_retired(self):
        self.init()
        self.config(fail_retire=[IDS["ep-alpha-short"]])
        self.assertEqual(self.tool("run", "alpha").returncode, 1)  # the old video is Private, the old Short is not
        r = self.tool("rollback", "alpha")
        self.assertEqual(r.returncode, 1)
        self.assertEqual(self.studio()["NEWVID00001"]["state"], "Scheduled")  # nothing was rolled back

    def test_a_busy_robot_is_waited_for(self):
        self.init()
        self.config(busy_schedule=3, busy_retire=2)
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertGreaterEqual(len([c for c in self.calls() if c["tool"] == "schedule"]), 7)
        self.assertGreaterEqual(len([c for c in self.calls() if c["tool"] == "retire"]), 4)

    def test_a_read_back_refused_by_the_channel_guard_is_retried(self):
        self.init()
        self.config(wrong_channel=3)
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual({p["state"] for p in self.journal()["pieces"].values() if p["pair"] == "alpha"}, {"done"})

    def test_a_robot_that_stays_busy_for_many_tries_is_waited_for(self):
        self.init()
        self.config(no_url=["ep-alpha"], busy_upload=40)
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_a_stop_half_way_says_how_to_finish_or_undo_before_the_slot(self):
        self.init()
        todo = self.home / "daily/SOUND-OWNER-TODO.md"
        self.config(fail_upload=["ep-alpha"])  # nothing new exists: nothing to warn about
        self.assertEqual(self.tool("run", "alpha").returncode, 1)
        self.assertNotIn("DUPLICATE RISK", todo.read_text() if todo.exists() else "")
        self.config(fail_upload=["ep-alpha-short"])  # the new video is scheduled, the Short fails
        self.assertEqual(self.tool("run", "alpha").returncode, 1)
        text = todo.read_text()
        self.assertIn("DUPLICATE RISK", text)
        self.assertIn("sound_replace.py run alpha", text)
        self.assertIn("sound_replace.py rollback alpha", text)

    def test_a_rollback_cancels_a_new_job_that_has_no_video_yet(self):
        self.init()
        self.env["REPLACE_BUSY_TRIES"] = "2"
        self.config(no_url=["ep-alpha"], busy_upload=1000)  # the job exists, the robot never gets free to upload it
        self.assertEqual(self.tool("run", "alpha").returncode, 1)
        job = self.journal()["pieces"]["ep-alpha"]["new"]["job"]
        self.assertEqual(self.jobs()[job][0], "pending")  # the tick would upload it later
        r = self.tool("rollback", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.jobs()[job][0], "cancelled")
        self.assertEqual(self.journal()["pieces"]["ep-alpha"]["state"], "rolled_back")
        self.assertEqual(self.jobs()[JOBS["ep-alpha"]][0], "done")  # the original is untouched
        self.assertFalse([c for c in self.calls() if c["tool"] == "retire"])  # nothing in Studio to retire

    def test_a_finished_pair_can_be_replaced_a_second_time_for_the_music(self):
        self.init()
        self.assertEqual(self.tool("run", "alpha").returncode, 0)
        first = {ep: self.journal()["pieces"][ep]["new"]["video_id"] for ep in ("ep-alpha", "ep-alpha-short")}
        self.assertEqual(self.tool("again", "beta").returncode, 2)  # not done: nothing to replace a second time
        r = self.tool("again", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        j = self.journal()
        self.assertEqual({ep: (j["pieces"][ep]["old"]["video_id"], j["pieces"][ep]["state"], j["pieces"][ep]["round"]) for ep in first}, {ep: (v, "pending", 2) for ep, v in first.items()})
        self.assertEqual(len(j["archive"]), 2)
        import hashlib
        sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
        for ep in first:  # the re-mix: the uploaded sparse file is kept, the new final has other audio and the same picture
            out = self.kit / "episodes" / ep / "out"
            shutil.copy(out / "final.mp4", out / "final.sparse.mp4")
            shutil.copy(Path(self.media.name) / "dense.mp4", out / "final.mp4")
            (out / "resound/report.json").write_text(json.dumps({"ok": True, "music": True, "old_file": "final.sparse.mp4", "old": {"final_sha256": sha(out / "final.sparse.mp4"), "voice_over_music": {"median": 13.9, "p10": 7.7, "pause": 7.4}},
                                                                "new": {"final_sha256": sha(out / "final.mp4"), "voice_over_music": {"median": 21.0, "p10": 14.7, "pause": 17.6}}}))
            (out / "gates.json").write_text(json.dumps({"pass": True, "sound": {"sfx_density": "PASS", "voice>sfx": "PASS", "voice>music": "FAIL"}}))
        refused = self.tool("run", "alpha")
        self.assertIn("voice>music PASS", refused.stdout)
        for ep in first:
            (self.kit / "episodes" / ep / "out/gates.json").write_text(json.dumps({"pass": True, "sound": {"sfx_density": "PASS", "voice>sfx": "PASS", "voice>music": "PASS"}}))
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        j = self.journal()
        for ep, v1 in first.items():
            self.assertEqual(j["pieces"][ep]["state"], "done")
            self.assertEqual(self.studio()[v1]["state"], "Private")  # the first re-mix is retired too
            self.assertNotEqual(j["pieces"][ep]["new"]["video_id"], v1)
        readme = (self.home / "Hermes/README.md").read_text()
        for ep in first:
            self.assertIn(j["pieces"][ep]["new"]["video_id"], readme)
            self.assertNotIn(first[ep], readme)
        self.assertEqual(self.tool("report").returncode, 0)
        self.assertIn("13.9 / 7.7 / 7.4 -> 21.0 / 14.7 / 17.6", (self.home / "daily/SOUND-REMIX.md").read_text())  # the music of the second round is reported

        second = {ep: j["pieces"][ep]["new"]["video_id"] for ep in first}  # the owner relaxes the rule: the earlier uploads again, no new upload
        uploads = len([c for c in self.calls() if c["tool"] == "upload"])
        r = self.tool("restore", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        j = self.journal()
        for ep, v1 in first.items():
            self.assertEqual((j["pieces"][ep]["state"], j["pieces"][ep]["new"]["video_id"], j["pieces"][ep]["round"]), ("done", v1, 3))
            self.assertEqual((self.studio()[v1]["state"], self.studio()[second[ep]]["state"]), ("Scheduled", "Private"))
            self.assertIn(v1, (self.home / "Hermes/README.md").read_text())
        self.assertEqual(len([c for c in self.calls() if c["tool"] == "upload"]), uploads)
        short_meta = (self.kit / "episodes/ep-alpha-short/publish/metadata.upload.json").read_text()
        self.assertIn(first["ep-alpha"], short_meta)  # the Short's local metadata links the restored video again
        self.assertNotIn(second["ep-alpha"], short_meta)
        owner = (self.home / "daily/SOUND-OWNER-TODO.md").read_text()
        for ep in first:
            self.assertNotIn(first[ep], owner)  # never ask the owner to delete what is scheduled again
            self.assertIn(second[ep], owner)
        self.assertEqual(self.tool("report").returncode, 0)
        report = (self.home / "daily/SOUND-REMIX.md").read_text()
        self.assertIn("the earlier version again", report)
        self.assertIn("21.0 / 14.7 / 17.6 -> 13.9 / 7.7 / 7.4", report)

    def test_the_readme_row_must_be_exactly_one(self):
        self.init()
        readme = self.home / "Hermes/README.md"
        row = next(l for l in readme.read_text().split("\n") if "ep-alpha/" in l)
        readme.write_text(readme.read_text().replace(row, row + "\n" + row))
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("need exactly one", r.stdout)
        self.assertEqual(readme.read_text().count(IDS["ep-alpha"]), 2)  # not edited

    def test_retire_itself_refuses_while_the_short_is_not_scheduled(self):
        self.init()
        import importlib.util
        from unittest import mock
        with mock.patch.dict(os.environ, {k: v for k, v in self.env.items() if k.startswith(("DAILY_", "REPLACE_", "README_", "FAKE_"))}):
            spec = importlib.util.spec_from_file_location("sound_replace_under_test", TOOL)
            mod = importlib.util.module_from_spec(spec)
            sys.path.insert(0, str(TOOL.parent))
            spec.loader.exec_module(mod)
            with mod.Journal() as J:
                J.data["pieces"]["ep-alpha"]["state"] = "scheduled_new"
                J.data["pieces"]["ep-alpha"]["new"] = {"job": "20261222-000001", "video_id": "NEWVID00001", "url": "https://youtu.be/NEWVID00001"}
                with self.assertRaises(mod.Stop) as cm:
                    mod.retire(J, "alpha", False)
        self.assertIn("nothing is retired before BOTH", str(cm.exception))
        self.assertFalse([c for c in self.calls() if c["tool"] in ("retire", "ytauto")])

    def test_a_new_job_without_a_video_is_uploaded_by_the_tool_and_the_pair_goes_on(self):
        self.init()
        self.config(no_url=["ep-alpha"], busy_upload=2)  # upload_piece found the robot busy: the job exists, nothing is uploaded
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        calls = self.calls()
        uploads = [c for c in calls if c["tool"] == "ytauto" and c["argv"][0] == "upload"]
        self.assertEqual(len(uploads), 3)  # twice "a tick is running", then done
        self.assertEqual([c["argv"][0] for c in calls if c["tool"] == "ytauto"][:5], ["upload", "upload", "upload", "verify", "show"])
        up_short = [c for c in calls if c["tool"] == "upload"][1]
        self.assertEqual(up_short["argv"][up_short["argv"].index("--video-url") + 1], "https://youtu.be/NEWVID00001")  # taken from `ytauto show`
        self.assertEqual(self.studio()["NEWVID00001"]["state"], "Scheduled")
        self.assertEqual(len([c for c in calls if c["tool"] == "upload" and c["argv"][0] == "ep-alpha"]), 1)  # the video was never added a second time
        self.assertEqual(self.journal()["pieces"]["ep-alpha"]["state"], "done")

    def test_a_job_that_never_gets_a_video_stops_the_pair_with_the_originals_untouched(self):
        self.init()
        self.env["REPLACE_BUSY_TRIES"] = "3"
        self.config(no_url=["ep-alpha"], busy_upload=99)
        r = self.tool("run", "alpha")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("is not uploaded", r.stdout)
        self.assertFalse([c for c in self.calls() if c["tool"] == "retire"])
        self.assertEqual(self.jobs()[JOBS["ep-alpha"]][0], "done")
        self.assertEqual(self.tool("report").returncode, 0)  # the report works at any time
        self.assertIn("alpha", (self.home / "daily/SOUND-REMIX.md").read_text())

    def test_a_dry_run_changes_nothing(self):
        self.init()
        before = (self.home / "daily/replace.json").read_text()
        r = self.tool("run", "alpha", "--dry-run")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("DRY RUN", r.stdout)
        self.assertFalse([c for c in self.calls() if c["tool"] in ("upload", "retire", "ytauto")])
        self.assertEqual(json.loads((self.home / "daily/replace.json").read_text())["pieces"]["ep-alpha"]["state"], json.loads(before)["pieces"]["ep-alpha"]["state"])
        self.assertEqual((self.home / "Hermes/README.md").read_text(), self.readme_before)
        self.assertEqual(self.meta_file().read_text(), self.live_meta("ep-alpha-short"))

    def meta_file(self, ep="ep-alpha-short"):
        return self.kit / "episodes" / ep / "publish/metadata.upload.json"

    def test_the_live_shorts_upload_metadata_is_put_back_when_its_replacement_fails_or_is_rolled_back(self):
        self.init()
        live = self.live_meta("ep-alpha-short")
        self.config(fail_upload=["ep-alpha-short"])
        self.assertEqual(self.tool("run", "alpha").returncode, 1)  # upload_piece wrote the new video's URL into the file and then failed
        self.assertEqual(self.meta_file().read_text(), live)  # the original Short is still the live one: its file is as it was
        self.assertNotIn("meta_backup", self.journal()["pieces"]["ep-alpha-short"])
        self.config(fail_retire=[IDS["ep-alpha"]])
        self.assertEqual(self.tool("run", "alpha").returncode, 1)  # both new uploads exist, the first retire fails
        self.assertIn("https://youtu.be/NEWVID00001", self.meta_file().read_text())  # the file belongs to the new Short for now
        self.assertEqual(self.tool("rollback", "alpha").returncode, 0)
        self.assertEqual(self.meta_file().read_text(), live)  # rolled back: the original Short's file again
        self.assertEqual(self.meta_file("ep-beta-short").read_text(), self.live_meta("ep-beta-short"))  # the other pair never changed


if __name__ == "__main__":
    unittest.main()
