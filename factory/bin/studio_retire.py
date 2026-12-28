#!/usr/bin/env python3
"""studio_retire.py: retire an OLD, never-public upload of the daily factory in YouTube Studio by setting its Visibility to PRIVATE (which also cancels its schedule).
It is the sibling of studio_reschedule.py: the same browser (the robot's signed-in profile, the robot's lock), the same Visibility card and dialog, but it picks PRIVATE instead of a date.

  studio_retire.py [--dry-run] [--journal PATH] VIDEO_ID     retire (or rehearse retiring) one Scheduled upload; default journal daily/replace.json
  studio_retire.py --status                                  no browser: one dashboard line (switch, dry-run gate, last result, breaker)
  studio_retire.py --reset                                   no browser: forget the failure breaker (after the cause is fixed)
A YouTube id can start with '-' (-KoOo8d6u10, the Ladybird video): bin/ytid.py dash_ids() reads it as the video, with or without `--` before it, wherever it stands (MISTAKES M22).

Run it as:  cd ~/hermes-run/Hermes/yt-automation && xvfb-run -a .venv/bin/python ~/hermes-run/bin/studio_retire.py --dry-run khzRvFIZsLo
            cd ~/hermes-run/Hermes/yt-automation && xvfb-run -a .venv/bin/python ~/hermes-run/bin/studio_retire.py -- -KoOo8d6u10

NEVER deletes anything: the tool has no code path that clicks Delete, Remove, "Delete forever" or a trash can (every click goes through StudioDriver.click, which refuses such a name, and a test scans this
file for the words). The only thing it ever selects is the PRIVATE radio of the Visibility dialog; after that only the dialog's Save and the page's Save, and only in a real run.
What a run does: open https://studio.youtube.com/video/<id>/edit, read the Visibility card (and, for a Scheduled video, the date and time from the Visibility dialog), open the dialog, pick Private.
  --dry-run   closes the dialog WITHOUT saving (X, else Escape, else a reload; never Save/Done/the page Save), reloads the page and proves that state, date and time are exactly what they were.
  real run    dialog Save -> page Save (waited for until enabled) -> waits until the card says Private -> RELOADS the edit page and reads the card again: it must say Private, else the run FAILED.
Interlocks (each one is a test in daily/tests/test_retire.py and was broken once on purpose):
  1. kill switch: the file daily/NO-REPLACE or DAILY_NO_REPLACE=1 -> exit 3 before any browser is started (and again just before the first Save of a real run);
  2. never delete (see above);
  3. refuse (exit 2, nothing touched) when the card reads anything but Scheduled or Private (Public, Unlisted, Draft, unreadable), or the slot is in the past, unreadable or less than 30 minutes away;
     a video that is already Private is success ("already": true), provided the journal allows it;
  4. a real run needs the journal (daily/replace.json, written by the replace procedure, never by this tool) and the journal decides "which": "old" when some piece has old.video_id == VIDEO_ID in state scheduled_new or retired_old
     and records a new.video_id; "new" when some piece has new.video_id == VIDEO_ID in state exactly "rollback" (the pair cannot be completed: the unwanted replacement goes back to Private). The new.video_id of a piece in any other
     state is never retired, and neither is the old upload of a piece in state rollback. --dry-run needs no journal entry (it never saves; its "which" is null);
  5. dry-run gate: a real run exits 3 until daily/retire.json holds a successful --dry-run of the same DRIVER_VERSION;
  6. a --dry-run that finds the video changed afterwards prints DRY-RUN CHANGED THE VIDEO, exits 1, writes ALERT-retire.md, and closes the gate again;
  7. a real run is only a success when a FRESH page load reads Private; two failed real runs in a row open the breaker (exit 3 until --reset);
  8. signed out, a captcha, a "verify it's you" prompt or a sign-in page -> exit 4 (stop: the owner runs `ytauto login`); the robot lock is held by the tick and the verifier too -> exit 75 (try again).
Exit codes: 0 ok, 1 failed (a step failed; "clicked_save" in the JSON says whether a Save was pressed), 2 refused (nothing touched), 3 switched off / gate closed / breaker open, 4 signed out or verification, 75 robot busy.
Output: ONE final JSON line on stdout {"ok","video","mode":"dry-run|real","driver","which":"old|new|null","before":{"state","date","time"},"after":{...},"refused","note", + "already","clicked_save","closed_by","dialog_button"};
progress goes to stderr (xvfb-run merges stderr into stdout: the answer is the LAST line). Screenshots: yt-automation/logs/retire-<video>-<step>.png, the dialog's structure in retire-<video>-dialog-<open|private>.json.
State: daily/retire.json {"driver_version","dry_runs":{"<driver>":{"ok_utc","video"}},"attempts":[{utc,video,mode,ok,error}],"breaker":{"fails_in_a_row":n}}, written atomically.
Environment: DAILY_HOME (default ~/hermes-run) relocates daily/ and the journal; DAILY_NO_REPLACE=1 is the kill switch; RETIRE_FAKE=<json file or inline json> uses the fake Studio of the tests instead of a browser
(and is refused, exit 2, unless DAILY_HOME points to a scratch directory, so a RETIRE_FAKE left in some shell can never touch the real state file);
RETIRE_DRIVER_VERSION overrides DRIVER_VERSION (tests).

API MODE (upload_method: api in ytauto's config.yaml, since 28 Dec): ApiDriver reads with videos.list and retires with videos.update (status Private, no publishAt, altered content kept) instead of
Studio. Same journal, kill switch, refusals, breaker and output; its DRIVER_VERSION is "api-1", so a real run still needs a --dry-run of it first. A refused token or another channel's is exit 4.

REAL DIALOG, as the first --dry-run saw it (Cloud Lab Short khzRvFIZsLo, Scheduled for Dec 23, 2026 10:00 PM, 21 Dec 2026, driver 1; 33 s under a load of 78):
  The card is ytcp-video-metadata-visibility; its text is "Visibility Scheduled". Clicking it opens tp-yt-paper-dialog#dialog with two accordion sections:
  "Save or publish" (div#first-container, COLLAPSED for a Scheduled video; its expander is ytcp-icon-button#first-container-expand-button) and "Schedule" (div#second-container, open: ytcp-text-dropdown-trigger#datepicker-trigger
  "Dec 23, 2026", ytcp-form-input-container#time-of-day-container holding tp-yt-paper-input#textbox "10:00 PM" with a NARROW NO-BREAK SPACE before PM, ytcp-button#timezone-select-button "Time zone", and the text "Video is private before publishing").
  Pressing the text "Save or publish" expands it: tp-yt-paper-radio-group#privacy-radios with tp-yt-paper-radio-button name=PRIVATE (id private-radio-button), UNLISTED and PUBLIC (aria-checked true/false), and a "Share privately" button under
  Private (never pressed). Picking Private collapses "Schedule" (ytcp-icon-button#second-container-expand-button).
  The dialog has NO close X and no Cancel. Its one button is ytcp-button#save-button, labelled "Done" (not "Save"): aria-disabled=true until a choice changes, false once Private is picked. ESCAPE closes the dialog without saving
  (closed_by is "escape"); the page's own buttons, ytcp-button#save "Save" and "Undo changes" in the header, stay disabled, and a fresh load reads the same state, date and time. The page's Save (#save) is a different element from the dialog's (#save-button).
  A real run: "Done" (#save-button) -> the page's Save (#save) turns enabled -> press it -> wait until it is greyed out and 4 s more -> the card reads Private -> reload and read again. A dry-run never presses Done, so what Studio shows after Done
  or Save (a confirmation?) has not been seen; a dialog the driver does not know is never pressed: the run fails with the page's text in the note and the screenshot retire-<video>-failed.png.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import signal
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))  # bin/ytid.py: a video id may start with '-' and argparse reads it as an option (MISTAKES M22)
from ytid import dash_ids  # noqa: E402

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
DAILY = HOME / "daily"
YT = HOME / "Hermes/yt-automation"
STATE = DAILY / "retire.json"
DEFAULT_JOURNAL = DAILY / "replace.json"
KILL_FILE = DAILY / "NO-REPLACE"
ALERT = HOME / "ALERT-retire.md"
UTC = timezone.utc


def api_mode():
    """Tool Man's upload_method (config.yaml, read by ytauto/upload_switch.py) is api"""
    try:
        sys.path.append(str(Path.home() / "hermes-run/Hermes/yt-automation"))
        from ytauto import upload_switch  # noqa: PLC0415

        return upload_switch.read(YT / "config.yaml", "toolman") == "api"
    except Exception:  # noqa: BLE001 - no ytauto or no readable config: the Studio way, as before
        return False


