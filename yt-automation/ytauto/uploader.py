"""Upload one video through YouTube Studio in a real, signed-in Chrome window (Playwright).

The browser uses a dedicated profile folder. You sign in once with `ytauto login`; this module
never types credentials. If Google asks for a sign-in or a verification check, the upload stops
with NeedsLogin so a person can deal with it.

YouTube Studio's markup changes from time to time. Every selector lives in SEL below, each with
fallbacks, so a UI change is a one-line fix. Failed steps save a screenshot into the job folder.
"""

from __future__ import annotations

import logging
import os
import re
import shutil
import subprocess
import time
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Iterator
from zoneinfo import ZoneInfo

from . import studio

log = logging.getLogger(__name__)

SEL = {
    "file_input": ['input[type="file"]'],
    "title": ["#title-textarea #textbox", "ytcp-social-suggestions-textbox#title-textarea #textbox"],
    "description": ["#description-textarea #textbox", "ytcp-social-suggestions-textbox#description-textarea #textbox"],
    "not_for_kids": ['tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]', '[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]'],
    "for_kids": ['tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_MFK"]', '[name="VIDEO_MADE_FOR_KIDS_MFK"]'],
    "show_more": ["#toggle-button", "ytcp-button#toggle-button"],
    "tags_input": ["#tags-container #text-input", 'input[aria-label="Tags"]', "ytcp-free-text-chip-bar #text-input"],
    "thumbnail_button": ['button#select-button[aria-label="Upload file"]',
                         "ytcp-thumbnails-compact-editor-uploader #select-button",
                         "ytcp-thumbnail-uploader #select-button", "#select-button:has-text('Upload file')"],
    "thumbnail_input": ["ytcp-thumbnails-compact-editor-uploader input[type=file]", "#file-loader",
                        "ytcp-thumbnail-uploader input[type=file]"],
    "altered_yes": ['tp-yt-paper-radio-button[name="VIDEO_HAS_ALTERED_CONTENT_YES"]',
                    '[name="VIDEO_HAS_ALTERED_CONTENT_YES"]'],
    "next": ["#next-button"],
    "visibility_radio": 'tp-yt-paper-radio-button[name="{name}"], [name="{name}"][role="radio"]',
    "schedule_expand": ["#second-container-expand-button"],
    "date_trigger": ["#datepicker-trigger", "ytcp-text-dropdown-trigger#datepicker-trigger"],
    "date_input": ["ytcp-date-picker tp-yt-paper-input input", "ytcp-date-picker input"],
    "time_input": ["#time-of-day-container tp-yt-paper-input input", "#time-of-day-container input"],
    "progress": ["ytcp-video-upload-progress .progress-label", "span.progress-label", ".progress-label"],
    "video_link": ["span.video-url-fadeable a", "a.ytcp-video-info", "ytcp-video-info a[href*='youtu']"],
    "done": ["#done-button"],
    # Only the confirmation dialogs' own buttons: a bare "#close-button" would also match the upload dialog's X.
    "close_dialog": ["ytcp-video-share-dialog #close-button", "ytcp-uploads-still-processing-dialog #close-button"],
    "share_dialog": ["ytcp-video-share-dialog"],
    "processing_dialog": ["ytcp-uploads-still-processing-dialog"],
    "upload_dialog": ["ytcp-uploads-dialog"],
    "error_text": ["ytcp-uploads-dialog .error-area", "ytcp-uploads-dialog #error-message"],
    # A draft opens as a full page; this button starts the usual upload wizard on top of it.
    "review_publish": ["#review-and-publish", "ytcp-button#review-and-publish"],
    # Studio's Content list.
    "row": "ytcp-video-row",
    "row_title": "a#video-title",
    "edit_draft": [".edit-draft-button", "ytcp-button.edit-draft-button"],
    "next_page": ["ytcp-table-footer #navigate-after", 'ytcp-table-footer [aria-label="Navigate to the next page"]'],
    "list_empty": re.compile(r"No (content|videos|shorts|results)", re.I),
    # One entry of YouTube's channel switcher (name, @handle, subscribers).
    "switcher_item": "ytd-account-item-renderer",
    # The headers of the Content list's tabs, by CONTENT_TABS name.
    "content_tab": {"upload": "#video-list-uploads-tab", "short": "#video-list-shorts-tab"},
}

LIMIT_PATTERNS = re.compile(r"daily upload limit|upload limit reached|limit reached", re.I)
# What Studio's confirmation dialog says after the final click: "Video published", "Video scheduled", ...
CONFIRMED = re.compile(r"video\s+(published|scheduled|saved|updated)|\b(published|scheduled)\b", re.I)
# The confirmation as a dialog's own first words. Studio's share dialog is a custom element that Playwright may not
# count as visible, so the broader dialog scan below matches on this stricter form.
CONFIRMED_HEAD = re.compile(r"^\s*video\s+(published|scheduled|saved|updated)\b", re.I)
# Clicking Schedule/Publish while Studio is still running its content checks opens this notice instead of confirming.
STILL_CHECKING = re.compile(r"still checking your content", re.I)
# The wizard's footer label while the file is uploading, processing or being checked.
CHECKS_BUSY = re.compile(r"uploading|processing|checking|\d+\s*%|queued|waiting|starting|preparing", re.I)

STUDIO_ORIGIN = "https://studio.youtube.com"
UPLOAD_URL = "https://www.youtube.com/upload"  # leads to the Studio page of the ACTIVE channel (see _active_channel)
CHANNEL_TIMEOUT_S = 30
SWITCHER_URL = "https://www.youtube.com/channel_switcher"
SWITCH_TIMEOUT_MS = 30_000
SWITCH_PAUSE_MS = 3000  # after picking a channel, before looking where the browser went
PAGE_CHANNEL_JS = "() => (window.ytcfg && window.ytcfg.data_ && window.ytcfg.data_.CHANNEL_ID) || null"
CONTENT_TABS = ("short", "upload")  # Studio's names for the Shorts and Videos tabs of the Content list
LIST_PAUSE_MS = 1500  # let Studio start rendering the Content list before looking at it
LIST_STEADY_S = 1.5  # the list counts as loaded once its row count has stopped changing this long
UPLOAD_POLL_S = 5.0  # how often the upload's progress label is read
DRAFT_IDLE_S = 8.0  # a draft's wizard that shows no progress label this long has nothing left to upload
STEP_PAUSE_MS = 800  # let the wizard settle after each Next
CLOSE_PAUSE_MS = 2000  # let Studio finish saving after its confirmation dialog is closed

# One-time Studio popups that cover the page. Only these are dismissed, and only with a harmless button.
INTERSTITIALS = [
    ("Welcome to YouTube Studio", re.compile(r"^(Continue|Got it)$", re.I)),
]


class NeedsLogin(RuntimeError):
    """The browser profile is signed out or Google wants a verification step."""


class UploadError(RuntimeError):
    pass


class WrongChannel(RuntimeError):
    """The browser is not on our channel (or which one it is on cannot be told) and could not be switched back.
    Nothing was written; try again later."""


