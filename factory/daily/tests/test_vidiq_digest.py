"""Tests for bin/vidiq_digest.py, the factory's vidIQ spend plan (learning addendum 5b + the owner assistant's plan of Mon 21 Dec 15:50 IST): the parsers on a REAL vidIQ keyword response
(fixtures/vidiq_keyword_research.json), the credit rules (a call needs 5 credits left, the forecast 10; nothing without a key; never a retry), the cache that answers a repeated question for
nothing, the reason of every call written to the run's LOG.md and daily/vidiq/why.log, and the weekly radar. vidIQ itself is never contacted: the client command is a fake (VIDIQ_CMD).
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, stat, subprocess, sys, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
BIN = HERE.parents[1] / "bin"
FX = HERE / "fixtures"
DIGEST = Path(os.environ.get("DAILY_TEST_VIDIQ_DIGEST") or (BIN / "vidiq_digest.py"))  # a working copy (or a deliberately broken one) instead of the live file
MON_52 = datetime(2026, 12, 21, 1, 0, tzinfo=timezone.utc)  # Mon 21 Dec 06:30 IST, ISO week 52 (even)
MON_53 = datetime(2026, 12, 28, 1, 0, tzinfo=timezone.utc)  # Mon 28 Dec 06:30 IST, ISO week 53 (odd)

FAKE = '''
import json, os, sys
from pathlib import Path
fx, log, state = Path(os.environ["FAKE_FX"]), Path(os.environ["FAKE_LOG"]), Path(os.environ["FAKE_STATE"])
def left():
    return json.loads(state.read_text())["left"] if state.exists() else int(os.environ.get("FAKE_LEFT", 25))
cmd = sys.argv[1]
if cmd == "status":
    if os.environ.get("FAKE_STATUS_LOG"):
        with open(os.environ["FAKE_STATUS_LOG"], "a") as f:
            f.write("status\\n")
    if os.environ.get("FAKE_KEY", "accepted") != "accepted":
        print(json.dumps({"ok": False, "key": "missing"})); sys.exit(3)
    print(json.dumps({"ok": True, "key": "accepted", "tools": 112})); sys.exit(0)
if cmd == "budget":
    print(json.dumps({"ok": True, "left": left(), "spent_today": 25 - left(), "budget_today": 25, "balance": {"credits": 200, "reset": "2026-12-27"}})); sys.exit(0)
tool = sys.argv[2]
args = json.loads(sys.argv[sys.argv.index("--args") + 1])
with log.open("a") as f:
    f.write(json.dumps({"tool": tool, "args": args, "max": sys.argv[sys.argv.index("--max-credits") + 1]}) + "\\n")
if os.environ.get("FAKE_RC"):
    print(json.dumps({"ok": False, "error": "refused or broken"})); sys.exit(int(os.environ["FAKE_RC"]))
state.write_text(json.dumps({"left": left() - 5}))
if tool == "vidiq_keyword_research" and args.get("mode") == "rising":
    result = "### risingKeywords (3)\\n| keyword | volume | growthPct |\\n|---|---|---|\\n| open source llm | 70 | 120 |\\n| mcp server | 66 | 95 |\\n| rust tui | 40 | 60 |"
elif tool == "vidiq_keyword_research":
    res = json.loads((fx / "vidiq_keyword_research.json").read_text().strip().splitlines()[-1])
    res["result"] = res["result"].replace("| chonk cpp |", "| " + args["keyword"] + " |")
    print(json.dumps(res)); sys.exit(0)
elif tool == "vidiq_score_title":
    result = {"answer": "Score: 72/100. The title is specific and names the tool first."}
elif tool == "vidiq_view_forecast":
    result = {"answer": "Median views at 7 days: 1,200 (likely range 600 to 2,400). Risk of a weak result: low."}
else:
    result = "1. https://x.com/a/status/1 (120K views): a tool going viral"
print(json.dumps({"ok": True, "tool": tool, "credits_charged": 5, "result": result}))
'''


def load_digest():
    spec = importlib.util.spec_from_file_location("vidiq_digest_under_test", DIGEST)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class ParserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.V = load_digest()

    def test_the_real_keyword_response_gives_the_seed_and_the_related_rows(self):
        res = json.loads((FX / "vidiq_keyword_research.json").read_text().strip().splitlines()[-1])
        p = self.V.parse_keyword_tables(res["result"])
        self.assertEqual(p["seed"], {"keyword": "chonk cpp", "volume": 0, "competition": None, "overall": None, "monthly": None, "monthly_text": "<750", "markets": None})  # null is unknown, never 0
        self.assertEqual(len(p["related"]), 10)
        local = next(r for r in p["related"] if r["keyword"] == "local llm")
        self.assertEqual((local["volume"], local["competition"], local["overall"], local["monthly"], local["markets"]), (88, 52, 72, 780533, "IN 19%, US 13%, BD 6%"))
        self.assertEqual(self.V.parse_keyword_tables(None), {"seed": None, "related": []})
        self.assertIsNone(self.V.parse_keyword_tables("### somethingElse\n| a | b |\n|--|--|\n| 1 | 2 |")["seed"])

    def test_demand_labels_follow_vidiqs_own_numbers(self):
        label = lambda **kw: self.V.demand_label({"volume": None, "monthly": None, "monthly_text": None, **kw})
        self.assertEqual(label(volume=0, monthly_text="<750"), "none")  # chonk cpp
        self.assertEqual(label(volume=88, monthly=780533), "high")
        self.assertEqual(label(volume=65), "high")
        self.assertEqual(label(volume=64, monthly=19999), "medium")  # 64 is not yet 65 and 19,999 is not 20,000 ...
        self.assertEqual(label(monthly=20000), "high")  # ... and the monthly figure alone is enough
        self.assertEqual(label(volume=50), "medium")
        self.assertEqual(label(volume=49, monthly=2999), "low")
        self.assertEqual(label(volume=1), "low")
        self.assertEqual(label(volume=0, monthly=750), "low")
        self.assertEqual(label(), "unknown")
        self.assertEqual(self.V.demand_label(None), "unknown")

    def test_a_title_score_is_found_in_whatever_form_it_comes(self):
        P = self.V.parse_score
        self.assertEqual(P({"score": 72.4}), 72)
        self.assertEqual(P({"answer": "Score: 81/100. Specific."}), 81)
        self.assertEqual(P("this title is a 64/100 for click-through"), 64)
        self.assertEqual(P('{"titleScore": 55}'), 55)
        self.assertIsNone(P({"answer": "no number here"}))
        self.assertIsNone(P({"score": 250}))  # not a 0-100 score

    def test_tables_and_numbers(self):
        T = self.V.markdown_tables("## a\n| x | y |\n|--|--|\n| 1 | 2 |\n\n### b\n| p |\n|--|\n| q |\n| r |")
        self.assertEqual([(t["heading"], t["header"], len(t["rows"])) for t in T], [("a", ["x", "y"], 1), ("b", ["p"], 2)])
        self.assertEqual([self.V.num(x) for x in ("32.7K", "1,234", "<750", "null", "1.2M")], [32700.0, 1234.0, None, None, 1200000.0])
        self.assertEqual([self.V.as_int(x) for x in ("29.9K", "0.7K", "43.3K", "<750")], [29900, 700, 43300, None])  # a float such as 29899.999999 must not lose a unit

    def test_the_helper_never_opens_the_owners_secrets(self):
        source = DIGEST.read_text()
        self.assertNotIn("vidiq.key", source)
        self.assertNotIn("secrets/", source.replace("~/hermes-run/secrets/", ""))  # the docstring may say that it never opens them; the code may not name the folder


class SpendPlanTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.daily = self.home / "daily"
        (self.daily / "runs/r1").mkdir(parents=True)
        (self.daily / "runs/r1/LOG.md").write_text("- 2026-12-21T01:00:00+00:00 (topic) started\n")
        (self.home / "fake_vidiq.py").write_text(FAKE)
        self.log, self.state = self.home / "calls.log", self.home / "state.json"
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "VIDIQ_CMD": f"{sys.executable} {self.home / 'fake_vidiq.py'}", "FAKE_FX": str(FX), "FAKE_LOG": str(self.log),
                    "FAKE_STATE": str(self.state), "FAKE_LEFT": "25", "PAIR_RUNID": "r1"}

    def tearDown(self):
        self.tmp.cleanup()

    def run_it(self, *args, now=MON_52, **env):
        r = subprocess.run([sys.executable, str(DIGEST), "--json", "--now", now.isoformat(), *args], capture_output=True, text=True, env={**self.env, **{k: str(v) for k, v in env.items()}}, timeout=60)
        try:
            summary = json.loads(r.stdout.strip().splitlines()[-1])
        except (ValueError, IndexError):
            summary = None
        return r, summary

    def calls(self):
        return [json.loads(l) for l in self.log.read_text().splitlines()] if self.log.exists() else []

    def cache(self):
        return json.loads((self.daily / "vidiq/keywords.json").read_text())

    def why_lines(self):
        p = self.daily / "vidiq/why.log"
        return [json.loads(l) for l in p.read_text().splitlines()] if p.exists() else []

    def test_a_keyword_lookup_asks_once_caches_labels_logs_the_why_and_writes_latest(self):
        r, s = self.run_it("keyword", "Gizmo Pro", "--why", "P1 before the claim", "--repo", "o/gizmo")
        self.assertEqual((r.returncode, s["status"], s["label"]), (0, "asked", "none"))  # the real fixture's seed row: volume 0, under 750 a month
        (call,) = self.calls()
        self.assertEqual((call["tool"], call["args"], call["max"]), ("vidiq_keyword_research", {"keyword": "Gizmo Pro", "mode": "research", "limit": 10}, "5"))  # a ceiling on every call
        entry = self.cache()["keywords"]["gizmopro"]
        self.assertEqual((entry["name"], entry["repo"], entry["group"], entry["label"], entry["why"]), ("Gizmo Pro", "o/gizmo", "topic", "none", "P1 before the claim"))
        self.assertEqual(entry["related"][0]["keyword"], "local ai")  # the strongest related search first (volume 99), then local llm (88)
        (why,) = self.why_lines()
        self.assertEqual((why["run"], why["tool"], why["ok"], why["credits"], why["why"]), ("r1", "vidiq_keyword_research", True, 5, "P1 before the claim"))
        log = (self.daily / "runs/r1/LOG.md").read_text().splitlines()
        self.assertEqual(len(log), 2)
        self.assertIn("(vidiq) vidiq_keyword_research \"Gizmo Pro\": 5 credits, ok. Why: P1 before the claim", log[1])  # the reason is in the builder's own LOG.md
        text = (self.daily / "vidiq/LATEST.md").read_text()
        self.assertIn("| Gizmo Pro | **none** | 0 | - | - | <750 |", text)
        self.assertIn("people also type, around Gizmo Pro: local ai (99), local llm (88)", text)
        self.assertIn("Credits left today: 20", text)
        for name in ("keywords.json", "LATEST.md", "why.log"):
            self.assertTrue(os.stat(self.daily / "vidiq" / name).st_mode & stat.S_IROTH, name)  # readable by every other reader of the factory's files
        r, s = self.run_it("--json", "keyword", "gizmo pro", "--why", "again, a minute later")  # the same name (any spelling of it): answered from the cache
        self.assertEqual((s["status"], len(self.calls())), ("cached", 1))
        self.assertEqual(json.loads(self.state.read_text())["left"], 20)  # nothing spent
        r, s = self.run_it("keyword", "gizmo pro", "--why", "two days and 23 hours later", now=MON_52 + timedelta(days=2, hours=23))
        self.assertEqual((s["status"], len(self.calls())), ("cached", 1))
        r, s = self.run_it("keyword", "gizmo pro", "--why", "three days later", now=MON_52 + timedelta(days=3))
        self.assertEqual((s["status"], len(self.calls())), ("asked", 2))  # after 3 days it may be asked again
        r, s = self.run_it("keyword", "gizmo pro", "--why", "forced", "--force")
        self.assertEqual(len(self.calls()), 3)

    def test_without_a_key_nothing_is_asked_and_nothing_is_written(self):
        r, s = self.run_it("keyword", "Gizmo", "--why", "x", FAKE_KEY="missing")
        self.assertEqual((r.returncode, s["status"]), (3, "no_key"))
        self.assertEqual(self.calls(), [])
        self.assertFalse((self.daily / "vidiq").exists())
        r, s = self.run_it("title", "Gizmo: A Free Tool", "--why", "x", FAKE_KEY="missing")
        self.assertEqual(r.returncode, 3)
        self.assertIn("carry on without vidIQ", subprocess.run([sys.executable, str(DIGEST), "title", "t", "--why", "x"], capture_output=True, text=True, env={**self.env, "FAKE_KEY": "missing"}).stdout)

    def test_with_too_few_credits_it_says_not_asked_exits_0_and_logs_the_reason(self):
        for left, kind, args, need in ((4, "keyword", ("keyword", "Gizmo"), 5), (4, "title", ("title", "Gizmo: A Free Tool"), 5), (9, "forecast", ("forecast", "dQw4w9WgXcQ"), 10)):
            self.state.write_text(json.dumps({"left": left}))
            r, s = self.run_it(*args, "--why", "needs credits")
            self.assertEqual((r.returncode, s["status"], s["left"], s["needed"]), (0, "no_budget", left, need), kind)
        self.assertEqual(self.calls(), [])
        self.assertIn("not asked: 9 credits left, 10 needed", self.why_lines()[-1]["note"])
        self.assertIn("not asked or failed (not asked: 9 credits left, 10 needed)", (self.daily / "runs/r1/LOG.md").read_text())  # the builder's LOG.md says so too
        self.assertFalse((self.daily / "vidiq/LATEST.md").exists())
        self.state.write_text(json.dumps({"left": 5}))
        self.assertEqual(self.run_it("title", "Gizmo: A Free Tool", "--why", "just enough")[1]["status"], "asked")  # exactly 5 is enough for a keyword or a title
        self.state.write_text(json.dumps({"left": 10}))
        self.assertEqual(self.run_it("forecast", "dQw4w9WgXcQ", "--why", "just enough")[1]["status"], "asked")  # and exactly 10 for the forecast

    def test_a_refused_or_failed_call_is_reported_never_retried_and_caches_nothing(self):
        r, s = self.run_it("keyword", "Gizmo", "--why", "x", FAKE_RC=4)  # the client says the budget is used up
        self.assertEqual((r.returncode, s["status"]), (0, "no_budget"))
        r, s = self.run_it("keyword", "Gizmo", "--why", "x", FAKE_RC=5)
        self.assertEqual((r.returncode, s["status"], s["rc"]), (5, "failed", 5))
        self.assertEqual(len(self.calls()), 2)  # one attempt per command: nothing was retried
        self.assertFalse((self.daily / "vidiq/keywords.json").exists())
        self.assertEqual([w["ok"] for w in self.why_lines()], [False, False])

    def test_a_title_score_is_parsed_cached_and_separate_for_a_short(self):
        r, s = self.run_it("title", "Gizmo: A Free Tool", "--why", "P3: best of two")
        self.assertEqual((s["status"], s["score"]), ("asked", 72))
        (call,) = self.calls()
        self.assertEqual((call["tool"], call["args"]), ("vidiq_score_title", {"title": "Gizmo: A Free Tool", "type": "long"}))
        self.assertIn("- 72/100 (long): \"Gizmo: A Free Tool\"", (self.daily / "vidiq/LATEST.md").read_text())
        r, s = self.run_it("title", "Gizmo: A Free Tool", "--why", "again")
        self.assertEqual((s["status"], s["score"], len(self.calls())), ("cached", 72, 1))  # the same title costs nothing the second time
        r, s = self.run_it("title", "Gizmo: A Free Tool", "--type", "short", "--why", "as a Short")
        self.assertEqual((s["status"], len(self.calls())), ("asked", 2))  # another type is another question
        self.assertEqual(self.calls()[1]["args"]["type"], "short")
        r, s = self.run_it("title", "Gizmo: A Free Tool", "--why", "after the cache expired", now=MON_52 + timedelta(days=14))
        self.assertEqual(s["status"], "asked")

    def test_the_forecast_goes_by_the_post_url_and_lands_in_latest(self):
        r, s = self.run_it("forecast", "https://youtu.be/gtkaSSie46I", "--why", "P4: the Rattle video is scheduled")
        self.assertEqual(s["status"], "asked")
        (call,) = self.calls()
        self.assertEqual((call["tool"], call["args"]), ("vidiq_view_forecast", {"platform": "youtube", "postUrl": "https://youtu.be/gtkaSSie46I"}))
        text = (self.daily / "vidiq/LATEST.md").read_text()
        self.assertIn("## View forecasts (last 14 days)", text)
        self.assertIn("Median views at 7 days: 1,200", text)

    def test_the_weekly_radar_alternates_the_source_by_iso_week_and_is_asked_once_a_week(self):
        r, s = self.run_it("radar", now=MON_52)  # ISO week 52: rising keywords for the niche
        self.assertEqual((s["status"], s["source"], s["rows"]), ("asked", "rising", 3))
        self.assertEqual(self.calls()[0]["args"], {"mode": "rising", "niche": "free open source developer tools", "period": "week", "language": "en", "limit": 25})
        self.assertEqual(self.cache()["radar"]["rows"][0], {"keyword": "open source llm", "volume": "70", "growthpct": "120"})
        self.assertIn("## Trend radar (rising, asked Mon 21 Dec)", (self.daily / "vidiq/LATEST.md").read_text())
        r, s = self.run_it("radar", now=MON_52 + timedelta(days=5, hours=23))
        self.assertEqual((s["status"], len(self.calls())), ("cached", 1))  # once a week is enough
        r, s = self.run_it("radar", now=MON_53)  # ISO week 53: trending posts on X
        self.assertEqual((s["status"], s["source"]), ("asked", "x"))
        self.assertEqual(self.calls()[1]["tool"], "vidiq_x_trending_post_search")
        self.assertEqual(self.calls()[1]["args"]["viewsMin"], 10000)
        r, s = self.run_it("radar", "--force", "--source", "rising", now=MON_53)
        self.assertEqual((s["source"], len(self.calls())), ("rising", 3))
        self.assertEqual(self.why_lines()[0]["why"], "weekly trend radar (supervisor)")

    def test_every_paid_command_needs_a_why_and_plan_and_show_are_free(self):
        r = subprocess.run([sys.executable, str(DIGEST), "keyword", "Gizmo"], capture_output=True, text=True, env=self.env)
        self.assertEqual(r.returncode, 2)
        self.assertIn("--why", r.stderr)
        self.assertEqual(self.calls(), [])
        r = subprocess.run([sys.executable, str(DIGEST), "plan"], capture_output=True, text=True, env=self.env)
        self.assertEqual(r.returncode, 0)
        self.assertIn("P1  keyword NAME", r.stdout)
        self.assertIn("Credits left today: 25.", r.stdout)
        self.assertIn("Lookups on file: 0 keywords", r.stdout)
        r = subprocess.run([sys.executable, str(DIGEST), "show"], capture_output=True, text=True, env=self.env)
        self.assertEqual(r.stdout.strip(), "nothing asked yet")
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()