API = api_mode()
DRIVER_VERSION = os.environ.get("RETIRE_DRIVER_VERSION") or ("api-1" if API else "2")  # bump when a driver changes: a new successful --dry-run is needed before real runs (2: the save path after the dry-run's first proof: the page Save is waited for and the Save button must grey out)
MIN_LEAD_MIN = 30  # a slot closer than this (or past) is never touched: the video could go public while we work
BREAKER_FAILS = 2  # failed real runs in a row that stop the tool until --reset
RETIRABLE = ("scheduled_new", "retired_old")  # journal states in which the OLD upload of a piece may be retired
ROLLBACK = "rollback"  # the journal state in which the NEW upload of a piece may be put back to Private (the pair cannot be completed)
ATTEMPTS_KEPT = 50

# Studio's page parts (the same ones studio_reschedule.py and ytauto's uploader.py use)
CARD = "ytcp-video-metadata-visibility"
TITLE_SELS = ("#title-textarea #textbox", "ytcp-social-suggestions-textbox#title-textarea #textbox")
RADIO_PRIVATE = 'tp-yt-paper-radio-button[name="PRIVATE"], [name="PRIVATE"][role="radio"]'
OPTIONS_HEADING = "Save or publish"  # a scheduled video opens the dialog with "Schedule" expanded and this section collapsed
DIALOG_SAVE = "#save-button"  # the Visibility dialog's own button (the page's is PAGE_SAVE)
PAGE_SAVE = "#save"
DATE_TRIGGER = "#datepicker-trigger"
TIME_SELS = ("#time-of-day-container tp-yt-paper-input input", "#time-of-day-container input")
SCHEDULE_EXPAND = "#second-container-expand-button"
DIALOG_BOX = "tp-yt-paper-dialog, ytcp-dialog, [role=dialog]"
CLOSE_SELS = ("#close-button", "#close-icon-button", "ytcp-icon-button[aria-label='Close']", "[aria-label='Close']")
PROMPT_BOX = "yt-confirm-dialog-renderer, ytcp-confirmation-dialog, tp-yt-paper-dialog, [role=dialog]"
FORBIDDEN = re.compile(r"delete|remove|trash|forever|erase|destroy", re.I)  # no element with such a name is ever clicked
LOGIN_WALL = re.compile(r"verify it.?s you|confirm it.?s you|unusual traffic|not a robot|captcha|couldn.?t sign you in|2-step verification|choose an account|sign in to continue", re.I)
BAD_LABEL = re.compile(r"publish|schedule|delete|remove", re.I)  # the dialog's button must not say what we do not want to do
GOOD_LABEL = re.compile(r"^(save|done)$", re.I)
DISCARD_TEXT = re.compile(r"discard|unsaved", re.I)
STATE_WORDS = ("scheduled", "public", "private", "unlisted", "draft")
ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


class RetireError(RuntimeError):
    """a step failed in a way worth a message (nothing wrong was saved, unless clicked_save says a Save was pressed)"""


class Busy(RuntimeError):
    """the robot lock is held"""


class SignedOut(RuntimeError):
    """YouTube asks for a login, a captcha or a verification"""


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


def log(msg):
    print(f"[retire {datetime.now().strftime('%H:%M:%S')}] {msg}", file=sys.stderr, flush=True)


def read_json(path, default=None):
    try:
        return json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return default


def write_text(path, text):
    """atomic: a temporary file next to the target, then a rename"""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def write_json(path, data):
    write_text(path, json.dumps(data, ensure_ascii=False, indent=1))


def norm_ws(s):
    return re.sub(r"\s+", " ", (s or "")).strip()  # \s also covers the no-break spaces that Studio puts into times


def same_text(a, b):
    return norm_ws(a).upper() == norm_ws(b).upper()


def switched_off():
    return os.environ.get("DAILY_NO_REPLACE") == "1" or KILL_FILE.exists()


def scratch_home():
    """True when DAILY_HOME points somewhere other than the real ~/hermes-run: the fake Studio of the tests is only allowed to write there"""
    d = os.environ.get("DAILY_HOME")
    return bool(d) and Path(d).expanduser().resolve() != (Path.home() / "hermes-run").resolve()


def video_id(arg):
    """the 11-character id of an id or of a Studio / watch / Shorts url, else None"""
    arg = (arg or "").strip()
    if ID_RE.match(arg):
        return arg
    m = re.search(r"(?:youtu\.be/|v=|/video/|/shorts/)([\w-]{11})(?![\w-])", arg)
    return m.group(1) if m else None


def slot_tz():
    name = "Asia/Kolkata"  # the factory's zone; config.yaml says so too
    try:
        m = re.search(r"^timezone:\s*([\w/+-]+)", (YT / "config.yaml").read_text(), re.M)
        if m:
            name = m.group(1)
    except OSError:
        pass
    return ZoneInfo(name)


def classify_state(text):
    """Scheduled | Public | Private | Unlisted | Draft from the Visibility card's text; Unknown when it names none or several (such a card is refused)"""
    t = norm_ws(text).lower()
    found = [w for w in STATE_WORDS if re.search(rf"\b{w}\b", t)]
    return found[0].capitalize() if len(found) == 1 else "Unknown"


