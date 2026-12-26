#!/usr/bin/env python3
"""studio_chores.py: the Studio chores of a finished piece of the daily factory (DAILY-ADDENDUM-learning.md section 6a).

  studio_chores.py [--dry-run] [--force] VIDEO_ID [VIDEO_ID ...]   do the chores of these pieces (a browser session: the robot's lock and signed-in profile)
  studio_chores.py --due                                           no browser: which pieces the supervisor should do now, and why the others wait (JSON)
  studio_chores.py --status                                        no browser: one line for the dashboard
  studio_chores.py --reset VIDEO_ID                                forget the failed attempts and the give-up of a piece (after the cause is fixed)

For a PUBLIC piece of a DONE run of the factory, whose ytauto job is `done`:
  1. post the prepared publish/pinned_comment.txt as the channel (@tooladay) on the piece's watch page and PIN it (videos and Shorts; a Short without one only gets step 2);
  2. for a Short: set Studio's "Related video" (Details) to the video of the same run.
Rules (each one is a test): idempotent, because the comments are read first: a comment of the channel that starts with the same 60 characters is only pinned, never posted again; at most ONE comment
per video, ever (a comment that was posted but cannot be seen is never posted a second time: the owner looks); every change is read back (the comment is there, it is pinned, the related video is
set) and a screenshot goes to yt-automation/logs/chores-<video>-<step>.png; a comment of somebody else is never replied to, liked, deleted or replaced: if another comment is already pinned, or
another related video is already set, it stays and the chore says so; text with an @ is refused (YouTube turns it into a mention); the browser must be signed in as @tooladay (it switches back first; if it cannot, the run is retried later and nothing is posted).
--dry-run does everything up to the last click: it types the comment into the box and reads it back, opens the pin menu of an existing comment, and selects the related video in the dialog, then
cancels; nothing is submitted. The FIRST real chore of each kind (video, short) needs a successful dry-run of that kind with the same DRIVER_VERSION (--due says "dry-run" until then).
After 3 failed attempts a piece is given up (a row goes into MISTAKES.md, the chore stays on OWNER-TODO.md); 3 failures in a row for one kind stop that kind (the driver needs a fix: bump
DRIVER_VERSION after fixing it and run --dry-run again). Kill switch: the file daily/NO-CHORES or DAILY_NO_CHORES=1.
State: daily/chores.json.  Run it as:  cd ~/hermes-run/Hermes/yt-automation && xvfb-run -a .venv/bin/python ~/hermes-run/bin/studio_chores.py --dry-run gtkaSSie46I

Exit codes: 0 all done, 1 a chore failed, 2 refused (nothing to do for that id), 3 switched off, 4 YouTube is signed out, 75 the robot is busy (try again).
Environment: DAILY_HOME (default ~/hermes-run); CHORES_FAKE=<json file> uses the fake channel of the tests instead of a browser; CHORES_DRIVER_VERSION overrides DRIVER_VERSION (tests).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
BIN = Path(__file__).resolve().parent
DAILY = HOME / "daily"
KIT = HOME / "Hermes/Motion_as_kit"
YT = HOME / "Hermes/yt-automation"
STATE = DAILY / "chores.json"
UTC = timezone.utc

DRIVER_VERSION = os.environ.get("CHORES_DRIVER_VERSION") or "5"  # bump when StudioDriver changes: a new successful --dry-run per kind is needed before real chores (5: comment text is read with the alt text of the images YouTube puts in for ® or emoji; 2: the pinned badge is a ytw- element; 3: the comment box and the avatar are polled for, not looked at once; 4: the pin badge and the Related video cards are polled for too)
HANDLE = "@tooladay"  # the channel that posts; the avatar menu of the watch page is checked against it
KEY_LEN = 60  # a comment of the channel with the same first 60 characters is "the same comment"
MAX_COMMENT = 9500  # YouTube allows 10,000 characters
MIN_PUBLIC_MIN = 5  # minutes after the slot before the watch page is touched
LOOKBACK_H = 72  # --due only looks at pieces that went public in the last 72 hours; older ones are done by hand (or by naming them)
RETRY_MIN = 30  # minutes between two real attempts of one piece
MAX_ATTEMPTS = 3
KIND_BREAKER = 3  # failures in a row for one kind of piece stop that kind


class ChoreError(RuntimeError):
    """a chore failed in a way that is worth a record (the text is shown to the owner)"""


class Busy(RuntimeError):
    """the robot lock is held"""


class SignedOut(RuntimeError):
    """YouTube asks for a login"""


# ---- small helpers -------------------------------------------------------------------------------------------------------------------
def now_utc():
    return datetime.now(UTC)


def iso(dt):
    return dt.astimezone(UTC).isoformat(timespec="seconds")


def parse_iso(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).astimezone(UTC)
    except (TypeError, ValueError):
        return None


def read_json(path, default=None):
    try:
        return json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return default


def write_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(data, ensure_ascii=False, indent=1))
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def norm_ws(s):
    return re.sub(r"\s+", " ", re.sub("[\u200b-\u200d\u2060\ufeff\ufe0f]", "", s or "")).strip()  # an editor may add invisible characters


# The text of an element as a reader sees it: YouTube renders some characters (®, ©, emoji) as <img alt="®">, which inner_text leaves out.
PLAIN_TEXT_JS = """el => { let out = ''; const walk = n => { if (n.nodeType === 3) out += n.nodeValue; else if (n.nodeName === 'IMG') out += n.getAttribute('alt') || '';
  else if (n.nodeName === 'BR') out += '\\n'; else { n.childNodes.forEach(walk); if (/^(DIV|P)$/.test(n.nodeName)) out += '\\n'; } }; walk(el); return out; }"""


def seen_text(loc, timeout=5000):
    return loc.evaluate(PLAIN_TEXT_JS, timeout=timeout)


def norm_key(s):
    return norm_ws(s).lower()[:KEY_LEN]


def norm_title(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def is_mine(c):
    return (c.get("author") or "").strip().lower() == HANDLE.lower()


def switched_off():
    return os.environ.get("DAILY_NO_CHORES") == "1" or (DAILY / "NO-CHORES").exists()


def comments_held():
    """daily/POLICY-HOLD (YouTube warned the owner's sign-in, 26 Dec): no comment is posted or pinned until the owner lifts it; a Short still gets its Related video, and the piece stays
    open for its comment"""
    return (DAILY / "POLICY-HOLD").exists()


# ---- what the factory knows about a piece --------------------------------------------------------------------------------------------
def digest_module():
    sys.path.insert(0, str(BIN))
    import stats_digest  # noqa: PLC0415 - reads DAILY_HOME at import, like this file

    return stats_digest


def load_jobs(SD):
    """{video id: job} of the ytauto jobs that have a video url: status, publish time (UTC), what the verifier saw, the title of the work copy"""
    db = YT / "state.db"
    if not db.exists():
        return {}
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
    try:
        rows = con.execute("SELECT id, status, publish_at, video_url, hints_json FROM jobs").fetchall()
    finally:
        con.close()
    jobs = {}
    for jid, status, pa, url, hints in rows:
        vid = SD.video_id(url)
        if not vid:
            continue
        try:
            verify = (json.loads(hints or "{}").get("_verify") or {})
        except ValueError:
            verify = {}
        jobs[vid] = {"job": jid, "vid": vid, "url": url, "status": status, "pub": parse_iso(pa), "verified": verify.get("state"),
                     "title": (read_json(YT / "work" / jid / "metadata.json") or {}).get("title", "")}
    return jobs


def spec_for(vid, jobs, ctx, SD, now):
    """(spec, reason): what a chore needs to know about one piece, or why the piece is not eligible. A reason that starts with 'not a ' is nobody's business (--due stays silent about it)"""
    job = jobs.get(vid)
    if not job:
        return None, "not a video of the ytauto DB"
    if job["status"] != "done":
        return None, f"not done: the DB lists it as {job['status']}"
    info = SD.describe(job, ctx)
    run, kind, ep = info.get("run"), info.get("kind"), info.get("episode")
    if not run:
        return None, "not a piece of a factory run (the first batch is done by hand)"
    if not (DAILY / "runs" / run / "DONE").exists():
        return None, f"its run {run} is not DONE yet"
    if not job["pub"] or now < job["pub"] + timedelta(minutes=MIN_PUBLIC_MIN):
        return None, f"not public yet (its slot is {iso(job['pub']) if job['pub'] else 'unknown'})"
    if not ep:
        return None, "no episode is known for the piece"
    try:
        text = (KIT / "episodes" / ep / "publish/pinned_comment.txt").read_text().strip()
    except OSError:
        text = ""
    if not text and kind != "short":  # a Short needs none: its chore is then only the Related video
        return None, f"no publish/pinned_comment.txt in {ep}"
    if re.search(r"@\w", text):
        return None, "the prepared comment contains an @mention: YouTube may turn it into one, so it is posted by hand"
    if len(text) > MAX_COMMENT:
        return None, f"the prepared comment is {len(text)} characters (the limit is about {MAX_COMMENT})"
    spec = {"video": vid, "kind": kind, "run": run, "episode": ep, "job": job["job"], "pub": job["pub"], "title": job["title"], "comment": text, "verified": job["verified"],
            "related_vid": None, "related_title": None}
    if kind == "short":
        videos = [v for v, (r, k) in ctx["by_vid"].items() if r == run and k == "video"]  # two after a replaced upload, the old one's job cancelled
        partner = next((v for v in reversed(videos) if (jobs.get(v) or {}).get("status") == "done"), videos[-1] if videos else None)
        pj = jobs.get(partner) if partner else None
        if not pj or pj["status"] != "done" or not pj["pub"] or now < pj["pub"] + timedelta(minutes=MIN_PUBLIC_MIN):
            return None, "the video of this pair is not public yet (the Short's Related video needs it)"
        if not pj["title"]:
            return None, "the title of the video of this pair is unknown"
        spec.update(related_vid=partner, related_title=pj["title"])
    return spec, None


# ---- state ---------------------------------------------------------------------------------------------------------------------------
def load_state():
    st = read_json(STATE, {}) or {}
    for key in ("videos", "dry_ok", "breaker"):
        if not isinstance(st.get(key), dict):
            st[key] = {}
    return st


def add_mistake(area, what, cause, fix, guard):
    """one MISTAKES.md row through the register tool (best effort: a missing register never fails a chore)"""
    try:
        subprocess.run([sys.executable, str(BIN / "mistakes.py"), "add", "--area", area, "--what", what, "--cause", cause, "--fix", fix, "--guard", guard],
                       capture_output=True, text=True, timeout=60, env={**os.environ, "DAILY_HOME": str(HOME)})
    except (OSError, subprocess.SubprocessError):
        pass


def dry_gate_open(st, kind):
    ok = st["dry_ok"].get(kind) or {}
    return ok.get("driver") == DRIVER_VERSION


def breaker_open(st, kind):
    b = st["breaker"].get(kind) or {}
    return b.get("driver") == DRIVER_VERSION and b.get("count", 0) >= KIND_BREAKER


def sync_driver(rec):
    """a new DRIVER_VERSION is a new chance: the failures of the old driver are forgotten (what was done stays done, and a comment that may have been posted is still never posted again)"""
    if rec.get("driver") != DRIVER_VERSION:
        for key in ("attempts", "gave_up", "next_try", "failures", "mistake_logged"):
            rec.pop(key, None)
        rec["attempts"] = 0
        rec["driver"] = DRIVER_VERSION


def classify(vid, jobs, ctx, SD, st, now):
    """('due', mode, spec) | ('wait', reason) | ('skip',): where one piece stands for the supervisor"""
    job = jobs.get(vid)
    if not job or job["status"] != "done" or not job["pub"]:
        return ("skip",)
    age_h = (now - job["pub"]).total_seconds() / 3600
    if age_h > LOOKBACK_H or age_h < 0:
        return ("skip",)
    spec, why = spec_for(vid, jobs, ctx, SD, now)
    if not spec:
        return ("skip",) if why.startswith("not a ") else ("wait", why)
    rec = json.loads(json.dumps(st["videos"].get(vid) or {}))
    sync_driver(rec)
    if rec.get("done_utc"):
        return ("skip",)
    if rec.get("gave_up"):
        return ("wait", f"given up after {rec.get('attempts', 0)} attempts: {(rec['gave_up'] or {}).get('reason', '')[:120]}")
    if breaker_open(st, spec["kind"]):
        return ("wait", f"the driver for {spec['kind']}s failed {KIND_BREAKER} times in a row: fix it, bump DRIVER_VERSION, run --dry-run")
    if spec["verified"] != "Public":
        return ("wait", f"the verifier has not confirmed it Public yet (it saw {spec['verified'] or 'nothing'})")
    nxt = parse_iso(rec.get("next_try"))
    if nxt and now < nxt:
        return ("wait", f"next attempt after {iso(nxt)}")
    if comments_held() and spec["comment"] and (spec["kind"] == "video" or {"set_utc", "skipped"} & set(rec.get("related") or {})):
        return ("wait", "comments are held (daily/POLICY-HOLD)")
    mode = "real" if dry_gate_open(st, spec["kind"]) else "dry-run"
    return ("due", mode, spec)


def cmd_due(args, now):
    out = {"switched_off": switched_off(), "driver": DRIVER_VERSION, "due": [], "waiting": [], "gave_up": [], "done": 0}
    st = load_state()
    out["done"] = sum(1 for r in st["videos"].values() if r.get("done_utc"))
    out["gave_up"] = sorted(v for v, r in st["videos"].items() if r.get("gave_up") and not r.get("done_utc"))
    if not out["switched_off"]:
        SD = digest_module()
        jobs, ctx = load_jobs(SD), SD.load_context()
        for vid, job in sorted(jobs.items(), key=lambda kv: (kv[1]["pub"] or now, kv[1]["url"] or "")):
            c = classify(vid, jobs, ctx, SD, st, now)
            if c[0] == "due":
                spec = c[2]
                out["due"].append({"video": vid, "kind": spec["kind"], "run": spec["run"], "mode": c[1], "title": spec["title"]})
            elif c[0] == "wait":
                out["waiting"].append({"video": vid, "why": c[1]})
    print(json.dumps(out, ensure_ascii=False))
    return 0


def cmd_status(args, now):
    st = load_state()
    vids = st["videos"]
    done = sum(1 for r in vids.values() if r.get("done_utc"))
    gave = [v for v, r in vids.items() if r.get("gave_up") and not r.get("done_utc")]
    dry = ", ".join(f"{k} ok" for k in ("video", "short") if dry_gate_open(st, k)) or "none yet"
    broken = [k for k in ("video", "short") if breaker_open(st, k)]
    print(f"chores: {'SWITCHED OFF' if switched_off() else 'on'}; {'comments HELD (daily/POLICY-HOLD), Related video only; ' if comments_held() else ''}{done} piece(s) done, {len(gave)} given up ({', '.join(gave) or '-'}); dry-run passed: {dry}"
          + (f"; STOPPED for {', '.join(broken)} (the driver needs a fix)" if broken else ""))
    return 0


def cmd_reset(args, now):
    st = load_state()
    rec = st["videos"].get(args.reset)
    if not rec:
        print(json.dumps({"video": args.reset, "reset": False, "why": "no record"}))
        return 2
    for key in ("attempts", "gave_up", "next_try", "failures", "mistake_logged"):
        rec.pop(key, None)
    write_json(STATE, st)
    print(json.dumps({"video": args.reset, "reset": True}))
    return 0


# ---- the chores ----------------------------------------------------------------------------------------------------------------------
def comment_chore(drv, spec, st, rec, res, dry, now):
    vid, text = spec["video"], spec["comment"]
    if not text:
        res["steps"].append("comment: none prepared for this Short")
        return
    key = norm_key(text)
    c = rec.setdefault("comment", {})
    drv.open_watch(vid)
    same = [x for x in drv.read_comments() if is_mine(x) and norm_key(x["text"]) == key]
    if not same:
        if c.get("posting") or c.get("posted_utc"):
            raise ChoreError(f"the comment was posted (or was being posted) at {c.get('posted_utc') or c.get('posting')} but cannot be seen now: a second one is never posted; "
                             "look at the video by hand (it may be held for review)")
        if dry:
            info = drv.dry_fill(vid, text)
            if not (info.get("typed") and info.get("submit_enabled")):
                raise ChoreError(f"dry-run: the comment box did not take the text (read back equal: {info.get('typed')}, Comment button enabled: {info.get('submit_enabled')})")
            res["steps"].append(f"comment: would post {len(text)} characters (typed, read back equal, Comment button enabled, then cancelled)")
            res["steps"].append("pin: would pin it once it is posted (the menu can only be tried on an existing comment)")
            return
        c.update(posting=iso(now), key=key)  # written BEFORE the click: whatever happens next, a second comment is never posted
        write_json(STATE, st)
        try:
            drv.post_comment(vid, text)
        except ChoreError:
            c.pop("posting", None)  # a ChoreError from the driver means the Comment button was never pressed: this failure is safe to retry
            raise
        c.pop("posting", None)
        c["posted_utc"] = iso(now)
        write_json(STATE, st)
        drv.shot(vid, "posted")
        drv.open_watch(vid, check=False)
        same = [x for x in drv.read_comments() if is_mine(x) and norm_key(x["text"]) == key]
        if not same:
            raise ChoreError("the comment was posted but is not visible after reloading the page (held for review?): a second one is never posted")
        res["steps"].append("comment: posted and read back")
    else:
        c.setdefault("key", key)
        res["steps"].append("comment: already there (not posted again)")
    if same[0]["pinned"]:
        c.setdefault("pinned_utc", iso(now))
        res["steps"].append("pin: already pinned")
        return
    others = [x for x in drv.read_comments() if x["pinned"] and not (is_mine(x) and norm_key(x["text"]) == key)]
    if others:
        c["pin_skipped"] = f"another comment is pinned ({others[0].get('author')})"
        res["steps"].append(f"pin: another comment is pinned ({others[0].get('author')}): left alone, never replaced")
        return
    if dry:
        drv.dry_pin(vid, key)
        res["steps"].append("pin: the comment's menu offers Pin (not clicked)")
        return
    drv.pin(vid, key)
    drv.shot(vid, "pinned")
    after = [x for x in drv.read_comments() if is_mine(x) and norm_key(x["text"]) == key]
    if not (after and after[0]["pinned"]):
        raise ChoreError("Pin was clicked but the comment is not pinned afterwards")
    c["pinned_utc"] = iso(now)
    res["steps"].append("pin: pinned and read back")


def related_chore(drv, spec, rec, res, dry, now):
    vid, target = spec["video"], spec["related_title"]
    r = rec.setdefault("related", {})
    cur = drv.related(vid)
    if cur and norm_title(cur) == norm_title(target):
        r.setdefault("set_utc", iso(now))
        res["steps"].append("related: already set to the video of the pair")
        return
    if cur:
        r["skipped"] = f"another related video is set: {cur[:80]}"
        res["steps"].append(f"related: another video is set ({cur[:60]!r}): left alone")
        return
    if dry:
        drv.dry_related(vid, target)
        res["steps"].append(f"related: would set it to {target[:60]!r} (found exactly one card, selected it, then discarded the change)")
        return
    drv.set_related(vid, target)
    drv.shot(vid, "related")
    after = drv.related(vid)
    if not after or norm_title(after) != norm_title(target):
        raise ChoreError(f"Save was clicked but the Short's Related video reads {after!r} afterwards")
    r["set_utc"] = iso(now)
    res["steps"].append("related: set to the video of the pair and read back")


def run_piece(drv, spec, st, dry, now, force=False):
    vid, kind = spec["video"], spec["kind"]
    rec = st["videos"].setdefault(vid, {"kind": kind, "run": spec["run"], "episode": spec["episode"], "attempts": 0})
    sync_driver(rec)
    res = {"video": vid, "kind": kind, "run": spec["run"], "episode": spec["episode"], "dry_run": dry, "steps": [], "ok": False, "error": None}
    if rec.get("gave_up") and not force:
        res["error"] = f"given up after {rec.get('attempts')} attempts ({rec['gave_up'].get('reason', '')[:100]}); --force or --reset to try again"
        return res
    try:
        if comments_held() and spec["comment"]:
            res["steps"].append("comment: held (daily/POLICY-HOLD), not posted or pinned")
        else:
            comment_chore(drv, spec, st, rec, res, dry, now)
        if kind == "short":
            related_chore(drv, spec, rec, res, dry, now)
        res["ok"] = True
    except (Busy, SignedOut):
        raise
    except ChoreError as exc:
        res["error"] = str(exc)
    except Exception as exc:  # noqa: BLE001 - YouTube's pages change: any failure is a record, not a traceback
        res["error"] = f"{type(exc).__name__}: {str(exc).splitlines()[0][:200] if str(exc) else ''}"
    try:
        drv.shot(vid, "dry" if dry else ("done" if res["ok"] else "failed"))
    except Exception:  # noqa: BLE001
        pass
    finish(st, rec, spec, res, dry, now)
    res["attempts"] = rec.get("attempts", 0)
    if rec.get("gave_up"):
        res["gave_up"] = rec["gave_up"]["reason"]
    return res


def finish(st, rec, spec, res, dry, now):
    kind = spec["kind"]
    b = st["breaker"].setdefault(kind, {"driver": DRIVER_VERSION, "count": 0})
    if b.get("driver") != DRIVER_VERSION:
        b.update(driver=DRIVER_VERSION, count=0)
        b.pop("mistake_logged", None)
    if res["ok"]:
        b["count"] = 0
        if dry:
            st["dry_ok"][kind] = {"driver": DRIVER_VERSION, "video": spec["video"], "at": iso(now)}
        elif not (comments_held() and spec["comment"]):  # a held comment stays due for when the owner lifts the hold
            rec["done_utc"] = iso(now)  # a real run only succeeds when the comment is pinned (or someone else's pin was respected) and, for a Short, the related video is set (or another was respected)
        return
    rec["attempts"] = rec.get("attempts", 0) + 1
    rec.setdefault("failures", []).append({"at": iso(now), "dry_run": dry, "error": res["error"]})
    rec["failures"] = rec["failures"][-5:]
    rec["next_try"] = iso(now + timedelta(minutes=RETRY_MIN))
    b["count"] += 1
    b["last_error"] = res["error"]
    if rec["attempts"] >= MAX_ATTEMPTS and not rec.get("gave_up"):
        rec["gave_up"] = {"at": iso(now), "reason": res["error"]}
        if not rec.get("mistake_logged"):
            rec["mistake_logged"] = True
            add_mistake(f"chores {spec['video']} ({spec['kind']})", f"the Studio chores of {spec['video']} failed {rec['attempts']} times: {res['error']}"[:400],
                        "YouTube's own pages (watch page comments, Studio Details) change without notice, and the chore drives them like a person would",
                        "the chore stays on OWNER-TODO.md for the owner; the driver is fixed against the page and DRIVER_VERSION is bumped",
                        "test_chores.py::test_a_piece_that_fails_three_times_is_given_up_and_a_mistake_row_is_written")
    if b["count"] >= KIND_BREAKER and not b.get("mistake_logged"):
        b["mistake_logged"] = True
        add_mistake(f"chores driver ({kind})", f"{KIND_BREAKER} {kind} chores in a row failed with driver {DRIVER_VERSION}; the last error: {res['error']}"[:400],
                    "the driver's selectors no longer match YouTube's page", "the {kind} chores are stopped; the driver is fixed against the page, DRIVER_VERSION bumped, --dry-run run again".format(kind=kind),
                    "test_chores.py::test_three_failures_in_a_row_stop_that_kind_of_piece_until_the_driver_version_changes")


# ---- drivers -------------------------------------------------------------------------------------------------------------------------
class FakeDriver:
    """the channel of the tests (CHORES_FAKE=<json file>): comments and related videos kept in a file, every action written to its log"""

    def __init__(self, path):
        self.path = Path(path)
        self.s = json.loads(self.path.read_text())
        self.cur = None

    def __enter__(self):
        if self.s.get("busy"):
            raise Busy("the robot (tick, verifier or another tool) is running")
        return self

    def __exit__(self, *exc):
        self.flush()
        return False

    def flush(self):
        self.path.write_text(json.dumps(self.s))

    def act(self, what, fail=None):
        self.s.setdefault("log", []).append(what)
        self.flush()
        if fail and (self.s.get("fail") or {}).get(fail):
            raise ChoreError(f"fake {fail} failure: {self.s['fail'][fail]}")

    def video(self, vid):
        return self.s.setdefault("videos", {}).setdefault(vid, {"comments": [], "related": None})

    def shot(self, vid, name):
        pass

    def open_watch(self, vid, check=True):
        self.act(f"open_watch {vid}")
        self.cur = vid
        if self.s.get("signed_out"):
            raise SignedOut("YouTube is signed out in the automation profile")
        who = self.s.get("identity", HANDLE)
        if check and who.lower() != HANDLE.lower():  # like the real driver: after a switch that does not help, it is retried later and no attempt is counted
            raise Busy(f"the browser is signed in as {who}, not {HANDLE}, and could not be switched back: nothing was posted; try again in a minute")
        if self.video(vid).get("comments_off"):
            raise ChoreError("no comment box on the watch page (comments are off, or the video is not public)")

    def read_comments(self):
        return [{"author": c["author"], "text": c["text"], "pinned": bool(c.get("pinned"))} for c in self.video(self.cur)["comments"] if not c.get("hidden")]

    def dry_fill(self, vid, text):
        self.act(f"dry_fill {vid}")
        f = self.s.get("fail") or {}
        return {"typed": not f.get("typed"), "submit_enabled": not f.get("submit"), "chars": len(text)}

    def post_comment(self, vid, text):
        self.act(f"post {vid}", "post")
        self.video(vid)["comments"].insert(0, {"author": self.s.get("identity", HANDLE), "text": text, "pinned": False, "hidden": bool(self.s.get("hide_posted"))})
        self.flush()
        if self.s.get("crash_after_post"):
            raise RuntimeError("the browser crashed right after the click")

    def pin(self, vid, key):
        self.act(f"pin {vid}", "pin")
        mine = [c for c in self.video(vid)["comments"] if c["author"].lower() == HANDLE.lower() and norm_key(c["text"]) == key]
        if not mine:
            raise ChoreError("fake: no comment of the channel to pin")
        mine[0]["pinned"] = not self.s.get("pin_does_not_stick")
        self.flush()

    def dry_pin(self, vid, key):
        self.act(f"dry_pin {vid}", "dry_pin")

    def related(self, vid):
        self.act(f"related {vid}")
        return self.video(vid).get("related")

    def matches(self, title):
        return [t for t in self.s.get("channel_titles", []) if norm_title(t) == norm_title(title)]

    def dry_related(self, vid, title):
        self.act(f"dry_related {vid}", "dry_related")
        if len(self.matches(title)) != 1:
            raise ChoreError(f"the Related video dialog shows {len(self.matches(title))} cards titled {title!r}, not exactly one")

    def set_related(self, vid, title):
        self.act(f"set_related {vid}", "related")
        if len(self.matches(title)) != 1:
            raise ChoreError(f"the Related video dialog shows {len(self.matches(title))} cards titled {title!r}, not exactly one")
        self.video(vid)["related"] = None if self.s.get("related_does_not_stick") else self.matches(title)[0]
        self.flush()


class StudioDriver:
    """Playwright through the robot's signed-in profile. YouTube's pages are not unit-testable: the --dry-run on a real piece is the test of this class, and DRIVER_VERSION changes with it"""

    def __init__(self):
        self.page = None
        self.cur = None
        self.shots = YT / "logs"

    def __enter__(self):
        sys.path.insert(0, str(YT))
        from ytauto import uploader  # noqa: PLC0415
        from ytauto.config import load_config  # noqa: PLC0415
        from ytauto.pipeline import AlreadyRunning, lock_path, single_instance  # noqa: PLC0415

        self.uploader = uploader
        cfg = load_config(YT / "config.yaml")
        try:
            self.lock = single_instance(lock_path(cfg))
            self.lock.__enter__()
        except AlreadyRunning:
            raise Busy("the robot (tick, verifier or another tool) is running") from None
        try:
            from playwright.sync_api import sync_playwright  # noqa: PLC0415

            self.pw = sync_playwright().start()
            self.ctx = uploader._launch(self.pw, cfg.uploader, cfg.path("browser_profile"), cfg.tz)
            self.ctx.set_default_timeout(45_000)
            self.page = self.ctx.pages[0] if self.ctx.pages else self.ctx.new_page()
            uploader.ensure_channel(self.page, cfg.uploader)  # the comment is posted by, and the related video set on, our channel only
        except uploader.WrongChannel as exc:
            self.__exit__(None, None, None)
            raise Busy(str(exc)) from None  # exit 75, retryable: nothing was written, no attempt is counted
        except uploader.NeedsLogin as exc:
            self.__exit__(None, None, None)
            raise SignedOut(str(exc)) from None
        except BaseException:
            self.lock.__exit__(None, None, None)
            raise
        return self

    def __exit__(self, *exc):
        try:
            self.ctx.close()  # anything not saved or submitted is gone
        except Exception:  # noqa: BLE001
            pass
        try:
            self.pw.stop()
        except Exception:  # noqa: BLE001
            pass
        self.lock.__exit__(None, None, None)
        return False

    def shot(self, vid, name):
        try:
            self.shots.mkdir(parents=True, exist_ok=True)
            self.page.screenshot(path=str(self.shots / f"chores-{vid}-{name}.png"))
        except Exception:  # noqa: BLE001
            pass

    def check_signed_in(self):
        try:
            self.uploader._check_signed_in(self.page)
        except self.uploader.NeedsLogin as exc:
            raise SignedOut(str(exc)) from None

    # -- the watch page ---------------------------------------------------------------------------------------------------------------
    def identity(self):
        page = self.page
        page.locator("button#avatar-btn").first.click(timeout=15000)
        menu = page.locator("ytd-multi-page-menu-renderer").first
        menu.wait_for(state="visible", timeout=10000)
        text = menu.inner_text(timeout=5000)
        page.keyboard.press("Escape")
        page.wait_for_timeout(500)
        m = re.search(r"@[\w.\-]+", text)
        return m.group(0) if m else None

    def open_watch(self, vid, check=True):
        page = self.page
        self.cur = vid
        url = f"https://www.youtube.com/watch?v={vid}"
        page.goto(url, wait_until="domcontentloaded")
        self.check_signed_in()
        self.wait_for_avatar()
        if check:
            who = self.identity()
            if (who or "").lower() != HANDLE.lower():
                # youtube.com has its own channel selection (the profile may hold other channels): switch back and look again, never post as another one
                try:
                    self.uploader._switch_channel(page, HANDLE)
                except Exception as exc:  # noqa: BLE001 - whatever went wrong, the identity is read again below
                    print(f"could not switch the channel: {(str(exc).splitlines() or [type(exc).__name__])[0][:150]}", file=sys.stderr)
                page.goto(url, wait_until="domcontentloaded")
                self.check_signed_in()
                self.wait_for_avatar()
                who = self.identity()
                if (who or "").lower() != HANDLE.lower():  # retryable (exit 75), not a failed attempt of this piece
                    raise Busy(f"the browser is signed in as {who or 'an unknown channel'}, not {HANDLE}, and could not be switched back: nothing was posted; try again in a minute")
        page.mouse.wheel(0, 700)
        page.wait_for_timeout(2500)
        self.wait_for_comment_box()

    PAGE_WAIT_S = 40  # the machine is busy with renders and the chores run niced: YouTube's page parts arrive late (the first automatic chore, Magnitude at 20:40 IST, found no comment box after 2.5 s)

    def wait_for_avatar(self):
        """the signed-in avatar is the proof of a login; it renders a while after domcontentloaded, so poll for it instead of looking once after a fixed pause"""
        page = self.page
        for _ in range(self.PAGE_WAIT_S):
            if page.locator("button#avatar-btn").count():
                return
            page.wait_for_timeout(1000)
        raise SignedOut(f"the watch page shows no signed-in avatar after {self.PAGE_WAIT_S} s")

    def wait_for_comment_box(self):
        """scroll to the comments and poll for the box itself (its header comes first and is no proof) for up to PAGE_WAIT_S seconds; 'Comments are turned off' ends the wait early with its own message"""
        page = self.page
        box = page.locator("ytd-comment-simplebox-renderer #placeholder-area")
        off = page.get_by_text("Comments are turned off")
        page.locator("ytd-comments#comments").first.scroll_into_view_if_needed(timeout=20000)
        for i in range(self.PAGE_WAIT_S):
            if box.count() or off.count():
                break
            if i % 6 == 5:
                page.mouse.wheel(0, 300)  # a nudge: YouTube loads the comments when they come into view
            page.wait_for_timeout(1000)
        if off.count():
            raise ChoreError("comments are turned off for this video: that is the owner's decision")
        if box.count() == 0:
            raise ChoreError(f"no comment box on the watch page after {self.PAGE_WAIT_S} s (the video is not public yet, comments are restricted, or the page is too slow)")
        page.wait_for_timeout(1000)

    def read_comments(self):
        threads = self.page.locator("ytd-comment-thread-renderer")
        out = []
        for i in range(min(threads.count(), 30)):
            t = threads.nth(i)
            try:
                author = t.locator("#author-text").first.inner_text(timeout=3000).strip()
                text = seen_text(t.locator("#content-text").first, 3000)
                badge = t.locator("#pinned-comment-badge")  # empty on a normal comment; "Pinned by @handle" inside a ytw-pinned-comment-badge-renderer on a pinned one
                pinned = badge.count() > 0 and "pinned" in badge.first.inner_text(timeout=2000).lower()
            except Exception:  # noqa: BLE001 - a thread that is still loading
                continue
            out.append({"author": author, "text": text, "pinned": pinned})
        return out

    def type_comment(self, text):
        page = self.page
        page.locator("ytd-comment-simplebox-renderer #placeholder-area").first.click(timeout=10000)
        box = page.locator("ytd-commentbox #contenteditable-root").first
        box.wait_for(state="visible", timeout=10000)
        box.click()
        for i, line in enumerate(text.replace("\r\n", "\n").split("\n")):
            if i:
                page.keyboard.press("Shift+Enter")  # a line break; a plain Enter must never be able to submit a half-typed comment
            if line:
                page.keyboard.insert_text(line)
        page.wait_for_timeout(800)
        typed = norm_ws(seen_text(box)) == norm_ws(text)
        submit = page.locator("ytd-commentbox #submit-button button").first
        try:
            enabled = submit.is_enabled(timeout=3000) and submit.get_attribute("aria-disabled") != "true"
        except Exception:  # noqa: BLE001
            enabled = False
        return typed, enabled

    def dry_fill(self, vid, text):
        typed, enabled = self.type_comment(text)
        self.shot(vid, "dry-comment")
        page = self.page
        cancel = page.locator("ytd-commentbox").get_by_text("Cancel", exact=True).locator("visible=true").first
        cancel.click(timeout=8000)
        page.wait_for_timeout(1000)
        dlg = page.locator("yt-confirm-dialog-renderer").locator("visible=true")
        if dlg.count():  # "discard this comment?"
            dlg.first.get_by_role("button").last.click(timeout=5000)
            page.wait_for_timeout(800)
        return {"typed": typed, "submit_enabled": enabled, "chars": len(text)}

    def post_comment(self, vid, text):
        page = self.page
        typed, enabled = self.type_comment(text)
        if not typed:
            raise ChoreError("the comment box does not hold the prepared text: nothing was posted")
        if not enabled:
            raise ChoreError("the Comment button is not enabled: nothing was posted")
        page.locator("ytd-commentbox #submit-button button").first.click(timeout=10000)
        page.wait_for_timeout(6000)

    def thread_of(self, key):
        threads = self.page.locator("ytd-comment-thread-renderer")
        for i in range(min(threads.count(), 30)):
            t = threads.nth(i)
            try:
                author = t.locator("#author-text").first.inner_text(timeout=3000).strip()
                text = seen_text(t.locator("#content-text").first, 3000)
            except Exception:  # noqa: BLE001
                continue
            if author.lower() == HANDLE.lower() and norm_key(text) == key:
                return t
        raise ChoreError("the channel's comment is not on the page")

    def open_menu(self, key):
        page = self.page
        t = self.thread_of(key)
        t.scroll_into_view_if_needed(timeout=10000)
        t.hover()
        t.locator("#action-menu button").first.click(timeout=10000)
        page.wait_for_timeout(1200)
        return page.locator("ytd-menu-popup-renderer").locator("visible=true").first

    def dry_pin(self, vid, key):
        popup = self.open_menu(key)
        pin = popup.get_by_text("Pin", exact=True)
        offered = pin.count() > 0
        self.shot(vid, "dry-menu")
        self.page.keyboard.press("Escape")
        self.page.wait_for_timeout(800)
        if not offered:
            raise ChoreError("the comment's menu has no Pin item")

    def pin(self, vid, key):
        page = self.page
        popup = self.open_menu(key)
        popup.get_by_text("Pin", exact=True).first.click(timeout=8000)
        page.wait_for_timeout(1500)
        dlg = page.locator("yt-confirm-dialog-renderer").locator("visible=true").first
        self.shot(vid, "pin-dialog")
        dlg.get_by_role("button", name="Pin").first.click(timeout=8000)
        for _ in range(20):  # the "Pinned by" badge shows a moment after the confirm, and later on a busy machine: wait for it, up to 20 s (the caller reads it back once more)
            page.wait_for_timeout(1000)
            if any(c["pinned"] and is_mine(c) and norm_key(c["text"]) == key for c in self.read_comments()):
                break

    # -- Studio, Details --------------------------------------------------------------------------------------------------------------
    def open_edit(self, vid):
        page = self.page
        page.goto(f"https://studio.youtube.com/video/{vid}/edit", wait_until="domcontentloaded")
        self.check_signed_in()
        self.uploader._first(page, self.uploader.SEL["title"], 60_000)
        page.wait_for_timeout(3000)
        self.uploader._dismiss_interstitials(page)

    def related(self, vid):
        self.open_edit(vid)
        card = self.page.locator("ytcp-dropdown-trigger").filter(has_text="Related video").first
        lines = [l.strip() for l in card.inner_text(timeout=10000).splitlines() if l.strip() and l.strip() != "Related video"]
        text = " ".join(lines).strip()
        return None if (not text or text.lower() == "none") else text

    def choose_related(self, title):
        page = self.page
        page.locator("ytcp-dropdown-trigger").filter(has_text="Related video").first.click(timeout=10000)
        dlg = page.locator("tp-yt-paper-dialog").locator("visible=true").first
        dlg.locator("input#search-yours").wait_for(state="visible", timeout=15000)
        dlg.locator("input#search-yours").fill(title)
        cards = dlg.locator("#videos #content")

        def matching():
            out = []
            for i in range(cards.count()):
                try:
                    if norm_title(title) in norm_title(cards.nth(i).inner_text(timeout=3000)):
                        out.append(cards.nth(i))
                except Exception:  # noqa: BLE001 - a card that is being re-rendered right now
                    continue
            return out

        for _ in range(self.PAGE_WAIT_S):  # Studio fills the list after the search, later on a busy machine: wait for the card itself, not for a fixed time
            page.wait_for_timeout(1000)
            if matching():
                break
        page.wait_for_timeout(1500)  # let the filtered list settle, then count again: a title that is listed twice is still refused
        hits = matching()
        self.shot("related", "dialog")
        if len(hits) != 1:
            raise ChoreError(f"the Related video dialog shows {len(hits)} cards titled {title!r}, not exactly one")
        hits[0].click(timeout=8000)
        page.wait_for_timeout(2500)

    def dry_related(self, vid, title):
        self.choose_related(title)
        card = self.page.locator("ytcp-dropdown-trigger").filter(has_text="Related video").first.inner_text(timeout=5000)
        self.shot(vid, "dry-related")
        if norm_title(title) not in norm_title(card):
            raise ChoreError(f"after selecting the video the Related video card reads {card!r}")
        undo = self.page.get_by_text("Undo changes", exact=True).locator("visible=true")
        if undo.count():
            undo.first.click(timeout=5000)  # the change was never saved; closing the browser discards it anyway

    def set_related(self, vid, title):
        page = self.page
        self.choose_related(title)
        save = page.locator("#save").first
        save.click(timeout=10000)
        for _ in range(30):
            page.wait_for_timeout(1000)
            if save.get_attribute("aria-disabled") == "true" or save.get_attribute("disabled") is not None:
                break


def make_driver():
    fake = os.environ.get("CHORES_FAKE")
    return FakeDriver(fake) if fake else StudioDriver()


# ---- the command line ----------------------------------------------------------------------------------------------------------------
def cmd_run(args, now):
    if switched_off():
        print(json.dumps({"switched_off": True}))
        return 3
    SD = digest_module()
    jobs, ctx = load_jobs(SD), SD.load_context()
    st = load_state()
    specs, results, rc = [], [], 0
    for vid in args.ids:
        spec, why = spec_for(vid, jobs, ctx, SD, now)
        if spec and not args.dry_run and not dry_gate_open(st, spec["kind"]):
            spec, why = None, f"no successful --dry-run of a {spec['kind']} with driver {DRIVER_VERSION} yet: run it with --dry-run first"
        if spec:
            specs.append(spec)
        else:
            results.append({"video": vid, "ok": False, "refused": why})
            rc = 2
    if not specs:
        for r in results:
            print(json.dumps(r, ensure_ascii=False))
        return rc
    try:
        with make_driver() as drv:
            for spec in specs:
                res = run_piece(drv, spec, st, args.dry_run, now, args.force)
                write_json(STATE, st)
                results.append(res)
                if not res["ok"]:
                    rc = 1
    except Busy as exc:
        print(json.dumps({"busy": True, "why": str(exc)}))
        return 75
    except SignedOut as exc:
        print(json.dumps({"signed_out": True, "why": str(exc)}))
        return 4
    for r in results:
        print(json.dumps(r, ensure_ascii=False))
    return rc


def main():
    ap = argparse.ArgumentParser(description="Studio chores of a finished piece: pinned comment and the Short's Related video")
    ap.add_argument("ids", nargs="*", help="video ids")
    ap.add_argument("--dry-run", action="store_true", help="do everything up to the last click, submit nothing")
    ap.add_argument("--force", action="store_true", help="try a piece again that was given up")
    ap.add_argument("--due", action="store_true", help="list the pieces to do now (no browser)")
    ap.add_argument("--status", action="store_true", help="one status line (no browser)")
    ap.add_argument("--reset", metavar="VIDEO_ID", help="forget the failed attempts of a piece")
    ap.add_argument("--json", action="store_true", help="(accepted: the output is always JSON lines)")
    ap.add_argument("--now", help="test clock (ISO time)")
    sys.path.insert(0, str(BIN))
    from ytid import dash_ids  # a video id may start with '-': MISTAKES M22
    args = ap.parse_args(dash_ids(sys.argv[1:], ap))
    os.environ.setdefault("YTAUTO_LOCK_WAIT_S", "240")  # queue for the robot's lock (the supervisor's backstop is 900 s)
    now = parse_iso(args.now) if args.now else now_utc()
    if args.due:
        return cmd_due(args, now)
    if args.status:
        return cmd_status(args, now)
    if args.reset:
        return cmd_reset(args, now)
    if not args.ids:
        ap.error("give at least one video id (or --due / --status)")
    return cmd_run(args, now)


if __name__ == "__main__":
    sys.exit(main())