class UploadUnconfirmed(UploadError):
    """The final Publish/Schedule/Save click was made, but Studio never confirmed it.

    The video may already be in Studio (as a draft, scheduled or live), so it must not be uploaded again.
    The message names the screenshots and the page dump saved for a post-mortem."""

    def __init__(self, message: str, evidence: list | None = None):
        self.evidence = [str(path) for path in (evidence or []) if path]
        super().__init__(message + (f" [evidence: {', '.join(self.evidence)}]" if self.evidence else ""))


def debug_shots() -> bool:
    """YTAUTO_DEBUG_SHOTS=1 saves a screenshot after every step, not just after a failure."""
    return os.environ.get("YTAUTO_DEBUG_SHOTS") == "1"


def _shot(page, shots: Path, name: str, *, stamp: bool = False) -> Path | None:
    """Save a full-page screenshot into the job folder; a clock stamp keeps each attempt's evidence. Never raises."""
    try:
        shots.mkdir(parents=True, exist_ok=True)
        path = shots / (f"{name}-{time.strftime('%H%M%S')}.png" if stamp else f"{name}.png")
        page.screenshot(path=str(path), full_page=True)
        return path
    except Exception as exc:  # noqa: BLE001 - evidence is best effort
        log.warning("could not save screenshot %s: %s", name, exc)
        return None


def _launch(pw, cfg: dict, profile_dir: Path, tz: ZoneInfo, headless: bool | None = None):
    stop = Path.home() / "YOUTUBE-STOPPED"
    if stop.exists() and Path(profile_dir).name == "browser-profile":
        raise RuntimeError("YouTube automation is stopped: " + stop.read_text(encoding="utf-8").strip())
    profile_dir.mkdir(parents=True, exist_ok=True)
    kwargs = dict(
        user_data_dir=str(profile_dir),
        headless=cfg["headless"] if headless is None else headless,
        slow_mo=int(cfg.get("slow_mo_ms") or 0),
        locale="en-US",
        timezone_id=str(tz.key),
        viewport={"width": 1400, "height": 900},
        accept_downloads=False,
    )
    channel = cfg.get("browser_channel")
    if channel:
        kwargs["channel"] = channel
    return pw.chromium.launch_persistent_context(**kwargs)