def parse_slot(date_text, time_text):
    """the slot as Studio shows it ('Dec 23, 2026' + '10:00 PM', in the browser's zone = the factory's zone) as a UTC time, or None"""
    d, t = norm_ws(date_text), norm_ws(time_text).upper()
    if not d or not t:
        return None
    day = tm = None
    for fmt in ("%b %d, %Y", "%B %d, %Y"):
        try:
            day = datetime.strptime(d, fmt).date()
            break
        except ValueError:
            pass
    for fmt in ("%I:%M %p", "%H:%M"):
        try:
            tm = datetime.strptime(t, fmt).time()
            break
        except ValueError:
            pass
    if day is None or tm is None:
        return None
    return datetime.combine(day, tm, tzinfo=slot_tz()).astimezone(UTC)


def bad_dialog_label(label):
    """why the Visibility dialog's button must not be pressed, or None. 'Save' (or 'Done') only: a button that says Publish or Schedule would do the opposite of what we want"""
    t = norm_ws(label)
    if not t:
        return "the Visibility dialog's button has no readable label"
    if BAD_LABEL.search(t):
        return f"the Visibility dialog's button says {t!r}, not Save"
    if not GOOD_LABEL.match(t):
        return f"the Visibility dialog's button says {t!r}, which this driver does not know"
    return None


# ---- the journal and the state -------------------------------------------------------------------------------------------------------
def check_journal(path, vid):
    """("old", piece) or ("new", piece) when the replace journal allows retiring `vid`, else (None, why).
    "old": `vid` is the old upload of a piece in state scheduled_new / retired_old (and the piece records its new upload). "new": `vid` is the new upload of a piece in state rollback (the pair cannot be completed: the unwanted
    replacement goes back to Private). The new upload of a piece in any other state is never retired, and neither is the old upload of a piece in state rollback. The journal is only ever read here"""
    try:
        data = json.loads(Path(path).read_text())
    except OSError as exc:
        return None, f"the journal {path} cannot be read ({type(exc).__name__}): a real run needs it"
    except ValueError:
        return None, f"the journal {path} is not valid JSON"
    version = data.get("version") if isinstance(data, dict) else None
    if not (isinstance(version, int) and not isinstance(version, bool) and version == 1) or not isinstance(data.get("pieces"), dict):
        return None, f"the journal {path} does not have the shape {{\"version\": 1, \"pieces\": {{...}}}}"
    as_old, as_new = [], []
    for name, piece in data["pieces"].items():
        old, new = (piece.get("old") or {}) if isinstance(piece, dict) else None, (piece.get("new") or {}) if isinstance(piece, dict) else None
        if not isinstance(old, dict) or not isinstance(new, dict):
            return None, f"the journal piece {name!r} is malformed"
        if new.get("video_id") == vid:
            as_new.append((name, piece))
        if old.get("video_id") == vid:
            as_old.append((name, piece, new))
    for name, piece in as_new:
        if piece.get("state") != ROLLBACK:
            return None, f"{vid} is the replacement upload of piece {name} (state {piece.get('state')!r}): a replacement is only retired when its piece is in state {ROLLBACK!r}"
    if as_new:
        if as_old:
            return None, f"{vid} is the replacement upload of piece {as_new[0][0]} and the old upload of piece {as_old[0][0]}: the journal contradicts itself"
        return "new", as_new[0][0]
    if not as_old:
        return None, f"{vid} is not the old upload of any piece in the journal (nor the new upload of a piece in state {ROLLBACK!r})"
    for name, piece, new in as_old:
        if piece.get("state") in RETIRABLE:
            if not (isinstance(new.get("video_id"), str) and new["video_id"].strip()):
                return None, f"piece {name} records no replacement video id: the old upload is only retired once the new one exists"
            return "old", name
    return None, "; ".join(f"piece {name} is in state {piece.get('state')!r}" for name, piece, _ in as_old) + f": only {' or '.join(RETIRABLE)} may retire the old upload"


def load_state():
    st = read_json(STATE, {})
    st = st if isinstance(st, dict) else {}
    if not isinstance(st.get("dry_runs"), dict):
        st["dry_runs"] = {}
    if not isinstance(st.get("attempts"), list):
        st["attempts"] = []
    b = st.get("breaker")
    if not (isinstance(b, dict) and isinstance(b.get("fails_in_a_row"), int)):
        st["breaker"] = {"fails_in_a_row": 0}
    return st


def dry_gate_open(st):
    ok = st["dry_runs"].get(DRIVER_VERSION)
    return isinstance(ok, dict) and bool(ok.get("ok_utc")) and bool(ok.get("video"))


def breaker_open(st):
    return st["breaker"]["fails_in_a_row"] >= BREAKER_FAILS


def record_run(vid, mode, code, out, changed, now):
    """one line of history, the dry-run gate and the breaker; written (atomically) from a fresh read of the file"""
    st = load_state()
    st["driver_version"] = DRIVER_VERSION
    ok = bool(out["ok"])
    why = None if ok else (out.get("refused") or out.get("note") or "")[:300]
    st["attempts"] = (st["attempts"] + [{"utc": iso(now), "video": vid, "mode": mode, "ok": ok, "error": why}])[-ATTEMPTS_KEPT:]
    if mode == "dry-run":
        if changed:
            st["dry_runs"].pop(DRIVER_VERSION, None)  # a driver whose dry-run changed a video is not proven
        elif ok and not out.get("already"):
            st["dry_runs"][DRIVER_VERSION] = {"ok_utc": iso(now), "video": vid}
    elif code == 1:
        st["breaker"]["fails_in_a_row"] += 1
    elif ok and not out.get("already"):  # an already Private video proves nothing about the driver
        st["breaker"]["fails_in_a_row"] = 0
    write_json(STATE, st)


# ---- drivers -------------------------------------------------------------------------------------------------------------------------
class FakeDriver:
    """the Studio of the tests (RETIRE_FAKE=<json file, or inline json>): the videos with their state, date and time, switches for every way Studio can fail, and a log of every action"""

    def __init__(self, spec):
        inline = spec.lstrip().startswith("{")
        self.path = None if inline else Path(spec)
        self.s = json.loads(spec if inline else self.path.read_text())
        self.cur = None
        self.page = {}

    def __enter__(self):
        if self.s.get("busy"):
            raise Busy("the robot (tick, verifier or another tool) is running")
        return self

    def __exit__(self, *exc):
        self.flush()
        return False

    def flush(self):
        if self.path:
            self.path.write_text(json.dumps(self.s))

    def act(self, what):
        self.s.setdefault("log", []).append(what)
        self.flush()

    def fails(self, key):
        msg = (self.s.get("fail") or {}).get(key)
        if msg:
            raise RetireError(f"fake {key} failure: {msg}")

    def committed(self):
        return self.s.setdefault("videos", {}).get(self.cur)

    def shot(self, vid, name):
        pass

    def open_edit(self, vid):
        self.act(f"open_edit {vid}")
        self.cur = vid
        out = self.s.get("signed_out")
        if out:
            raise SignedOut(out if isinstance(out, str) else "YouTube is signed out in the automation profile")
        self.fails("open")
        if self.committed() is None:
            raise RetireError(f"Studio's edit page shows no Visibility card for {vid}")
        self.page = dict(self.committed())

    def read_card(self):
        self.act("read_card")
        text = self.page.get("card_text")
        if text is None:
            text = f"Visibility {self.page.get('state', 'scheduled').capitalize()}"
        scheduled = classify_state(text) == "Scheduled"
        return {"text": text, "date": self.page.get("date") if scheduled else None, "time": self.page.get("time") if scheduled else None}

    def select_private(self, vid):
        self.act("select_private")
        self.fails("select")
        if self.s.get("touch_kill_switch_during_select"):
            KILL_FILE.parent.mkdir(parents=True, exist_ok=True)
            KILL_FILE.write_text("")
        return {"checked": not self.s.get("radio_not_checked"), "button": self.s.get("button", "Save")}

    def discard(self):
        self.act("discard")
        if self.s.get("discard_saves"):  # a driver bug the dry-run must notice
            self.committed()["state"] = "private"
        if self.s.get("discard_moves_slot"):
            self.committed()["time"] = "11:11 PM"
        self.fails("discard")
        return self.s.get("closed_by", "x")

    def save_private(self, vid):
        self.act("save_dialog")
        self.fails("save_dialog")
        self.act("save_page")
        self.fails("save_page")
        if not self.s.get("save_does_not_stick"):
            self.committed()["state"] = "private"
        if self.s.get("card_never_private"):
            raise RetireError("after Save the Visibility card reads 'Visibility Scheduled', not Private")
        self.page["state"] = "private"
        return "Visibility Private"

    def reload(self):
        self.act("reload")
        self.page = dict(self.committed())


