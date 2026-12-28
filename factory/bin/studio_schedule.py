#!/usr/bin/env python3
"""studio_schedule.py <video-id-or-url> [--expect "2026-12-19 20:00"]

READ-ONLY check of a scheduled video in YouTube Studio (gate 7): opens the video's edit page with the robot's
signed-in profile (same lock as the tick and the verifier), opens the Visibility card, reads the state, the date,
the time and the time-zone label, saves a screenshot, and closes WITHOUT saving anything.
With ytauto's `upload_method: api` it asks the YouTube Data API instead (same JSON and exit codes; no browser).

Run it as:  xvfb-run -a python3 ~/hermes-run/bin/studio_schedule.py WF1TVUDHgpE --expect "2026-12-19 20:00"
Prints one JSON line. Exit 0 when the state is Scheduled/Public and (with --expect) the date and time match.
"""
import argparse, json, os, re, sys, time
from datetime import datetime
from pathlib import Path

YT = Path.home() / "hermes-run/Hermes/yt-automation"
sys.path.insert(0, str(YT))
os.environ.setdefault("YTAUTO_LOCK_WAIT_S", "600")  # queue for the robot's lock instead of giving up

from ytauto import uploader  # noqa: E402
from ytauto.config import load_config  # noqa: E402
from ytauto.pipeline import AlreadyRunning, lock_path, single_instance  # noqa: E402

READ_MS = 20_000  # reading a field of the visibility card: 3 s was too short on a loaded machine (MISTAKES M77)

ap = argparse.ArgumentParser()
ap.add_argument("video")
ap.add_argument("--expect", help='intended slot in the config time zone, e.g. "2026-12-19 20:00"')
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ytid import dash_ids  # noqa: E402  (a video id may start with '-': MISTAKES M22)
a = ap.parse_args(dash_ids(sys.argv[1:], ap))

vid = re.search(r"([A-Za-z0-9_-]{11})(?:[/?&#].*)?$", a.video.strip()).group(1)
cfg = load_config(YT / "config.yaml")

if getattr(cfg, "raw", None):  # upload_method: api (ytauto/youtube_api.py): read back with videos.list, not Studio
    from ytauto import youtube_api  # noqa: E402

    if youtube_api.method(cfg) == "api":
        try:
            out = youtube_api.schedule_readback(cfg, vid, a.expect)
        except (uploader.UploadError, uploader.NeedsLogin, uploader.WrongChannel) as exc:
            sys.exit(str(exc))
        print(json.dumps(out))
        sys.exit(0 if out["ok"] else 1)

shots = YT / "logs"
shots.mkdir(exist_ok=True)
out = {"video": vid, "state": None, "date": None, "time": None, "tz": None, "ok": False}

try:
    lock = single_instance(lock_path(cfg))
    lock.__enter__()
except AlreadyRunning:
    sys.exit("the robot (tick or verifier) is running: try again in a minute")

from playwright.sync_api import sync_playwright  # noqa: E402

with sync_playwright() as pw:
    ctx = uploader._launch(pw, cfg.uploader, cfg.path("browser_profile"), cfg.tz)
    ctx.set_default_timeout(60_000)
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        try:
            uploader.ensure_channel(page, cfg.uploader)  # read OUR video, not "not found" on another channel
        except uploader.WrongChannel as exc:
            sys.exit(str(exc))
        page.goto(f"https://studio.youtube.com/video/{vid}/edit", wait_until="domcontentloaded")
        uploader._check_signed_in(page)
        uploader._first(page, uploader.SEL["title"], 60_000)
        page.wait_for_timeout(2500)
        uploader._dismiss_interstitials(page)
        card = page.locator("ytcp-video-metadata-visibility").first
        out["state"] = (card.inner_text(timeout=READ_MS) or "").strip().replace("\n", " ")[:120]
        card.click()
        page.wait_for_timeout(2000)
        try:
            out["date"] = (page.locator("#datepicker-trigger").locator("visible=true").first.inner_text(timeout=READ_MS) or "").strip().replace("\n", " ")
        except Exception:  # noqa: BLE001
            pass
        for sel in uploader.SEL["time_input"]:
            loc = page.locator(sel).locator("visible=true").first
            try:
                if loc.count():
                    out["time"] = loc.input_value(timeout=READ_MS).strip()
                    break
            except Exception:  # noqa: BLE001
                continue
        # the time-zone button sits next to the time field; its text is a label, the tooltip names the zone
        try:
            tzb = page.get_by_text("Time zone", exact=True).locator("visible=true").first
            if tzb.count():
                tzb.click(timeout=3000)
                page.wait_for_timeout(1200)
                opts = page.locator("tp-yt-paper-item, [role=option]").locator("visible=true")
                first = opts.first.inner_text(timeout=3000).strip() if opts.count() else ""
                out["tz"] = first[:80]  # Studio lists the browser's own zone first, as "Local Time"
        except Exception as exc:  # noqa: BLE001
            out["tz_error"] = f"{type(exc).__name__}"
        page.screenshot(path=str(shots / f"schedule-{vid}.png"), full_page=True)
    finally:
        ctx.close()  # nothing was changed or saved
lock.__exit__(None, None, None)

state = (out["state"] or "").lower()
good_state = "scheduled" in state or "public" in state
good_when = True
if a.expect:
    want = datetime.strptime(a.expect, "%Y-%m-%d %H:%M")
    try:
        got_d = datetime.strptime(out["date"] or "", "%b %d, %Y")
        got_t = datetime.strptime((out["time"] or "").replace("\u202f", " ").upper(), "%I:%M %p")
        good_when = (got_d.date() == want.date() and (got_t.hour, got_t.minute) == (want.hour, want.minute))
    except Exception:  # noqa: BLE001
        good_when = False
out["ok"] = bool(good_state and good_when)
print(json.dumps(out))
sys.exit(0 if out["ok"] else 1)
