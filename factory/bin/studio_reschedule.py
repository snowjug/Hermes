#!/usr/bin/env python3
"""studio_reschedule.py <job-id> "YYYY-MM-DD HH:MM" [--dry-run]

Moves an UPLOADED video that is still Scheduled to a new publish time (config time zone, IST). YouTube is changed first; only when it
reads back the new date and time does the script update the job record (publish_at, the recorded upload intent, and a cleared verifier
marker so the next `ytauto verify` run re-checks the job against the new slot). It takes the same lock as the tick and the verifier.
With upload_method: api (config.yaml) it uses the YouTube Data API (videos.update, no browser): the video must read as Scheduled and not
publish within the hour; --dry-run only reads. With upload_method: browser it uses YouTube Studio with the robot's signed-in profile, and
--dry-run fills the date and time pickers, reads them back and closes WITHOUT saving anything.
--restore brings back a RETIRED upload (its job is cancelled and YouTube shows Private): it is scheduled again at the
slot and its job becomes done (bin/sound_replace.py restore).

Run it as:  cd ~/hermes-run/Hermes/yt-automation && xvfb-run -a .venv/bin/python ~/hermes-run/bin/studio_reschedule.py 20261219-8231bb "2026-12-20 14:00"
Prints one JSON line. Exit 0 when YouTube shows the new slot (and, without --dry-run, the job record is updated).
"""
import argparse
import json
import os
import sys
from datetime import timedelta
from pathlib import Path

os.environ.setdefault("YTAUTO_LOCK_WAIT_S", "600")  # queue for the robot's lock like studio_read/schedule: trying once loses to every queued caller (M199)
YT = Path.home() / "hermes-run/Hermes/yt-automation"
sys.path.insert(0, str(YT))

from ytauto import scheduling, uploader  # noqa: E402
from ytauto.cli import _pipeline  # noqa: E402
from ytauto.config import load_config  # noqa: E402
from ytauto.db import from_iso, to_iso, utcnow  # noqa: E402
from ytauto.pipeline import (  # noqa: E402
    VERIFY_KEY, AlreadyRunning, lock_path, single_instance, upload_info, with_upload_info,
)

try:
    from ytauto import youtube_api  # noqa: E402
except ImportError:  # a ytauto without the API (ytauto.cli imports it, so a broken one fails above): Studio
    youtube_api = None

READ_MS = 20_000  # reading a field of the visibility card: 3 s was too short on a loaded machine (MISTAKES M77)

ap = argparse.ArgumentParser()
ap.add_argument("job")
ap.add_argument("at", help='new slot in the config time zone, e.g. "2026-12-20 14:00"')
ap.add_argument("--dry-run", action="store_true")
ap.add_argument("--restore", action="store_true", help="schedule a retired (cancelled, Private) upload again")
a = ap.parse_args()

cfg = load_config(os.environ.get("YTAUTO_CONFIG") or YT / "config.yaml")
p = _pipeline(cfg)
job = p.store.get(a.job)
tz = cfg.tz
when = scheduling.parse_when(a.at, tz)  # UTC
local = when.astimezone(tz)
now = utcnow()
out = {"job": job.id, "url": job.video_url, "want": local.strftime("%Y-%m-%d %H:%M"), "dry_run": a.dry_run, "ok": False}


def die(msg):
    out["error"] = msg
    print(json.dumps(out))
    sys.exit(2)


info = upload_info(job)
cur = from_iso(info.get("schedule_at"))
if a.restore:
    if job.status != "cancelled" or not job.video_url:
        die(f"job is {job.status}; --restore only brings back a retired upload (a cancelled job with a video)")
    cur = cur or when
elif job.status != "done" or not job.video_url:
    die(f"job is {job.status}; only an uploaded job can be rescheduled here")
elif str(info.get("visibility", "")).lower() != "public" or cur is None:
    die("the job's upload record says it is not a scheduled public video")
elif cur <= now + timedelta(minutes=60):
    die("the current slot is less than 60 minutes away or already past: not touching it")
if when < now + timedelta(minutes=60):
    die("the new slot must be at least 60 minutes in the future")
out["was"] = cur.astimezone(tz).strftime("%Y-%m-%d %H:%M")

try:
    lock = single_instance(lock_path(cfg))
    lock.__enter__()
except AlreadyRunning:
    sys.exit("the robot (tick or verifier) is running: try again in a minute")


def finish(where):
    """record the new slot in the job (only when YouTube reads it back), print the answer and exit"""
    if out["ok"] and not a.dry_run:
        current = p.store.get(job.id)
        hints = with_upload_info(current, schedule_at=to_iso(when), **({"visibility": "public"} if a.restore else {}))
        hints.pop(VERIFY_KEY, None)
        fields = {"publish_at": when, "hints": hints}
        if a.restore:
            fields["status"] = "done"
        p.store.update(current.id, log=(f"restored {where}: scheduled again for {p.fmt(when)}" if a.restore else
                                        f"rescheduled {where} to {p.fmt(when)} (was {out['was']} IST)"), **fields)
        out["job_updated"] = True
    lock.__exit__(None, None, None)
    print(json.dumps(out))
    sys.exit(0 if out["ok"] else 1)