class StudioDriver:
    """Playwright through the robot's signed-in profile. Studio's pages are not unit-testable: the --dry-run on a real upload is the test of this class (and DRIVER_VERSION changes with it);
    how long it waits for each part of the page is logic, and is tested against a fake page (RealDriverWaitingTests). Every click goes through click(), which never touches a Delete/Remove element"""

    PAGE_WAIT_S = 60  # the machine is busy with renders: Studio's page parts arrive late, so every wait polls (a second at a time) instead of looking once after a fixed pause
    DIALOG_WAIT_S = 45
    SAVE_WAIT_S = 60
    SETTLE_S = 4  # after the page's Save has greyed out: the reload that follows must not cut the request off (studio_reschedule.py waits 4 s as well)

    def __init__(self):
        self.page = self.ctx = self.pw = self.lock = None
        self.shots = YT / "logs"

    def __enter__(self):
        sys.path.insert(0, str(YT))
        from ytauto import uploader  # noqa: PLC0415
        from ytauto.config import load_config  # noqa: PLC0415
        from ytauto.pipeline import AlreadyRunning, lock_path, single_instance  # noqa: PLC0415

        self.uploader = uploader
        cfg = load_config(YT / "config.yaml")
        try:
            lock = single_instance(lock_path(cfg))
            lock.__enter__()
        except AlreadyRunning:
            raise Busy("the robot (tick, verifier or another tool) is running") from None
        self.lock = lock
        try:
            from playwright.sync_api import sync_playwright  # noqa: PLC0415

            self.pw = sync_playwright().start()
            self.ctx = uploader._launch(self.pw, cfg.uploader, cfg.path("browser_profile"), cfg.tz)
            self.ctx.set_default_timeout(60_000)
            self.page = self.ctx.pages[0] if self.ctx.pages else self.ctx.new_page()
            self.page.on("dialog", self.on_native_dialog)
            uploader.ensure_channel(self.page, cfg.uploader)  # a write goes to our channel only
        except uploader.WrongChannel as exc:
            self.release()
            raise Busy(str(exc)) from None  # exit 75, retryable: nothing was written
        except uploader.NeedsLogin as exc:
            self.release()
            raise SignedOut(str(exc)) from None
        except BaseException:
            self.release()
            raise
        return self

    def __exit__(self, *exc):
        self.release()
        return False

    def release(self):
        """the browser and then the lock, whatever happened (anything not saved is gone with the browser)"""
        for what in (lambda: self.ctx.close(), lambda: self.pw.stop(), lambda: self.lock.__exit__(None, None, None)):
            try:
                what()
            except Exception:  # noqa: BLE001 - not started, or already closed
                pass
        self.ctx = self.pw = self.lock = None

    @staticmethod
    def on_native_dialog(dialog):
        """the browser's own 'leave this page?' prompt is accepted (a reload after a save must not hang on it); any other one is dismissed"""
        try:
            dialog.accept() if dialog.type == "beforeunload" else dialog.dismiss()
        except Exception:  # noqa: BLE001
            pass

    # -- small tools --------------------------------------------------------------------------------------------------------------------
    def shot(self, vid, name):
        try:
            self.shots.mkdir(parents=True, exist_ok=True)
            self.page.screenshot(path=str(self.shots / f"retire-{vid}-{name}.png"))
        except Exception:  # noqa: BLE001
            pass

    def poll(self, fn, seconds, nudge=None):
        """call fn() once a second until it returns something true; that value, or None when `seconds` have passed. A part of the page that is being re-rendered right now is just 'not yet'"""
        for i in range(seconds):
            try:
                value = fn()
            except (SignedOut, RetireError, Busy):
                raise
            except Exception as exc:  # noqa: BLE001
                if re.search(r"closed|crash", str(exc), re.I):
                    raise
                value = None
            if value:
                return value
            if nudge and i % 6 == 5:
                nudge()
            self.page.wait_for_timeout(1000)
        return None

    def visible(self, sel):
        return self.page.locator(sel).locator("visible=true").count()

    def first_visible(self, sel):
        return self.page.locator(sel).locator("visible=true").first

    @staticmethod
    def identity(loc):
        parts = []
        for how in (lambda: loc.inner_text(timeout=2000), *(lambda a=a: loc.get_attribute(a, timeout=2000) for a in ("aria-label", "id", "title", "name"))):
            try:
                parts.append(how() or "")
            except Exception:  # noqa: BLE001
                pass
        return " ".join(parts)

    def click(self, loc, what, timeout=20_000):
        """the ONLY place that clicks: an element whose text, label or id says Delete / Remove / trash is never clicked"""
        ident = self.identity(loc)
        if FORBIDDEN.search(ident):
            raise RetireError(f"refusing to click {what}: the element is named {norm_ws(ident)[:80]!r} (this tool only ever selects Private and saves)")
        loc.click(timeout=timeout)

    @staticmethod
    def is_enabled(loc):
        return loc.get_attribute("aria-disabled", timeout=3000) != "true" and loc.get_attribute("disabled", timeout=3000) is None

    @staticmethod
    def is_checked(loc):
        return loc.get_attribute("aria-checked", timeout=3000) == "true" or loc.get_attribute("checked", timeout=3000) is not None

    def where(self):
        try:
            return f"{self.page.url}: {norm_ws(self.page.locator('body').inner_text(timeout=3000))[:150]!r}"
        except Exception:  # noqa: BLE001
            return "page unreadable"

    # -- the edit page ------------------------------------------------------------------------------------------------------------------
    def check_login_wall(self):
        """a sign-in page, a captcha or a 'verify it's you' step ends the run (exit 4): the owner deals with it, never the tool"""
        try:
            self.uploader._check_signed_in(self.page)
        except self.uploader.NeedsLogin as exc:
            raise SignedOut(str(exc)) from None
        if self.page.locator(CARD).count():
            return  # a normal Studio page: whatever it says, it is not a wall
        m = LOGIN_WALL.search(self.page.locator("body").inner_text(timeout=3000) or "")
        if m:
            raise SignedOut(f"the page asks for a sign-in or a verification step ({m.group(0)!r}); complete it yourself with `ytauto login`")

    def wait_for_edit_page(self):
        page = self.page

        def ready():
            self.check_login_wall()
            return self.visible(CARD) and any(self.visible(sel) for sel in TITLE_SELS)

        if not self.poll(ready, self.PAGE_WAIT_S):
            raise RetireError(f"Studio's edit page shows no Visibility card after {self.PAGE_WAIT_S} s ({self.where()})")
        page.wait_for_timeout(2500)
        self.uploader._dismiss_interstitials(page)

    def open_edit(self, vid):
        self.page.goto(f"https://studio.youtube.com/video/{vid}/edit", wait_until="domcontentloaded", timeout=90_000)
        self.wait_for_edit_page()

    def reload(self):
        self.page.reload(wait_until="domcontentloaded", timeout=90_000)
        self.wait_for_edit_page()

    def card_text(self):
        return self.page.locator(CARD).first.inner_text(timeout=5000)

    def wait_for_card_text(self):
        """the card's text once it names a state and has named the same one twice in a row (the card renders before its data is final); the last text when it never does"""
        seen = {"text": "", "state": None, "n": 0}

        def settled():
            text = self.card_text()
            state = classify_state(text)
            seen["n"] = seen["n"] + 1 if (state != "Unknown" and state == seen["state"]) else 0
            seen["text"], seen["state"] = text, state
            return seen["n"] >= 1

        self.poll(settled, self.PAGE_WAIT_S)
        return seen["text"]

    def read_card(self):
        text = self.wait_for_card_text()
        date = time_text = None
        if classify_state(text) == "Scheduled":
            date, time_text = self.read_slot()
        return {"text": text, "date": date, "time": time_text}

    # -- the Visibility dialog ----------------------------------------------------------------------------------------------------------
    def open_dialog(self):
        if self.visible(DIALOG_SAVE):
            raise RetireError("a #save-button is visible before the Visibility card was clicked: the dialog cannot be told from the page")
        log("opening the Visibility dialog")
        self.click(self.page.locator(CARD).first, "the Visibility card")
        if not self.poll(lambda: self.visible(DIALOG_SAVE), self.DIALOG_WAIT_S):
            raise RetireError(f"the Visibility dialog did not open within {self.DIALOG_WAIT_S} s")

    def picker_date(self):
        loc = self.first_visible(DATE_TRIGGER)
        return norm_ws(loc.inner_text(timeout=3000)) if loc.count() else ""

    def picker_time(self):
        for sel in TIME_SELS:
            loc = self.first_visible(sel)
            if loc.count():
                return norm_ws(loc.input_value(timeout=3000))
        return ""

    def read_slot(self):
        """date and time of a Scheduled video from the dialog's pickers (read twice, a second apart, so that a field that still shows a default is not believed); the dialog is closed again without saving"""
        self.open_dialog()
        if not self.poll(lambda: self.visible(DATE_TRIGGER), 15) and self.visible(SCHEDULE_EXPAND):
            self.click(self.first_visible(SCHEDULE_EXPAND), "the Schedule section")  # only shows the pickers
        seen = {"v": None}

        def settled():
            now = (self.picker_date(), self.picker_time())
            same = bool(now[0] and now[1]) and now == seen["v"]
            seen["v"] = now
            return now if same else None

        date, time_text = self.poll(settled, self.DIALOG_WAIT_S) or seen["v"] or (None, None)
        log(f"the slot reads {date!r} {time_text!r}")
        self.close_dialog()
        return date, time_text

    def dialog_button_label(self):
        return norm_ws(self.first_visible(DIALOG_SAVE).inner_text(timeout=3000))

    def select_private(self, vid):
        """open the dialog and pick Private; nothing is saved. Returns whether the radio reads checked, and the dialog's button label"""
        page = self.page
        self.open_dialog()
        self.shot(vid, "dialog")
        self.dialog_report(vid, "open")
        radio = page.locator(RADIO_PRIVATE).locator("visible=true")
        if not radio.count():
            self.click(page.get_by_text(OPTIONS_HEADING, exact=True).locator("visible=true").first, f"the '{OPTIONS_HEADING}' section")  # only shows the radios
            if not self.poll(radio.count, self.DIALOG_WAIT_S):
                raise RetireError(f"the PRIVATE radio is not visible in the Visibility dialog after {self.DIALOG_WAIT_S} s ({self.dialog_text()[:200]!r})")
        self.click(radio.first, "the PRIVATE radio")
        checked = bool(self.poll(lambda: self.is_checked(radio.first), 15))
        label = self.dialog_button_label()
        log(f"Private selected (radio checked: {checked}); the dialog's button says {label!r}")
        self.shot(vid, "private-selected")
        self.dialog_report(vid, "private")
        return {"checked": checked, "button": label}

    def dialog_text(self):
        try:
            page = self.page
            return norm_ws(page.locator(DIALOG_BOX).locator("visible=true").filter(has=page.locator(DIALOG_SAVE)).first.inner_text(timeout=3000))
        except Exception:  # noqa: BLE001
            return ""

    def dialog_texts(self):
        """what every dialog on screen says (a confirmation that Studio asks for, for instance), for an error message"""
        try:
            return [norm_ws(t)[:150] for t in self.page.locator(PROMPT_BOX).locator("visible=true").all_inner_texts() if norm_ws(t)]
        except Exception:  # noqa: BLE001
            return []

    def dialog_report(self, vid, step):
        """what the dialog looks like (ids, names, labels), for whoever maintains this driver; best effort"""
        try:
            report = self.page.evaluate(
                "() => { const vis = e => e.getClientRects().length > 0;"
                " const boxes = Array.from(document.querySelectorAll('tp-yt-paper-dialog, ytcp-dialog, [role=dialog]')).filter(vis);"
                " const root = boxes.find(d => d.querySelector('#save-button')) || document.body;"
                " const pick = e => ({tag: e.tagName.toLowerCase(), id: e.id || null, name: e.getAttribute('name'), label: e.getAttribute('aria-label'),"
                " checked: e.getAttribute('aria-checked'), disabled: e.getAttribute('aria-disabled'), text: (e.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80)});"
                " return {dialog: root.tagName.toLowerCase() + (root.id ? '#' + root.id : ''), text: (root.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 700),"
                " buttons: Array.from(root.querySelectorAll('button, ytcp-button, ytcp-icon-button, [role=button]')).filter(vis).map(pick),"
                " radios: Array.from(root.querySelectorAll('tp-yt-paper-radio-button, [role=radio]')).map(pick),"
                " ids: Array.from(root.querySelectorAll('[id]')).filter(vis).slice(0, 80).map(e => e.tagName.toLowerCase() + '#' + e.id),"
                " save_buttons: Array.from(document.querySelectorAll('#save-button')).filter(vis).map(e => e.closest('tp-yt-paper-dialog, ytcp-dialog, [role=dialog]') ? 'in a dialog' : 'outside any dialog'),"
                " page_save: Array.from(document.querySelectorAll('#save')).filter(vis).map(pick),"
                " other_dialogs: boxes.filter(d => d !== root).map(d => (d.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 200))}; }")
            self.shots.mkdir(parents=True, exist_ok=True)
            write_json(self.shots / f"retire-{vid}-dialog-{step}.json", report)
        except Exception:  # noqa: BLE001
            pass

    def dialog_gone(self, seconds):
        return bool(self.poll(lambda: not self.visible(DIALOG_SAVE), seconds))

    def answer_discard_prompt(self):
        """if Studio asks whether to discard the unsaved choice, the answer is Discard (never anything that saves)"""
        prompts = self.page.locator(PROMPT_BOX).locator("visible=true").filter(has_text=DISCARD_TEXT)
        if prompts.count():
            button = prompts.first.get_by_role("button", name=re.compile(r"^\s*Discard\s*$", re.I))
            if button.count():
                self.click(button.first, "the discard button")
                self.page.wait_for_timeout(1000)

    def closed_within(self, seconds):
        """wait for the dialog to be gone, answering a 'discard your choice?' prompt on the way (that prompt may show a moment after the close)"""
        return bool(self.poll(lambda: self.answer_discard_prompt() or not self.visible(DIALOG_SAVE), seconds))

    def close_dialog(self):
        """close the Visibility dialog WITHOUT saving: its X, else Escape, else a reload (which drops whatever the dialog held). Never Save, Done or the page's Save. Returns how it closed"""
        page = self.page
        box = page.locator(DIALOG_BOX).locator("visible=true").filter(has=page.locator(DIALOG_SAVE))
        for sel in CLOSE_SELS:
            x = box.locator(sel).locator("visible=true")
            if x.count():
                self.click(x.first, "the dialog's close button")
                if self.closed_within(10):
                    log("the dialog was closed with its X, nothing saved")
                    return "x"
                break
        for _ in range(2):
            page.keyboard.press("Escape")
            if self.closed_within(8):
                log("the dialog was closed with Escape, nothing saved")
                return "escape"
        log("the dialog would not close: reloading the page (nothing was saved)")
        self.reload()
        if self.visible(DIALOG_SAVE):
            raise RetireError("the Visibility dialog is still open after its X, Escape and a reload: nothing was saved")
        return "reload"

    def discard(self):
        return self.close_dialog()

    # -- the real run -------------------------------------------------------------------------------------------------------------------
    def save_private(self, vid):
        """dialog Save, page Save (when it is enabled), then until Studio's card says Private; the caller reloads and reads it again"""
        why = bad_dialog_label(self.dialog_button_label())
        if why:
            raise RetireError(why + ": not pressing it")
        self.click(self.first_visible(DIALOG_SAVE), "the Visibility dialog's Save")
        if not self.dialog_gone(self.DIALOG_WAIT_S):
            raise RetireError(f"the Visibility dialog is still open {self.DIALOG_WAIT_S} s after its Save ({self.dialog_text()[:200]!r})")
        self.shot(vid, "dialog-saved")
        if not self.poll(lambda: self.visible(PAGE_SAVE) and self.is_enabled(self.first_visible(PAGE_SAVE)), self.SAVE_WAIT_S):
            raise RetireError(f"the page's Save button is not enabled {self.SAVE_WAIT_S} s after the dialog's Save ({self.where()})")
        self.click(self.first_visible(PAGE_SAVE), "the page's Save")
        self.shot(vid, "page-saved")
        if not self.poll(lambda: not self.visible(PAGE_SAVE) or not self.is_enabled(self.first_visible(PAGE_SAVE)), self.SAVE_WAIT_S):  # Studio greys the button out once it has saved (studio_chores.py waits for it too)
            raise RetireError(f"the page's Save was pressed but its button is still enabled after {self.SAVE_WAIT_S} s, so the save may not have gone through ({self.where()}; dialogs: {self.dialog_texts()})")
        self.page.wait_for_timeout(self.SETTLE_S * 1000)
        last = {"text": ""}

        def private():
            last["text"] = self.card_text()
            return classify_state(last["text"]) == "Private"

        if not self.poll(private, self.SAVE_WAIT_S):
            raise RetireError(f"after Save the Visibility card reads {norm_ws(last['text'])!r}, not Private")
        return last["text"]