def browser_executable(channel: str | None) -> str:
    """Path of the installed Chrome (or Edge) that Playwright's `channel` option would use."""
    local = os.environ.get("LOCALAPPDATA", "")
    candidates = {
        "msedge": [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                   r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"],
    }.get(channel or "chrome", [r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                                r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                                os.path.join(local, r"Google\Chrome\Application\chrome.exe")])
    for path in candidates:
        if os.path.isfile(path):
            return path
    found = shutil.which("msedge" if channel == "msedge" else "chrome")
    if found:
        return found
    raise RuntimeError(f"could not find the {channel or 'chrome'} browser executable")


AUTH_COOKIES = {"SID", "SAPISID", "LOGIN_INFO"}


def is_signed_in(cfg: dict, profile_dir: Path, tz: ZoneInfo) -> bool:
    """Check the automation profile headlessly: session cookies exist and Studio does not bounce to sign-in.

    Headless Studio does not always redirect on to /channel/<id>, so the check only looks for the
    sign-in bounce rather than for the dashboard URL.
    """
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        ctx = _launch(pw, cfg, profile_dir, tz, headless=True)
        try:
            names = {c["name"] for c in ctx.cookies()
                     if c["domain"].endswith((".google.com", ".youtube.com"))}
            if not AUTH_COOKIES <= names:
                return False
            page = ctx.pages[0] if ctx.pages else ctx.new_page()
            page.goto("https://studio.youtube.com", wait_until="domcontentloaded")
            page.wait_for_timeout(5000)
            return "accounts.google.com" not in page.url
        finally:
            ctx.close()


def login(cfg: dict, profile_dir: Path, tz: ZoneInfo) -> bool:
    """Open plain Chrome on the automation profile, wait for the person to sign in and close it.

    The browser runs with no automation attached, because Google often refuses sign-in in a
    browser that Playwright controls. Uploads later reuse the session saved in the profile.
    """
    profile_dir.mkdir(parents=True, exist_ok=True)
    exe = browser_executable(cfg.get("browser_channel"))
    proc = subprocess.Popen([exe, f"--user-data-dir={profile_dir}", "--no-first-run",
                             "--no-default-browser-check", "--new-window", "https://studio.youtube.com"])
    print("Sign in to YouTube in the opened window. Close the window when Studio shows your channel.")
    proc.wait()
    time.sleep(2)  # let Chrome finish writing cookies
    return is_signed_in(cfg, profile_dir, tz)


def _first(page, names: list[str], timeout_ms: int, state: str = "visible"):
    """Return the first locator from `names` that reaches `state` within the shared timeout."""
    deadline = time.monotonic() + timeout_ms / 1000
    last_exc = None
    while time.monotonic() < deadline:
        for sel in names:
            loc = page.locator(sel).first
            try:
                loc.wait_for(state=state, timeout=1500)
                return loc
            except Exception as exc:  # noqa: BLE001 - try the next fallback
                last_exc = exc
    raise UploadError(f"none of {names} became {state}: {last_exc}")


def _check_signed_in(page) -> None:
    url = page.url
    if "accounts.google.com" in url or "/signin" in url or "ServiceLogin" in url:
        raise NeedsLogin("YouTube is signed out in the automation profile; run `ytauto login`")
    if "/challenge" in url or "/sorry/" in url or "recaptcha" in url:
        raise NeedsLogin("Google asked for a verification step; open `ytauto login` and complete it yourself")


def _dismiss_interstitials(page) -> None:
    for text, button in INTERSTITIALS:
        dialog = page.locator("[role=dialog]:visible", has_text=text)
        if dialog.count():
            log.info("dismissing Studio popup: %s", text)
            dialog.get_by_role("button", name=button).first.click()
            page.wait_for_timeout(1000)


def _set_text(page, box, text: str, multiline: bool) -> None:
    box.click()
    page.keyboard.press("Control+A")
    page.keyboard.press("Delete")
    if multiline:
        lines = text.split("\n")
        for i, line in enumerate(lines):
            if line:
                page.keyboard.insert_text(line)
            if i < len(lines) - 1:
                page.keyboard.press("Enter")
    else:
        page.keyboard.insert_text(text)


def _progress_text(page) -> str:
    for sel in SEL["progress"]:
        loc = page.locator(sel).first
        try:
            if loc.count():
                return (loc.inner_text(timeout=2000) or "").strip()
        except Exception:  # noqa: BLE001
            continue
    return ""


def _wait_upload_finished(page, timeout_s: float, draft: bool = False) -> str:
    """Block until the file has finished transferring. Closing the browser earlier would cancel the upload.

    A draft's wizard shows no progress label once its file is in; `draft` accepts that instead of waiting
    for a label that never comes."""
    start = time.monotonic()
    deadline = start + timeout_s
    last = ""
    while time.monotonic() < deadline:
        text = _progress_text(page)
        if text != last:
            log.info("studio progress: %s", text)
            last = text
        if LIMIT_PATTERNS.search(text):
            raise UploadError(f"YouTube refused the upload: {text}")
        if text and not re.search(r"uploading|\d+\s*%|queued|waiting|starting|preparing", text, re.I):
            return text
        if draft and not text and time.monotonic() - start >= DRAFT_IDLE_S:
            return "draft: no upload in progress"
        time.sleep(1 if draft else UPLOAD_POLL_S)
    raise UploadError(f"upload did not finish within {timeout_s:.0f}s (last status: {last!r})")


def _wait_checks(page, timeout_s: float) -> str:
    """After the file is in: wait until the wizard's footer label stops saying uploading / processing / checking.

    Studio answers a Schedule or Publish click made earlier with its 'still checking your content' notice and does
    not schedule the video. An empty label (a draft that has nothing running) or the timeout ends the wait without
    an error: the final click and its confirmation check decide what happens next."""
    start = time.monotonic()
    last = ""
    while time.monotonic() - start < timeout_s:
        text = _progress_text(page)
        if text != last:
            log.info("studio progress: %s", text)
            last = text
        if LIMIT_PATTERNS.search(text):
            raise UploadError(f"YouTube refused the upload: {text}")
        if text and not CHECKS_BUSY.search(text):
            return text
        if not text and time.monotonic() - start >= DRAFT_IDLE_S:
            return "no progress label: nothing is running"
        time.sleep(UPLOAD_POLL_S)
    log.warning("studio still shows %r after %.0f s: continuing with the final click", last, timeout_s)
    return last


def _studio_date(dt: datetime) -> str:
    return f"{dt.strftime('%b')} {dt.day}, {dt.year}"


def _studio_time(dt: datetime) -> str:
    hour = dt.hour % 12 or 12
    return f"{hour}:{dt.minute:02} {'AM' if dt.hour < 12 else 'PM'}"


def _set_thumbnail(page, path: Path, timeout_ms: int) -> None:
    # Studio shows a "?" help badge on the Upload file tile (and hides it) depending on whether the
    # channel may use custom thumbnails. A visible badge means the channel is not verified yet.
    badge = page.locator("#select-tooltip-icon:not([hidden])").locator("visible=true")
    if badge.count():
        raise UploadError("custom thumbnails are not enabled for this channel yet; verify the channel "
                          "with a phone number at https://www.youtube.com/verify")
    button = None
    for sel in SEL["thumbnail_button"]:
        loc = page.locator(sel).locator("visible=true").first
        if loc.count():
            button = loc
            break
    if button is not None:
        try:
            with page.expect_file_chooser(timeout=min(timeout_ms, 20_000)) as chooser:
                button.click()
        except Exception as exc:  # noqa: BLE001
            raise UploadError("Studio did not open a file picker for the thumbnail; custom thumbnails usually "
                              "need a phone-verified channel (https://www.youtube.com/verify)") from exc
        chooser.value.set_files(str(path))
    else:
        _first(page, SEL["thumbnail_input"], timeout_ms, state="attached").set_input_files(str(path))
    page.wait_for_timeout(2500)


def _mark_altered_content(scope, timeout_ms: int) -> None:
    """Answer YouTube's "Altered content" question with Yes (realistic synthetic voice or visuals)."""
    for sel in SEL["altered_yes"]:
        loc = scope.locator(sel).locator("visible=true").first
        if loc.count():
            loc.click()
            return
    # Fallback by label text, in case the radio's name attribute changes.
    section = scope.locator("xpath=//*[contains(normalize-space(text()), 'Altered content')]"
                            "/ancestor::*[.//tp-yt-paper-radio-button][1]").first
    section.wait_for(state="visible", timeout=timeout_ms)
    section.locator("tp-yt-paper-radio-button", has_text=re.compile(r"^\s*Yes")).first.click()


def _soft(page, shots: Path, name: str, warnings: list[str] | None, fn) -> None:
    """Run an optional step; on failure save a screenshot and record a warning instead of failing."""
    try:
        fn()
    except Exception as exc:  # noqa: BLE001
        log.warning("optional step %s failed: %s", name, exc)
        try:
            page.screenshot(path=str(shots / f"warning-{name}.png"), full_page=True)
        except Exception:  # noqa: BLE001
            pass
        if warnings is not None:
            warnings.append(f"{name} was not set automatically ({str(exc).splitlines()[0][:120]})")


@contextmanager
def _step(page, shots: Path, name: str) -> Iterator[None]:
    log.info("studio step: %s", name)
    try:
        yield
    except (NeedsLogin, UploadUnconfirmed, WrongChannel):
        raise
    except Exception as exc:
        _shot(page, shots, f"failed-{name}")
        raise UploadError(f"step '{name}' failed: {exc}") from exc
    if debug_shots():
        _shot(page, shots, f"step-{time.strftime('%H%M%S')}-{name}")


def video_id(url: str) -> str:
    match = re.search(r"(?:youtu\.be/|v=|/video/|/shorts/)([\w-]{11})", url)
    if not match:
        raise ValueError(f"no YouTube video id in {url!r}")
    return match.group(1)


def set_visibility(url: str, visibility: str, *, cfg: dict, profile_dir: Path, tz: ZoneInfo,
                   shots_dir: Path) -> str:
    """Change an uploaded video's visibility right now (e.g. private or scheduled -> public).

    Returns the visibility label Studio shows after saving.
    """
    from playwright.sync_api import sync_playwright

    step_ms = int(cfg["step_timeout_seconds"]) * 1000
    edit_url = f"https://studio.youtube.com/video/{video_id(url)}/edit"
    with sync_playwright() as pw:
        ctx = _launch(pw, cfg, profile_dir, tz)
        ctx.set_default_timeout(step_ms)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        try:
            with _step(page, shots_dir, "open-edit"):
                ensure_channel(page, cfg)
                page.goto(edit_url, wait_until="domcontentloaded")
                _check_signed_in(page)
                _first(page, SEL["title"], step_ms)
                page.wait_for_timeout(2000)
                _dismiss_interstitials(page)
                check_page_channel(page, cfg)

            with _step(page, shots_dir, "choose-visibility"):
                page.locator("ytcp-video-metadata-visibility").first.click()
                page.wait_for_timeout(1500)
                radio = page.locator(SEL["visibility_radio"].format(name=visibility.upper())).locator("visible=true")
                if not radio.count():
                    # Scheduled videos open with "Schedule" expanded and "Save or publish" collapsed.
                    page.get_by_text("Save or publish", exact=True).locator("visible=true").first.click()
                    page.wait_for_timeout(1000)
                radio.first.click()
                page.locator("#save-button").locator("visible=true").first.click()

            with _step(page, shots_dir, "save-edit"):
                page.locator("#save").locator("visible=true").first.click()
                page.wait_for_timeout(4000)
                page.reload(wait_until="domcontentloaded")
                _first(page, SEL["title"], step_ms)
                page.wait_for_timeout(2000)
                shown = page.locator("ytcp-video-metadata-visibility #content").first.inner_text().strip()
                if visibility.lower() not in shown.lower():
                    raise UploadError(f"Studio still shows {shown!r}")
            log.info("visibility of %s is now %s", url, shown)
            return shown
        finally:
            try:
                ctx.close()
            except Exception:  # noqa: BLE001
                pass


def set_thumbnail(url: str, image: Path, *, cfg: dict, profile_dir: Path, tz: ZoneInfo, shots_dir: Path) -> None:
    """Upload a custom thumbnail to an already uploaded video and save."""
    from playwright.sync_api import sync_playwright

    step_ms = int(cfg["step_timeout_seconds"]) * 1000
    edit_url = f"https://studio.youtube.com/video/{video_id(url)}/edit"
    with sync_playwright() as pw:
        ctx = _launch(pw, cfg, profile_dir, tz)
        ctx.set_default_timeout(step_ms)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        try:
            with _step(page, shots_dir, "open-edit"):
                ensure_channel(page, cfg)
                page.goto(edit_url, wait_until="domcontentloaded")
                _check_signed_in(page)
                _first(page, SEL["title"], step_ms)
                page.wait_for_timeout(2000)
                _dismiss_interstitials(page)
                check_page_channel(page, cfg)
            with _step(page, shots_dir, "thumbnail"):
                _set_thumbnail(page, image, step_ms)
            with _step(page, shots_dir, "save-edit"):
                save = page.locator("#save").locator("visible=true").first
                save.click()
                # Studio greys the Save button out again once the change is stored.
                for _ in range(30):
                    page.wait_for_timeout(1000)
                    if save.get_attribute("aria-disabled") == "true":
                        break
                else:
                    raise UploadError("Studio still shows unsaved changes 30 s after Save")
        finally:
            try:
                ctx.close()
            except Exception:  # noqa: BLE001
                pass


def set_details(url: str, title: str, description: str, *, cfg: dict, profile_dir: Path, tz: ZoneInfo,
                shots_dir: Path) -> None:
    """Replace an uploaded video's title and description in Studio and save."""
    from playwright.sync_api import sync_playwright

    step_ms = int(cfg["step_timeout_seconds"]) * 1000
    edit_url = f"https://studio.youtube.com/video/{video_id(url)}/edit"
    with sync_playwright() as pw:
        ctx = _launch(pw, cfg, profile_dir, tz)
        ctx.set_default_timeout(step_ms)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        try:
            with _step(page, shots_dir, "open-edit"):
                ensure_channel(page, cfg)
                page.goto(edit_url, wait_until="domcontentloaded")
                _check_signed_in(page)
                title_box = _first(page, SEL["title"], step_ms)
                page.wait_for_timeout(2000)
                _dismiss_interstitials(page)
                check_page_channel(page, cfg)
            with _step(page, shots_dir, "edit-text"):
                _set_text(page, title_box, title, multiline=False)
                _set_text(page, _first(page, SEL["description"], step_ms), description, multiline=True)
                title_box.click()  # closes the hashtag popup; Escape could close dialogs
                page.wait_for_timeout(500)
            with _step(page, shots_dir, "save-edit"):
                page.locator("#save").locator("visible=true").first.click()
                page.wait_for_timeout(4000)
                page.reload(wait_until="domcontentloaded")
                box = _first(page, SEL["description"], step_ms)
                page.wait_for_timeout(2000)
                norm = lambda s: [ln.strip() for ln in s.splitlines() if ln.strip()]  # noqa: E731
                if norm(box.inner_text()) != norm(description):
                    raise UploadError("Studio did not keep the new description")
        finally:
            try:
                ctx.close()
            except Exception:  # noqa: BLE001
                pass


# ---- Studio's Content list -------------------------------------------------------------------

# Run inside the page for every row: the cells' text stays apart, so a title or description that
# happens to say "public" can never be mistaken for the Visibility cell.
ROW_JS = """row => {
  const q = (sels) => { for (const s of sels) { const el = row.querySelector(s); if (el) return el; } return null; };
  const title = q(['a#video-title', '#video-title']);
  const cell = (sels) => { const el = q(sels); return el ? el.innerText : null; };
  return {
    title: title ? title.textContent : '',
    href: title ? (title.getAttribute('href') || '') : '',
    visibility: cell(['.tablecell-visibility']),
    date: cell(['.tablecell-date']),
    text: row.innerText || '',
  };
}"""


def _visible(scope, names: list[str]):
    """The first locator from `names` that is visible right now (no waiting), else None."""
    for sel in names:
        loc = scope.locator(sel).locator("visible=true").first
        try:
            if loc.count():
                return loc
        except Exception:  # noqa: BLE001 - try the next fallback
            continue
    return None


def studio_channel_id(page, timeout_s: float = 30) -> str:
    """Open Studio and return the id of the channel it lands on. Raises NeedsLogin when signed out."""
    page.goto(STUDIO_ORIGIN, wait_until="domcontentloaded")
    deadline = time.monotonic() + timeout_s
    while True:
        _check_signed_in(page)
        match = re.search(r"/channel/([\w-]+)", page.url)
        if match:
            return match.group(1)
        if time.monotonic() >= deadline:
            raise UploadError(f"could not find the channel id in Studio (stuck on {page.url})")
        page.wait_for_timeout(1000)


# ---- which channel the browser is on ---------------------------------------------------------
# The profile may hold more than one channel of the same Google account, and another user of the profile (which switches
# it to its own channel while it holds the robot's lock) can leave it on the wrong one. Every upload and every other
# Studio write therefore starts with ensure_channel(): nothing is written unless youtube.com/upload leads to OUR channel.


def ensure_channel(page, cfg: dict) -> str | None:
    """Make sure the active channel is cfg["channel_id"] before anything is written, switching back through YouTube's
    channel switcher (to the @handle cfg["channel_handle"]) when it is not. Raises WrongChannel, having written
    nothing, when that fails, and NeedsLogin when signed out. Returns the channel id, or None when no channel_id is
    configured (the guard is off)."""
    want = str(cfg.get("channel_id") or "").strip()
    if not want:
        return None
    got = _active_channel(page)
    if got == want:
        return got
    log.warning("the browser is on channel %s, not %s: switching back", got, want)
    why = ""
    try:
        _switch_channel(page, str(cfg.get("channel_handle") or ""))
    except NeedsLogin:
        raise
    except Exception as exc:  # noqa: BLE001 - whatever went wrong, the channel is read again below
        why = f" (switching failed: {(str(exc).splitlines() or [''])[0][:200]})"
    got = _active_channel(page)
    if got != want:
        raise WrongChannel(f"the browser is on channel {got}, not {want}, and could not be switched back{why}; "
                           "nothing was written; try again in a minute")
    log.info("switched back to channel %s", got)
    return got


def _active_channel(page) -> str:
    """The channel uploads go to: the one youtube.com/upload (where every upload starts) leads to, which follows the
    choice made in YouTube's channel switcher. Studio's own front page is no answer: it shows the account's primary
    channel whatever YouTube is switched to (seen 22 Dec 2026). (A comment is made with youtube.com's own identity,
    which the comment tool checks on the watch page.)"""
    try:
        # the server answers youtube.com/upload with the channel's Studio address at once, long before the page has loaded
        page.goto(UPLOAD_URL, wait_until="commit")
        deadline = time.monotonic() + CHANNEL_TIMEOUT_S
        while True:
            match = re.search(r"studio\.youtube\.com/channel/([\w-]+)", page.url)
            if match:
                try:
                    page.goto("about:blank")  # the Studio page's own redirects must not interrupt the caller's next navigation
                except Exception:  # noqa: BLE001 - the answer is known either way
                    pass
                return match.group(1)
            if time.monotonic() >= deadline:
                _check_signed_in(page)
                raise UploadError(f"youtube.com/upload did not lead to a channel (stuck on {page.url})")
            page.wait_for_timeout(500)
    except NeedsLogin:
        raise
    except Exception as exc:  # noqa: BLE001 - not knowing the channel is not the same as being on it
        raise WrongChannel(f"could not tell which channel the browser is on ({(str(exc).splitlines() or [''])[0][:200]}); "
                           "nothing was written; try again in a minute") from exc


def _switch_channel(page, handle: str) -> None:
    """Pick the channel with this @handle in YouTube's channel switcher."""
    handle = handle.strip().lstrip("@")
    if not handle:
        raise UploadError("uploader.channel_handle is not set")
    page.goto(SWITCHER_URL, wait_until="domcontentloaded")
    _check_signed_in(page)
    items = page.locator(SEL["switcher_item"])
    items.first.wait_for(state="visible", timeout=SWITCH_TIMEOUT_MS)
    exact = re.compile(rf"(?<![\w.@-])@{re.escape(handle)}(?![\w.-])", re.I)
    hits = [i for i in range(items.count()) if exact.search(items.nth(i).inner_text())]
    if len(hits) != 1:
        raise UploadError(f"the channel switcher shows {len(hits)} entries for @{handle}")
    items.nth(hits[0]).click()
    # YouTube switches by passing through a /signin address: let that finish before anything else is opened
    page.wait_for_timeout(SWITCH_PAUSE_MS)
    deadline = time.monotonic() + SWITCH_TIMEOUT_MS / 1000
    while "/signin" in page.url and time.monotonic() < deadline:
        page.wait_for_timeout(500)
    page.wait_for_load_state("load")


def check_page_channel(page, cfg: dict) -> None:
    """The Studio page that is about to be written belongs to our channel (Studio names it in ytcfg): a second lock on
    the door ensure_channel keeps. A page that does not say is left to ensure_channel's answer."""
    want = str(cfg.get("channel_id") or "").strip()
    if not want:
        return
    try:
        got = page.evaluate(PAGE_CHANNEL_JS)
    except Exception:  # noqa: BLE001 - a page that cannot be asked
        return
    if got and got != want:
        raise WrongChannel(f"this Studio page belongs to channel {got}, not {want}; nothing was written; try again in a minute")


def _list_signature(page) -> tuple:
    """Which rows the list shows right now, to notice when the pager has moved on."""
    return tuple(page.locator(SEL["row"]).evaluate_all(
        "rows => rows.map(r => { const a = r.querySelector('a#video-title'); "
        "return a ? a.getAttribute('href') : r.innerText.slice(0, 60); })"))


def _wait_rows(page, timeout_ms: int) -> bool:
    """Wait for the Content list to show its rows, or to say it is empty. False when it never loads."""
    deadline = time.monotonic() + timeout_ms / 1000
    rows = page.locator(SEL["row"])
    last, steady_since = -1, time.monotonic()
    while True:
        count = rows.count()
        now = time.monotonic()
        if count:
            if count != last:
                last, steady_since = count, now
            elif now - steady_since >= LIST_STEADY_S:
                return True
        elif page.get_by_text(SEL["list_empty"]).locator("visible=true").count():
            return True
        if now >= deadline:
            return count > 0
        page.wait_for_timeout(500)


def _on_tab(page, tab: str) -> bool:
    return re.search(rf"/videos/{tab}(?![\w-])", page.url) is not None


def open_content_tab(page, channel: str, tab: str, timeout_ms: int) -> bool:
    """Open one tab of Studio's Content list. True once it shows that tab's rows (or its empty-list message).

    Studio sometimes jumps back to the tab used last after loading another one (seen 22 Dec 2026: the Videos
    address showing the Shorts list, so every Short was listed twice). The wanted tab is then clicked by hand."""
    page.goto(f"{STUDIO_ORIGIN}/channel/{channel}/videos/{tab}", wait_until="domcontentloaded")
    page.wait_for_timeout(LIST_PAUSE_MS)
    _check_signed_in(page)
    _dismiss_interstitials(page)
    loaded = _wait_rows(page, timeout_ms)
    if _on_tab(page, tab):
        return loaded
    log.info("Studio left the %s tab: clicking it", tab)
    try:
        before = _list_signature(page)
        page.locator(SEL["content_tab"][tab]).first.click()
        deadline = time.monotonic() + timeout_ms / 1000
        while before and _list_signature(page) == before and time.monotonic() < deadline:
            page.wait_for_timeout(300)  # the other tab's rows stay until the new ones arrive
    except Exception as exc:  # noqa: BLE001 - the check below reports it
        log.warning("could not click the %s tab: %s", tab, (str(exc).splitlines() or [""])[0][:200])
    return _wait_rows(page, timeout_ms) and _on_tab(page, tab)


def _next_page(page):
    """The enabled 'next page' arrow in the list's footer, or None on the last page."""
    for sel in SEL["next_page"]:
        button = page.locator(sel).first
        try:
            if (button.count() and button.is_visible() and button.get_attribute("aria-disabled") != "true"
                    and button.get_attribute("disabled") is None):
                return button
        except Exception:  # noqa: BLE001 - try the next fallback
            continue
    return None


def _turn_page(page, button, timeout_ms: int) -> bool:
    """Click 'next page' and wait for the next page's rows to show (not merely for the old ones to go)."""
    before = _list_signature(page)
    button.click()
    deadline = time.monotonic() + timeout_ms / 1000
    while time.monotonic() < deadline:
        page.wait_for_timeout(300)
        signature = _list_signature(page)
        if signature and signature != before:
            return _wait_rows(page, max(1000, int((deadline - time.monotonic()) * 1000)))
    return False


def read_rows(page, tab: str, page_no: int, today: date) -> list[studio.Row]:
    dumps = page.locator(SEL["row"]).evaluate_all(f"rows => rows.map({ROW_JS})")
    return [studio.build_row(d, tab=tab, page=page_no, index=i, today=today) for i, d in enumerate(dumps)]


def scan_content_tab(page, channel: str, tab: str, *, today: date, timeout_ms: int, max_pages: int = 40,
                     shots: Path | None = None, deadline: float | None = None) -> tuple[list[studio.Row], str | None]:
    """Every row of one Content tab, page by page. The second value says why the result may be incomplete.

    `deadline` (a time.monotonic() value) stops a scan that runs past the caller's time budget."""
    if not open_content_tab(page, channel, tab, timeout_ms):
        return [], "the list showed no rows (and no empty-list message) in time"
    if shots is not None:
        _shot(page, shots, f"verify-{tab}")
    rows: list[studio.Row] = []
    why: str | None = f"stopped after {max_pages} pages"
    for page_no in range(1, max_pages + 1):
        if deadline is not None and time.monotonic() > deadline:
            raise UploadError("the scan ran out of its time budget")
        rows += read_rows(page, tab, page_no, today)
        button = _next_page(page)
        if button is None:
            why = None
            break
        if not _turn_page(page, button, timeout_ms):
            why = f"the pager did not move on after page {page_no}"
            break
    if not _on_tab(page, tab):  # the rows may be another tab's: better none than wrong ones
        return [], f"Studio left the {tab} tab while it was being read"
    return rows, why


def locate_row(page, channel: str, row: studio.Row, *, today: date, timeout_ms: int):
    """Go back to the list page holding `row`; return its locator once it is confirmed to be the same row."""
    if not open_content_tab(page, channel, row.tab, timeout_ms):
        raise UploadError(f"the {row.tab} list did not load again")
    for _ in range(row.page - 1):
        button = _next_page(page)
        if button is None or not _turn_page(page, button, timeout_ms):
            raise UploadError("could not get back to the list page that holds the row")
    rows = page.locator(SEL["row"])
    if row.video_id:
        loc = rows.filter(has=page.locator(f'{SEL["row_title"]}[href*="/video/{row.video_id}/"]'))
    else:
        loc = rows.nth(row.index)
    if loc.count() != 1:
        raise UploadError(f"the row {row.title!r} is gone or no longer unique")
    now = studio.build_row(loc.evaluate(ROW_JS), tab=row.tab, page=row.page, index=row.index, today=today)
    if now.title != row.title or now.state != row.state:
        raise UploadError(f"the row changed under us: it was {row.label()}, it is now {now.label()}")
    return loc


def _click_edit_draft(row) -> None:
    row.hover()
    for sel in SEL["edit_draft"]:
        button = row.locator(sel).first
        if button.count():
            button.click()
            return
    button = row.get_by_text("Edit draft", exact=False).first
    if not button.count():
        raise UploadError("the row has no 'Edit draft' button")
    button.click()


def _wizard(page):
    """Where the wizard's controls live: its dialog when one is open (a draft's full page has the same fields
    behind it), else the whole page."""
    dialog = page.locator(f"{SEL['upload_dialog'][0]}:visible").first
    try:
        return dialog if dialog.count() else page
    except Exception:  # noqa: BLE001
        return page


def _enter_wizard(page, timeout_ms: int) -> None:
    """After 'Edit draft', Studio shows either the upload wizard or a full page with 'Review and publish'.
    Leave the wizard open on its first step."""
    deadline = time.monotonic() + timeout_ms / 1000
    while time.monotonic() < deadline:
        _check_signed_in(page)
        if _visible(_wizard(page), SEL["next"]) is not None:  # already open; a button behind it must not be clicked
            return
        review = _visible(page, SEL["review_publish"])
        if review is not None:
            review.click()
            _first(_wizard(page), SEL["next"], timeout_ms)
            return
        page.wait_for_timeout(500)
    raise UploadError("Studio showed neither the upload wizard nor a 'Review and publish' button for the draft")


def _open_draft(page, title: str, tz: ZoneInfo, timeout_ms: int = 40_000, channel: str | None = None):
    """Open the one Studio draft titled exactly `title` in the upload wizard. Returns (wizard scope, video id)."""
    channel = channel or studio_channel_id(page)  # our channel's list; Studio's front page is only its primary channel
    today = datetime.now(tz).date()
    found: list[studio.Row] = []
    gaps: list[str] = []
    for tab in CONTENT_TABS:
        rows, why = scan_content_tab(page, channel, tab, today=today, timeout_ms=timeout_ms)
        found += studio.rows_titled(rows, title)
        if why:
            gaps.append(f"{tab} tab: {why}")
    if not found:
        raise UploadError(f"no draft titled {title!r} in Studio" + (f" ({'; '.join(gaps)})" if gaps else ""))
    if len(found) > 1:
        raise UploadError(f"{len(found)} rows in Studio are titled {title!r} ({', '.join(r.label() for r in found)}); "
                          "delete the extra ones and try again")
    row = found[0]
    if row.state != "Draft":
        raise UploadError(f"'{title}' exists but is not a draft (Studio shows {row.label()})")
    _click_edit_draft(locate_row(page, channel, row, today=today, timeout_ms=timeout_ms))
    _enter_wizard(page, timeout_ms)
    return _wizard(page), row.video_id


# ---- the wizard's last steps and the final click ----------------------------------------------


def _to_visibility(page, scope, step_ms: int) -> None:
    visibility_sel = SEL["visibility_radio"].format(name="PUBLIC")
    for _ in range(3):
        _first(scope, SEL["next"], step_ms).click()
        page.wait_for_timeout(STEP_PAUSE_MS)
    scope.locator(visibility_sel).first.wait_for(state="visible", timeout=step_ms)


def _set_visibility(page, scope, shots: Path, step_ms: int, visibility: str, schedule_at: datetime | None,
                    tz: ZoneInfo) -> None:
    if schedule_at is not None:
        local = schedule_at.astimezone(tz)
        with _step(page, shots, "schedule"):
            _first(scope, SEL["schedule_expand"], step_ms).click()
            _first(scope, SEL["date_trigger"], step_ms).click()
            date_input = _first(scope, SEL["date_input"], step_ms)
            date_input.fill(_studio_date(local))
            date_input.press("Enter")
            time_input = _first(scope, SEL["time_input"], step_ms)
            time_input.fill(_studio_time(local))
            time_input.press("Enter")
    else:
        with _step(page, shots, "visibility"):
            scope.locator(SEL["visibility_radio"].format(name=visibility.upper())).first.click()


def _expected_button(visibility: str, schedule_at: datetime | None) -> str:
    return "schedule" if schedule_at is not None else "publish" if visibility == "public" else "save"


def _guard_button_label(done, expect: str | None) -> None:
    """Refuse to click a final button whose label contradicts what we asked for: a 'Publish' button where a
    schedule was meant would put the video live early, and a private video must never meet 'Publish'."""
    if not expect:
        return
    try:
        label = studio.clean(done.inner_text(timeout=3000)).lower()
    except Exception:  # noqa: BLE001 - an unreadable label is not a reason to stop
        return
    contradicts = {"schedule": ("publish",), "publish": ("schedule",), "save": ("publish", "schedule")}[expect]
    if any(word in label for word in contradicts):
        raise UploadError(f"the final button says {label!r} but we want to {expect}; not clicking it")


def _wait_enabled(page, button, timeout_ms: int) -> None:
    deadline = time.monotonic() + timeout_ms / 1000
    while True:
        if button.get_attribute("aria-disabled") != "true" and button.get_attribute("disabled") is None:
            return
        if time.monotonic() >= deadline:
            raise UploadError("the final button stays disabled: Studio is not ready to publish this video")
        page.wait_for_timeout(1000)


def _visible_dialog_texts(page) -> list[str]:
    """The text of every dialog with a box on screen. Reads the DOM directly (like the page dump), because Studio's
    share dialog is a custom element that Playwright's visibility check can miss while the dialog is plainly open."""
    try:
        return page.evaluate(
            "() => Array.from(document.querySelectorAll('[role=dialog], ytcp-video-share-dialog, tp-yt-paper-dialog'))"
            ".filter(e => e.getClientRects().length).map(e => (e.innerText || '').replace(/\\s+/g, ' ').trim())") or []
    except Exception as exc:  # noqa: BLE001 - a page that is navigating has no dialogs to read
        log.debug("dialog scan failed: %s", exc)
        return []


def _dismiss_checking_modal(page) -> bool:
    """Studio answers an early Schedule/Publish click with 'We're still checking your content ... Got it'. Press Got it
    (the only button on that notice) so the wizard is usable again. True when the notice was there."""
    if not any(STILL_CHECKING.search(text) for text in _visible_dialog_texts(page)):
        return False
    for dialog in page.locator("tp-yt-paper-dialog, [role=dialog]").locator("visible=true").all():
        try:
            if STILL_CHECKING.search(dialog.inner_text(timeout=1500)):
                got_it = re.compile(r"^\s*Got it\s*$", re.I)
                button = dialog.get_by_role("button", name=got_it).first
                if not button.count():
                    button = dialog.get_by_text(got_it).first
                button.click(timeout=5000)
                log.info("studio showed 'still checking your content': pressed Got it")
                page.wait_for_timeout(1000)
                return True
        except Exception as exc:  # noqa: BLE001 - try the next dialog
            log.debug("could not press Got it: %s", exc)
    return False


def _confirmation_now(page) -> str | None:
    """What Studio shows right now as proof of the final click, if anything."""
    for sel in SEL["share_dialog"]:
        dialog = page.locator(sel).locator("visible=true").first
        if dialog.count():
            text = studio.clean(dialog.inner_text(timeout=2000))
            if CONFIRMED.search(text) and not STILL_CHECKING.search(text):
                return f"Studio says {text[:60]!r}"
    if _visible(page, SEL["processing_dialog"]) is not None:
        return "Studio shows its 'still processing' dialog"
    for text in _visible_dialog_texts(page):
        if CONFIRMED_HEAD.search(text) and not STILL_CHECKING.search(text):
            return f"Studio says {text[:60]!r}"
    return None


def _wait_confirmation(page, done, timeout_s: float, state: dict | None = None) -> str | None:
    """After the final click: what Studio shows as proof, or None when nothing came within `timeout_s`.

    `state["modal"]` is set when Studio's 'still checking your content' notice had to be dismissed on the way."""
    deadline = time.monotonic() + timeout_s
    gone_since: float | None = None
    while True:
        _check_signed_in(page)
        try:
            seen = _confirmation_now(page)
            if seen is None and _dismiss_checking_modal(page):
                if state is not None:
                    state["modal"] = True
                # the notice replaced the confirmation: give Studio a moment to show the real one, then let the
                # caller press the button again
                deadline = min(deadline, time.monotonic() + 8)
        except Exception as exc:  # noqa: BLE001 - a dialog that closes mid-read is not a reason to give up
            log.debug("confirmation probe failed: %s", exc)
            seen = None
        if seen:
            return seen
        if done.is_visible():
            gone_since = None
        else:
            gone_since = gone_since or time.monotonic()
            if time.monotonic() - gone_since >= 1.5:
                return "the upload dialog closed"
        if time.monotonic() >= deadline:
            return None
        page.wait_for_timeout(500)


def _dump_evidence(page, shots: Path, done) -> Path | None:
    """Write down what the page looked like after an unconfirmed final click, for the post-mortem."""
    try:
        lines = [f"time: {time.strftime('%Y-%m-%d %H:%M:%S')}", f"url: {page.url}"]
        try:
            lines.append(f"final button: text={studio.clean(done.inner_text(timeout=2000))!r} "
                         f"aria-disabled={done.get_attribute('aria-disabled', timeout=2000)!r} "
                         f"disabled={done.get_attribute('disabled', timeout=2000) is not None}")
        except Exception as exc:  # noqa: BLE001
            lines.append(f"final button: unreadable ({type(exc).__name__})")
        for sel in SEL["error_text"]:
            for text in page.locator(sel).locator("visible=true").all_inner_texts():
                lines.append(f"error text: {studio.clean(text)[:300]}")
        dialogs = page.evaluate(
            "() => Array.from(document.querySelectorAll('[role=dialog], ytcp-uploads-dialog, ytcp-video-share-dialog,"
            " ytcp-uploads-still-processing-dialog')).filter(e => e.getClientRects().length)"
            ".map(e => e.tagName.toLowerCase() + ': ' + (e.innerText || '').replace(/\\s+/g, ' ').slice(0, 300))")
        lines += [f"dialog {text}" for text in dialogs] or ["dialogs: none visible"]
        lines.append("page text:\n" + page.locator("body").inner_text(timeout=3000)[:3000])
        path = shots / f"final-evidence-{time.strftime('%H%M%S')}.txt"
        shots.mkdir(parents=True, exist_ok=True)
        path.write_text("\n".join(lines), encoding="utf-8")
        return path
    except Exception as exc:  # noqa: BLE001 - evidence is best effort
        log.warning("could not save the page dump: %s", exc)
        return None


def _close_confirmation(page) -> None:
    """Close Studio's own confirmation dialog. Never anything else: a stray click must not close the wizard."""
    for sel in SEL["close_dialog"]:
        button = page.locator(sel).locator("visible=true").first
        try:
            if button.count():
                button.click(timeout=5000)
                break
        except Exception as exc:  # noqa: BLE001 - the video is already confirmed
            log.warning("could not close Studio's confirmation dialog: %s", exc)
    page.wait_for_timeout(CLOSE_PAUSE_MS)


def _final_click(page, scope, shots: Path, step_ms: int, confirm_s: float, expect: str | None) -> str:
    """Click Publish/Schedule/Save and wait for Studio to confirm it. Returns what confirmed it.

    Once the click may have gone through, anything that goes wrong raises UploadUnconfirmed: the video could
    be in Studio already, so nothing may upload it again. Screenshots from just after the click and after
    the wait are always saved; they are the evidence that was missing the first time."""
    done = _first(scope, SEL["done"], step_ms)
    _guard_button_label(done, expect)
    _wait_enabled(page, done, step_ms)
    if debug_shots():
        _shot(page, shots, "final-0-before-click", stamp=True)
    evidence: list[Path | None] = []
    try:
        done.click()
    except Exception as exc:  # noqa: BLE001 - the click may have gone through anyway
        evidence.append(_shot(page, shots, "final-1-click-error", stamp=True))
        raise UploadUnconfirmed(f"the final click raised {type(exc).__name__}: "
                                f"{(str(exc).splitlines() or [''])[0][:200]}", evidence) from exc
    evidence.append(_shot(page, shots, "final-1-after-click", stamp=True))
    state: dict = {}
    try:
        seen = _wait_confirmation(page, done, confirm_s, state)
        if seen is None and state.get("modal"):
            # Studio's 'still checking your content' notice swallowed the click (it was made before the checks were
            # done); with the notice dismissed the same button works, so press it once more.
            try:
                _wait_enabled(page, done, step_ms)
                done.click()
                evidence.append(_shot(page, shots, "final-1b-second-click", stamp=True))
                seen = _wait_confirmation(page, done, confirm_s, state)
            except UploadError:
                seen = None
    except Exception as exc:  # noqa: BLE001 - signed out, page closed, ...
        evidence.append(_shot(page, shots, "final-2-after-wait", stamp=True))
        raise UploadUnconfirmed(f"lost the page after the final click ({type(exc).__name__}: "
                                f"{(str(exc).splitlines() or [''])[0][:200]})", evidence) from exc
    evidence.append(_shot(page, shots, "final-2-after-wait", stamp=True))
    if seen is None:
        evidence.append(_dump_evidence(page, shots, done))
        raise UploadUnconfirmed(f"Studio showed no confirmation within {confirm_s:.0f}s of the final click", evidence)
    log.info("final click confirmed: %s", seen)
    _close_confirmation(page)
    return seen


def finish_draft(page, row_locator, *, shots: Path, cfg: dict, tz: ZoneInfo, visibility: str,
                 schedule_at: datetime | None) -> str:
    """Finish the Studio draft in the list row `row_locator`: Edit draft, Review and publish, then Schedule or
    Publish (or Save, for a private or unlisted video).

    Returns what Studio confirmed; raises UploadError, or UploadUnconfirmed once the final click was made."""
    step_ms = int(cfg["step_timeout_seconds"]) * 1000
    confirm_s = float(cfg.get("confirm_timeout_seconds") or 60)
    with _step(page, shots, "open-draft"):
        _click_edit_draft(row_locator)
        _enter_wizard(page, step_ms)
        check_page_channel(page, cfg)
    scope = _wizard(page)
    with _step(page, shots, "to-visibility"):
        _to_visibility(page, scope, step_ms)
    _set_visibility(page, scope, shots, step_ms, visibility, schedule_at, tz)
    with _step(page, shots, "save"):
        return _final_click(page, scope, shots, step_ms, confirm_s, _expected_button(visibility, schedule_at))


def upload(
    video: Path,
    meta: dict,
    *,
    cfg: dict,
    profile_dir: Path,
    tz: ZoneInfo,
    visibility: str,
    made_for_kids: bool,
    schedule_at: datetime | None,
    shots_dir: Path,
    thumbnail: Path | None = None,
    altered_content: bool = False,
    warnings: list[str] | None = None,
    draft_title: str | None = None,
) -> str:
    """Upload `video` and return its URL.

    With draft_title, finish that existing Studio draft instead of uploading again: the one draft whose title is
    exactly draft_title (Edit draft, then Review and publish when Studio shows that button). Several rows with
    that title, or one that is not a draft, is an error.

    schedule_at: when set, the video is scheduled to go public at that moment (Studio's Schedule
    option). When None, `visibility` applies immediately ("private" makes a safe test draft).

    After the final click Studio must confirm it (UploadUnconfirmed otherwise): the video may exist by then.
    """
    from playwright.sync_api import sync_playwright

    step_ms = int(cfg["step_timeout_seconds"]) * 1000
    confirm_s = float(cfg.get("confirm_timeout_seconds") or 60)
    with sync_playwright() as pw:
        ctx = _launch(pw, cfg, profile_dir, tz)
        ctx.set_default_timeout(step_ms)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        scope = page  # where the wizard's controls are; a draft's full page keeps its own fields behind the dialog
        draft_id = None
        try:
            with _step(page, shots_dir, "channel"):
                ensure_channel(page, cfg)  # nothing is uploaded, filled in or published unless the browser is on our channel
            if draft_title:
                with _step(page, shots_dir, "open-draft"):
                    scope, draft_id = _open_draft(page, draft_title, tz, channel=str(cfg.get("channel_id") or "") or None)
                    title_box = _first(scope, SEL["title"], step_ms)
                    check_page_channel(page, cfg)
            else:
                with _step(page, shots_dir, "open-studio"):
                    page.goto(cfg["studio_url"], wait_until="domcontentloaded")
                    page.wait_for_load_state("load")
                    _check_signed_in(page)
                    file_input = _first(page, SEL["file_input"], step_ms, state="attached")
                    page.wait_for_timeout(1500)
                    _dismiss_interstitials(page)
                    check_page_channel(page, cfg)

                with _step(page, shots_dir, "select-file"):
                    file_input.set_input_files(str(video))
                    title_box = _first(page, SEL["title"], step_ms)

            with _step(page, shots_dir, "title"):
                # Studio pre-fills the file name; wait for that so our text is not overwritten.
                page.wait_for_timeout(1500)
                _set_text(page, title_box, meta["title"], multiline=False)
                got = title_box.inner_text().strip()
                if got != meta["title"].strip():
                    raise UploadError(f"title did not stick (got {got!r})")

            with _step(page, shots_dir, "description"):
                desc_box = _first(scope, SEL["description"], step_ms)
                _set_text(page, desc_box, meta["description"], multiline=True)
                # Close the hashtag suggestion popup by focusing the title box. Never press Escape here:
                # in the upload dialog, Escape closes the whole dialog.
                try:
                    title_box.click(timeout=8_000)
                except Exception:  # noqa: BLE001
                    # A description that ends in a hashtag (#Shorts) can leave the suggestion list open over
                    # the title box. A space ends the hashtag and closes the list.
                    page.keyboard.type(" ")
                    page.wait_for_timeout(800)
                    title_box.click()
                page.wait_for_timeout(500)

            if thumbnail is not None and Path(thumbnail).exists():
                _soft(page, shots_dir, "thumbnail", warnings, lambda: _set_thumbnail(page, Path(thumbnail), step_ms))

            with _step(page, shots_dir, "audience"):
                _first(scope, SEL["for_kids" if made_for_kids else "not_for_kids"], step_ms).click()

            if meta.get("tags") or altered_content:
                with _step(page, shots_dir, "show-more"):
                    _first(scope, SEL["show_more"], step_ms).click()
                    page.wait_for_timeout(800)

            if meta.get("tags"):
                with _step(page, shots_dir, "tags"):
                    tags_input = _first(scope, SEL["tags_input"], step_ms)
                    tags_input.click()
                    page.keyboard.insert_text(",".join(meta["tags"]) + ",")

            if altered_content:
                _soft(page, shots_dir, "altered-content disclosure", warnings,
                      lambda: _mark_altered_content(scope, step_ms))

            with _step(page, shots_dir, "to-visibility"):
                _to_visibility(page, scope, step_ms)

            _set_visibility(page, scope, shots_dir, step_ms, visibility, schedule_at, tz)

            with _step(page, shots_dir, "wait-upload"):
                status = _wait_upload_finished(page, float(cfg["upload_timeout_minutes"]) * 60,
                                               draft=bool(draft_title))
                log.info("upload transferred: %s", status)

            with _step(page, shots_dir, "video-link"):
                url = ""
                try:
                    link = _first(scope, SEL["video_link"], 15_000 if draft_id else step_ms)
                    url = (link.get_attribute("href") or link.inner_text()).strip()
                except UploadError:
                    if not draft_id:
                        raise
                if not url and draft_id:
                    # a draft's wizard may not show the link; the list row has the id
                    url = f"https://youtu.be/{draft_id}"
                if not url:
                    raise UploadError("Studio showed no video link")

            with _step(page, shots_dir, "wait-checks"):
                checks = _wait_checks(page, float(cfg.get("checks_timeout_seconds") or 600))
                log.info("content checks: %s", checks)

            with _step(page, shots_dir, "save"):
                _final_click(page, scope, shots_dir, step_ms, confirm_s, _expected_button(visibility, schedule_at))

            log.info("uploaded %s -> %s", video.name, url)
            return url
        finally:
            try:
                ctx.close()
            except Exception:  # noqa: BLE001
                pass
