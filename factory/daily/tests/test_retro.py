"""Tests for bin/retro.py (the learning loop's retros, hit rate and weekly report) in a sandbox DAILY_HOME: the verdict against the channel's OWN baseline (edges of 1.5x and 0.5x, n < 3,
only earlier pieces of the same type, the last 8), what a retro lists (features, metrics, labelled hypotheses) and what it refuses to claim (thin readings, a median of fewer than 3 pieces,
a hook read from the wrong sentence), idempotent writes, the hit rate and the 25-line weekly report.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, sqlite3, subprocess, sys, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
RETRO = Path(os.environ.get("DAILY_TEST_RETRO") or (BIN / "retro.py"))  # DAILY_TEST_RETRO: test a working copy (or a deliberately broken one) instead of the live file
D0 = datetime(2026, 12, 10, 14, 0, tzinfo=timezone.utc)


def pub(days):
    return (D0 + timedelta(days=days)).isoformat(timespec="seconds")


def rec(vid, kind, days, views, ctr=None, impressions=None, d7=None, **extra):
    r = {"video_id": vid, "job": f"j-{vid}", "kind": kind, "name": extra.pop("name", vid), "title": extra.pop("title", f"Tool {vid}: a free thing that does stuff"), "episode": extra.pop("episode", None),
         "run": extra.pop("run", None), "lane": extra.pop("lane", "evergreen"), "format": "other", "published_utc": pub(days), "measured_utc": pub(days + 1.2), "age_h": 30.0, "ok": True,
         "impressions": impressions, "ctr": ctr, "views": views, "unique_viewers": None, "avd": None, "duration": None, "search_share": None, "search_total": None, "sources": [], "search_terms": []}
    r.update(extra)
    if d7 is not None:
        r["d7"] = {"ok": True, "measured_utc": pub(days + 7.5), "age_h": 180.0, "views": d7, "impressions": None, "ctr": None, "sources": [], "search_terms": []}
    return r


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.daily, self.kit = self.home / "daily", self.home / "Hermes/Motion_as_kit"
        for d in (self.daily / "runs", self.kit / "episodes"):
            d.mkdir(parents=True)
        self._env = os.environ.get("DAILY_HOME")
        os.environ["DAILY_HOME"] = str(self.home)
        spec = importlib.util.spec_from_file_location("retro_under_test", RETRO)
        self.R = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.R)

    def tearDown(self):
        if self._env is None:
            os.environ.pop("DAILY_HOME", None)
        else:
            os.environ["DAILY_HOME"] = self._env
        self.tmp.cleanup()

    def store(self, *recs):
        (self.daily / "analytics.json").write_text(json.dumps({"pieces": {r["video_id"]: r for r in recs}}))

    def episode(self, name, episode=None, script=None, publish=None, gates=None, files=None):
        d = self.kit / "episodes" / name
        (d / "publish").mkdir(parents=True, exist_ok=True)
        (d / "out").mkdir(exist_ok=True)
        if episode is not None:
            (d / "episode.json").write_text(json.dumps(episode))
        if script is not None:
            (d / "script.json").write_text(json.dumps(script))
        for fname, content in (publish or {}).items():
            (d / "publish" / fname).write_text(content if isinstance(content, str) else json.dumps(content))
        if gates is not None:
            (d / "out/gates.json").write_text(json.dumps(gates))
        return d

    def videos(self, views, ctrs=None, start=0):
        return [rec(f"V{start + i}", "video", start + i, v, ctr=(ctrs[i] if ctrs else None)) for i, v in enumerate(views)]


class VerdictTests(Base):
    def label(self, pieces, rec_, slot="d1"):
        return self.R.verdict(pieces, rec_, slot)

    def test_hit_ok_miss_follow_the_median_of_the_earlier_pieces_with_exact_edges(self):
        earlier = self.videos([100, 200, 300, 400], [2.0, 3.0, 4.0, 5.0])  # median views 250, median CTR 3.5
        for views, ctr, want in ((400, 4.0, "HIT"), (375, 3.5, "HIT"), (374, 4.0, "OK"), (300, 4.0, "OK"), (126, 4.0, "OK"), (125, 4.0, "MISS"), (10, 4.0, "MISS")):
            new = rec("NEW", "video", 10, views, ctr=ctr)
            v = self.label(earlier + [new], new)
            self.assertEqual(v["label"], want, (views, ctr, v["why"]))
            self.assertEqual(v["base"]["n"], 4)
        v = self.label(earlier + [rec("NEW", "video", 10, 400, ctr=3.4)], rec("NEW", "video", 10, 400, ctr=3.4))
        self.assertEqual(v["label"], "OK")  # 1.6x the median, but a video also needs a CTR at or above the median
        self.assertIn("CTR 3.4% is below the median 3.5%", v["why"])
        self.assertAlmostEqual(self.label(earlier, rec("NEW", "video", 10, 400, ctr=4.0))["ratio"], 1.6)

    def test_a_short_is_judged_on_views_alone_and_never_against_videos(self):
        shorts = [rec(f"S{i}", "short", i, v) for i, v in enumerate((100, 200, 300))]
        videos = self.videos([5000, 6000, 7000], [9.0, 9.0, 9.0], start=0)  # published at the same time: must not count for a Short
        new = rec("NEW", "short", 10, 400)
        v = self.label(shorts + videos + [new], new)
        self.assertEqual((v["label"], v["base"]["n"], v["base"]["views"]), ("HIT", 3, 200))  # 2x the median 200 of the three Shorts

    def test_fewer_than_three_earlier_pieces_is_no_baseline_and_says_n(self):
        pieces = self.videos([100, 200])
        new = rec("NEW", "video", 10, 5000, ctr=9.0)
        v = self.label(pieces + [new], new)
        self.assertEqual((v["label"], v["ratio"]), ("NO BASELINE", None))
        self.assertIn("n = 2 earlier videos with a 24-48 h reading (at least 3 are needed", v["why"])
        zero = self.videos([0, 0, 0])
        v = self.label(zero + [new], new)
        self.assertEqual(v["label"], "NO BASELINE")  # a median of 0 is nothing to compare with
        self.assertIn("median views is 0", v["why"])

    def test_the_baseline_looks_backwards_only_and_takes_the_last_eight(self):
        old = self.videos(list(range(1, 11)))  # ten earlier videos with 1..10 views: only the latest eight count
        new = rec("NEW", "video", 20, 50)
        base = self.R.baseline(old + [new], new, "d1")
        self.assertEqual((base["n"], base["views"]), (8, 6.5))  # views 3..10
        later = rec("LATER", "video", 30, 100000)
        self.assertEqual(self.R.baseline(old + [new, later], new, "d1")["views"], 6.5)  # a later piece never changes an earlier verdict
        self.assertEqual(self.R.verdict(old + [new, later], new)["label"], "HIT")

    def test_only_pieces_with_a_good_reading_at_the_same_point_count(self):
        pieces = self.videos([100, 200, 300])
        failed = rec("F", "video", 3, 9999, ok=False)
        pieces += [failed]
        new = rec("NEW", "video", 10, 400, d7=900)
        self.assertEqual(self.R.baseline(pieces + [new], new, "d1")["n"], 3)  # the failed reading is no evidence
        self.assertEqual(self.R.verdict(pieces + [new], new, "d7")["label"], "NO BASELINE")  # nobody before it has a 7-day reading
        with7 = [rec(f"W{i}", "video", i, v, d7=v * 3) for i, v in enumerate((100, 200, 300))]
        new7 = rec("NEW7", "video", 10, 400, d7=1200)
        v7 = self.R.verdict(with7 + [new7], new7, "d7")
        self.assertEqual((v7["label"], v7["base"]["views"]), ("HIT", 600))  # the 7-day median of 300, 600, 900 against 1,200 views
        self.assertIsNone(self.R.verdict(pieces, rec("NOREAD", "video", 11, 5, ok=False)))

    def test_the_hit_rate_counts_the_last_eight_pieces_with_a_reading(self):
        pieces = self.videos([100, 100, 100, 100], start=0) + [rec("H", "video", 5, 400, ctr=None), rec("M", "video", 6, 20), rec("O", "video", 7, 100)]
        h = self.R.hitrate(pieces)
        self.assertEqual((h["n"], h["HIT"], h["OK"], h["MISS"], h["NO BASELINE"]), (7, 1, 2, 1, 3))  # the first three have no baseline yet; the fourth is an OK at 1.0x
        self.assertEqual(self.R.hitrate_line(h), "hit rate of the last 7 pieces: 1 HIT / 2 OK / 1 MISS (3 without a baseline: at least 3 earlier pieces of a type are needed)")
        many = self.videos([100] * 12)
        h12 = self.R.hitrate(many)
        self.assertEqual((h12["n"], h12["ids"]), (8, [f"V{i}" for i in range(4, 12)]))  # the latest eight, not the first eight
        self.assertEqual(self.R.hitrate_line(self.R.hitrate([])), "hit rate: no piece has a reading yet")

    def test_the_tools_name_must_be_within_the_first_four_words_of_the_title(self):
        R = self.R
        self.assertTrue(R.starts_with_name("Anthropic's Rattle: Out of Bounds?", ["rattle"]))
        self.assertTrue(R.starts_with_name("Why Rattle Will Not Build", ["rattle"]))  # the fourth word
        self.assertFalse(R.starts_with_name("The Free Language That Makes Rattle Safe", ["rattle"]))  # the sixth
        self.assertFalse(R.starts_with_name("A very long preamble Rattle explained", ["rattle"]))  # the fifth: one word too late
        self.assertIsNone(R.starts_with_name("Anything at all", []))  # no name known: no verdict on the title


class RetroFileTests(Base):
    def world(self):
        """a breaking-lane video with a claim (trend snapshot), an episode with everything recorded, and three earlier videos so that there is a baseline"""
        self.store(*self.videos([100, 120, 140], [2.0, 2.5, 3.0]),
                   rec("RAT", "video", 5, 400, ctr=4.0, impressions=9000, lane="breaking", run="r1", episode="2026-12-15-rattle", name="Rattle", title="Anthropic's Rattle: Out of Bounds? A Free Language", format="transformation",
                       avd="0:47", duration="1:35", unique_viewers=300, engaged_views=170, watch_hours=2.2, search_share=72.0, sources=[["YouTube search", 72.0], ["Other", 28.0]], search_terms=[["rattle", 40.0]]))
        (self.daily / "topics.jsonl").write_text(json.dumps({"op": "claim", "run": "r1", "name": "Rattle (Anthropic)", "names": ["anthropicrattle", "rattle"], "category": "dev-tools", "lane": "breaking",
                                                             "format": "transformation", "trend": {"score": 42.5, "hn_points": 805, "stars": 23459, "age_days": 2.9, "breaking": True, "scan_utc": "2026-12-15T08:00:00+00:00"}}) + "\n")
        self.episode("2026-12-15-rattle", episode={"theme": "slate", "voice": {"engine": "kokoro", "voice": "am_puck", "speed": 1.06}, "music": {"mood": "documentary-lite", "bpm": 88, "key": "A major"}},
                     script={"lines": [{"text": "Ask a program for item seven in a list of three. It crashes."}]}, gates={"duration_v": 94.633},
                     publish={"thumb_text.txt": "NO BOUNDS CHECK\n", "format.json": {"format": "transformation"}, "date_hook.txt": "news: the repo went viral on 12 Dec\n"})

    def retro_text(self, vid="RAT"):
        pieces = self.R.load_pieces()
        rec_ = next(r for r in pieces if r["video_id"] == vid)
        return self.R.render_retro(pieces, rec_, self.R.load_claims(), self.R.verdicts(pieces))[1]

    def test_a_retro_lists_the_features_the_metrics_the_verdict_and_labelled_hypotheses(self):
        self.world()
        text = self.retro_text()
        for want in ("# Retro: Anthropic's Rattle: Out of Bounds? A Free Language", "piece: 2026-12-15-rattle (video)", "https://youtu.be/RAT", "run: r1",
                     "RESULT at 24-48 h: **HIT**: views 400 = 3.3x the median 120 of the last 3 videos, CTR 4.0% against the median 2.5%",  # n is printed
                     "RESULT at 7 days: not read yet",
                     "| lane | breaking |", "| format | transformation |", "| category | dev-tools |",
                     "| trend at claim time | score 42.5, HN 805 points, 23,459 stars, 2.9 days old (trend scan of Tue 15 Dec 13:30 IST; breaking) |",
                     "| title starts with the tool's name | yes |", "| title length | 50 characters |", "| thumbnail text | NO BOUNDS CHECK |", "| look / theme | slate |", "| voice | kokoro am_puck, speed 1.06 |",
                     "| music | documentary-lite, 88 bpm, A major |", "| duration | 94.6 s (1:34) |", "a statement (a cold open)", "| slot and weekday | Tue 15 Dec 19:30 IST (Tuesday) |",
                     "| news or date hook | news: the repo went viral on 12 Dec |",
                     "| impressions | 9.0K | - |", "| click-through rate | 4.0% | - |", "| views | 400 | - |", "| search share | 72.0% | - |", "| top search term | rattle (40%) | - |",
                     "| main source | YouTube search 72% | - |", "| average view duration | 0:47 | - |", "| engaged views (from impressions) | 170 | - |", "| watch hours (from impressions) | 2.2 | - |"):
            self.assertIn(want, text)
        hyp = [l for l in text.splitlines() if "HYPOTHESIS (n = 1" in l]
        self.assertTrue(2 <= len(hyp) <= 3, hyp)
        self.assertEqual(text.count("Would confirm it:"), len(hyp))  # every hypothesis says what would confirm it
        self.assertIn("a trending tool beats an evergreen one", text)  # a HIT in the breaking lane
        self.assertIn("relates to PLAYBOOK TOP-1", text)

    def test_a_blended_voice_is_named_by_its_parts(self):
        self.world()
        ep = self.kit / "episodes/2026-12-15-rattle/episode.json"
        data = json.loads(ep.read_text())
        data["voice"] = {"engine": "kokoro", "blend": {"am_fenrir": 0.5, "am_puck": 0.5}, "speed": 1.05}
        ep.write_text(json.dumps(data))
        self.assertIn("| voice | kokoro am_fenrir+am_puck, speed 1.05 |", self.retro_text())

    def test_what_nobody_recorded_says_so_and_is_never_guessed(self):
        self.store(*self.videos([100, 120, 140], [2.0, 2.5, 3.0]), rec("BARE", "video", 5, 400, ctr=4.0, impressions=9000, name="Bare", title="Bare: something without any claim or episode folder"))
        text = self.retro_text("BARE")
        self.assertIn("| thumbnail text | not recorded (publish/thumb_text.txt) |", text)
        self.assertIn("| news or date hook | not recorded (publish/date_hook.txt) |", text)
        self.assertIn("| trend at claim time | not recorded (the topic was not in the trend scan when it was claimed) |", text)
        self.assertIn("| category | not recorded |", text)
        self.assertIn("| title starts with the tool's name | yes |", text)  # the record's own name is the fallback
        for label in ("look / theme", "voice", "music", "hook"):
            self.assertIn(f"| {label} | not recorded |", text)
        self.assertIn("piece: video-BARE (video)", text)

    def test_the_priority_entry_is_the_fallback_for_the_trend_numbers_of_an_owner_order(self):
        self.world()
        (self.daily / "topics.jsonl").write_text(json.dumps({"op": "claim", "run": "r1", "name": "Rattle", "names": ["rattle"], "category": "dev-tools", "lane": "breaking"}) + "\n")  # no snapshot
        (self.daily / "runs/r1").mkdir()
        (self.daily / "runs/r1/STATUS.json").write_text(json.dumps({"priority_entry": "P1"}))
        (self.daily / "PRIORITY-TOPICS.md").write_text('## P0 | DONE r0 | Other\nwhy now: 1 points and 2 stars\n\n## P1 | DONE r1 | Rattle\nsource: OWNER\n'
                                                       'why now: repo created; 23,459 stars and 1,718 forks; Hacker News "Anthropic\'s Rattle Language" 805 points (18 Dec).\n'
                                                       'Context: a post with 572 points.\n\n## P2 | OPEN | Magnitude\nwhy now: 9 points\n')
        text = self.retro_text()
        self.assertIn("| trend at claim time | HN 805 points, 23,459 stars (from the owner's priority entry P1, not a scan) |", text)

    def test_the_hook_is_read_from_the_first_sentence_a_recorded_hook_wins(self):
        R = self.R
        self.assertEqual(R.infer_hook("This cursor is moving by itself. The free app driving it is about 17 megabytes. So where's the AI?"), "a statement (a cold open)")  # not the last sentence
        self.assertEqual(R.infer_hook("Why does this cursor move? Nobody touches it."), "a question")
        self.assertEqual(R.first_sentence("About 17 megabytes. More."), "About 17 megabytes.")
        self.assertIsNone(R.infer_hook(""))
        self.world()
        (self.kit / "episodes/2026-12-15-rattle/publish/hook.txt").write_text("moving_number: a counter that rolls to 805\n")
        self.assertIn("moving_number: a counter that rolls to 805 (publish/hook.txt)", self.retro_text())
        short = rec("SH", "short", 6, 800, name="Rattle", title="Rattle: no bounds check", episode="2026-12-15-rattle-short", run="r1", sources=[["Shorts feed", 70.0]])
        self.store(*self.videos([100, 120, 140]), short)
        self.episode("2026-12-15-rattle-short", episode={"theme": "thermal"}, script={"lines": [{"text": "Where did the bounds check go?"}]},
                     publish={"format.json": {"short_craft": {"hook": {"kind": "both", "text": "WHERE DID THE CHECK GO?"}}}})
        text = self.retro_text("SH")
        self.assertIn("| hook | both: WHERE DID THE CHECK GO? (the Short's short_craft plan) |", text)  # the plan, not the inferred question
        self.assertIn("| thumbnail text | a Short has no custom thumbnail |", text)

    def test_a_shorts_retro_shows_who_stayed_and_how_much_was_watched(self):
        self.store(rec("SH", "short", 6, 800, stayed_to_watch=36.9, avg_pct_viewed=119.0), rec("VD", "video", 5, 400))
        self.assertIn("| stayed to watch | 36.9% | - |", self.retro_text("SH"))
        self.assertIn("| average percentage viewed | 119.0% | - |", self.retro_text("SH"))
        self.assertNotIn("stayed to watch", self.retro_text("VD"))

    def test_a_thin_reading_or_a_median_of_two_pieces_supports_no_hypothesis_about_shares_or_ctr(self):
        thin = rec("THIN", "video", 5, 3, ctr=0.9, impressions=111, search_share=66.7, search_terms=[["thin", 50.0]], avd="0:20", duration="1:28", name="Thin", title="Thin: a free tool nobody saw")
        self.store(*self.videos([100, 120], [2.0, 2.5]), thin)  # two earlier videos: no baseline either
        text = self.retro_text("THIN")
        self.assertNotIn("from search", text.split("## Hypotheses")[1])  # three views: a search share of 66.7% is two views
        self.assertNotIn("Viewers left early", text)  # nor is an average view duration
        self.assertNotIn("click-through rate of", text.split("## Hypotheses")[1])
        self.assertNotIn("against the median", text.split("## Hypotheses")[1])  # n = 2 is no baseline for the CTR either
        hyp = [l for l in text.splitlines() if "HYPOTHESIS (n = 1" in l]
        self.assertEqual(len(hyp), 2)  # the topic and the weakest one (timing), so there are still 2
        self.assertIn("relates to PLAYBOOK TIM-2", text)

    def test_the_retros_are_written_once_rewritten_only_when_the_text_changes_and_skip_unread_pieces(self):
        self.world()
        self.store(*self.videos([100, 120, 140], [2.0, 2.5, 3.0]), rec("BAD", "video", 4, None, ok=False), json.loads((self.daily / "analytics.json").read_text())["pieces"]["RAT"])
        first = self.R.run()
        self.assertEqual((len(first["written"]), first["pieces"]), (4, 4))  # three baseline videos + the Rattle video; the failed reading has no retro
        self.assertTrue((self.daily / "retros/2026-12-15-rattle.md").exists())
        self.assertNotIn("video-BAD.md", sorted(p.name for p in (self.daily / "retros").iterdir()))  # a failed reading gets no retro
        mtime = (self.daily / "retros/2026-12-15-rattle.md").stat().st_mtime_ns
        second = self.R.run()
        self.assertEqual((second["written"], len(second["unchanged"])), ([], 4))
        self.assertEqual((self.daily / "retros/2026-12-15-rattle.md").stat().st_mtime_ns, mtime)  # untouched: nobody sees a new retro
        pieces = json.loads((self.daily / "analytics.json").read_text())["pieces"]
        pieces["RAT"]["d7"] = {"ok": True, "views": 1200, "age_h": 180.0, "impressions": 30000, "ctr": 3.1, "sources": [], "search_terms": []}
        (self.daily / "analytics.json").write_text(json.dumps({"pieces": pieces}))
        third = self.R.run()
        self.assertEqual(third["written"], ["2026-12-15-rattle"])  # the 7-day reading changed this retro and only this one
        text = (self.daily / "retros/2026-12-15-rattle.md").read_text()
        self.assertIn("| views | 400 | 1.2K |", text)
        self.assertIn("Growth: 400 views at 30.0 h became 1.2K at 180.0 h (x3.0).", text)
        index = (self.daily / "retros/INDEX.md").read_text()
        self.assertIn("[2026-12-15-rattle](2026-12-15-rattle.md) | video | breaking | HIT | NO BASELINE | 400 | 1.2K |", index)
        dry = self.R.run(dry=True)
        self.assertEqual(dry["written"], [])  # a dry run touches nothing and reports what would change

    def vidiq_cache(self, **entries):
        (self.daily / "vidiq").mkdir(exist_ok=True)
        (self.daily / "vidiq/keywords.json").write_text(json.dumps({"keywords": entries}))

    def test_vidiqs_demand_for_the_name_is_a_feature_and_high_demand_with_few_impressions_is_a_hypothesis(self):
        entry = {"name": "Gizmo", "asked_utc": "2026-12-21T10:00:00+00:00", "label": "high", "seed": {"volume": 71, "competition": 52, "overall": 62, "monthly": 55681, "monthly_text": None},
                 "related": [{"keyword": "after effects tutorial", "volume": 100}, {"keyword": "ui design", "volume": 92}, {"keyword": "motion graphics", "volume": 80}, {"keyword": "ae templates", "volume": 70}]}
        base = self.videos([100, 120, 140], [2.0, 2.5, 3.0])
        few = rec("G", "video", 5, 3, ctr=0.9, impressions=111, name="Gizmo", title="Gizmo: a free tool for things")
        self.store(*base, few)
        self.vidiq_cache(gizmo=entry)
        text = self.retro_text("G")
        self.assertIn("| vidIQ search demand (the name) | high demand for 'Gizmo': volume 71/100, competition 52, overall 62, about 55,681 searches a month; people also type: after effects tutorial, ui design, motion graphics "
                      "(asked Mon 21 Dec; a hint from vidIQ, not a fact) |", text)
        self.assertNotIn("ae templates", text)  # three related searches are enough
        self.assertIn("relates to PLAYBOOK TOP-4): vidIQ called the search demand for the name high (volume 71/100), yet the piece reached only 111 impressions: the name probably means something else", text)
        self.assertIn("(around it they type: after effects tutorial, ui design, motion graphics)", text)
        many = rec("G", "video", 5, 900, ctr=4.0, impressions=9000, name="Gizmo", title="Gizmo: a free tool for things")  # many impressions and no MISS: the name did mean the tool
        self.store(*base, many)
        self.assertNotIn("TOP-4", self.retro_text("G"))
        self.store(*base, few)
        self.vidiq_cache(gizmo=dict(entry, label="low"))  # low or no demand: nothing to contradict
        self.assertNotIn("TOP-4", self.retro_text("G"))
        self.vidiq_cache(gizmo=dict(entry, label="medium"))  # medium demand counts as demand
        self.assertIn("TOP-4", self.retro_text("G"))
        miss = rec("G", "video", 5, 20, ctr=1.0, impressions=2000, name="Gizmo", title="Gizmo: a free tool for things")  # 2,000 impressions but a MISS against the baseline
        self.store(*base, miss)
        self.vidiq_cache(gizmo=entry)
        self.assertIn("TOP-4", self.retro_text("G"))
        quiet = rec("G", "video", 5, 115, ctr=2.5, impressions=111, name="Gizmo", title="Gizmo: a free tool for things")  # on the baseline (not a MISS) but only 111 impressions
        self.store(*base, quiet)
        text = self.retro_text("G")
        self.assertIn("TOP-4", text)
        self.assertIn("RESULT at 24-48 h: **OK**", text)  # on the baseline: the hypothesis comes from the few impressions, not from a MISS

    def test_without_a_vidiq_lookup_the_feature_says_not_recorded_and_a_broken_cache_is_harmless(self):
        self.store(*self.videos([100, 120, 140]), rec("G", "video", 5, 3, impressions=111, name="Gizmo", title="Gizmo: a free tool for things"))
        self.assertIn("| vidIQ search demand (the name) | not recorded (no vidIQ lookup for this name) |", self.retro_text("G"))
        (self.daily / "vidiq").mkdir()
        (self.daily / "vidiq/keywords.json").write_text("{not json")
        self.assertIn("| vidIQ search demand (the name) | not recorded", self.retro_text("G"))
        self.vidiq_cache(other={"name": "Other", "asked_utc": "2026-12-21T10:00:00+00:00", "label": "high", "seed": {}, "related": []})  # a lookup of ANOTHER name is no record for this one
        self.assertIn("| vidIQ search demand (the name) | not recorded", self.retro_text("G"))
        self.vidiq_cache(gizmo={"name": "Gizmo", "label": "high", "seed": {"volume": 71}, "related": []})  # an entry without the date it was asked is no record either (and must not crash the retro)
        self.assertIn("| vidIQ search demand (the name) | not recorded", self.retro_text("G"))

    def test_the_files_the_retro_writes_can_be_read_by_everybody(self):
        self.world()
        self.R.run()
        for name in ("2026-12-15-rattle.md", "INDEX.md"):
            self.assertTrue(os.stat(self.daily / "retros" / name).st_mode & 0o004, name)  # mkstemp makes files 0600

    def test_a_piece_of_the_first_batch_finds_its_episode_by_title(self):
        self.store(rec("DD", "video", 5, 1300, ctr=5.0, impressions=9000, name="DeskDive", title="DeskDive: The Free 17 MB AI Agent That Controls Your Desktop"))
        self.episode("2026-12-19-deskdive", episode={"theme": "sonar"}, publish={"metadata.json": {"title": "DeskDive: The Free 17 MB AI Agent That Controls Your Desktop"}})
        self.episode("2026-12-19-other", episode={"theme": "flap"}, publish={"metadata.json": {"title": "Something Else Entirely: Not This Piece At All"}})
        self.assertEqual(self.R.piece_id(self.R.load_pieces()[0]), "2026-12-19-deskdive")
        self.assertIn("| look / theme | sonar |", self.retro_text("DD"))
        self.episode("2026-12-18-fastanything-short", episode={"theme": "terminal"}, publish={"metadata.json": {"title": "Fast Anything Demo"}})
        short = rec("FA", "short", 4, 262, name="Fast Anything", title="Fast Anything Demo")  # 16 characters: only an exact match can find it (a prefix match needs 20)
        self.store(rec("DD", "video", 5, 1300, name="DeskDive", title="DeskDive: The Free 17 MB AI Agent That Controls Your Desktop"), short)
        self.assertEqual(self.R.piece_id(short), "2026-12-18-fastanything-short")
        self.assertEqual(self.R.piece_id(rec("X", "short", 4, 1, title="Tiny")), "short-X")  # a title too short to trust finds no episode


    def test_retention_and_short_hypotheses_follow_the_numbers(self):
        base = self.videos([100, 120, 140], [2.0, 2.5, 3.0])
        def hyp(rec_, *more):
            self.store(*base, *more, rec_)
            return self.retro_text(rec_["video_id"]).split("## Hypotheses")[1]
        stayed = hyp(rec("A", "video", 5, 400, ctr=4.0, impressions=9000, name="Alpha", title="Alpha: a free tool", avd="0:50", duration="1:35"))
        self.assertIn("Viewers stayed: the average view duration was 0:50 of 1:35 (53%)", stayed)
        left = hyp(rec("B", "video", 5, 400, ctr=4.0, impressions=9000, name="Beta", title="Beta: a free tool", avd="0:30", duration="1:35"))
        self.assertIn("Viewers left early: the average view duration was 0:30 of 1:35 (32%)", left)
        middle = hyp(rec("C", "video", 5, 400, ctr=4.0, impressions=9000, name="Gamma", title="Gamma: a free tool", avd="0:44", duration="1:35"))  # 46 %: neither
        self.assertNotIn("Viewers stayed", middle)
        self.assertNotIn("Viewers left early", middle)
        shorts = [rec(f"S{i}", "short", i, v) for i, v in enumerate((100, 120, 140))]
        feed = hyp(rec("SF", "short", 5, 471, name="Omega", title="Omega: a free tool", unique_viewers=109, sources=[["Shorts feed", 67.7], ["YouTube search", 18.3]], search_share=18.3), *shorts)
        self.assertIn("The views came from the Shorts feed (67.7%), only 18.3% from search: the hook and the loop earned them", feed)
        self.assertIn("relates to PLAYBOOK SHO-1", feed)
        self.assertIn("Viewers came back to it: 4.3 views per unique viewer, so the loop works.", feed)  # the topic, the feed and the loop: three, the most a retro writes
        found = hyp(rec("SS", "short", 5, 400, name="Sigma", title="Sigma: a free tool", unique_viewers=100, sources=[["Shorts feed", 40.0], ["YouTube search", 45.0]], search_share=45.0), *shorts)
        self.assertIn("45% of the views came from YouTube search: this Short was found by the tool's name", found)
        self.assertNotIn("The views came from the Shorts feed", found)  # the feed is not the main source here
        thin = hyp(rec("ST", "short", 5, 12, name="Tau", title="Tau: a free tool", unique_viewers=4, sources=[["Shorts feed", 80.0]], search_share=20.0), *shorts)
        self.assertNotIn("Shorts feed", thin)  # twelve views: a share of them says nothing
        self.assertNotIn("Viewers came back", thin)
        self.assertNotIn("hook was", thin)

    def test_retros_of_an_unreadable_piece_and_a_blank_store_do_not_crash(self):
        self.assertEqual(self.R.run(), {"written": [], "unchanged": [], "pieces": 0})  # no analytics.json at all
        (self.daily / "analytics.json").write_text("{not json")
        self.assertEqual(self.R.run()["pieces"], 0)
        self.assertEqual(self.R.hitrate_line(), "hit rate: no piece has a reading yet")


class WeeklyTests(Base):
    NOW = datetime(2026, 12, 21, 3, 30, tzinfo=timezone.utc)  # Mon 21 Dec 09:00 IST

    def test_the_week_ends_at_the_latest_monday_09_00_ist(self):
        ist = lambda s: self.R.week_due(datetime.fromisoformat(s + "+05:30")).strftime("%Y-%m-%d %H:%M")
        self.assertEqual(ist("2026-12-21T09:00:00"), "2026-12-21 09:00")
        self.assertEqual(ist("2026-12-21T08:59:59"), "2026-12-14 09:00")  # a minute early: still last week's
        self.assertEqual(ist("2026-12-24T17:00:00"), "2026-12-21 09:00")
        self.assertEqual(ist("2026-12-27T23:59:00"), "2026-12-21 09:00")  # Sunday night
        self.assertEqual(ist("2026-12-28T09:01:00"), "2026-12-28 09:00")

    def test_the_report_is_plain_english_with_the_owners_items_and_at_most_25_lines(self):
        pieces = [rec(f"W{i}", "video", 5 + i * 0.5, v, ctr=3.0, impressions=1000, name=f"Tool{i}", search_share=50.0) for i, v in enumerate((100, 110, 120, 400, 5, 130, 90, 600))]  # Dec 15-18: this week
        self.store(*pieces)
        (self.daily / "PLAYBOOK.md").write_text("## CHANGELOG\n- 2026-12-20 10:00 IST v1: TOP-1 written\n- 2026-12-13 10:00 IST too early\n- 2026-12-21 08:00 IST TIT-2 promoted to SUPPORTED\n- 2026-12-21 14:00 IST after the report\n")
        rows = "".join(f"| M{i} | 2026-12-2{i % 2} | a | w | c | f | {'' if i == 3 else 'RUNBOOK section 8'} |\n" for i in range(1, 12))
        (self.daily / "MISTAKES.md").write_text("| id | date | area | what | cause | fix | GUARD |\n|--|--|--|--|--|--|--|\n" + rows)
        (self.daily / "OWNER-TODO.md").write_text("# t\n" + "".join(f"## Run {i} (r{i}, DONE)\nvideo x\n- chore a\n- chore b\n" for i in range(6)))
        (self.daily / "ALERT.md").write_text("disk\n")
        text, due = self.R.weekly_text(self.NOW + timedelta(minutes=20))
        lines = text.splitlines()
        self.assertLessEqual(len(lines), 25)
        self.assertEqual(lines[0], "# WEEKLY: Mon 14 Dec to Sun 20 Dec 2026")
        self.assertIn("## What worked", text)
        self.assertIn("- Tool7 video (evergreen): 600 views, 1.0K impressions, at 30.0 h, CTR 3.0%, 50.0% from search [HIT]", text)  # a real HIT is listed with its verdict
        self.assertIn("- Tool4 video (evergreen): 5 views, 1.0K impressions, at 30.0 h, CTR 3.0%, 50.0% from search [MISS]", text)
        self.assertNotIn("simply the best readings", text)  # that wording is for a week without verdicts (next test)
        self.assertIn("TIT-2 promoted to SUPPORTED", text)  # a playbook change of the week, not the one before it or the one after the report
        self.assertIn("v1: TOP-1 written", text)
        self.assertNotIn("too early", text)
        self.assertNotIn("after the report", text)
        self.assertIn("read daily/ALERT.md", text)  # what the owner must do survives the trimming
        self.assertIn("open items in daily/OWNER-TODO.md (Run 0 2, Run 1 2, Run 2 2, Run 3 2, ...)", text)
        self.assertIn("rows without a guard: 1 of 11", text)
        for sentence in ("Small samples: hints, not findings.", "Hit rate of the last 8 pieces"):
            self.assertIn(sentence, text)

    def test_when_the_report_must_be_trimmed_the_owners_items_are_kept(self):
        (self.home / "Hermes/yt-automation").mkdir(parents=True)
        (self.home / "Hermes/yt-automation/NEEDS_LOGIN").write_text("")
        (self.daily / "ALERT.md").write_text("disk\n")
        (self.daily / "OWNER-TODO.md").write_text("## Run A (rA, DONE)\n- chore\n")
        base = self.videos([100, 100, 100])  # Dec 10-12: baseline, before the week
        hits = [rec(f"H{i}", "video", 5 + i * 0.1, 400 + i, ctr=None, impressions=900, name=f"Hit{i}") for i in range(3)]
        misses = [rec(f"M{i}", "video", 6 + i * 0.1, 10, ctr=None, impressions=900, name=f"Miss{i}") for i in range(3)]
        self.store(*base, *hits, *misses)
        text, _due = self.R.weekly_text(self.NOW + timedelta(minutes=20))
        self.assertEqual(len(text.splitlines()), 23)  # three HITs, three MISSes, three items for the owner: nothing trimmed yet
        self.assertEqual(text.count("[HIT]"), 3)
        self.assertEqual(text.count("[MISS]"), 3)
        self.R.WEEKLY_MAX_LINES = 19
        text, _due = self.R.weekly_text(self.NOW + timedelta(minutes=20))
        self.assertLessEqual(len(text.splitlines()), 19)
        self.assertEqual((text.count("[HIT]"), text.count("[MISS]")), (1, 1))  # the lists of what worked and what did not were shortened ...
        for item in ("sign in to YouTube (`ytauto login`)", "read daily/ALERT.md", "1 open items in daily/OWNER-TODO.md (Run A 1)"):
            self.assertIn(item, text)  # ... the owner's items were not

    def test_a_week_without_verdicts_calls_the_best_and_weakest_readings_only_that(self):
        self.store(rec("A", "video", 5, 1300, ctr=5.0, impressions=9000, name="Alpha", search_share=85.0), rec("B", "video", 6, 3, ctr=0.9, impressions=111, name="Beta", search_share=66.7))
        text, _due = self.R.weekly_text(self.NOW + timedelta(minutes=20))
        self.assertIn("- (no HIT yet, so simply the best readings) Alpha video (evergreen): 1.3K views, 9.0K impressions, at 30.0 h, CTR 5.0%, 85.0% from search", text)
        self.assertIn("- (no MISS yet, so simply the weakest readings) Beta video (evergreen): 3 views, 111 impressions", text)
        self.assertNotIn("[HIT]", text)
        self.assertIn("Hit rate of the last 2 pieces: no verdict yet (2 without a baseline", text)

    def test_an_empty_week_says_so_and_the_count_comes_from_the_database(self):
        yt = self.home / "Hermes/yt-automation"
        yt.mkdir(parents=True)
        con = sqlite3.connect(yt / "state.db")
        con.execute("CREATE TABLE jobs (id TEXT PRIMARY KEY, source_name TEXT NOT NULL DEFAULT 'final.mp4', video_path TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, publish_at TEXT, "
                    "hints_json TEXT NOT NULL DEFAULT '{}', approved INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT, last_error TEXT, video_url TEXT, "
                    "created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '')")
        for i, (url, days) in enumerate((("https://youtu.be/AAAAAAAAAAA", -5), ("https://youtube.com/shorts/BBBBBBBBBBB", -4), ("https://youtu.be/CCCCCCCCCCC", -40))):
            con.execute("INSERT INTO jobs (id, status, publish_at, video_url) VALUES (?,?,?,?)", (f"j{i}", "done", (self.NOW + timedelta(days=days)).isoformat(), url))
        con.execute("INSERT INTO jobs (id, status, publish_at, video_url) VALUES ('jf', 'failed', ?, 'https://youtu.be/DDDDDDDDDDD')", ((self.NOW - timedelta(days=3)).isoformat(),))  # an upload that failed is not a published piece
        con.commit()
        con.close()
        text, _due = self.R.weekly_text(self.NOW)
        self.assertIn("Published: 1 videos and 1 Shorts. Read so far: 0 of 2 pieces (2 not readable yet", text)  # the piece of 40 days ago is not this week's
        self.assertIn("- nothing to report yet: no piece of this week has a reading.", text)
        self.assertIn("- nothing: no rule was added, promoted or retired", text)
        self.assertIn("- nothing: the factory runs by itself.", text)

    def test_weekly_writes_the_file_once_per_text_and_the_cli_works(self):
        res = self.R.weekly(self.NOW)
        self.assertEqual((res["week_of"], res["written"]), ("2026-12-14", True))
        self.assertTrue((self.daily / "WEEKLY.md").read_text().startswith("# WEEKLY: Mon 14 Dec to Sun 20 Dec 2026"))
        self.assertFalse(self.R.weekly(self.NOW)["written"])  # the same text: nothing rewritten
        env = {**os.environ, "DAILY_HOME": str(self.home)}
        out = subprocess.run([sys.executable, str(RETRO), "weekly", "--now", (self.NOW + timedelta(days=7)).isoformat(), "--dry-run"], capture_output=True, text=True, env=env)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(json.loads(out.stdout)["week_of"], "2026-12-21")
        self.assertIn("Written Mon 21 Dec 09:00 IST", (self.daily / "WEEKLY.md").read_text())  # a dry run left the file as it was
        run = subprocess.run([sys.executable, str(RETRO), "run", "--json"], capture_output=True, text=True, env=env)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertEqual(json.loads(run.stdout), {"written": [], "unchanged": [], "pieces": 0})
        self.assertEqual(subprocess.run([sys.executable, str(RETRO), "show", "nosuchpiece"], capture_output=True, text=True, env=env).returncode, 2)


if __name__ == "__main__":
    unittest.main()