def altered_flag(cfg, vid):
    """the altered-content answer of the upload: videos.list never returns it and an update that leaves it out resets it (a video ytauto does not know: Yes, as every factory piece)"""
    from ytauto.db import Store  # noqa: PLC0415

    store = Store(cfg.db_path)
    try:
        return next((bool(job.hints.get("altered_content")) for job in store.list() if job.video_url and vid in job.video_url), True)
    finally:
        store.close()


class ApiDriver:
    """upload_method: api. videos.list and videos.update instead of Studio, behind the same journal, kill switch, refusals, gate and breaker; a dry-run only reads"""

    login_hint = "ytauto api-login --channel toolman"
    opening, choosing, saving = "reading (API)", "nothing to choose: the API sets Private directly", "videos.update: Private"
    dry_note = "dry-run: read twice through the API, nothing sent: state, date and time are unchanged"
    shows, readback = "YouTube still reads", "set and read back through the API"

    def __init__(self, api=None, altered=None):
        self.api, self.altered = api, altered or (lambda _vid: True)
        self.lock = self.vid = self.info = None
        self.saved = False

    def __enter__(self):
        if self.api is not None:
            return self
        from ytauto import youtube_api  # noqa: PLC0415
        from ytauto.config import load_config  # noqa: PLC0415
        from ytauto.pipeline import AlreadyRunning, lock_path, single_instance  # noqa: PLC0415

        cfg = load_config(os.environ.get("YTAUTO_CONFIG") or YT / "config.yaml")
        try:
            lock = single_instance(lock_path(cfg))
            lock.__enter__()
        except AlreadyRunning:
            raise Busy("the robot (tick, verifier or another tool) is running") from None
        self.lock = lock
        try:
            self.api = youtube_api.Api(cfg, youtube_api.pipeline_channel(cfg))
            self.call(self.api.service)  # the channel check
        except BaseException:
            self.release()
            raise
        self.altered = lambda vid: altered_flag(cfg, vid)
        return self

    def __exit__(self, *exc):
        self.release()
        return False

    def release(self):
        if self.lock is not None:
            self.lock.__exit__(None, None, None)
            self.lock = None

    def call(self, fn, *args, **kwargs):
        """one API call; a refused token (or another channel's) ends the run like a signed-out browser, exit 4"""
        try:
            return fn(*args, **kwargs)
        except Exception as exc:
            if type(exc).__name__ in ("NeedsLogin", "WrongChannel"):
                raise SignedOut(str(exc)) from None
            raise

    def shot(self, vid, name):
        pass

    def reload(self):
        if self.saved:  # videos.list can lag behind the update
            self.info = self.call(self.api.read_back_when, self.vid, lambda i: i.get("state") == "Private")
        else:
            self.info = self.call(self.api.read_back, self.vid)

    def open_edit(self, vid):
        self.vid = vid
        self.reload()
        if not self.info.get("found"):
            raise RetireError(f"no video {vid} on the channel")

    def read_card(self):
        date = time_text = None
        if self.info.get("publish_at"):  # "2026-12-23 22:00" in the factory's zone, given here in Studio's words for parse_slot
            when = datetime.strptime(self.info["publish_at"], "%Y-%m-%d %H:%M")
            date = f"{when:%b} {when.day}, {when.year}"
            time_text = f"{when.hour % 12 or 12}:{when.minute:02d} {'AM' if when.hour < 12 else 'PM'}"
        return {"text": f"Visibility {self.info.get('state')}", "date": date, "time": time_text}

    def select_private(self, vid):
        return {"checked": True, "button": "Save"}  # no dialog: nothing is chosen before save_private

    def discard(self):
        return "api"

    def save_private(self, vid):
        self.call(self.api.set_visibility, vid, "private", altered_content=self.altered(vid))
        self.saved = True
        return "Visibility Private"