if youtube_api and youtube_api.method(cfg) == "api":  # upload_method: api: videos.update instead of Studio
    out["via"] = "api"
    try:
        moved = youtube_api.Api(cfg, youtube_api.pipeline_channel(cfg)).move_schedule(
            uploader.video_id(job.video_url), when, expect="Private" if a.restore else "Scheduled",
            altered_content=bool(job.hints.get("altered_content")), dry_run=a.dry_run)
    except (uploader.UploadError, uploader.NeedsLogin, uploader.WrongChannel) as exc:
        die(str(exc))
    out.update(moved)
    out["ok"] = a.dry_run or (moved.get("state_after") == "Scheduled" and moved.get("publish_at") == out["want"])
    finish("through the API")

from playwright.sync_api import sync_playwright  # noqa: E402

step_ms = int(cfg.uploader["step_timeout_seconds"]) * 1000
vid = uploader.video_id(job.video_url)
shots = job.work_dir
want_date = uploader._studio_date(local)
want_time = uploader._studio_time(local)


def norm(text):
    return (text or "").replace("\u202f", " ").strip().upper()


def read_slot(page):
    page.locator("ytcp-video-metadata-visibility").first.click()
    page.wait_for_timeout(2000)
    date = page.locator("#datepicker-trigger").locator("visible=true").first.inner_text(timeout=READ_MS).strip()
    time_text = ""
    for sel in uploader.SEL["time_input"]:
        loc = page.locator(sel).locator("visible=true").first
        if loc.count():
            time_text = loc.input_value(timeout=READ_MS).strip()
            break
    return date, time_text


with sync_playwright() as pw:
    ctx = uploader._launch(pw, cfg.uploader, cfg.path("browser_profile"), tz)
    ctx.set_default_timeout(step_ms)
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    try:
        try:
            uploader.ensure_channel(page, cfg.uploader)  # a write goes to our channel only
        except uploader.WrongChannel as exc:
            die(str(exc))
        with uploader._step(page, shots, "open-edit"):
            page.goto(f"https://studio.youtube.com/video/{vid}/edit", wait_until="domcontentloaded")
            uploader._check_signed_in(page)
            uploader._first(page, uploader.SEL["title"], step_ms)
            page.wait_for_timeout(2500)
            uploader._dismiss_interstitials(page)
        state = (page.locator("ytcp-video-metadata-visibility").first.inner_text(timeout=READ_MS) or "")
        out["state_before"] = state.strip().replace("\n", " ")[:80]
        if a.restore:
            if "private" not in state.lower():
                die(f"Studio shows {out['state_before']!r}, not Private: not touching it")
        elif "scheduled" not in state.lower():
            die(f"Studio shows {out['state_before']!r}, not Scheduled: not touching it")

        with uploader._step(page, shots, "pick-new-slot"):
            page.locator("ytcp-video-metadata-visibility").first.click()
            page.wait_for_timeout(2000)
            if not page.locator("#datepicker-trigger").locator("visible=true").count():
                uploader._first(page, uploader.SEL["schedule_expand"], step_ms).click()
                page.wait_for_timeout(1000)
            uploader._first(page, uploader.SEL["date_trigger"], step_ms).click()
            date_input = uploader._first(page, uploader.SEL["date_input"], step_ms)
            date_input.fill(want_date)
            date_input.press("Enter")
            time_input = uploader._first(page, uploader.SEL["time_input"], step_ms)
            time_input.fill(want_time)
            time_input.press("Enter")
            page.wait_for_timeout(1000)

        got_date = page.locator("#datepicker-trigger").locator("visible=true").first.inner_text(timeout=READ_MS).strip()
        got_time = time_input.input_value(timeout=READ_MS).strip()
        out["pickers"] = [got_date, got_time]
        if norm(got_date) != norm(want_date) or norm(got_time) != norm(want_time):
            die(f"the pickers read {got_date!r} {got_time!r}, not the requested slot: nothing saved")

        dialog_save = page.locator("#save-button").locator("visible=true").first
        dialog_save.wait_for(state="visible", timeout=step_ms)
        out["dialog_button"] = (dialog_save.inner_text(timeout=READ_MS) or "").strip()
        uploader._guard_button_label(dialog_save, "schedule")

        if a.dry_run:
            out["ok"] = True
        else:
            with uploader._step(page, shots, "save-slot"):
                dialog_save.click()
                page.wait_for_timeout(1500)
                page_save = page.locator("#save").locator("visible=true").first
                uploader._wait_enabled(page, page_save, step_ms)
                page_save.click()
                page.wait_for_timeout(4000)
                page.reload(wait_until="domcontentloaded")
                uploader._first(page, uploader.SEL["title"], step_ms)
                page.wait_for_timeout(2500)
                uploader._dismiss_interstitials(page)
            read_date, read_time = read_slot(page)
            out["read_back"] = [read_date, read_time]
            out["ok"] = norm(read_date) == norm(want_date) and norm(read_time) == norm(want_time)
            if a.restore:
                page.reload(wait_until="domcontentloaded")
                uploader._first(page, uploader.SEL["title"], step_ms)
                page.wait_for_timeout(2500)
                shown = (page.locator("ytcp-video-metadata-visibility").first.inner_text(timeout=READ_MS) or "").strip().replace("\n", " ")
                out["state_after"] = shown[:80]
                out["ok"] = out["ok"] and "scheduled" in shown.lower()
    finally:
        ctx.close()

finish("in Studio")
