"""studio_chores.py: the Studio chores of a finished piece (pinned comment, the Short's Related video) against a fake channel; the browser driver is checked by its --dry-run on the real pages"""
import json, os, sqlite3, subprocess, sys, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
TOOL = Path(os.environ.get("DAILY_TEST_CHORES") or (BIN / "studio_chores.py"))  # DAILY_TEST_CHORES: test a working copy before it replaces the live file
NOW = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)
VIDEO, SHORT = "AAAAAAAAAAA", "CCCCCCCCCCC"
V2, S2, V3, S3 = "BBBBBBBBBBB", "DDDDDDDDDDD", "EEEEEEEEEEE", "FFFFFFFFFFF"
T_VIDEO, T_SHORT = "Gizmo: A Free Tool That Does Things", "Gizmo: One Thing, Fast"
C_VIDEO = "Which part of your own code would you want a compiler to prove first? Tell me below.\n\nFacts as of 20 Dec 2026: Gizmo is a free tool.\n\nRepo: github.com/example/gizmo"
C_SHORT = "Name one thing you would make the tool do in a single second.\n\nFull breakdown on this channel: \"Gizmo: A Free Tool That Does Things\"."


class Loc:
    """just enough of a Playwright locator for the driver's waiting logic"""

    def __init__(self, count, text="", child=None):
        self._count, self.text, self.child = count, text, child

    def count(self):
        return self._count()

    @property
    def first(self):
        return self

    def locator(self, sel):
        return self.child if self.child is not None else Loc(lambda: 1)

    def filter(self, **kw):
        return self

    def get_by_role(self, role, name=None):
        return self

    def get_by_text(self, text, exact=False):
        return self

    def scroll_into_view_if_needed(self, timeout=None):
        pass

    def click(self, timeout=None):
        pass

    def fill(self, text):
        pass

    def wait_for(self, state=None, timeout=None):
        pass

    def inner_text(self, timeout=None):
        return self.text


class Card(Loc):
    """one card of the Related video dialog; clicking it is recorded on the page"""

    def __init__(self, page, title):
        super().__init__(lambda: 1, text=title)
        self.page = page

    def click(self, timeout=None):
        self.page.clicks.append(self.text)


class Cards:
    """the Related video dialog's list: its cards show up once the page clock passes after_s; `late` cards (title, seconds) join the list later, like a list that is still being filled"""

    def __init__(self, page, titles, after_s, late=()):
        self.page, self.titles, self.after_s, self.late = page, titles, after_s, list(late)

    def visible(self):
        shown = list(self.titles) if self.page.t >= self.after_s else []
        return shown + [title for title, at in self.late if self.page.t >= at]

    def count(self):
        return len(self.visible())

    def nth(self, i):
        return Card(self.page, self.visible()[i])


class FakePage:
    """a watch page on a slow machine: the clock only counts (wait_for_timeout never sleeps), the avatar and the comment box render after the given number of seconds"""

    def __init__(self, box_after_s=0, avatar_after_s=0, off=False, who="Tool Man\n@tooladay\nView your channel", cards=(), cards_after_s=0, late_cards=()):
        import types
        self.t, self.box_after_s, self.avatar_after_s, self.off, self.who = 0.0, box_after_s, avatar_after_s, off, who
        self.wheels, self.gotos, self.clicks = 0, [], []
        self.cards = Cards(self, list(cards), cards_after_s, late_cards)
        page = self

        class Dialog(Loc):
            def locator(self, sel):
                return page.cards if sel == "#videos #content" else Loc(lambda: 1)

        self.dialog = Dialog(lambda: 1)
        self.mouse = types.SimpleNamespace(wheel=self.wheel)
        self.keyboard = types.SimpleNamespace(press=lambda key: None)
        self.url = "https://www.youtube.com/watch?v=X"

    def wheel(self, dx, dy):
        self.wheels += 1

    def goto(self, url, wait_until=None):
        self.gotos.append(url)

    def wait_for_timeout(self, ms):
        self.t += ms / 1000

    def screenshot(self, path=None):
        pass

    def get_by_text(self, text, exact=False):
        return Loc(lambda: 1 if (self.off and text == "Comments are turned off") else 0)

    def locator(self, sel):
        if sel == "button#avatar-btn":
            return Loc(lambda: 1 if self.t >= self.avatar_after_s else 0)
        if sel == "ytd-multi-page-menu-renderer":
            return Loc(lambda: 1, text=self.who)
        if sel == "ytd-comment-simplebox-renderer #placeholder-area":
            return Loc(lambda: 1 if (not self.off and self.t >= self.box_after_s) else 0)
        if sel == "tp-yt-paper-dialog":
            return Loc(lambda: 1, child=self.dialog)
        return Loc(lambda: 1)  # the comments section itself and anything else the driver only scrolls to or clicks