def make_driver():
    fake = os.environ.get("RETIRE_FAKE")
    if fake:
        return FakeDriver(fake)
    return ApiDriver() if API else StudioDriver()


# ---- one run -------------------------------------------------------------------------------------------------------------------------
def new_result(vid, mode):
    blank = {"state": None, "date": None, "time": None}
    return {"ok": False, "video": vid, "mode": mode, "driver": DRIVER_VERSION, "which": None, "before": dict(blank), "after": dict(blank), "refused": None, "note": "", "clicked_save": False}


def emit(out, code):
    print(json.dumps(out, ensure_ascii=False), flush=True)
    return code


def refuse(out, why, code=2):
    out["refused"] = why
    out["note"] = why
    return code


def view_of(card):
    return {"state": classify_state(card.get("text")), "date": norm_ws(card.get("date")) or None, "time": norm_ws(card.get("time")) or None}


def differences(before, after):
    return [k for k in ("state", "date", "time") if not same_text(before[k], after[k])]


def write_alert(vid, out, diff):
    b, a = out["before"], out["after"]
    write_text(ALERT, "\n".join([
        "# ALERT: studio_retire.py --dry-run CHANGED a video",
        "",
        f"- when (UTC): {iso(now_utc())}",
        f"- video: {vid} (https://studio.youtube.com/video/{vid}/edit)",
        f"- driver version: {DRIVER_VERSION}",
        f"- before: state {b['state']!r}, date {b['date']!r}, time {b['time']!r}",
        f"- after a fresh page load: state {a['state']!r}, date {a['date']!r}, time {a['time']!r} (changed: {', '.join(diff)})",
        f"- the dry-run opened the Visibility dialog, selected Private and closed the dialog ({out.get('closed_by')}) without pressing any Save",
        "",
        "What to do: look at the video in Studio. If it is no longer Scheduled at its slot, put it back (bin/studio_reschedule.py <job> \"<slot>\", then bin/studio_schedule.py to read it back).",
        f"The dry-run gate of driver {DRIVER_VERSION} is closed again; no real run is allowed until the driver is fixed, DRIVER_VERSION is bumped and a new --dry-run passes.",
        "",
    ]))


