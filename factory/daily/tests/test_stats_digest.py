"""Tests for bin/stats_digest.py: the parser on three REAL Studio Reach captures (fixtures/studio_reach_*.txt, third-party video titles removed), the 24-48 h window, an end-to-end run
against a fake studio_stats command in a sandbox DAILY_HOME, and the failure paths (robot busy, signed out, Studio's page changed). Studio itself is never contacted.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, subprocess, sys, tempfile, time, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
BIN = HERE.parents[1] / "bin"
FX = HERE / "fixtures"
DIGEST = Path(os.environ.get("DAILY_TEST_DIGEST") or (BIN / "stats_digest.py"))  # DAILY_TEST_DIGEST: test a working copy (or a deliberately broken one) instead of the live file
NOW = datetime(2026, 12, 21, 9, 0, tzinfo=timezone.utc)  # Mon 21 Dec 14:30 IST

FAKE = '''
import json, os, sys
from pathlib import Path
fx, mode = Path(os.environ["FAKE_FX"]), os.environ.get("FAKE_MODE", "ok")
if os.environ.get("FAKE_LOG"):
    open(os.environ["FAKE_LOG"], "a").write(" ".join(sys.argv[1:]) + "\\n")
if os.environ.get("FAKE_BUSY_AFTER") is not None and len(open(os.environ["FAKE_LOG"]).read().splitlines()) > int(os.environ["FAKE_BUSY_AFTER"]):  # the robot gets busy from this call on
    sys.exit("the robot (tick or verifier) is running: try again in a minute")
if mode == "busy":
    sys.exit("the robot (tick or verifier) is running: try again in a minute")
files = json.loads(os.environ.get("FAKE_MAP", "{}"))
titles = json.loads(os.environ.get("FAKE_TITLES", "{}"))  # vid -> the title Studio shows for it
stale = json.loads(os.environ.get("FAKE_STALE", "{}"))  # vid -> the fixture of ANOTHER piece: the page that was still showing (a single-page app that has not re-rendered)
eng = json.loads(os.environ.get("FAKE_ENG", "{}"))  # vid -> the Engagement tab text a Short's reading also carries
seen = open(os.environ["FAKE_LOG"]).read().split() if os.environ.get("FAKE_LOG") else []
for vid in sys.argv[1:]:
    if mode == "signedout":
        print(json.dumps({"video": vid, "text": None, "error": "NeedsLogin: YouTube is signed out in the automation profile; run `ytauto login`"}))
    elif mode == "garbage" or vid in json.loads(os.environ.get("FAKE_GARBAGE", "[]")):
        print(json.dumps({"video": vid, "text": "Video analytics | Skip navigation | Something else entirely", "error": None}))
    elif vid in json.loads(os.environ.get("FAKE_ERRORS", "[]")):
        print(json.dumps({"video": vid, "text": None, "error": "TimeoutError: page took too long"}))
    elif vid in stale and (os.environ.get("FAKE_STALE_ONCE") != "1" or seen.count(vid) <= 1):  # the log already holds this call: count 1 = the first call
        print(json.dumps({"video": vid, "text": (fx / stale[vid]).read_text().strip(), "error": None}))
    else:
        text = (fx / files.get(vid, "studio_reach_lowreach.txt")).read_text().strip()
        if vid in titles:
            toks = text.split(" | ")
            toks[toks.index("Your video") + 1] = titles[vid]
            text = " | ".join(toks)
        print(json.dumps({"video": vid, "text": text, "error": None, **({"engagement": eng[vid]} if vid in eng else {})}))
'''


def load_digest():
    spec = importlib.util.spec_from_file_location("stats_digest_under_test", DIGEST)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class ParserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.S = load_digest()

    def read(self, name):
        return self.S.parse_reach((FX / name).read_text())

    def test_a_video_with_reach_is_read_exactly_as_studio_shows_it(self):
        p = self.read("studio_reach_video.txt")
        self.assertEqual((p["ok"], p["kind"], p["duration"]), (True, "video", "1:35"))
        self.assertEqual((p["impressions"], p["ctr"], p["views"], p["unique_viewers"], p["avd"]), (8900, 4.9, 1300, 248, "0:47"))  # the first card, not the 2.9 % of the funnel below it
        self.assertEqual(p["title"], "DeskDive: The Free 17 MB AI Agent That Controls Your Desktop")
        self.assertEqual(p["sources"][0], ["YouTube search", 85.4])
        self.assertEqual(p["search_share"], 85.4)
        self.assertEqual(p["search_terms"][0], ["deskdive", 59.9])
        self.assertEqual(len(p["search_terms"]), 5)  # and the list stops at the next block ("Playlists featuring this video")

    def test_a_short_has_views_and_sources_but_no_impressions(self):
        p = self.read("studio_reach_short.txt")
        self.assertEqual((p["ok"], p["kind"], p["impressions"], p["ctr"], p["views"], p["unique_viewers"]), (True, "short", None, None, 468, 109))
        self.assertEqual(p["sources"][0], ["Shorts feed", 68.0])
        self.assertEqual(p["search_share"], 18.0)

    def test_little_data_gives_empty_lists_and_not_made_up_numbers(self):
        p = self.read("studio_reach_lowreach.txt")
        self.assertEqual((p["impressions"], p["ctr"], p["views"], p["unique_viewers"]), (110, 0.9, 4, 0))
        self.assertEqual((p["search_share"], p["search_terms"], p["search_total"]), (75.0, [], None))  # "Not enough data" for the search terms

    def test_engaged_views_and_watch_hours_come_from_the_funnel_block_and_a_short_has_none(self):
        p = self.read("studio_reach_video.txt")
        self.assertEqual((p["engaged_views"], p["watch_hours"]), (170, 2.2))  # "How impressions lead to watch time": Engaged views from impressions 170, Watch time from impressions (hours) 2.2
        s = self.read("studio_reach_short.txt")
        self.assertEqual((s["engaged_views"], s["watch_hours"]), (None, None))
        self.assertEqual(self.S.parse_reach("Your video | T | Views | 10 | Watch time from impressions (hours) | 1,204.5")["watch_hours"], 1204.5)

    def test_a_page_that_is_not_the_reach_tab_is_not_ok(self):
        for text in ("", None, "Video analytics | Skip navigation | Sign in to continue", "Views | not a number | Unique viewers"):
            p = self.S.parse_reach(text)
            self.assertFalse(p["ok"], text)
            self.assertEqual((p["views"], p["impressions"], p["sources"], p["search_terms"]), (None, None, None, None))

    def test_numbers_and_numeric_search_terms(self):
        S = self.S
        self.assertEqual([S.num(x) for x in ("8.9K", "1,234", "670", "1.2M", "0")], [8900, 1234, 670, 1_200_000, 0])
        self.assertEqual([S.num(x) for x in ("1:35", "19 Dec 2026, 20:00", "4.9%", "", None)], [None] * 5)
        text = ("Your video | T | Views | 10 | How viewers found this video | ‎⁨Views⁩ • ⁨Since published⁩ | YouTube search | 60.0% | Other | 40.0% | YouTube search terms | ‎⁨Views⁩ • ⁨Since published⁩ | "
                "Total traffic share | 60.0% | 2048 | 30.0% | 3d | 10.0% | Playlists featuring this video | ‎⁨Views⁩ • ⁨Since published⁩ | Not enough data")
        p = S.parse_reach(text)
        self.assertEqual(p["search_terms"], [["2048", 30.0], ["3d", 10.0]])  # a search term may be a number
        self.assertEqual(p["sources"], [["YouTube search", 60.0], ["Other", 40.0]])

    def test_the_engagement_tab_of_a_short_says_who_stayed_and_how_much_was_watched(self):
        p = self.S.parse_engagement((FX / "studio_engagement_short.txt").read_text())
        self.assertEqual((p["stayed_to_watch"], p["avg_pct_viewed"]), (36.9, 119.0))  # not the 63.1 % that swiped away, not the 195 % axis tick
        self.assertEqual(p["title"], "Anthropic's Rattle Language: This Function Has No Bounds Check")
        self.assertEqual(self.S.parse_engagement("Stayed to watch | 52.0% | Swiped away | 48.0%")["stayed_to_watch"], 52.0)
        for text in ("", None, "Video analytics | Engagement | Not enough data"):
            p = self.S.parse_engagement(text)
            self.assertEqual((p["stayed_to_watch"], p["avg_pct_viewed"]), (None, None), text)


class DigestTests(unittest.TestCase):
    def setUp(self):
        import sqlite3
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.yt, self.daily, self.kit = self.home / "Hermes/yt-automation", self.home / "daily", self.home / "Hermes/Motion_as_kit"
        for d in (self.yt / "work", self.daily / "runs", self.kit / "episodes"):
            d.mkdir(parents=True)
        con = sqlite3.connect(self.yt / "state.db")
        con.execute("CREATE TABLE jobs (id TEXT PRIMARY KEY, source_name TEXT NOT NULL DEFAULT 'final.mp4', video_path TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, publish_at TEXT, "
                    "hints_json TEXT NOT NULL DEFAULT '{}', approved INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT, last_error TEXT, video_url TEXT, "
                    "created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '')")
        self.con = con
        (self.home / "fake_stats.py").write_text(FAKE)
        self.log = self.home / "fake.log"
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "DIGEST_STATS_CMD": f"{sys.executable} {self.home / 'fake_stats.py'}", "DIGEST_BUSY_WAIT_S": "0", "FAKE_FX": str(FX),
                    "FAKE_LOG": str(self.log), "FAKE_MAP": json.dumps({"WF1TVUDHgpE": "studio_reach_video.txt", "EUnqUbk78wI": "studio_reach_short.txt", "CCCCCCCCCCC": "studio_reach_short.txt"})}

    def tearDown(self):
        self.con.close()
        self.tmp.cleanup()

    def job(self, jid, vid, hours_ago, title=None, status="done", short_url=False):
        at = (NOW - timedelta(hours=hours_ago)).isoformat()
        url = f"https://{'youtube.com/shorts' if short_url else 'youtu.be'}/{vid}"
        self.con.execute("INSERT INTO jobs (id, status, publish_at, video_url) VALUES (?,?,?,?)", (jid, status, at, url))
        self.con.commit()
        if title:
            (self.yt / "work" / jid).mkdir(parents=True, exist_ok=True)
            (self.yt / "work" / jid / "metadata.json").write_text(json.dumps({"title": title}))

    def topics(self, *lines):
        (self.daily / "topics.jsonl").write_text("".join(json.dumps(l) + "\n" for l in lines))

    def digest(self, *args, **env):
        r = subprocess.run([sys.executable, str(DIGEST), "--now", NOW.isoformat(), *args], capture_output=True, text=True, env={**self.env, **{k: str(v) for k, v in env.items()}}, timeout=120)
        return r

    def store(self):
        return json.loads((self.daily / "analytics.json").read_text())["pieces"]

    def report(self):
        return (self.daily / "ANALYTICS.md").read_text()

    def calls(self):
        return self.log.read_text().split() if self.log.exists() else []

    def world(self):
        """a batch video + its Short (seeded titles), a factory pair of run r1 (trend lane), and pieces that must NOT be read"""
        T1, T2 = "DeskDive: The Free 17 MB AI Agent That Controls Your Desktop", "DeskDive's Departure Board: Four Steps, One Is Delayed (Free App)"
        norm = lambda s: "".join(c for c in s.lower() if c.isalnum())
        self.job("j-dd", "WF1TVUDHgpE", 41, T1)
        self.job("j-dds", "EUnqUbk78wI", 39, T2, short_url=True)
        self.job("j-f1", "AAAAAAAAAAA", 30, "Gizmo: A Free Tool That Does Things")
        self.job("j-f1s", "CCCCCCCCCCC", 28, "Gizmo: One Thing, Fast")
        self.job("j-fresh", "DDDDDDDDDDD", 5, "Fresh")  # not 24 h public yet
        self.job("j-future", "EEEEEEEEEEE", -10, "Scheduled")  # not public at all
        self.job("j-ancient", "FFFFFFFFFFF", 400, "Ancient")  # far too old (past the 7-day reading's window as well) and never read
        self.job("j-failed", "GGGGGGGGGGG", 30, "Failed upload", status="failed")
        self.env["FAKE_TITLES"] = json.dumps({"AAAAAAAAAAA": "Gizmo: A Free Tool That Does Things", "CCCCCCCCCCC": "Gizmo: One Thing, Fast"})  # what Studio shows for the Gizmo pair
        self.topics({"op": "seed", "id": "seed:deskdive", "name": "DeskDive", "titles_norm": [norm(T1), norm(T2)]},
                    {"op": "claim", "run": "r1", "name": "Gizmo", "lane": "trend", "format": "race"}, {"op": "format", "run": "r1", "format": "other"},  # the later format op wins
                    {"op": "publish", "run": "r1", "video_url": "https://youtu.be/AAAAAAAAAAA", "short_url": "https://youtube.com/shorts/CCCCCCCCCCC"})
        (self.daily / "runs/r1").mkdir()
        (self.daily / "runs/r1/STATUS.json").write_text(json.dumps({"stage": "done", "episodes": ["2026-12-20-gizmo", "2026-12-20-gizmo-short"]}))
        (self.kit / "episodes/2026-12-20-gizmo/publish").mkdir(parents=True)
        (self.kit / "episodes/2026-12-20-gizmo/publish/format.json").write_text(json.dumps({"format": "transformation"}))  # the piece's own format beats the claim's

    def test_the_pieces_that_are_24_to_48_hours_public_are_read_and_written_up(self):
        self.world()
        r = self.digest("--json")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout.strip().splitlines()[-1])["measured"], 4)
        self.assertEqual(sorted(self.store()), ["AAAAAAAAAAA", "CCCCCCCCCCC", "EUnqUbk78wI", "WF1TVUDHgpE"])
        self.assertEqual(sorted(self.calls()), sorted(["AAAAAAAAAAA", "CCCCCCCCCCC", "EUnqUbk78wI", "WF1TVUDHgpE"]))  # nothing fresh, scheduled, ancient or failed was asked for
        md = self.report()
        row = lambda piece: next(l for l in md.splitlines() if l.startswith("| ") and f"| {piece} |" in l)
        self.assertIn("| batch | - | 8.9K | 4.9% | 1.3K | 85.4% | deskdive (59.9%) | YouTube search 85.4% |", row("DeskDive video"))
        self.assertIn("| batch | - | - | - | 468 | 18.0% | deskdive (43.5%) | Shorts feed 68% |", row("DeskDive Short"))
        self.assertIn("| trend | transformation | 110 | 0.9% | 4 |", row("Gizmo video"))  # lane from the claim, format from the episode's publish/format.json
        self.assertIn("| trend | other |", row("Gizmo Short"))  # the Short has no format.json: the claim's format
        for gone in ("Fresh", "Scheduled", "Ancient", "Failed upload"):
            self.assertNotIn(gone, md)
        self.assertIn("videos read: 2; median impressions 4.5K", md)  # median of 8.9K and 110
        self.assertIn("the top YouTube search term is the tool's own name in 1 of 1 videos", md)
        self.assertIn("Shorts read: 2; median views 468; main source: Shorts feed in 2", md)
        self.assertIn("lane batch (1)", md)
        self.assertIn("lane trend (1)", md)
        self.assertIn("BEFORE you choose a topic", md)

    def test_a_second_run_updates_in_place_and_a_failed_reading_never_replaces_a_good_one(self):
        self.world()
        self.digest()
        first = self.store()["WF1TVUDHgpE"]
        r = self.digest("--json", FAKE_ERRORS=json.dumps(["WF1TVUDHgpE"]), FAKE_GARBAGE=json.dumps(["AAAAAAAAAAA"]))
        self.assertEqual(r.returncode, 0, r.stderr)
        summary = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertEqual((summary["measured"], summary["failed"], summary["pieces"]), (2, 2, 4))  # still one record per video id
        self.assertEqual(self.store()["WF1TVUDHgpE"], first)  # the error did not touch the good reading
        self.assertTrue(self.store()["AAAAAAAAAAA"]["ok"])  # nor did the garbage page
        self.assertEqual(self.report().count("| DeskDive video |"), 1)

    def test_a_piece_without_a_work_copy_or_a_run_is_named_from_studio_and_a_missed_day_is_caught_up(self):
        self.job("j-old", "BBBBBBBBBBB", 60)  # 60 h: past the 24-48 h window, never read, no metadata.json left
        r = self.digest("--json")
        self.assertEqual(r.returncode, 0, r.stderr)
        rec = self.store()["BBBBBBBBBBB"]
        self.assertEqual((rec["name"], rec["lane"], rec["age_h"]), ("Liquid Glass UI", "batch", 60.0))  # the name comes from the title Studio showed
        self.digest()
        self.assertEqual(self.calls(), ["BBBBBBBBBBB"])  # read once: a piece with a good reading is not read again when it is out of the window

    def test_every_video_is_read_in_its_own_call_so_no_page_can_show_the_previous_one(self):
        self.world()
        self.digest()
        lines = self.log.read_text().splitlines()
        self.assertEqual(sorted(lines), sorted(["AAAAAAAAAAA", "CCCCCCCCCCC", "EUnqUbk78wI", "WF1TVUDHgpE"]))  # four calls, one id each

    def test_a_stale_page_is_not_recorded_as_the_requested_video_and_is_read_once_more(self):
        self.world()
        # the Short's page is still the VIDEO's (title of j-dd, a piece we know): stale, rejected, retried once in a fresh call, still stale -> not read
        r = self.digest("--json", FAKE_STALE=json.dumps({"EUnqUbk78wI": "studio_reach_video.txt"}))
        self.assertEqual(r.returncode, 0, r.stderr)
        summary = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertEqual((summary["measured"], summary["failed"]), (3, 1))
        self.assertEqual(self.calls().count("EUnqUbk78wI"), 2)  # the first call and the retry
        rec = self.store()["EUnqUbk78wI"]
        self.assertFalse(rec["ok"])
        self.assertTrue(rec["error"].startswith("stale page: Studio showed the page of WF1TVUDHgpE"))
        self.assertIsNone(rec["views"])  # none of the other video's numbers leaked into the Short
        self.assertTrue(self.store()["WF1TVUDHgpE"]["ok"])
        md = self.report()
        row = next(l for l in md.splitlines() if l.startswith("| ") and "| DeskDive Short |" in l)
        self.assertIn("not read: stale page", row)
        self.assertNotIn("1.3K", row)  # the video's numbers appear on the video's row only
        self.assertNotIn("8.9K", row)
        # a slow render that is fine on the second try ends up correct
        self.log.unlink()
        r = self.digest("--json", FAKE_STALE=json.dumps({"EUnqUbk78wI": "studio_reach_video.txt"}), FAKE_STALE_ONCE=1)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.calls().count("EUnqUbk78wI"), 2)
        rec = self.store()["EUnqUbk78wI"]
        self.assertEqual((rec["ok"], rec["kind"], rec["views"]), (True, "short", 468))

    def test_a_stored_reading_that_shows_another_pieces_page_is_dropped_and_read_again(self):
        self.world()
        self.digest()
        store = json.loads((self.daily / "analytics.json").read_text())
        store["pieces"]["EUnqUbk78wI"].update(title="DeskDive: The Free 17 MB AI Agent That Controls Your Desktop", views=1300, impressions=8900, kind="video")  # a reading as the first scheduled run took it
        (self.daily / "analytics.json").write_text(json.dumps(store))
        r = self.digest("--json")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("dropped 1 stored reading", json.loads(r.stdout.strip().splitlines()[-1])["note"])
        rec = self.store()["EUnqUbk78wI"]
        self.assertEqual((rec["kind"], rec["views"], rec["impressions"]), ("short", 468, None))  # read again, correctly

    def test_a_title_that_matches_no_other_piece_is_an_edited_title_not_a_stale_page(self):
        self.job("j-e", "WF1TVUDHgpE", 30, "DeskDive: the title as ytauto uploaded it")  # the owner changed it in Studio since: the page shows the fixture's title, which is nobody else's
        r = self.digest("--json")
        self.assertEqual(r.returncode, 0, r.stderr)
        rec = self.store()["WF1TVUDHgpE"]
        self.assertEqual((rec["ok"], rec["views"], rec.get("title_differs")), (True, 1300, True))

    def test_a_shorts_engagement_tab_is_recorded_reported_and_kept(self):
        self.world()
        text = (FX / "studio_engagement_short.txt").read_text().strip()
        rattle = "Anthropic's Rattle Language: This Function Has No Bounds Check"
        stale = text.replace(rattle, "Gizmo: A Free Tool That Does Things")  # the tab still showed another piece's page
        self.digest(FAKE_ENG=json.dumps({"EUnqUbk78wI": stale}))
        self.assertEqual((self.store()["EUnqUbk78wI"]["ok"], self.store()["EUnqUbk78wI"]["stayed_to_watch"]), (True, None))
        mine = text.replace(rattle, "DeskDive's Departure Board: Four Steps, One Is Delayed (Free App)")
        r = self.digest(FAKE_ENG=json.dumps({"EUnqUbk78wI": mine}))
        self.assertEqual(r.returncode, 0, r.stderr)
        rec = self.store()["EUnqUbk78wI"]
        self.assertEqual((rec["stayed_to_watch"], rec["avg_pct_viewed"]), (36.9, 119.0))
        self.assertIsNone(self.store()["WF1TVUDHgpE"]["stayed_to_watch"])
        self.assertIn("| DeskDive | 36.9% | 119.0% | 468 |", self.report())
        self.assertIn("median stayed to watch 36.9%", self.report())
        self.digest()  # a later read whose Engagement tab did not load
        self.assertEqual(self.store()["EUnqUbk78wI"]["stayed_to_watch"], 36.9)

    # ---- the second reading, at 7 days (learning addendum L2) --------------------------------------------------------------------------
    GIZMO = "Gizmo: A Free Tool That Does Things"

    def seven_day_piece(self, hours_ago=170, vid="AAAAAAAAAAA"):
        """a piece that is `hours_ago` hours public at NOW and was read at 24-48 h (the first run takes place 140 h before NOW); Studio shows its own title on both occasions"""
        self.job("j-g", vid, hours_ago, self.GIZMO)
        self.env["FAKE_TITLES"] = json.dumps({vid: self.GIZMO})
        self.digest("--now", (NOW - timedelta(hours=hours_ago - 30)).isoformat())  # its page as it looked when it was 30 h public: 4 views (the low-reach capture)
        self.log.unlink()

    def test_a_piece_that_is_seven_days_public_gets_a_second_reading_kept_beside_the_first(self):
        self.seven_day_piece()
        first = self.store()["AAAAAAAAAAA"]
        self.assertEqual((first["ok"], first["views"], first["age_h"], first.get("d7")), (True, 4, 30.0, None))
        r = self.digest("--json", FAKE_MAP=json.dumps({"AAAAAAAAAAA": "studio_reach_video.txt"}))  # at 170 h its page shows 1.3K views
        self.assertEqual(r.returncode, 0, r.stderr)
        summary = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertEqual((summary["due"], summary["due7"], summary["measured"]), (1, 1, 1))
        rec = self.store()["AAAAAAAAAAA"]
        self.assertEqual({k: rec[k] for k in first}, first)  # every number of the 24-48 h reading is untouched
        d7 = rec["d7"]
        self.assertEqual((d7["ok"], d7["views"], d7["impressions"], d7["ctr"], d7["engaged_views"], d7["watch_hours"], d7["age_h"]), (True, 1300, 8900, 4.9, 170, 2.2, 170.0))
        self.assertEqual(d7["search_terms"][0], ["deskdive", 59.9])
        md = self.report()
        self.assertIn("## Readings at 7 days", md)
        row = next(l for l in md.splitlines() if l.startswith("| ") and "| Gizmo video |" in l and "x325.0" in l)  # 1,300 views at 7 days against 4 at 24-48 h
        self.assertIn("| 4 | 1.3K | x325.0 | 8.9K | 4.9% |", row)
        self.digest()  # and it is not read a third time
        self.assertEqual(self.calls(), ["AAAAAAAAAAA"])

    def test_the_seven_day_window_is_168_to_288_hours_and_ids_reads_only_the_first_part(self):
        for jid, vid, h in (("j1", "AAAAAAAAAAA", 167.5), ("j2", "BBBBBBBBBBB", 168), ("j3", "CCCCCCCCCCC", 287.5), ("j4", "DDDDDDDDDDD", 288), ("j5", "EEEEEEEEEEE", 400)):
            self.job(jid, vid, h, f"P{vid[0]}: a free tool")
        r = self.digest("--dry-run")
        seven = sorted(l.split()[2] for l in r.stdout.splitlines() if "(7-day reading)" in l)
        self.assertEqual(seven, ["BBBBBBBBBBB", "CCCCCCCCCCC"])  # 168 h is in, 288 h is out
        self.assertNotIn("would read AAAAAAAAAAA", r.stdout)
        self.digest("--ids", "EEEEEEEEEEE")
        self.assertEqual(list(self.store()), ["EEEEEEEEEEE"])  # nothing else: the pieces that are due for a 7-day reading are left alone when ids are named
        rec = self.store()["EEEEEEEEEEE"]
        self.assertEqual((rec["ok"], rec.get("d7")), (True, None))  # --ids is the 24-48 h part: a 7-day reading is never forced onto the main numbers

    def test_reading_the_first_part_again_keeps_the_seven_day_reading(self):
        self.seven_day_piece()
        self.digest()  # the 7-day reading (the low-reach capture: 4 views)
        self.assertEqual(self.store()["AAAAAAAAAAA"]["d7"]["views"], 4)
        self.digest("--ids", "AAAAAAAAAAA", FAKE_MAP=json.dumps({"AAAAAAAAAAA": "studio_reach_video.txt"}))
        rec = self.store()["AAAAAAAAAAA"]
        self.assertEqual(rec["views"], 1300)  # the main numbers were read again ...
        self.assertEqual((rec["d7"]["ok"], rec["d7"]["views"]), (True, 4))  # ... and the 7-day reading survived it

    def test_a_failed_or_stale_seven_day_reading_never_touches_the_first_and_is_tried_again(self):
        self.seven_day_piece()
        first = self.store()["AAAAAAAAAAA"]
        self.job("j-o", "WF1TVUDHgpE", 400, "DeskDive: The Free 17 MB AI Agent That Controls Your Desktop")  # a known piece whose page can be 'still showing'
        r = self.digest("--json", FAKE_ERRORS=json.dumps(["AAAAAAAAAAA"]))
        self.assertEqual(json.loads(r.stdout.strip().splitlines()[-1])["failed"], 1)
        rec = self.store()["AAAAAAAAAAA"]
        self.assertEqual({k: rec[k] for k in first}, first)  # the 24-48 h reading is as it was
        self.assertFalse(rec["d7"]["ok"])
        self.assertIn("TimeoutError", rec["d7"]["error"])
        self.assertNotIn("## Not readable yet", self.report())  # the piece has its first reading: it is not listed as unread
        self.log.unlink()
        r = self.digest("--json", FAKE_STALE=json.dumps({"AAAAAAAAAAA": "studio_reach_video.txt"}))  # the page of the DeskDive video is still on screen
        rec = self.store()["AAAAAAAAAAA"]
        self.assertFalse(rec["d7"]["ok"])
        self.assertTrue(rec["d7"]["error"].startswith("stale page: Studio showed the page of WF1TVUDHgpE"))
        self.assertIsNone(rec["d7"]["views"])  # none of the other video's numbers leaked into the second reading
        self.assertEqual(self.calls().count("AAAAAAAAAAA"), 2)  # first call and the retry in a fresh browser
        self.log.unlink()
        r = self.digest("--json")  # the next day Studio is right: low-reach capture again (4 views)
        rec = self.store()["AAAAAAAAAAA"]
        self.assertEqual((rec["d7"]["ok"], rec["d7"]["views"]), (True, 4))

    def test_a_piece_that_was_never_read_at_24_48_hours_gets_a_record_with_its_seven_day_reading_only(self):
        self.job("j-late", "AAAAAAAAAAA", 200, self.GIZMO)
        self.env["FAKE_TITLES"] = json.dumps({"AAAAAAAAAAA": self.GIZMO})
        self.digest()
        rec = self.store()["AAAAAAAAAAA"]
        self.assertEqual((rec["ok"], rec["d1_missing"], rec["d7"]["ok"], rec["d7"]["views"]), (False, True, True, 4))
        self.assertEqual((rec["name"], rec["kind"], rec["lane"]), ("Gizmo", "video", "batch"))
        md = self.report()
        self.assertNotIn("## Not readable yet", md)  # the missing first reading is not a failure to retry
        self.assertIn("| Gizmo video | - | 4 | - |", next(l for l in md.splitlines() if l.startswith("| ") and "| Gizmo video |" in l and "| - | 4 |" in l))
        self.assertIn("nothing to compare yet", md)  # nothing in the 24-48 h statistics
        self.log.unlink()
        self.digest()
        self.assertEqual(self.calls(), [])  # and no further reads: the 24-48 h window is long gone

    def test_a_stored_seven_day_reading_with_another_pieces_page_is_dropped_and_read_again(self):
        self.seven_day_piece()
        self.job("j-o", "WF1TVUDHgpE", 400, "DeskDive: The Free 17 MB AI Agent That Controls Your Desktop")
        r = self.digest("--json")
        self.assertEqual(self.store()["AAAAAAAAAAA"]["d7"]["views"], 4)
        store = json.loads((self.daily / "analytics.json").read_text())
        store["pieces"]["AAAAAAAAAAA"]["d7"].update(title="DeskDive: The Free 17 MB AI Agent That Controls Your Desktop", views=1300, impressions=8900)  # taken from the wrong page
        (self.daily / "analytics.json").write_text(json.dumps(store))
        self.log.unlink()
        r = self.digest("--json")
        self.assertIn("dropped 1 stored reading", json.loads(r.stdout.strip().splitlines()[-1])["note"])
        d7 = self.store()["AAAAAAAAAAA"]["d7"]
        self.assertEqual((d7["views"], d7["impressions"]), (4, 110))  # read again, correctly

    def test_a_dry_run_lists_and_changes_nothing(self):
        self.world()
        r = self.digest("--dry-run")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("would read WF1TVUDHgpE  DeskDive video  lane batch", r.stdout)
        self.assertNotIn("Fresh", r.stdout)
        self.assertFalse((self.daily / "analytics.json").exists() or (self.daily / "ANALYTICS.md").exists())
        self.assertEqual(self.calls(), [])

    def test_ids_reads_exactly_those_whatever_their_age(self):
        self.world()
        self.digest("--ids", "FFFFFFFFFFF")
        self.assertEqual(self.calls(), ["FFFFFFFFFFF"])
        self.assertEqual(list(self.store()), ["FFFFFFFFFFF"])

    def test_a_busy_robot_leaves_everything_as_it_was_and_says_so_with_exit_3(self):
        self.world()
        self.digest()
        before = (self.report(), (self.daily / "analytics.json").read_text())
        r = self.digest("--json", FAKE_MODE="busy")
        self.assertEqual(r.returncode, 3)
        self.assertEqual(json.loads(r.stdout.strip().splitlines()[-1])["status"], "busy")
        self.assertEqual((self.report(), (self.daily / "analytics.json").read_text()), before)

    def test_signed_out_youtube_is_exit_4_and_no_failure_records_are_kept(self):
        self.world()
        r = self.digest("--json", FAKE_MODE="signedout")
        self.assertEqual(r.returncode, 4)
        self.assertEqual(json.loads(r.stdout.strip().splitlines()[-1])["status"], "needs_login")
        self.assertEqual(self.store(), {})  # nothing to retry from: the pieces simply stay due
        self.assertEqual(json.loads((self.daily / "analytics.json").read_text())["last_run"]["status"], "needs_login")
        ok = self.digest("--json")  # after the owner signed in
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertEqual(len(self.store()), 4)

    def test_a_page_that_changed_is_reported_as_not_read_with_exit_2(self):
        self.world()
        r = self.digest("--json", FAKE_MODE="garbage")
        self.assertEqual(r.returncode, 2)
        recs = self.store()
        self.assertEqual({v["ok"] for v in recs.values()}, {False})
        self.assertIn("Skip navigation", recs["WF1TVUDHgpE"]["raw"])  # the raw text is kept to see what changed
        md = self.report()
        self.assertIn("not read:", md)
        self.assertIn("## Not readable yet (4)", md)

    def test_a_robot_that_gets_busy_between_two_calls_keeps_what_was_read_and_exits_3(self):
        vids = [f"V{i:010d}" for i in range(8)]  # 8 due pieces = two calls of at most 6
        for i, v in enumerate(vids):
            self.job(f"j{i}", v, 30 + i, f"Piece {i}: a free tool")
        r = self.digest("--json", FAKE_BUSY_AFTER=6)  # one video per call: the 7th call finds the robot busy
        self.assertEqual(r.returncode, 3)
        summary = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertEqual((summary["status"], summary["measured"]), ("partial", 6))
        self.assertEqual(self.log.read_text().splitlines(), vids[:7])  # newest first, one id per call; the last call is the one that found the robot busy
        self.assertEqual(sorted(self.store()), sorted(vids[:6]))  # the six that were read are kept, nothing is recorded for the other two
        self.assertEqual(sum(1 for l in self.report().splitlines() if l.startswith("| ") and "| Piece " in l), 6)  # and the report was written from them
        self.assertIn("6 of 8 read", json.loads((self.daily / "analytics.json").read_text())["last_run"]["note"])
        ok = self.digest("--json")  # the robot is free again: the two that stayed due are read, the rest is re-read in place
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertEqual(len(self.store()), 8)

    def test_a_missing_tool_is_an_error_record_and_exit_2_not_a_traceback(self):
        self.job("j1", "WF1TVUDHgpE", 30, "DeskDive: x")
        r = self.digest("--json", DIGEST_STATS_CMD="/nonexistent/xvfb-run")
        self.assertEqual(r.returncode, 2)
        self.assertNotIn("Traceback", r.stderr)
        rec = self.store()["WF1TVUDHgpE"]
        self.assertFalse(rec["ok"])
        self.assertIn("FileNotFoundError", rec["error"])
        self.assertIn("not read:", self.report())

    def test_a_timeout_kills_the_whole_process_group_not_only_the_wrapper(self):
        S = load_digest()
        pidfile = self.home / "child.pid"
        t0 = time.time()
        rc, _out, _err, timed_out = S.run_group(["bash", "-c", f"sleep 300 & echo $! > {pidfile}; wait"], timeout=3)  # generous: the machine can be loaded when this runs
        self.assertTrue(timed_out)
        self.assertLess(time.time() - t0, 30)
        for _ in range(50):
            if pidfile.exists() and pidfile.read_text().strip():
                break
            time.sleep(0.1)
        def gone(pid):  # reaped (no /proc entry, which can vanish between two looks) or a zombie
            try:
                return Path(f"/proc/{pid}/stat").read_text().split(") ")[-1][:1] == "Z"
            except OSError:
                return True

        pid = int(pidfile.read_text())
        for _ in range(50):  # the orphaned sleep is reaped by init a moment after the kill
            if gone(pid):
                break
            time.sleep(0.1)
        else:
            self.fail("the child of the wrapper is still running")


FAKE_API = '''
import json, os, sys
args = sys.argv[sys.argv.index("--") + 1:]
open(os.environ["FAKE_API_LOG"], "a").write(json.dumps(args) + "\\n")
known = json.loads(os.environ["FAKE_API"])
if known.get("error"):
    print(json.dumps({"error": known["error"]}))
    sys.exit(4)
pieces = {}
for a in args:
    vid, start, end, kind = a.rsplit(":", 3)
    pieces[f"{vid}:{start}:{end}"] = {"video": vid, "error": None, "analytics": None, **known["videos"].get(vid, {"views": 7, "duration": "0:30"})}
print(json.dumps({"through": "2026-12-20", "reach": known["reach"], "pieces": pieces}))
'''

ANALYTICS = {"avd": "0:17", "sources": [["Shorts feed", 61.7], ["YouTube search", 32.5]], "search_share": 32.5, "search_total": 32.5, "search_terms": [["deskdive", 41.0]],
             "stayed_to_watch": 50.3, "avg_pct_viewed": 51.0}


class ApiModeTests(DigestTests.__base__):
    """upload_method: api: the numbers come from the YouTube APIs (a fake api_stats), Studio only for a long video while there are no reach reports"""
    setUp, tearDown, job, topics, digest, store, report, calls, world = (DigestTests.setUp, DigestTests.tearDown, DigestTests.job, DigestTests.topics, DigestTests.digest,
                                                                         DigestTests.store, DigestTests.report, DigestTests.calls, DigestTests.world)

    def api_world(self, reach_working=False, **videos):
        self.world()
        (self.yt / "config.yaml").write_text("api:\n  channels:\n    toolman:\n      upload_method: api\n")
        (self.home / "fake_api.py").write_text(FAKE_API)
        self.fake_api(reach_working, **videos)

    def fake_api(self, reach_working=False, **videos):
        known = {"reach": {"working": reach_working, "note": "" if reach_working else "the YouTube Reporting API is not enabled"},
                 "videos": {"WF1TVUDHgpE": {"views": 1329, "duration": "1:35", "analytics": ANALYTICS, **({"impressions": 9100, "ctr": 4.4} if reach_working else {})},
                            "EUnqUbk78wI": {"views": 522, "duration": "0:32"}, **videos}}
        self.env.update(DIGEST_API_CMD=f"{sys.executable} {self.home / 'fake_api.py'}", FAKE_API_LOG=str(self.home / "api.log"), FAKE_API=json.dumps(known))

    def test_shorts_never_open_studio_and_their_late_numbers_are_filled_in_later(self):
        self.api_world()
        r = self.digest("--json")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(sorted(self.calls()), ["AAAAAAAAAAA", "WF1TVUDHgpE"])  # Studio for the long videos' impressions only
        video, short = self.store()["WF1TVUDHgpE"], self.store()["EUnqUbk78wI"]
        self.assertEqual((video["impressions"], video["ctr"], video["views"], video["via"]), (8900, 4.9, 1300, "api"))  # the Studio page's numbers
        self.assertNotIn("pending", video)
        self.assertEqual((short["views"], short["sources"], short["pending"]["need"]), (522, None, ["analytics"]))
        self.assertEqual((short["pending"]["start"], short["pending"]["end"]), ("2026-12-19", "2026-12-20"))  # published in Pacific time .. the day before the reading
        row = next(l for l in self.report().splitlines() if "| DeskDive Short |" in l)
        self.assertIn("| - | - | 522 | … | … | … |", row)  # no impressions for a Short; sources still to come
        sys.path.insert(0, str(BIN))
        import retro
        self.assertNotIn("EUnqUbk78wI:d1", [f"{p['video_id']}:d1" for p in retro.readings([short, video])])

        self.fake_api(EUnqUbk78wI={"views": 600, "duration": "0:32", "analytics": ANALYTICS})
        self.log.write_text("")
        r = self.digest("--json", "--now", (NOW + timedelta(days=1)).isoformat())
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.calls(), ["DDDDDDDDDDD"])  # only the newly due long video; filling the Short needs no Studio
        short = self.store()["EUnqUbk78wI"]
        self.assertEqual((short["views"], short["stayed_to_watch"], short["search_share"]), (522, 50.3, 32.5))  # the views of the reading are kept
        self.assertNotIn("pending", short)
        self.assertIn("| 50.3% | 51.0% |", self.report())

    def test_with_reach_reports_a_long_video_needs_no_studio(self):
        self.api_world(reach_working=True, AAAAAAAAAAA={"views": 44, "duration": "1:00"})
        r = self.digest("--json")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.calls(), [])
        video, waiting = self.store()["WF1TVUDHgpE"], self.store()["AAAAAAAAAAA"]
        self.assertEqual((video["impressions"], video["ctr"], video["views"]), (9100, 4.4, 1329))
        self.assertEqual(waiting["pending"]["need"], ["analytics", "reach"])

    def test_a_refused_api_sign_in_is_exit_4_and_nothing_is_recorded(self):
        self.api_world()
        r = self.digest("--json", FAKE_API=json.dumps({"error": "NeedsLogin: run `ytauto api-login`"}))
        self.assertEqual(r.returncode, 4, r.stderr)
        self.assertEqual(self.store(), {})
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()
