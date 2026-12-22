#!/usr/bin/env python3
"""studio_stats.py <video-id> [<video-id> ...]

READ-ONLY. Opens each video's Studio analytics (Reach tab) with the robot's signed-in profile (same lock as the tick and the verifier) and prints one JSON line per
video with the visible page text (trimmed), so impressions, click-through rate and views can be read. Nothing is clicked or saved.

Run it as:  cd ~/hermes-run/Hermes/yt-automation && xvfb-run -a .venv/bin/python ~/hermes-run/bin/studio_stats.py WF1TVUDHgpE Z3p5r17VLKU
"""
import json
import sys
from pathlib import Path

YT = Path.home() / "hermes-run/Hermes/yt-automation"
sys.path.insert(0, str(YT))

from ytauto import uploader  # noqa: E402
from ytauto.config import load_config  # noqa: E402
from ytauto.pipeline import AlreadyRunning, lock_path, single_instance  # noqa: E402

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
                page.wait_for_timeout(9000)
                uploader._dismiss_interstitials(page)
                text = page.locator("body").inner_text(timeout=15000)
                lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
                rec["text"] = " | ".join(lines)[:2600]
            except Exception as exc:  # noqa: BLE001
                rec["error"] = f"{type(exc).__name__}: {str(exc)[:200]}"
            print(json.dumps(rec))
    finally:
        ctx.close()  # nothing was clicked or saved
lock.__exit__(None, None, None)