def changed_video(vid, out, diff):
    out["note"] = "DRY-RUN CHANGED THE VIDEO: " + ", ".join(f"{k} {out['before'][k]!r} -> {out['after'][k]!r}" for k in diff)
    print(out["note"], file=sys.stderr, flush=True)
    try:
        write_alert(vid, out, diff)
    except OSError as exc:
        print(f"(could not write {ALERT}: {exc})", file=sys.stderr, flush=True)
    return 1


def flow(drv, args, vid, clock, out, ctx):
    dry = args.dry_run
    opening = getattr(drv, "opening", "opening Studio's edit page of")
    log(f"{out['mode']}: {opening} {vid}")
    drv.open_edit(vid)
    drv.shot(vid, "open")
    card = drv.read_card()
    before = ctx["before"] = out["before"] = view_of(card)
    raw = norm_ws(card.get("text"))[:80]
    if before["state"] == "Private":
        out.update(ok=True, already=True, after=dict(before), note="already Private: nothing to do" + (" (a dry-run of it proves nothing about the driver: the dry-run gate is NOT opened)" if dry else ""))
        return 0
    if before["state"] != "Scheduled":
        return refuse(out, f"Studio's Visibility card reads {raw!r} ({before['state']}): only a Scheduled upload is retired; nothing was touched")
    slot = parse_slot(before["date"], before["time"])
    if slot is None:
        return refuse(out, f"the scheduled slot cannot be read from Studio (date {before['date']!r}, time {before['time']!r}): not touching it")
    lead = slot - clock()  # the clock of this very moment: the browser may have taken minutes to get here
    if lead < timedelta(minutes=MIN_LEAD_MIN):
        when = "is in the past" if lead <= timedelta(0) else f"is only {int(lead.total_seconds() // 60)} minutes away"
        return refuse(out, f"the slot ({before['date']} {before['time']}) {when}: it could publish while we work (at least {MIN_LEAD_MIN} minutes are needed); nothing was touched")

    log(getattr(drv, "choosing", "opening the Visibility dialog and choosing Private"))
    ctx["selected"] = True
    picked = drv.select_private(vid)
    out["dialog_button"] = picked.get("button")
    problem = None if picked.get("checked") else "the PRIVATE radio does not read selected after clicking it"
    problem = problem or bad_dialog_label(picked.get("button"))
    if problem:
        raise RetireError(problem + ": nothing was saved")

    if dry:
        out["closed_by"] = drv.discard()
        drv.shot(vid, "closed")
        drv.reload()
        after = out["after"] = view_of(drv.read_card())
        drv.shot(vid, "after")
        diff = differences(before, after)
        if diff:
            ctx["changed"] = True
            return changed_video(vid, out, diff)
        out.update(ok=True, note=getattr(drv, "dry_note", None) or f"dry-run: Private was selected (button {picked.get('button')!r}), the dialog was closed without saving ({out['closed_by']}), the page was reloaded: state, date and time are unchanged")
        return 0

    if switched_off():
        drv.discard()
        return refuse(out, "switched off while it was running (daily/NO-REPLACE): the dialog was closed without saving", 3)
    ctx["saved"] = out["clicked_save"] = True  # from here on the video may change
    log(getattr(drv, "saving", "pressing Save"))
    drv.save_private(vid)
    drv.shot(vid, "saved")
    drv.reload()
    after = out["after"] = view_of(drv.read_card())
    drv.shot(vid, "after")
    if after["state"] != "Private":
        shows = getattr(drv, "shows", "after a fresh page load Studio's card reads")
        raise RetireError(f"{shows} {after['state']!r}, not Private")
    read = getattr(drv, "readback", "saved and read back after a fresh page load")
    out.update(ok=True, note=("rolled back: the replacement upload is Private" if out["which"] == "new" else "retired: the old upload is Private") + f", {read}")
    return 0


