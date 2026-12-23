#!/usr/bin/env python3
"""studio_stats.py <video-id> [<video-id> ...]

READ-ONLY. Opens each video's Studio analytics (Reach tab) with the robot's signed-in profile (same lock as the tick and the verifier) and prints one JSON line per
video with the visible page text (trimmed), so impressions, click-through rate and views can be read. When the page says it is a Short, its Engagement tab is read too
("engagement" in the line): "Stayed to watch" and "Average percentage viewed". Nothing is clicked or saved.

Run it as:  cd ~/hermes-run/Hermes/yt-automation && xvfb-run -a .venv/bin/python ~/hermes-run/bin/studio_stats.py WF1TVUDHgpE Z3p5r17VLKU
"""
import json
import re
import sys
import time
from pathlib import Path

YT = Path.home() / "hermes-run/Hermes/yt-automation"
sys.path.insert(0, str(YT))

from ytauto import uploader  # noqa: E402
from ytauto.config import load_config  # noqa: E402
from ytauto.pipeline import AlreadyRunning, lock_path, single_instance  # noqa: E402

REACH_READY = re.compile(r"How viewers found this (video|Short|live stream|premiere)", re.I)
ENGAGEMENT_READY = re.compile(r"Average percentage viewed|Stayed to watch", re.I)


def read_tab(page, ready, max_s=45):
    """The visible lines of the analytics tab on screen, joined with ' | '. The cards fill in late on a busy machine: wait until `ready` matches (at most max_s), then a little longer."""
    end = time.monotonic() + max_s
    while not ready.search(page.locator("body").inner_text(timeout=15000)) and time.monotonic() < end:
        page.wait_for_timeout(1500)
    page.wait_for_timeout(3000)  # the cards below the first ones
    return " | ".join(ln.strip() for ln in page.locator("body").inner_text(timeout=15000).splitlines() if ln.strip())


ids = sys.argv[1:]
if not ids:
    sys.exit("usage: studio_stats.py VIDEO_ID [VIDEO_ID ...]")

cfg = load_config(YT / "config.yaml")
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
            uploader.ensure_channel(page, cfg.uploader)  # read OUR videos' numbers, not another channel's errors
        except uploader.WrongChannel as exc:
            sys.exit(str(exc))
        for vid in ids:
            rec = {"video": vid, "text": None, "error": None}
            try:
                page.goto(f"https://studio.youtube.com/video/{vid}/analytics/tab-reach_viewers/period-default", wait_until="domcontentloaded")
                uploader._check_signed_in(page)
                page.wait_for_timeout(3000)
                uploader._dismiss_interstitials(page)
                text = read_tab(page, REACH_READY)
                rec["text"] = text[:2600]
                found = REACH_READY.search(text)
                if found and found.group(1).lower() == "short":
                    try:  # a failed second tab never loses the Reach numbers
                        # click the tab: a second goto in the same browser left the Reach cards on screen (seen Wed 23 Dec)
                        page.locator("[role=tab], tp-yt-paper-tab").filter(has_text="Engagement").locator("visible=true").first.click(timeout=15000)
                        rec["engagement"] = read_tab(page, ENGAGEMENT_READY)[:3000]
                    except Exception as exc:  # noqa: BLE001
                        rec["engagement_error"] = f"{type(exc).__name__}: {str(exc)[:200]}"
            except Exception as exc:  # noqa: BLE001
                rec["error"] = f"{type(exc).__name__}: {str(exc)[:200]}"
            print(json.dumps(rec))
    finally:
        ctx.close()  # nothing was clicked or saved
lock.__exit__(None, None, None)