class RealDriverWaitingTests(unittest.TestCase):
    """StudioDriver.open_watch against a fake page: YouTube's real pages are only checked by --dry-run, but how long the driver waits for them is logic (the first automatic chore, Magnitude at 20:40 IST,
    found no comment box 2.5 s after the header and failed)"""

    @classmethod
    def setUpClass(cls):
        import importlib.util
        sys.path.insert(0, str(BIN))
        spec = importlib.util.spec_from_file_location("studio_chores_under_test", TOOL)
        cls.M = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.M)

    def driver(self, page):
        import types
        d = self.M.StudioDriver()
        d.page = page
        d.uploader = types.SimpleNamespace(_check_signed_in=lambda p: None, NeedsLogin=type("NeedsLogin", (Exception,), {}))
        return d

    def test_a_comment_box_that_renders_late_is_waited_for_and_the_comments_are_nudged_into_view(self):
        page = FakePage(box_after_s=17)
        self.driver(page).open_watch("X")  # returns: the box was there after 17 s
        self.assertGreaterEqual(page.t, 17)
        self.assertGreaterEqual(page.wheels, 1 + 2)  # the one scroll into the page and a nudge every 6 s while it waited
        self.assertEqual(page.gotos, ["https://www.youtube.com/watch?v=X"])

    def test_the_box_is_not_waited_for_longer_than_it_takes(self):
        page = FakePage(box_after_s=0)
        self.driver(page).open_watch("X")
        self.assertLess(page.t, 12)  # an immediate box costs only the pauses of the page, not the 40 s budget

    def test_a_box_that_never_comes_fails_after_the_whole_wait_budget_and_says_why(self):
        page = FakePage(box_after_s=10_000)
        with self.assertRaises(self.M.ChoreError) as cm:
            self.driver(page).open_watch("X")
        self.assertIn("no comment box on the watch page after 40 s", str(cm.exception))
        self.assertGreaterEqual(page.t, 40)

    def test_comments_that_are_turned_off_end_the_wait_at_once_with_their_own_message(self):
        page = FakePage(off=True)
        with self.assertRaises(self.M.ChoreError) as cm:
            self.driver(page).open_watch("X")
        self.assertIn("comments are turned off for this video", str(cm.exception))
        self.assertLess(page.t, 12)

    def test_an_avatar_that_renders_late_is_waited_for_and_one_that_never_comes_is_a_lost_login(self):
        page = FakePage(avatar_after_s=9)
        self.driver(page).open_watch("X")
        self.assertGreaterEqual(page.t, 9)
        with self.assertRaises(self.M.SignedOut) as cm:
            self.driver(FakePage(avatar_after_s=10_000)).open_watch("X")
        self.assertIn("no signed-in avatar after 40 s", str(cm.exception))

    def test_the_browser_must_be_signed_in_as_the_channel_before_anything_is_looked_at(self):
        page = FakePage(who="Somebody Else\n@someoneelse\nView your channel")
        d = self.driver(page)
        asked = []
        d.uploader._switch_channel = lambda p, handle: asked.append(handle)  # a switch that does not help
        with self.assertRaises(self.M.Busy) as cm:
            d.open_watch("X")
        self.assertIn("is signed in as @someoneelse, not @tooladay, and could not be switched back: nothing was posted", str(cm.exception))
        self.assertEqual((asked, page.wheels), (["@tooladay"], 0))  # it tried to switch, and never got as far as the comments
        page = FakePage(who="Somebody Else\n@someoneelse")
        self.driver(page).open_watch("X", check=False)  # a reload after posting does not ask again
        self.assertGreaterEqual(page.wheels, 1)

    def test_a_watch_page_on_another_channel_is_switched_back_and_reloaded_before_it_is_used(self):
        page = FakePage(who="Legacy Storia\n@legacystoria\nView your channel")
        d = self.driver(page)

        def switch(p, handle):
            page.who = "Tool Man\n" + handle

        d.uploader._switch_channel = switch
        d.open_watch("X")
        self.assertEqual(page.gotos, ["https://www.youtube.com/watch?v=X"] * 2)  # the watch page is loaded again as the channel
        self.assertGreaterEqual(page.wheels, 1)

    # ---- the Related video dialog and the pin read-back: the same lesson (fixed pauses are too short on a busy machine) -------------------------------------------------------------------
    TITLE = "Gizmo: A Free Tool That Does Things"

    def test_a_related_card_that_renders_late_is_waited_for_and_clicked_exactly_once(self):
        page = FakePage(cards=["Another video", self.TITLE, "A third one"], cards_after_s=11)
        self.driver(page).choose_related(self.TITLE)
        self.assertEqual(page.clicks, [self.TITLE])  # the right card, once
        self.assertGreaterEqual(page.t, 11)

    def test_a_related_card_that_never_renders_fails_after_the_wait_budget_with_zero_cards(self):
        page = FakePage(cards=[self.TITLE], cards_after_s=10_000)
        with self.assertRaises(self.M.ChoreError) as cm:
            self.driver(page).choose_related(self.TITLE)
        self.assertIn("shows 0 cards titled", str(cm.exception))
        self.assertGreaterEqual(page.t, 40)
        self.assertEqual(page.clicks, [])

    def test_two_related_cards_with_the_same_title_are_still_refused_after_the_wait(self):
        page = FakePage(cards=[self.TITLE, "Other", self.TITLE], cards_after_s=5)
        with self.assertRaises(self.M.ChoreError) as cm:
            self.driver(page).choose_related(self.TITLE)
        self.assertIn("shows 2 cards titled", str(cm.exception))
        self.assertEqual(page.clicks, [])  # which one? neither

    def test_a_duplicate_that_shows_up_while_the_list_settles_is_still_refused(self):
        page = FakePage(cards=[self.TITLE], cards_after_s=5, late_cards=[(self.TITLE, 6.2)])  # one card at 5 s, its twin a moment after the first look
        with self.assertRaises(self.M.ChoreError) as cm:
            self.driver(page).choose_related(self.TITLE)
        self.assertIn("shows 2 cards titled", str(cm.exception))
        self.assertEqual(page.clicks, [])

    def pin_driver(self, badge_after_s):
        page = FakePage()
        d = self.driver(page)
        d.open_menu = lambda key: Loc(lambda: 1)
        d.shot = lambda *a, **k: None
        d.read_comments = lambda: [{"author": "@tooladay", "text": "Hello world, this is the comment", "pinned": page.t >= badge_after_s}]
        return page, d

    def test_the_pin_waits_for_its_badge_and_stops_as_soon_as_it_shows(self):
        page, d = self.pin_driver(badge_after_s=9)
        d.pin("X", self.M.norm_key("Hello world, this is the comment"))
        self.assertGreaterEqual(page.t, 9)
        self.assertLess(page.t, 16)  # not the whole 20 s budget

    def test_a_badge_that_never_shows_ends_the_pin_after_the_budget_and_leaves_the_verdict_to_the_read_back(self):
        page, d = self.pin_driver(badge_after_s=10_000)
        d.pin("X", self.M.norm_key("Hello world, this is the comment"))  # no exception: comment_chore reads it back and fails with its own message
        self.assertGreaterEqual(page.t, 20)
        self.assertLess(page.t, 30)