def recheck_unchanged(drv, vid, out, ctx):
    """a dry-run that failed after the dialog was opened: look at the video once more on a fresh page, so that a change (which a dry-run must never make) is not missed. Best effort; None when it cannot be read"""
    try:
        drv.reload()
        out["after"] = view_of(drv.read_card())
    except Exception:  # noqa: BLE001
        return None
    return differences(ctx["before"], out["after"])


def execute(drv, args, vid, clock, out):
    ctx = {"selected": False, "before": None, "saved": False, "changed": False}
    try:
        code = flow(drv, args, vid, clock, out, ctx)
    except SignedOut as exc:
        out["note"] = f"STOP: signed out, or a captcha / verification prompt ({exc}). Nothing was changed by this tool; the owner runs `{getattr(drv, 'login_hint', 'ytauto login')}`"
        code = 4
    except Exception as exc:  # noqa: BLE001 - Studio's pages change: any failure is a record, not a traceback
        first = (str(exc).splitlines() or [""])[0][:300]
        out["note"] = first if isinstance(exc, RetireError) else f"{type(exc).__name__}: {first}"
        try:
            drv.shot(vid, "failed")
        except Exception:  # noqa: BLE001
            pass
        code = 1
        if args.dry_run and ctx["selected"]:
            diff = recheck_unchanged(drv, vid, out, ctx)
            if diff:
                ctx["changed"] = True
                code = changed_video(vid, out, diff)
    if ctx["saved"] and code != 0:
        out["note"] += " | the Save was pressed, so the video may be Private already: run the tool again (an already Private video counts as done)"
    return code, ctx["changed"]


def cmd_run(args):
    fixed = parse_iso(args.now) if args.now else None
    clock = (lambda: fixed) if fixed else now_utc  # --now is the tests' clock
    mode = "dry-run" if args.dry_run else "real"
    vid = video_id(args.video)
    out = new_result(vid or args.video, mode)
    if os.environ.get("RETIRE_FAKE") and not scratch_home():  # a RETIRE_FAKE left in some shell must never open the real gate or pretend that a real upload was retired
        return emit(out, refuse(out, "RETIRE_FAKE (the fake Studio of the tests) is set but DAILY_HOME is not a scratch directory: the fake only runs against a relocated daily/, so that it can never write the real state file; nothing was touched"))
    if switched_off():
        return emit(out, refuse(out, "switched off: daily/NO-REPLACE exists or DAILY_NO_REPLACE=1; nothing was touched", 3))
    if vid is None:
        return emit(out, refuse(out, f"{args.video!r} is not a YouTube video id"))
    if not args.dry_run:
        which, detail = check_journal(args.journal or DEFAULT_JOURNAL, vid)
        if which is None:
            return emit(out, refuse(out, detail))
        out["which"] = which  # "old": an old upload that is replaced; "new": a replacement that is rolled back
        st = load_state()
        if breaker_open(st):
            return emit(out, refuse(out, f"the breaker is open: {st['breaker']['fails_in_a_row']} real runs failed in a row; fix the cause, then run --reset", 3))
        if not dry_gate_open(st):
            return emit(out, refuse(out, f"no successful --dry-run of driver {DRIVER_VERSION} yet: run it with --dry-run on a Scheduled upload first", 3))
    driver = None
    try:
        driver = make_driver()
        with driver as drv:
            code, changed = execute(drv, args, vid, clock, out)
            try:
                record_run(vid, mode, code, out, changed, clock())
            except Exception as exc:  # noqa: BLE001 - the answer matters more than the history
                log(f"could not write {STATE}: {exc}")
    except Busy as exc:
        out["note"] = f"the robot is busy ({exc}): try again in a minute"
        return emit(out, 75)
    except SignedOut as exc:  # the channel check of the driver found no session
        out["note"] = f"STOP: signed out, or a captcha / verification prompt ({exc}). Nothing was changed by this tool; the owner runs `{getattr(driver, 'login_hint', 'ytauto login')}`"
        return emit(out, 4)
    except Exception as exc:  # noqa: BLE001 - no browser session could be started (wrong python, a missing module, a browser that will not start)
        out["note"] = f"could not run: {type(exc).__name__}: {(str(exc).splitlines() or [''])[0][:300]}"
        return emit(out, 1)
    return emit(out, code)


def cmd_status():
    st = load_state()
    gate = st["dry_runs"].get(DRIVER_VERSION)
    gate_txt = f"passed on {gate.get('video')} at {gate.get('ok_utc')}" if dry_gate_open(st) else "NOT YET (run --dry-run on a Scheduled upload first)"
    last = st["attempts"][-1] if st["attempts"] else None
    last_txt = f"{last.get('mode')} {'ok' if last.get('ok') else 'FAILED'} {last.get('video')} at {last.get('utc')}" if isinstance(last, dict) else "none yet"
    fails = st["breaker"]["fails_in_a_row"]
    breaker = f"OPEN after {fails} failed real runs in a row (fix the cause, then --reset)" if breaker_open(st) else f"closed ({fails} failed real run(s) in a row)"
    print(f"retire: {'SWITCHED OFF' if switched_off() else 'on'}; driver {DRIVER_VERSION}; dry-run: {gate_txt}; last: {last_txt}; breaker: {breaker}")
    return 0


def cmd_reset():
    st = load_state()
    st["breaker"] = {"fails_in_a_row": 0}
    write_json(STATE, st)
    print(json.dumps({"reset": True, "breaker": st["breaker"]}))
    return 0


class Parser(argparse.ArgumentParser):
    def error(self, message):
        out = new_result(None, None)
        sys.exit(emit(out, refuse(out, f"usage: {message}")))


def main(argv=None):
    ap = Parser(description="Retire an old, never-public upload: set its Visibility to Private in Studio")
    ap.add_argument("video", nargs="?", help="the YouTube id of the upload to retire: an old upload, or a replacement whose journal piece is in state rollback (an id that starts with '-' is fine)")
    ap.add_argument("--dry-run", action="store_true", help="open the dialog, select Private, close it WITHOUT saving, reload and prove nothing changed")
    ap.add_argument("--journal", metavar="PATH", help="the replace journal (default daily/replace.json)")
    ap.add_argument("--status", action="store_true", help="one status line (no browser)")
    ap.add_argument("--reset", action="store_true", help="forget the failure breaker (no browser)")
    ap.add_argument("--now", help=argparse.SUPPRESS)  # test clock (ISO time)
    args = ap.parse_args(dash_ids(sys.argv[1:] if argv is None else argv, ap))  # an id that starts with '-' (the Ladybird video) is a value, not an option
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))  # a `timeout` must still close the browser and release the robot lock
    if args.status:
        return cmd_status()
    if args.reset:
        return cmd_reset()
    if not args.video:
        ap.error("give the video id of the old upload (or --status / --reset)")
    return cmd_run(args)


if __name__ == "__main__":
    sys.exit(main())
