"""Tests for bin/trend_scan.py on saved samples and an offline world (daily/tests/trend_world.py): no network is ever used.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, sys, tempfile, time, unittest
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import trend_world as W  # noqa: E402

BIN = HERE.parents[1] / "bin"
NOW = datetime(2026, 12, 20, 13, 0, tzinfo=timezone.utc)


def load_scan():
    sys.path.insert(0, str(BIN))
    spec = importlib.util.spec_from_file_location("trend_scan_under_test", Path(os.environ.get("DAILY_TEST_TREND") or (BIN / "trend_scan.py")))  # DAILY_TEST_TREND: a working copy
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class TrendScanTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "daily").mkdir()
        os.environ["DAILY_HOME"] = str(self.root)
        self.world = W.build_world(self.root / "world", NOW)
        self.ts = load_scan()
        self.ts.OFFLINE = str(self.world)

    def tearDown(self):
        os.environ.pop("DAILY_HOME", None)
        self.tmp.cleanup()

    def scan(self):
        self.ts.START = time.time()
        return self.ts.scan(now=NOW)

    def freeze_clock(self):
        """main() has no clock argument: left alone, a test that calls it ages with the REAL clock against a world built at NOW, and about 23 h later alpha/breaker's freshness score
        (53.4) drops below delta/trendy's (53.5): the suite went red at 17:46 IST on 21 Dec for exactly that reason"""
        real_scan = self.ts.scan
        self.ts.scan = lambda now=None: real_scan(now=NOW)

    def test_real_trending_markup_is_parsed(self):
        rows = self.ts.parse_trending((HERE / "fixtures/trending_real_sample.html").read_text(), "daily")
        self.assertEqual(len(rows), 5)
        first = rows[0]
        self.assertEqual((first["repo"], first["rank"], first["stars"], first["stars_today"], first["lang"]), ("google/GNM", 1, 3605, 1241, "Python"))
        self.assertTrue(all(r["repo"].count("/") == 1 and r["stars"] > 0 and r["stars_today"] > 0 for r in rows))

    def test_hn_keeps_repo_links_and_show_hn_text_only(self):
        rows = self.ts.parse_hn(json.loads((self.world / "hn.json").read_text()), NOW.timestamp())
        self.assertEqual(sorted(r["repo"] for r in rows), ["alpha/breaker", "gamma/showhn"])  # a blog link and a bare profile are not repos
        a = next(r for r in rows if r["repo"] == "alpha/breaker")
        self.assertEqual(a["hn_points"], 722)
        self.assertAlmostEqual(a["hn_age_h"], 55, delta=0.1)

    def test_scan_ranks_breaking_first_and_applies_every_hard_filter(self):
        res = self.scan()
        self.assertTrue(res["ok"])
        repos = [c["repo"] for c in res["candidates"]]
        self.assertEqual(repos[0], "alpha/breaker")  # a breaking candidate outranks the rest
        self.assertEqual(len(res["candidates"][0]["breaking"]), 2)  # HN >= 400 AND >= 5,000 stars within 5 days
        for want in ("delta/trendy", "gamma/showhn", "lambda/fresh", "kappa/plain", "anthropics/zed", "theta/covered"):
            self.assertIn(want, repos)
        why = {e["repo"]: e["why"] for e in res["excluded"]}
        self.assertIn("licence", why["eps/nolicense"])
        self.assertIn("licence none", why["mu/spam"])
        self.assertEqual(why["zeta/archived"], "archived")
        self.assertIn("refuse list: adult content", why["eta/adultthing"])
        self.assertEqual(why["iota/noreadme"], "no README")
        self.assertTrue(all(0 <= c["score"] <= 100 for c in res["candidates"]))
        delta = next(c for c in res["candidates"] if c["repo"] == "delta/trendy")
        self.assertEqual(len(delta["breaking"]), 1)  # trending #2 with +1,800 stars today
        self.assertIn("trending #2", delta["breaking"][0])
        self.assertEqual(self.ts.category_hint({"repo": "x/y", "desc": "LTE on an ESP32 board"}), "hardware-maker")

    def test_breaking_thresholds_are_exact(self):
        b = lambda **kw: self.ts.breaking_reasons(kw, NOW)
        self.assertEqual(b(hn_points=399), [])
        self.assertEqual(len(b(hn_points=400)), 1)
        self.assertEqual(len(b(stars=5000, created="2026-12-15T13:00:00Z")), 1)  # exactly 5 days old
        self.assertEqual(b(stars=4999, created="2026-12-18T13:00:00Z"), [])
        self.assertEqual(b(stars=9000, created="2026-12-14T12:00:00Z"), [])  # older than 5 days
        self.assertEqual(len(b(rank_daily=3, stars_today=1500)), 1)
        self.assertEqual(b(rank_daily=4, stars_today=3000), [])
        self.assertEqual(b(rank_daily=1, stars_today=1499), [])

    def test_radio_projects_are_flagged_in_the_scan_and_in_trends_md_but_still_offered(self):
        hn = json.loads((self.world / "hn.json").read_text())
        hn["hits"][0]["title"] = "Alpha Breaker: LTE on a $5 ESP32-S3, no modem chip, no SIM card"  # alpha/breaker is the breaking top candidate of this world
        (self.world / "hn.json").write_text(json.dumps(hn))
        res = self.scan()
        top = res["candidates"][0]
        self.assertEqual((top["repo"], top.get("radio")), ("alpha/breaker", True))  # flagged, and not refused: still offered, still first
        self.assertTrue(len(res["candidates"]) > 3 and all("radio" not in c for c in res["candidates"][1:]))  # the flag is absent, not False, on the others
        self.assertNotIn("alpha/breaker", [e["repo"] for e in res["excluded"]])
        md = self.ts.render_md(res)
        row = next(l for l in md.splitlines() if "| alpha/breaker |" in l)
        self.assertIn("BREAKING: ", row)
        self.assertIn("RADIO: can transmit, RUNBOOK 3a", row)
        self.assertEqual(sum("RADIO:" in l for l in md.splitlines()), 1)

    def test_the_radio_pattern_catches_what_can_transmit_and_not_radio_buttons_or_cellular_automata(self):
        for text in ("NoModem - LTE on a $5 ESP32-S3: no modem chip, no SIM card", "Meshtastic: a LoRa mesh radio firmware", "SDR++ a cross-platform software-defined radio receiver",
                     "a 5G core in Rust", "ADS-B receiver for a Raspberry Pi", "WiFi deauth attack tool", "GPS spoofing generator", "an antenna pattern plotter", "ham radio logbook",
                     "radio transmitter firmware", "a spectrum analyzer on a Pico"):
            self.assertTrue(self.ts.RADIO.search(text), text)
        for text in ("Beautiful accessible radio buttons for React", "Conway's cellular automata playground", "Run LLMs on 5 GB of RAM", "a terminal UI for git", "pixel art editor",
                     "Rattle: a programming language with proofs", "the 4 GB GPU benchmark", "online radio player"):
            self.assertFalse(self.ts.RADIO.search(text), text)

    def test_score_prefers_fresh_attention_and_visuals_and_stays_in_range(self):
        base = {"hn_points": 500, "hn_age_h": 10, "stars": 2000, "created": "2026-12-19T13:00:00Z", "has_readme": True, "readme_chars": 2000, "media": 4, "demo": True, "desc": "a 3d viewer"}
        fresh = self.ts.score(base, NOW)[0]
        stale = self.ts.score(dict(base, hn_age_h=70), NOW)[0]
        plain = self.ts.score(dict(base, media=0, demo=False, desc="a tool", readme_chars=100), NOW)[0]
        self.assertGreater(fresh, stale)
        self.assertGreater(fresh - plain, 25)  # no visuals + a thin README + no demo lose a lot
        for s in (fresh, stale, plain, self.ts.score({}, NOW)[0]):
            self.assertTrue(0 <= s <= 100)
        self.assertGreater(self.ts.score(dict(base, hn_points=0, stars=100, created="2025-01-01T00:00:00Z"), NOW)[0], -1)

    def test_covered_topics_and_priority_entries_are_never_offered(self):
        (self.root / "daily/topics.jsonl").write_text(json.dumps({"op": "claim", "ts": "2026-12-20T05:00:00+00:00", "run": "r1", "name": "Covered", "names": ["covered"], "repo": "theta/covered",
                                                                    "category": "creative", "ai": False}) + "\n")
        (self.root / "daily/PRIORITY-TOPICS.md").write_text("## P1 | OPEN | Trendy\nrepo: delta/trendy\nlane: breaking      format: other      category: dev-tools      ai: no\n")
        res = self.scan()
        why = {e["repo"]: e["why"] for e in res["excluded"]}
        self.assertIn("already covered", why["theta/covered"])
        self.assertIn("already priority entry P1", why["delta/trendy"])
        self.assertNotIn("theta/covered", [c["repo"] for c in res["candidates"]])

    def test_outputs_are_atomic_and_an_outage_keeps_the_last_good_picture(self):
        self.freeze_clock()
        out = self.root / "out"
        self.ts.START = time.time()
        self.assertEqual(self.ts.main(["--out", str(out)]), 0)
        data = json.loads((out / "trends.json").read_text())
        self.assertTrue(data["ok"] and data["candidates"][0]["repo"] == "alpha/breaker")
        md = (out / "TRENDS.md").read_text()
        self.assertIn("BREAKING", md)
        self.assertIn("Excluded (never offered)", md)
        self.assertEqual([p.name for p in out.iterdir() if ".tmp" in p.name], [])
        self.ts.OFFLINE = str(self.root / "no-such-world")  # every source fails, like a network outage
        self.ts.START = time.time()
        self.assertEqual(self.ts.main(["--out", str(out)]), 0)  # never raises
        data = json.loads((out / "trends.json").read_text())
        self.assertTrue(data["ok"] and data["stale"])  # the last good picture is kept and marked stale
        self.assertTrue(data["errors"])
        fresh = self.root / "out2"
        self.assertEqual(self.ts.main(["--out", str(fresh)]), 0)
        data = json.loads((fresh / "trends.json").read_text())
        self.assertFalse(data["ok"])  # nothing to keep: an honest empty result
        self.assertIn("no data", (fresh / "TRENDS.md").read_text())


if __name__ == "__main__":
    unittest.main()