VENV_PY = BIN.parent / "Hermes/yt-automation/.venv/bin/python"  # Playwright and Chrome, as the driver uses them
# YouTube's comment box and one posted comment in miniature: ® typed into the box becomes an <img alt="®"> (seen 22 Dec 2026), which inner_text leaves out
COMMENT_PAGE = """<ytd-comment-simplebox-renderer><div id="placeholder-area" onclick="document.querySelector('ytd-commentbox').style.display = 'block'">Add a comment</div></ytd-comment-simplebox-renderer>
<ytd-commentbox style="display:none"><div id="contenteditable-root" contenteditable="true"></div><div id="submit-button"><button>Comment</button></div></ytd-commentbox>
<ytd-comment-thread-renderer><span id="author-text">@tooladay</span><div id="content-text">Gizmo<img alt="®"> is free.<br>Line two</div></ytd-comment-thread-renderer>
<script>
document.querySelector('#contenteditable-root').addEventListener('input', (e) => {
  const walker = document.createTreeWalker(e.target, NodeFilter.SHOW_TEXT), hits = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.includes('®')) hits.push(n);
  for (const t of hits) { const rest = t.splitText(t.nodeValue.indexOf('®')); rest.nodeValue = rest.nodeValue.slice(1); const img = document.createElement('img'); img.alt = '®'; t.parentNode.insertBefore(img, rest); }
  const end = document.createRange(); end.selectNodeContents(e.target); end.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(end);
});
</script>"""


@unittest.skipUnless(VENV_PY.exists(), "needs the yt-automation venv (Playwright)")
class RealDriverTypingTests(unittest.TestCase):
    """StudioDriver's reading of comment text in a real Chrome: the first Meshtastic comment (® in it) was refused because the box's ® is an image"""

    def test_a_character_youtube_shows_as_a_picture_still_reads_back(self):
        script = f"""
import importlib.util, sys
sys.path.insert(0, {str(BIN)!r})
spec = importlib.util.spec_from_file_location("chores_under_test", {str(TOOL)!r})
M = importlib.util.module_from_spec(spec)
spec.loader.exec_module(M)
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.set_content({COMMENT_PAGE!r})
    d = M.StudioDriver()
    d.page = page
    print("typed", d.type_comment("Tell me below.\\n\\nMeshtastic® is a registered trademark."))
    print("read", [c["text"].split()[0] for c in d.read_comments()])
    d.thread_of(M.norm_key("Gizmo® is free. Line two"))
    print("found")
    browser.close()
"""
        r = subprocess.run([str(VENV_PY), "-c", script], capture_output=True, text=True, timeout=180)
        self.assertEqual(r.stdout.splitlines(), ["typed (True, True)", "read ['Gizmo®']", "found"], r.stderr[-1500:])


class ChoresTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.yt, self.daily, self.kit = self.home / "Hermes/yt-automation", self.home / "daily", self.home / "Hermes/Motion_as_kit"
        for d in (self.yt / "work", self.daily / "runs", self.kit / "episodes"):
            d.mkdir(parents=True)
        self.con = sqlite3.connect(self.yt / "state.db")
        self.con.execute("CREATE TABLE jobs (id TEXT PRIMARY KEY, source_name TEXT NOT NULL DEFAULT 'final.mp4', video_path TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, publish_at TEXT, "
                         "hints_json TEXT NOT NULL DEFAULT '{}', approved INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT, last_error TEXT, video_url TEXT, "
                         "created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '')")
        self.fake = self.home / "fake-channel.json"
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "CHORES_FAKE": str(self.fake)}
        for k in ("DAILY_NO_CHORES",):
            self.env.pop(k, None)
        self.env["CHORES_DRIVER_VERSION"] = "t1"  # the tests own the driver version; "t2" is "a fixed driver"
        self.fake.write_text(json.dumps({"channel_titles": [T_VIDEO, T_SHORT, "Something else"], "videos": {}}))
        self.run_world("r1", VIDEO, SHORT, "2026-12-20-gizmo")

    def tearDown(self):
        self.con.close()
        self.tmp.cleanup()

    # ---- the world: a DONE run r1 with a public pair, and helpers ---------------------------------------------------------------------------
    def job(self, jid, vid, hours_ago, title, verified="Public", status="done", short=False):
        at = (NOW - timedelta(hours=hours_ago)).isoformat()
        hints = json.dumps({"_verify": {"ok": True, "state": verified}} if verified else {})
        self.con.execute("INSERT INTO jobs (id, status, publish_at, video_url, hints_json) VALUES (?,?,?,?,?)", (jid, status, at, f"https://{'youtube.com/shorts' if short else 'youtu.be'}/{vid}", hints))
        self.con.commit()
        (self.yt / "work" / jid).mkdir(parents=True, exist_ok=True)
        (self.yt / "work" / jid / "metadata.json").write_text(json.dumps({"title": title}))

    def episode(self, name, comment):
        (self.kit / "episodes" / name / "publish").mkdir(parents=True, exist_ok=True)
        if comment is not None:
            (self.kit / "episodes" / name / "publish/pinned_comment.txt").write_text(comment)

    def run_world(self, run, vid, short, ep, hours=(3, 1), done=True, comments=(C_VIDEO, C_SHORT), titles=(T_VIDEO, T_SHORT), verified=("Public", "Public")):
        self.job(f"j-{run}-v", vid, hours[0], titles[0], verified[0])
        self.job(f"j-{run}-s", short, hours[1], titles[1], verified[1], short=True)
        with open(self.daily / "topics.jsonl", "a") as f:
            f.write(json.dumps({"op": "claim", "run": run, "name": "Gizmo", "lane": "trend"}) + "\n")
            f.write(json.dumps({"op": "publish", "run": run, "video_url": f"https://youtu.be/{vid}", "short_url": f"https://youtube.com/shorts/{short}"}) + "\n")
        (self.daily / "runs" / run).mkdir(exist_ok=True)
        (self.daily / "runs" / run / "STATUS.json").write_text(json.dumps({"stage": "done", "episodes": [ep, ep + "-short"]}))
        if done:
            (self.daily / "runs" / run / "DONE").write_text("")
        self.episode(ep, comments[0])
        self.episode(ep + "-short", comments[1])

    def chores(self, *args, **env):
        r = subprocess.run([sys.executable, str(TOOL), "--now", NOW.isoformat(), *args], capture_output=True, text=True, env={**self.env, **{k: str(v) for k, v in env.items()}}, timeout=120)
        return r.returncode, [json.loads(l) for l in r.stdout.splitlines() if l.startswith("{")], r

    def due(self, **env):
        rc, lines, r = self.chores("--due", **env)
        self.assertEqual(rc, 0, r.stderr)
        return lines[0]

    def channel(self):
        return json.loads(self.fake.read_text())

    def set_channel(self, **kw):
        d = self.channel()
        d.update(kw)
        self.fake.write_text(json.dumps(d))

    def actions(self, prefix=None):
        return [a for a in self.channel().get("log", []) if prefix is None or a.startswith(prefix)]

    def state(self):
        return json.loads((self.daily / "chores.json").read_text())

    def dry(self, vid, **env):
        rc, lines, r = self.chores("--dry-run", vid, **env)
        self.assertEqual(rc, 0, (lines, r.stderr))
        return lines[0]

    def real(self, vid, **env):
        rc, lines, r = self.chores(vid, **env)
        return rc, (lines[0] if lines else None)

    def ready(self):
        """both dry-runs passed, the fake channel's log is empty again"""
        self.dry(VIDEO)
        self.dry(SHORT)
        self.set_channel(log=[])

    def why(self, d):
        return {w["video"]: w["why"] for w in d["waiting"]}

    # ---- --due ----------------------------------------------------------------------------------------------------------------------
    def test_a_public_pair_is_due_and_every_kind_starts_with_a_dry_run(self):
        d = self.due()
        self.assertEqual([(x["video"], x["kind"], x["mode"], x["run"]) for x in d["due"]], [(VIDEO, "video", "dry-run", "r1"), (SHORT, "short", "dry-run", "r1")])
        self.assertEqual((d["switched_off"], d["waiting"], d["done"]), (False, [], 0))
        self.dry(VIDEO)
        self.assertEqual({x["kind"]: x["mode"] for x in self.due()["due"]}, {"video": "real", "short": "dry-run"})  # a dry-run of a video says nothing about the Short's Related video dialog

    def test_a_piece_waits_or_is_skipped_for_the_right_reason(self):
        self.run_world("r2", V2, S2, "2026-12-20-other", hours=(2, 0), verified=("Scheduled", "Public"), titles=("Other: A Tool", "Other: Fast"))
        self.run_world("r3", V3, S3, "2026-12-20-third", done=False, titles=("Third: A Tool", "Third: Fast"))
        self.run_world("r4", "GGGGGGGGGGG", "HHHHHHHHHHH", "2026-12-20-fourth", hours=(200, 199), titles=("Fourth: A Tool", "Fourth: Fast"))
        self.run_world("r5", "IIIIIIIIIII", "JJJJJJJJJJJ", "2026-12-20-fifth", comments=("", None), titles=("Fifth: A Tool", "Fifth: Fast"))
        self.run_world("r6", "KKKKKKKKKKK", "LLLLLLLLLLL", "2026-12-20-sixth", comments=("Thanks to the author (@someone) for this.", C_SHORT), titles=("Sixth: A Tool", "Sixth: Fast"))
        self.job("j-future", "MMMMMMMMMMM", -5, "Scheduled for later")  # not public at all: nobody's business yet
        self.job("j-batch", "NNNNNNNNNNN", 30, "A first batch video")  # no run of the factory: done by hand
        self.job("j-failed", "OOOOOOOOOOO", 30, "Failed upload", status="failed")
        d = self.due()
        self.assertEqual({x["video"] for x in d["due"]}, {VIDEO, SHORT, "JJJJJJJJJJJ", "LLLLLLLLLLL"})  # the Shorts of r5 and r6 do not need their videos' comments
        why = self.why(d)
        self.assertIn("the verifier has not confirmed it Public yet (it saw Scheduled)", why[V2])
        self.assertIn("not public yet", why[S2])  # published 0 minutes ago: inside the 5-minute grace
        self.assertIn("its run r3 is not DONE yet", why[V3])
        self.assertIn("no publish/pinned_comment.txt in 2026-12-20-fifth", why["IIIIIIIIIII"])
        self.assertIn("@mention", why["KKKKKKKKKKK"])
        for silent in ("GGGGGGGGGGG", "MMMMMMMMMMM", "NNNNNNNNNNN", "OOOOOOOOOOO"):  # older than 72 h, scheduled, first batch, failed
            self.assertNotIn(silent, why)
            self.assertNotIn(silent, [x["video"] for x in d["due"]])

    def test_a_short_waits_until_the_video_of_its_pair_is_public(self):
        self.run_world("r2", V2, S2, "2026-12-20-other", hours=(-1, 1), titles=("Other: A Tool", "Other: Fast"))  # the Short is public, its video is not (cannot happen with real slots)
        self.assertIn("the video of this pair is not public yet", self.why(self.due())[S2])

    def test_a_piece_the_supervisor_would_not_touch_can_still_be_named_by_hand(self):
        self.run_world("r4", "GGGGGGGGGGG", "HHHGHHHHHHH", "2026-12-17-old", hours=(200, 199), titles=("Old: A Tool", "Old: Fast"))
        self.assertNotIn("GGGGGGGGGGG", [x["video"] for x in self.due()["due"]])  # older than 72 hours
        res = self.dry("GGGGGGGGGGG")
        self.assertTrue(res["ok"])

    def test_the_kill_switch_stops_everything_by_file_and_by_environment(self):
        for how in ("file", "env"):
            if how == "file":
                (self.daily / "NO-CHORES").write_text("")
                env = {}
            else:
                (self.daily / "NO-CHORES").unlink()
                env = {"DAILY_NO_CHORES": 1}
            d = self.due(**env)
            self.assertEqual((d["switched_off"], d["due"]), (True, []), how)
            rc, lines, r = self.chores("--dry-run", VIDEO, **env)
            self.assertEqual((rc, lines[0]), (3, {"switched_off": True}), how)
            self.assertEqual(self.actions(), [], how)  # no browser, nothing touched
        rc, lines, r = self.chores("--status", DAILY_NO_CHORES=1)
        self.assertIn("chores: SWITCHED OFF", r.stdout)

    def test_a_policy_hold_keeps_every_chore_back_until_it_is_lifted(self):
        self.ready()
        (self.daily / "POLICY-HOLD").write_text("hold")
        d = self.due()
        self.assertEqual(d["due"], [])
        self.assertIn("held (daily/POLICY-HOLD)", self.why(d)[SHORT])
        rc, lines, r = self.chores(SHORT)
        self.assertEqual((rc, lines[0]["why"]), (3, "daily/POLICY-HOLD"))
        self.assertEqual(self.actions(), [])  # no browser: no comment, no Related video
        (self.daily / "POLICY-HOLD").unlink()
        self.assertEqual({x["video"] for x in self.due()["due"]}, {VIDEO, SHORT})  # still due

    # ---- the comment ----------------------------------------------------------------------------------------------------------------
    def test_a_dry_run_types_the_comment_into_the_box_and_submits_nothing(self):
        res = self.dry(VIDEO)
        self.assertTrue(res["ok"] and res["dry_run"])
        self.assertEqual(self.actions("post") + self.actions("pin"), [])
        self.assertEqual(self.actions("dry_fill"), [f"dry_fill {VIDEO}"])
        self.assertIn(f"comment: would post {len(C_VIDEO)} characters", res["steps"][0])
        self.assertEqual(self.channel()["videos"][VIDEO]["comments"], [])
        st = self.state()
        self.assertEqual(st["dry_ok"]["video"]["video"], VIDEO)
        self.assertNotIn("done_utc", st["videos"][VIDEO])  # a dry-run finishes nothing

    def test_a_dry_run_fails_when_the_box_does_not_take_the_text(self):
        self.set_channel(fail={"typed": "x"})
        rc, lines, r = self.chores("--dry-run", VIDEO)
        self.assertEqual(rc, 1)
        self.assertIn("the comment box did not take the text", lines[0]["error"])
        self.assertNotIn("video", self.state()["dry_ok"])
        self.set_channel(fail={"submit": "x"})
        rc, lines, r = self.chores("--dry-run", VIDEO)
        self.assertEqual(rc, 1)
        self.assertIn("Comment button enabled: False", lines[0]["error"])

    def test_a_real_run_needs_a_dry_run_of_that_kind_first(self):
        rc, res = self.real(VIDEO)
        self.assertEqual(rc, 2)
        self.assertIn("run it with --dry-run first", res["refused"])
        self.assertEqual(self.actions(), [])
        self.dry(VIDEO)
        rc, res = self.real(VIDEO)
        self.assertEqual((rc, res["ok"]), (0, True), res)
        self.assertEqual(self.real(SHORT)[0], 2)  # the Short has no dry-run yet
        self.assertEqual(self.real(VIDEO, CHORES_DRIVER_VERSION="t2")[0], 2)  # and a new driver version needs a new dry-run

    def test_a_video_gets_its_comment_posted_pinned_and_read_back_exactly_once(self):
        self.ready()
        rc, res = self.real(VIDEO)
        self.assertEqual((rc, res["ok"], res["error"]), (0, True, None), res)
        self.assertEqual(res["steps"], ["comment: posted and read back", "pin: pinned and read back"])
        self.assertEqual([(c["author"], c["text"], c["pinned"]) for c in self.channel()["videos"][VIDEO]["comments"]], [("@tooladay", C_VIDEO, True)])
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])
        rec = self.state()["videos"][VIDEO]
        self.assertTrue(rec["done_utc"] and rec["comment"]["posted_utc"] and rec["comment"]["pinned_utc"] and "posting" not in rec["comment"])
        self.assertTrue(os.stat(self.daily / "chores.json").st_mode & 0o004)  # the dashboard and the review read it
        rc, res = self.real(VIDEO)  # again: nothing new
        self.assertEqual((rc, res["steps"]), (0, ["comment: already there (not posted again)", "pin: already pinned"]))
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])
        self.assertEqual(self.actions("pin "), [f"pin {VIDEO}"])
        d = self.due()
        self.assertNotIn(VIDEO, [x["video"] for x in d["due"]])
        self.assertEqual(d["done"], 1)

    def test_a_dry_run_only_looks_at_the_pin_menu_of_an_existing_comment_and_never_finishes_a_piece(self):
        self.set_channel(videos={VIDEO: {"related": None, "comments": [{"author": "@tooladay", "text": C_VIDEO, "pinned": False}]}})
        res = self.dry(VIDEO)
        self.assertEqual(res["steps"], ["comment: already there (not posted again)", "pin: the comment's menu offers Pin (not clicked)"])
        self.assertEqual((self.actions("dry_pin"), self.actions("pin ")), ([f"dry_pin {VIDEO}"], []))
        self.assertFalse(self.channel()["videos"][VIDEO]["comments"][0]["pinned"])  # the menu was only looked at
        self.set_channel(fail={"dry_pin": "no Pin item in the menu"})
        rc, lines, r = self.chores("--dry-run", VIDEO)
        self.assertEqual(rc, 1)
        self.assertIn("no Pin item in the menu", lines[0]["error"])
        self.set_channel(fail={}, videos={VIDEO: {"related": None, "comments": [{"author": "@tooladay", "text": C_VIDEO, "pinned": True}]}})
        res = self.dry(VIDEO)  # everything is in place, and still a dry-run finishes nothing
        self.assertEqual(res["steps"], ["comment: already there (not posted again)", "pin: already pinned"])
        self.assertNotIn("done_utc", self.state()["videos"][VIDEO])
        self.assertEqual(self.due()["done"], 0)

    def test_a_comment_of_the_channel_that_differs_within_the_first_60_characters_is_another_comment(self):
        self.ready()
        other = C_VIDEO[:30] + " ... and then something else, written by hand some other day"
        self.set_channel(videos={VIDEO: {"related": None, "comments": [{"author": "@tooladay", "text": other, "pinned": True}]}})
        rc, res = self.real(VIDEO)
        self.assertEqual((rc, res["steps"][0]), (0, "comment: posted and read back"))
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])
        self.assertEqual(res["steps"][1], "pin: another comment is pinned (@tooladay): left alone, never replaced")  # even the channel's own other pinned comment is not replaced

    def test_a_comment_of_the_channel_that_starts_the_same_is_only_pinned(self):
        self.ready()
        mine = C_VIDEO[:70] + " (edited later by hand, so only its start matches)"
        viewer = {"author": "@viewer", "text": C_VIDEO, "pinned": False}
        self.set_channel(videos={VIDEO: {"related": None, "comments": [dict(viewer), {"author": "@tooladay", "text": mine, "pinned": False}]}})
        rc, res = self.real(VIDEO)
        self.assertEqual((rc, res["steps"]), (0, ["comment: already there (not posted again)", "pin: pinned and read back"]), res)
        self.assertEqual(self.actions("post"), [])
        pinned = [c for c in self.channel()["videos"][VIDEO]["comments"] if c["pinned"]]
        self.assertEqual([(c["author"], c["text"]) for c in pinned], [("@tooladay", mine)])  # never the viewer's identical text
        self.assertIn(viewer, self.channel()["videos"][VIDEO]["comments"])  # the viewer's comment is exactly as it was

    def test_the_identical_text_of_somebody_else_is_not_the_channels_comment(self):
        self.ready()
        self.set_channel(videos={VIDEO: {"related": None, "comments": [{"author": "@viewer", "text": C_VIDEO, "pinned": False}]}})
        rc, res = self.real(VIDEO)
        self.assertEqual((rc, res["steps"][0]), (0, "comment: posted and read back"))
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])

    def test_a_comment_that_was_posted_but_cannot_be_seen_is_never_posted_twice(self):
        self.ready()
        self.set_channel(hide_posted=True)
        rc, res = self.real(VIDEO)
        self.assertEqual(rc, 1)
        self.assertIn("is not visible after reloading the page", res["error"])
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])
        rc, res = self.real(VIDEO)  # the next attempt must not post again
        self.assertEqual(rc, 1)
        self.assertIn("a second one is never posted", res["error"])
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])
        self.assertNotIn("done_utc", self.state()["videos"][VIDEO])

    def test_a_crash_after_the_click_never_leads_to_a_second_comment(self):
        self.ready()
        self.set_channel(crash_after_post=True)
        rc, res = self.real(VIDEO)
        self.assertEqual(rc, 1)
        self.assertIn("the browser crashed right after the click", res["error"])
        self.assertIn("posting", self.state()["videos"][VIDEO]["comment"])  # written before the click, kept because nobody knows whether it went through
        self.set_channel(crash_after_post=False)
        rc, res = self.real(VIDEO)  # the comment is there: only the pin is missing
        self.assertEqual((rc, res["steps"]), (0, ["comment: already there (not posted again)", "pin: pinned and read back"]))
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])
        # and when the comment is not visible, the marker keeps a second one from being posted
        self.run_world("r2", V2, S2, "2026-12-20-other", titles=("Other: A Tool", "Other: Fast"))
        self.set_channel(crash_after_post=True, hide_posted=True, log=[])
        self.assertEqual(self.real(V2)[0], 1)
        self.set_channel(crash_after_post=False)
        rc, res = self.real(V2)
        self.assertIn("a second one is never posted", res["error"])
        self.assertEqual(self.actions("post"), [f"post {V2}"])
        self.assertEqual(self.chores("--reset", V2)[0], 0)  # forgetting the failures never forgets that a comment may exist
        rc, res = self.real(V2)
        self.assertIn("a second one is never posted", res["error"])
        self.assertEqual(self.actions("post"), [f"post {V2}"])

    def test_a_comment_that_somebody_else_pinned_is_left_alone_and_never_replaced(self):
        self.ready()
        theirs = {"author": "@viewer", "text": "First!", "pinned": True}
        self.set_channel(videos={VIDEO: {"related": None, "comments": [dict(theirs)]}})
        rc, res = self.real(VIDEO)
        self.assertEqual(rc, 0, res)
        self.assertEqual(res["steps"], ["comment: posted and read back", "pin: another comment is pinned (@viewer): left alone, never replaced"])
        self.assertEqual(self.actions("pin "), [])
        self.assertEqual(self.channel()["videos"][VIDEO]["comments"][-1], theirs)  # still pinned, still theirs
        self.assertTrue(self.state()["videos"][VIDEO]["done_utc"])  # nothing more to do for the factory

    def test_a_pin_that_does_not_stick_fails_and_the_next_try_only_pins(self):
        self.ready()
        self.set_channel(pin_does_not_stick=True)
        rc, res = self.real(VIDEO)
        self.assertEqual(rc, 1)
        self.assertIn("Pin was clicked but the comment is not pinned afterwards", res["error"])
        self.set_channel(pin_does_not_stick=False)
        rc, res = self.real(VIDEO)
        self.assertEqual((rc, res["steps"]), (0, ["comment: already there (not posted again)", "pin: pinned and read back"]))
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"])

    def test_a_browser_signed_in_as_somebody_else_posts_nothing(self):
        self.set_channel(identity="@someoneelse")
        rc, lines, r = self.chores("--dry-run", VIDEO)
        self.assertEqual(rc, 75)  # retried later: a wrong channel is not the piece's fault
        self.assertTrue(lines[0]["busy"])
        self.assertIn("is signed in as @someoneelse, not @tooladay, and could not be switched back: nothing was posted", lines[0]["why"])
        self.assertEqual(self.actions("post") + self.actions("dry_fill"), [])
        state = self.state() if (self.daily / "chores.json").exists() else {"videos": {}}
        self.assertFalse(state["videos"].get(VIDEO, {}).get("attempts"))  # no attempt counted, no give-up

    def test_comments_that_are_off_are_a_failure_not_a_post(self):
        self.set_channel(videos={VIDEO: {"comments": [], "related": None, "comments_off": True}})
        rc, lines, r = self.chores("--dry-run", VIDEO)
        self.assertEqual(rc, 1)
        self.assertIn("no comment box on the watch page", lines[0]["error"])
        self.assertEqual(self.actions("dry_fill"), [])

    # ---- the Short's Related video --------------------------------------------------------------------------------------------------
    def test_a_short_of_its_own_has_a_chore_only_for_a_comment_and_never_a_related_video(self):
        self.ready()
        vid = "SOLOSOLOSOL"
        self.job("j-solo", vid, 2, "Solo: A Short", short=True)
        with open(self.daily / "topics.jsonl", "a") as f:
            f.write(json.dumps({"op": "claim", "run": "rsolo", "name": "Solo", "pieces": "short"}) + "\n")
            f.write(json.dumps({"op": "publish", "run": "rsolo", "short_url": f"https://youtube.com/shorts/{vid}"}) + "\n")
        run = self.daily / "runs/rsolo"
        run.mkdir()
        (run / "meta.json").write_text(json.dumps({"lane": "short"}))
        (run / "STATUS.json").write_text(json.dumps({"stage": "done", "episodes": ["2026-12-20-solo-short"]}))
        (run / "DONE").write_text("")
        d = self.due()
        self.assertNotIn(vid, [x["video"] for x in d["due"]])
        self.assertNotIn(vid, self.why(d))  # not waiting for a video that will never exist
        self.episode("2026-12-20-solo-short", C_SHORT)
        self.assertIn(vid, [x["video"] for x in self.due()["due"]])
        rc, res = self.real(vid)
        self.assertEqual((rc, res["error"]), (0, None), res)
        self.assertEqual(res["steps"], ["comment: posted and read back", "pin: pinned and read back"])

    def test_a_short_gets_its_related_video_set_and_read_back(self):
        self.ready()
        rc, res = self.real(SHORT)
        self.assertEqual((rc, res["error"]), (0, None), res)
        self.assertEqual(res["steps"], ["comment: posted and read back", "pin: pinned and read back", "related: set to the video of the pair and read back"])
        self.assertEqual(self.channel()["videos"][SHORT]["related"], T_VIDEO)  # the video of the SAME run, by its title
        self.assertEqual(self.actions("set_related"), [f"set_related {SHORT}"])
        self.assertTrue(self.state()["videos"][SHORT]["done_utc"])
        rc, res = self.real(SHORT)
        self.assertEqual(res["steps"][-1], "related: already set to the video of the pair")
        self.assertEqual(self.actions("set_related"), [f"set_related {SHORT}"])

    def test_a_related_video_somebody_set_is_left_alone(self):
        self.ready()
        self.set_channel(videos={SHORT: {"comments": [], "related": "Something else"}})
        rc, res = self.real(SHORT)
        self.assertEqual(rc, 0, res)
        self.assertIn("related: another video is set ('Something else'): left alone", res["steps"])
        self.assertEqual(self.actions("set_related"), [])
        self.assertTrue(self.state()["videos"][SHORT]["done_utc"])

    def test_a_short_without_a_comment_file_still_gets_its_related_video(self):
        (self.kit / "episodes/2026-12-20-gizmo-short/publish/pinned_comment.txt").unlink()
        self.ready()
        rc, res = self.real(SHORT)
        self.assertEqual((rc, res["error"]), (0, None), res)
        self.assertEqual(res["steps"], ["comment: none prepared for this Short", "related: set to the video of the pair and read back"])
        self.assertEqual(self.channel()["videos"][SHORT]["related"], T_VIDEO)
        self.assertEqual(self.actions("post"), [])
        self.assertTrue(self.state()["videos"][SHORT]["done_utc"])

    def test_after_a_replaced_upload_the_short_links_the_live_video_not_the_first_one(self):
        # the sound re-mix publishes a run a second time: the first video's job is cancelled, its upload set to Private
        self.job("j-old", "OLDOLDOLD01", 3, T_VIDEO, verified=None, status="cancelled")
        topics = self.daily / "topics.jsonl"
        topics.write_text(json.dumps({"op": "publish", "run": "r1", "video_url": "https://youtu.be/OLDOLDOLD01", "short_url": "https://youtube.com/shorts/OLDOLDOLD02"}) + "\n" + topics.read_text())
        self.ready()
        rc, res = self.real(SHORT)
        self.assertEqual((rc, res["error"]), (0, None), res)
        self.assertEqual(res["steps"][-1], "related: set to the video of the pair and read back")

    def test_the_related_dialog_must_show_exactly_one_card_with_the_title(self):
        self.set_channel(channel_titles=[T_SHORT, "Something else"])  # the video of the pair is not in the list
        rc, lines, r = self.chores("--dry-run", SHORT)
        self.assertEqual(rc, 1)
        self.assertIn("shows 0 cards titled", lines[0]["error"])
        self.set_channel(channel_titles=[T_VIDEO, T_VIDEO, T_SHORT])  # two cards with the same title: which one?
        rc, lines, r = self.chores("--dry-run", SHORT)
        self.assertEqual(rc, 1)
        self.assertIn("shows 2 cards titled", lines[0]["error"])
        self.set_channel(channel_titles=[T_VIDEO, T_SHORT])
        rc, lines, r = self.chores("--dry-run", SHORT)
        self.assertEqual(rc, 0, lines)
        self.assertIn(f"related: would set it to {T_VIDEO!r}", lines[0]["steps"][-1])
        self.assertEqual(self.actions("set_related"), [])
        self.assertEqual(self.channel()["videos"][SHORT]["related"], None)  # a dry-run selects and discards
        self.assertEqual(self.state()["dry_ok"]["short"]["video"], SHORT)

    def test_a_related_video_that_does_not_stick_is_a_failure_and_the_comment_part_stays_done(self):
        self.ready()
        self.set_channel(related_does_not_stick=True)
        rc, res = self.real(SHORT)
        self.assertEqual(rc, 1)
        self.assertIn("Save was clicked but the Short's Related video reads None afterwards", res["error"])
        self.assertTrue(self.channel()["videos"][SHORT]["comments"][0]["pinned"])
        self.set_channel(related_does_not_stick=False)
        rc, res = self.real(SHORT)
        self.assertEqual((rc, res["steps"][0], res["steps"][-1]), (0, "comment: already there (not posted again)", "related: set to the video of the pair and read back"))
        self.assertEqual(self.actions("post"), [f"post {SHORT}"])

    # ---- failures: attempts, give-up, the circuit breaker, a new driver --------------------------------------------------------------------
    def test_a_piece_that_fails_three_times_is_given_up_and_a_mistake_row_is_written(self):
        self.ready()
        self.set_channel(fail={"post": "the box vanished"})
        for n in (1, 2, 3):
            rc, res = self.real(VIDEO)
            self.assertEqual((rc, res["attempts"]), (1, n), res)
        self.assertIn("the box vanished", res["gave_up"])
        rec = self.state()["videos"][VIDEO]
        self.assertTrue(rec["gave_up"] and rec["mistake_logged"] and rec["next_try"])
        mistakes = (self.daily / "MISTAKES.md").read_text()
        self.assertIn(f"chores {VIDEO} (video)", mistakes)
        self.assertIn("test_chores.py::test_a_piece_that_fails_three_times_is_given_up_and_a_mistake_row_is_written", mistakes)
        rc, res = self.real(VIDEO)  # the 4th is refused without touching the page
        self.assertEqual(rc, 1)
        self.assertIn("given up after 3 attempts", res["error"])
        d = self.due()
        self.assertNotIn(VIDEO, [x["video"] for x in d["due"]])
        self.assertEqual(d["gave_up"], [VIDEO])
        self.assertIn("given up after 3 attempts", self.why(d)[VIDEO])
        self.assertEqual(self.actions("post"), [f"post {VIDEO}"] * 3)  # three real tries, and no fourth
        self.set_channel(fail={})
        rc, lines, r = self.chores("--reset", VIDEO)
        self.assertEqual((rc, lines[0]), (0, {"video": VIDEO, "reset": True}))
        rc, res = self.real(VIDEO)
        self.assertEqual((rc, res["ok"]), (0, True))
        self.assertEqual((self.daily / "MISTAKES.md").read_text().count(f"chores {VIDEO}"), 1)  # the row is not written again

    def test_a_piece_that_failed_waits_30_minutes_before_the_supervisor_tries_it_again(self):
        self.ready()
        self.set_channel(fail={"post": "boom"})
        self.real(VIDEO)
        self.assertIn("next attempt after 2026-12-21T12:30:00+00:00", self.why(self.due())[VIDEO])
        rc, lines, r = self.chores("--due", "--now", (NOW + timedelta(minutes=31)).isoformat())
        self.assertIn(VIDEO, [x["video"] for x in lines[0]["due"]])

    def test_three_failures_in_a_row_stop_that_kind_of_piece_until_the_driver_version_changes(self):
        self.run_world("r2", V2, S2, "2026-12-20-gizmo2", titles=("Gizmo2: Tool", "Gizmo2: Fast"))
        self.run_world("r3", V3, S3, "2026-12-20-gizmo3", titles=("Gizmo3: Tool", "Gizmo3: Fast"))
        self.ready()
        self.set_channel(fail={"post": "the page changed"})
        for vid in (VIDEO, V2, V3):
            self.assertEqual(self.real(vid)[0], 1)
        d = self.due()
        self.assertEqual([x for x in d["due"] if x["kind"] == "video"], [])  # the driver for videos is stopped ...
        self.assertIn("the driver for videos failed 3 times in a row", self.why(d)[V2])
        self.assertEqual({x["video"] for x in d["due"]}, {SHORT, S2, S3})  # ... but Shorts are another kind
        mistakes = (self.daily / "MISTAKES.md").read_text()
        self.assertIn("chores driver (video)", mistakes)
        self.assertIn("test_chores.py::test_three_failures_in_a_row_stop_that_kind_of_piece_until_the_driver_version_changes", mistakes)
        self.set_channel(fail={})
        d = self.due(CHORES_DRIVER_VERSION="t2")  # a fixed driver is a new version: every piece gets a fresh chance, starting with a dry-run
        self.assertEqual({(x["video"], x["mode"]) for x in d["due"] if x["kind"] == "video"}, {(VIDEO, "dry-run"), (V2, "dry-run"), (V3, "dry-run")})
        self.assertEqual(self.dry(V2, CHORES_DRIVER_VERSION="t2")["ok"], True)
        self.assertEqual({x["mode"] for x in self.due(CHORES_DRIVER_VERSION="t2")["due"] if x["kind"] == "video"}, {"real"})

    def test_a_new_driver_version_forgets_the_old_failures_but_never_a_comment_that_may_exist(self):
        self.ready()
        self.set_channel(fail={"post": "x"})
        for _ in range(3):
            self.real(VIDEO)
        self.assertTrue(self.state()["videos"][VIDEO]["gave_up"])
        self.set_channel(fail={}, crash_after_post=True, hide_posted=True)
        rc, lines, r = self.chores("--dry-run", VIDEO, CHORES_DRIVER_VERSION="t2")  # the fixed driver is proven first
        self.assertEqual(rc, 0, lines)
        rc, res = self.real(VIDEO, CHORES_DRIVER_VERSION="t2")
        self.assertEqual(rc, 1)
        self.assertIn("the browser crashed", res["error"])
        rec = self.state()["videos"][VIDEO]
        self.assertEqual((rec["driver"], rec["attempts"], "gave_up" in rec, "posting" in rec["comment"]), ("t2", 1, False, True))

    def test_a_success_resets_the_failures_in_a_row(self):
        self.ready()
        self.set_channel(fail={"post": "x"})
        self.real(VIDEO)
        self.real(VIDEO)
        self.assertEqual(self.state()["breaker"]["video"]["count"], 2)
        self.set_channel(fail={})
        self.assertEqual(self.real(VIDEO)[0], 0)
        self.assertEqual(self.state()["breaker"]["video"]["count"], 0)

    def test_a_busy_robot_and_a_signed_out_browser_change_nothing(self):
        self.ready()
        before = self.state()
        self.set_channel(busy=True)
        rc, lines, r = self.chores(VIDEO)
        self.assertEqual((rc, lines[0]["busy"]), (75, True))
        self.set_channel(busy=False, signed_out=True)
        rc, lines, r = self.chores(VIDEO)
        self.assertEqual((rc, lines[0]["signed_out"]), (4, True))
        self.assertEqual(self.state(), before)  # no attempt counted, no failure recorded
        self.assertEqual(self.actions("post"), [])

    def test_the_status_line_says_what_is_done_stopped_and_proven(self):
        rc, lines, r = self.chores("--status")
        self.assertIn("chores: on; 0 piece(s) done, 0 given up (-); dry-run passed: none yet", r.stdout)
        self.ready()
        self.real(VIDEO)
        rc, lines, r = self.chores("--status")
        self.assertIn("1 piece(s) done, 0 given up (-); dry-run passed: video ok, short ok", r.stdout)

    def test_a_piece_of_a_run_that_is_not_done_or_a_first_batch_video_is_refused(self):
        self.run_world("r3", V3, S3, "2026-12-20-third", done=False, titles=("Third: A Tool", "Third: Fast"))
        self.job("j-batch", "NNNNNNNNNNN", 30, "A first batch video")
        self.job("j-failed", "OOOOOOOOOOO", 30, "Failed upload", status="failed")
        for vid, text in ((V3, "its run r3 is not DONE yet"), ("NNNNNNNNNNN", "not a piece of a factory run"), ("ZZZZZZZZZZZ", "not a video of the ytauto DB"), ("OOOOOOOOOOO", "not done: the DB lists it as failed")):
            rc, lines, r = self.chores("--dry-run", vid)
            self.assertEqual(rc, 2, vid)
            self.assertIn(text, lines[0]["refused"])
        self.assertEqual(self.actions(), [])


if __name__ == "__main__":
    unittest.main()
