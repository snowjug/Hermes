"""Unit tests for bin/topic_claim.py:  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, subprocess, sys, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
TC = Path(os.environ.get("DAILY_TEST_TOPICS") or (BIN / "topic_claim.py"))  # DAILY_TEST_TOPICS: test a working copy before it replaces the live file


def load(name):
    spec = importlib.util.spec_from_file_location(name, TC if name == "topic_claim" else BIN / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def seed(key, name, repo, cat, ai, ts, titles=()):
    return {"op": "seed", "id": f"seed:{key}", "ts": ts, "name": name, "names": [key], "titles_norm": list(titles), "repo": repo, "category": cat, "ai": ai, "source": "test"}


SEEDS = [
    seed("fastanything", "Fast Anything", "el4cteo/fast-anything", "terminal-cli", False, "2026-12-18T08:20:00+00:00"),
    seed("argus", "Argus", "ray-lea/argus", "system-tools", False, "2026-12-18T16:40:00+00:00", ["windowstaskmanagerchartsstopat60secondsarguskeeps30days"]),
    seed("liquidglassui", "Liquid Glass UI", "bilalgursen/liquid-glass", "web-ui-css", False, "2026-12-18T16:41:00+00:00"),
    seed("cloudlab", "Cloud Lab", "lovisdotio/cloud-lab", "creative", False, "2026-12-18T16:42:00+00:00"),
    seed("deskdive", "DeskDive", "lymvista/deskdive", "productivity-desktop", True, "2026-12-19T14:30:00+00:00"),
    seed("rea", "REA", "morluto/rea", "local-ai-ml", True, "2026-10-11T12:00:00+00:00"),
]
NOW = "2026-12-19 23:30"  # IST, the night the factory starts


class TopicTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        (root / "daily").mkdir()
        os.environ["DAILY_HOME"] = str(root)
        self.m = load("topic_claim")
        self.m.write_entries(SEEDS)

    def tearDown(self):
        os.environ.pop("DAILY_HOME", None)
        self.tmp.cleanup()

    def claim(self, run, name, repo, cat, ai="auto", now=NOW, aka=(), lane=None, fmt=None):
        fields = dict(run=run, name=name, repo=repo, category=cat, ai=ai, aka=list(aka), now=now)
        if lane:  # left out when None: the older callers (and the CLI defaults) must keep working
            fields["lane"] = lane
        if fmt:
            fields["format"] = fmt
        ns = type("A", (), fields)
        import io, contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = self.m.cmd_claim(ns, write=True)
        return code, json.loads(buf.getvalue())

    def cli(self, *args):
        return subprocess.run([sys.executable, str(TC), *args], capture_output=True, text=True, env={**os.environ, "DAILY_HOME": os.environ["DAILY_HOME"]})

    def quota(self, now):
        import io, contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.m.cmd_quota(type("A", (), dict(now=now)))
        return json.loads(buf.getvalue())

    # the four acceptance rejections
    def test_rejects_argus_by_name_and_by_repo(self):
        self.assertEqual(self.claim("r1", "Argus", "", "terminal/CLI")[0], 2)
        code, out = self.claim("r1", "Something Else", "https://github.com/Ray-lea/Argus.git", "terminal/CLI")
        self.assertEqual(code, 2)
        self.assertIn("ray-lea/argus", out["reason"])

    def test_rejects_cloud_lab_and_close_variants(self):
        self.assertEqual(self.claim("r1", "Cloud Lab", "", "maps and geo")[0], 2)
        self.assertEqual(self.claim("r1", "Cloud Lab Pro", "", "maps and geo")[0], 2)  # contains a covered name of >= 5 letters
        self.assertEqual(self.claim("r1", "Liquid Glass", "", "maps and geo")[0], 2)

    def test_rejects_a_repeated_category_of_the_last_four(self):
        for cat in ("web/UI components and CSS", "system tools", "creative (design, 3D, video, audio, fonts, art)", "productivity and desktop utilities"):
            code, out = self.claim("r1", "Totally New Tool", "new/tool", cat)
            self.assertEqual(code, 2, cat)
            self.assertIn("one of the last 4", out["reason"])
        # the 5th newest (terminal-cli) is fine again
        self.assertEqual(self.claim("r1", "Totally New Tool", "new/tool", "terminal/CLI")[0], 0)

    def test_rejects_a_second_ai_topic_within_24_hours(self):
        # tonight: DeskDive (an AI agent) went out at 20:00 IST, so any AI topic is refused until Sunday 20:00
        code, out = self.claim("r1", "Some LLM Thing", "a/b", "privacy and security")
        self.assertEqual(code, 2)
        self.assertIn("AI/LLM", out["reason"])
        later = "2026-12-20 21:00"
        self.assertEqual(self.claim("r1", "Some LLM Thing", "a/b", "privacy and security", now=later)[0], 0)
        code, out = self.claim("r2", "Another Agent", "c/d", "education and learning", now="2026-12-21 08:00")  # 11 h later: still inside 24 h
        self.assertEqual(code, 2)
        self.assertEqual(self.claim("r2", "Another Agent", "c/d", "education and learning", now="2026-12-21 21:01")[0], 0)

    # more rules
    def test_two_new_topics_of_one_day_need_different_categories(self):
        self.assertEqual(self.claim("r1", "Tool One", "o/one", "privacy and security")[0], 0)
        self.assertEqual(self.claim("r2", "Tool Two", "o/two", "privacy and security")[0], 2)
        self.assertEqual(self.claim("r2", "Tool Two", "o/two", "education and learning")[0], 0)

    def test_same_repo_or_name_cannot_be_claimed_twice_and_release_frees_it(self):
        self.assertEqual(self.claim("r1", "Tool One", "o/one", "privacy and security")[0], 0)
        self.assertEqual(self.claim("r2", "Tool One", "o/other", "education and learning")[0], 2)
        self.assertEqual(self.claim("r2", "Other Name", "O/One", "education and learning")[0], 2)
        ns = type("A", (), dict(run="r1", reason="failed", now=NOW))
        self.m.cmd_release(ns)
        self.assertEqual(self.claim("r2", "Tool One", "o/one", "education and learning")[0], 0)
        # and the released topic no longer blocks its category through the "last 4" rule
        self.assertEqual(self.claim("r3", "Tool Three", "o/three", "privacy and security")[0], 0)

    def test_a_run_holds_one_claim_and_asking_again_is_idempotent(self):
        self.assertEqual(self.claim("r1", "Tool One", "o/one", "privacy and security")[0], 0)
        code, out = self.claim("r1", "Tool One", "o/one", "privacy and security")
        self.assertEqual(code, 0)
        self.assertTrue(out.get("existing"))
        self.assertEqual(self.claim("r1", "Tool Zwei", "o/zwei", "education and learning")[0], 2)
        self.assertEqual(sum(1 for e in self.m.load_entries() if e["op"] == "claim"), 1)

    def test_unknown_category_is_refused_with_the_allowed_list(self):
        code, out = self.claim("r1", "Tool One", "o/one", "gardening")
        self.assertEqual(code, 2)
        self.assertIn("terminal-cli", out["reason"])

    def test_publish_records_the_urls(self):
        self.claim("r1", "Tool One", "o/one", "privacy and security")
        ns = type("A", (), dict(run="r1", video_url="https://youtu.be/AAAAAAAAAAA", short_url="https://youtube.com/shorts/BBBBBBBBBBB",
                                video_at="2026-12-21 14:00", short_at="2026-12-21 16:00", now=NOW))
        self.assertEqual(self.m.cmd_publish(ns), 0)
        t = [x for x in self.m.topics(self.m.load_entries()) if x.get("run") == "r1"][0]
        self.assertEqual(t["published"]["video_url"], "https://youtu.be/AAAAAAAAAAA")

    def test_a_short_only_run_is_no_video_for_the_quota_and_publishes_without_one(self):
        run = Path(os.environ["DAILY_HOME"]) / "daily/runs/r-short"
        run.mkdir(parents=True)
        (run / "meta.json").write_text(json.dumps({"lane": "short"}))
        self.claim("r-short", "Tool Solo", "o/solo", "privacy and security", fmt="transformation")
        self.assertEqual(self.quota(NOW)["last4_videos_by_format"].get("transformation"), None)
        self.claim("r1", "Tool One", "o/one", "education")
        short_url = ["--short-url", "https://youtube.com/shorts/BBBBBBBBBBB"]
        self.assertEqual(self.cli("publish", "--run", "r1", *short_url).returncode, 2)  # a pair must name its video
        self.assertEqual(self.cli("publish", "--run", "r-short", *short_url).returncode, 0)

    def test_a_published_topic_is_never_released(self):
        self.claim("r1", "Tool One", "o/one", "privacy and security")
        pub = type("A", (), dict(run="r1", video_url="https://youtu.be/AAAAAAAAAAA", short_url="https://youtube.com/shorts/BBBBBBBBBBB",
                                 video_at="2026-12-21 14:00", short_at="2026-12-21 16:00", now=NOW))
        self.assertEqual(self.m.cmd_publish(pub), 0)
        self.m.cmd_release(type("A", (), dict(run="r1", reason="late failure", now=NOW)))
        self.assertEqual(self.claim("r2", "Tool One", "o/one", "education and learning")[0], 2)  # still taken

    def test_cli_exit_codes(self):
        env = {**os.environ, "DAILY_HOME": os.environ["DAILY_HOME"]}
        run = lambda *a: subprocess.run([sys.executable, str(TC), *a], capture_output=True, text=True, env=env)
        r = run("claim", "--run", "x", "--name", "Argus", "--repo", "", "--category", "terminal/CLI", "--now", NOW)
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertFalse(json.loads(r.stdout)["ok"])
        r = run("claim", "--run", "x", "--name", "Brand New Thing", "--repo", "n/t", "--category", "education", "--now", NOW)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertEqual(run("check", "--run", "y", "--name", "Brand New Thing", "--repo", "", "--category", "maps and geo", "--now", NOW).returncode, 2)
        self.assertEqual(run("categories").returncode, 0)

    # lanes, formats, the quota and the dev-tools category (DAILY-ADDENDUM-trend-formats.md sections 2-5)
    def test_dev_tools_category_and_its_aliases(self):
        for text in ("dev-tools", "developer tools", "formal verification", "compiler", "programming languages", "Developer tools: compilers, editors"):
            self.assertEqual(self.m.canon_category(text), "dev-tools", text)
        code, out = self.claim("r1", "Rattle", "anthropics/rattle", "formal verification", ai="no", lane="breaking", fmt="transformation")
        self.assertEqual((code, out["category"], out["ai"]), (0, "dev-tools", False))
        # a second dev-tools topic within the last 4 is refused like any other repeated category
        self.assertEqual(self.claim("r2", "Another Compiler", "o/cc", "compiler", ai="no")[0], 2)

    def test_lane_and_format_are_stored_listed_and_default_for_old_callers(self):
        code, out = self.claim("r1", "Rattle", "anthropics/rattle", "developer tools", ai="no", lane="breaking", fmt="transformation")
        self.assertEqual((code, out["lane"], out["format"]), (0, "breaking", "transformation"))
        self.assertEqual(self.claim("r2", "Tool Two", "o/two", "education")[0], 0)  # no lane/format at all
        rows = {t["run"]: t for t in json.loads(self.cli("list", "--json").stdout)}
        self.assertEqual((rows["r1"]["lane"], rows["r1"]["format"]), ("breaking", "transformation"))
        self.assertEqual((rows["r2"]["lane"], rows["r2"]["format"]), ("evergreen", "other"))
        text = self.cli("list").stdout
        self.assertIn("breaking", text)
        self.assertIn("transformation", text)

    def test_cli_rejects_an_unknown_lane_or_format(self):
        base = ("claim", "--run", "x", "--name", "Brand New Thing", "--repo", "n/t", "--category", "education", "--now", NOW)
        self.assertNotEqual(self.cli(*base, "--lane", "urgent").returncode, 0)
        self.assertNotEqual(self.cli(*base, "--format", "cinematic").returncode, 0)
        r = self.cli(*base, "--lane", "trend", "--format", "race")
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertEqual(json.loads(r.stdout)["lane"], "trend")

    def test_quota_asks_for_a_trend_topic_and_a_transformation_video_until_they_exist(self):
        q = self.quota(NOW)
        self.assertEqual((q["need_trend"], q["need_transformation"]), (True, True))
        self.assertEqual(q["claims_by_lane_last_24h"], {"breaking": 0, "trend": 0, "evergreen": 0})
        self.claim("r1", "Tool One", "o/one", "privacy and security", now="2026-12-19 23:31")
        q = self.quota("2026-12-19 23:40")
        self.assertEqual((q["need_trend"], q["need_transformation"], q["claims_by_lane_last_24h"]["evergreen"]), (True, True, 1))
        self.claim("r2", "Tool Two", "o/two", "education and learning", lane="trend", fmt="transformation", now="2026-12-19 23:32")
        q = self.quota("2026-12-19 23:40")
        self.assertEqual((q["need_trend"], q["need_transformation"], q["claims_by_lane_last_24h"]["trend"]), (False, False, 1))
        self.assertEqual(q["last4_videos_by_format"].get("transformation"), 1)
        self.assertEqual(q["today_ist"], "2026-12-19")

    def test_a_trend_claim_counts_for_24_hours_and_while_it_is_unpublished(self):
        self.claim("r1", "Tool One", "o/one", "education and learning", lane="breaking", now=NOW)
        later = "2026-12-21 12:00"  # 36 h later, still unpublished: the pair is in the works, so the quota is met
        self.assertFalse(self.quota(later)["need_trend"])
        pub = type("A", (), dict(run="r1", video_url="https://youtu.be/AAAAAAAAAAA", short_url="https://youtube.com/shorts/BBBBBBBBBBB",
                                 video_at="2026-12-20 20:00", short_at="2026-12-20 22:00", now=NOW))
        self.assertEqual(self.m.cmd_publish(pub), 0)
        self.assertTrue(self.quota(later)["need_trend"])  # published and older than 24 h: the channel owes another one
        self.assertFalse(self.quota("2026-12-20 12:00")["need_trend"])  # ... but not within the 24 h after the claim

    def test_the_transformation_quota_looks_at_the_last_four_videos_only(self):
        self.claim("r1", "Tool One", "o/one", "privacy and security", fmt="transformation", now="2026-12-19 23:31")
        self.assertFalse(self.quota("2026-12-19 23:50")["need_transformation"])
        for i, (cat, name) in enumerate((("maps and geo", "Tool Three"), ("finance", "Tool Four"), ("accessibility", "Tool Five"), ("hardware and maker", "Tool Six"))):
            self.assertEqual(self.claim(f"r{i + 2}", name, f"o/{name.split()[1].lower()}", cat, now=f"2026-12-19 23:{32 + i}")[0], 0)
        q = self.quota("2026-12-19 23:50")
        self.assertTrue(q["need_transformation"], q)  # four newer videos pushed the transformation one out of the window

    def test_the_owners_reference_video_is_a_transformation_seed(self):
        self.m.write_entries(SEEDS + [seed("diagramdesign", "Diagram Design", "cathrynlavery/diagram-design", "creative", False, "2026-12-20T09:00:00+00:00")])
        rows = {t["id"]: t for t in json.loads(self.cli("list", "--all", "--json").stdout)}
        self.assertEqual(rows["seed:diagramdesign"]["format"], "transformation")
        self.assertEqual(rows["seed:deskdive"]["format"], "other")

    def test_format_command_rewrites_the_format_of_a_live_claim_only(self):
        self.claim("r1", "Tool One", "o/one", "privacy and security", fmt="transformation")
        r = self.cli("format", "--run", "r1", "--format", "walkthrough")
        self.assertEqual(r.returncode, 0, r.stdout)
        rows = {t["run"]: t for t in json.loads(self.cli("list", "--json").stdout)}
        self.assertEqual(rows["r1"]["format"], "walkthrough")
        self.assertEqual(self.quota(NOW)["last4_videos_by_format"].get("transformation"), None)
        self.assertEqual(self.cli("format", "--run", "r1", "--format", "cinematic").returncode, 2)
        r = self.cli("format", "--run", "nope", "--format", "race")
        self.assertEqual(r.returncode, 2)
        self.assertIn("no live claim", json.loads(r.stdout)["reason"])

    # the follow-up on a winning topic (owner and lead, 2 Jan)
    def analytics(self, **readings):
        pieces = {}
        for i, (name, views) in enumerate([("A", 100), ("B", 110), ("C", 90)]):  # the usual videos: median 100
            pieces[f"v{i}"] = {"video_id": f"v{i}", "kind": "video", "name": name, "run": None, "published_utc": f"2026-12-1{i}T12:00:00+00:00", "ok": True, "views": views}
        for vid, (views, share) in readings.items():
            pieces[vid] = {"video_id": vid, "kind": "video", "name": "Blood", "run": "r-blood", "published_utc": "2026-12-18T12:00:00+00:00", "ok": True,
                           "views": views, "search_share": share}
        (Path(os.environ["DAILY_HOME"]) / "daily/analytics.json").write_text(json.dumps({"pieces": pieces}))

    def test_a_winner_takes_a_follow_up_with_a_new_angle_and_repeats_stay_blocked(self):
        self.assertEqual(self.claim("r-blood", "blood", "anomalyco/blood", "developer tools")[0], 0)
        self.analytics(winner=(528, 70.0))
        follow = lambda run, angle, ref="https://youtu.be/winner", repo="anomalyco/blood": self.follow(run, "Blood", repo, "developer tools", ref, angle)
        self.assertEqual(self.claim("r2", "Blood", "anomalyco/blood", "developer tools")[0], 2)  # a plain repeat stays blocked
        code, out = follow("r2", "apps already built with it")
        self.assertEqual((code, out["follow_up"]), (0, "claim:r-blood"), out)
        self.assertIn("5.3x", out["winner"])
        self.assertEqual(follow("r3", "Apps already built with it!", ref="r-blood")[0], 2)  # the same angle again
        self.assertEqual(follow("r3", "Blood")[0], 2)  # no angle at all
        self.assertEqual(follow("r3", "is Bloodshot better than Blender", repo="iamdega/bloodshot")[0], 0)
        self.assertEqual(self.follow("r4", "Cloud Lab", "", "maps and geo", "winner", "its new cloud shapes")[0], 2)  # only the winner's own topic may repeat

    def test_a_piece_that_did_not_win_gets_no_follow_up(self):
        self.assertEqual(self.claim("r-blood", "blood", "anomalyco/blood", "developer tools")[0], 0)
        self.analytics(winner=(120, 20.0))
        code, out = self.follow("r2", "Blood", "anomalyco/blood", "developer tools", "winner", "apps already built with it")
        self.assertEqual(code, 2)
        self.assertIn("not a winner", out["reason"])

    def follow(self, run, name, repo, cat, ref, angle):
        ns = type("A", (), dict(run=run, name=name, repo=repo, category=cat, ai="no", aka=[], now=NOW, follow_up=ref, angle=angle))
        import io, contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = self.m.cmd_claim(ns, write=True)
        return code, json.loads(buf.getvalue())

    # the trend scan's numbers at claim time (learning addendum L2: bin/retro.py prints them as "trend score and HN points at claim time")
    def scan(self, generated, *candidates, raw=None):
        (Path(os.environ["DAILY_HOME"]) / "daily/trends.json").write_text(raw if raw is not None else json.dumps({"ok": True, "generated_utc": generated, "candidates": list(candidates)}))

    def claim_entry(self, run):
        return next(e for e in self.m.load_entries() if e.get("op") == "claim" and e.get("run") == run)

    CHONK = {"repo": "V3sr/chonk.cpp", "score": 42.5, "hn_points": 421, "stars": 301, "age_days": 2.9, "breaking": ["HN 421 points within 72 h"], "why": ["HN 421 points (60 h ago)", "created 2.9 days ago, 301 stars", "third"]}

    def test_a_claim_records_what_the_trend_scan_knew_about_its_repo(self):
        self.scan("2026-12-19T17:30:00+00:00", {"repo": "other/thing", "score": 10, "hn_points": 5}, self.CHONK)  # NOW is 18:00Z: a scan half an hour old
        self.claim("r1", "Chonk", "https://github.com/v3sr/chonk.cpp.git", "privacy and security", ai="no")  # the repo is matched in its normalised form
        snap = self.claim_entry("r1")["trend"]
        self.assertEqual((snap["score"], snap["hn_points"], snap["stars"], snap["age_days"], snap["breaking"], snap["scan_utc"]), (42.5, 421, 301, 2.9, True, "2026-12-19T17:30:00+00:00"))
        self.assertEqual(snap["why"], ["HN 421 points (60 h ago)", "created 2.9 days ago, 301 stars"])  # the first two reasons only
        self.claim("r2", "Quiet", "o/quiet", "education and learning", ai="no")
        self.assertNotIn("trend", self.claim_entry("r2"))  # a repo the scan does not list gets no invented numbers
        self.assertNotIn("other/thing", json.dumps(self.claim_entry("r1")))  # and a claim never takes another candidate's

    def test_a_scan_that_is_too_old_unreadable_or_missing_gives_no_trend_numbers(self):
        chonk = lambda n: dict(self.CHONK, repo=f"v3sr/chonk-{n}")  # one repo per claim: a repo can only be claimed once
        self.scan("2026-12-16T18:00:00+00:00", chonk(1))  # exactly 72 h before the claim: still counts
        self.claim("r1", "Chonk One", "v3sr/chonk-1", "privacy and security", ai="no")
        self.assertEqual(self.claim_entry("r1")["trend"]["score"], 42.5)
        self.scan("2026-12-16T17:00:00+00:00", chonk(2))  # 73 h: the scan says nothing about the day of the claim
        self.claim("r2", "Chonk Two", "v3sr/chonk-2", "education and learning", ai="no")
        self.assertNotIn("trend", self.claim_entry("r2"))
        self.scan("2026-12-20T20:00:00+00:00", chonk(3))  # a scan from the future (a wrong clock) is no evidence either
        self.claim("r3", "Chonk Three", "v3sr/chonk-3", "maps and geo", ai="no")
        self.assertNotIn("trend", self.claim_entry("r3"))
        self.scan("", raw="{not json")
        self.claim("r4", "Chonk Four", "v3sr/chonk-4", "finance", ai="no")
        self.assertNotIn("trend", self.claim_entry("r4"))
        (Path(os.environ["DAILY_HOME"]) / "daily/trends.json").unlink()
        code, _out = self.claim("r5", "Chonk Five", "v3sr/chonk-5", "accessibility", ai="no")
        self.assertEqual(code, 0)  # a missing scan never blocks a claim
        self.assertNotIn("trend", self.claim_entry("r5"))


if __name__ == "__main__":
    unittest.main()
