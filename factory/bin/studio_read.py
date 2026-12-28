#!/usr/bin/env python3
"""studio_read.py <video-id-or-url> [--episode 2026-12-19-deskdive]

READ-ONLY: opens the video's Studio edit page with the robot's signed-in profile (same lock as the tick and the
verifier), reads the title and the description exactly as Studio stores them, and closes WITHOUT saving anything.
With ytauto's `upload_method: api` it reads them from the YouTube Data API instead (same JSON and exit codes).
With --episode it compares both against the episode's publish/metadata.json (or metadata.upload.json for a Short).

Run it as:  cd ~/hermes-run/Hermes/yt-automation && xvfb-run -a .venv/bin/python ~/hermes-run/bin/studio_read.py WF1TVUDHgpE --episode 2026-12-19-deskdive
Prints one JSON line. Exit 0 when title and description match the local metadata (whitespace-normalised).
"""
import argparse, json, os, re, sys
from pathlib import Path

YT = Path.home() / "hermes-run/Hermes/yt-automation"
KIT = Path.home() / "hermes-run/Hermes/Motion_as_kit"
sys.path.insert(0, str(YT))
os.environ.setdefault("YTAUTO_LOCK_WAIT_S", "600")  # queue for the robot's lock instead of giving up

from ytauto import uploader  # noqa: E402
from ytauto.config import load_config  # noqa: E402
from ytauto.pipeline import AlreadyRunning, lock_path, single_instance  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("video")
ap.add_argument("--episode")
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ytid import dash_ids  # noqa: E402  (a video id may start with '-': MISTAKES M22)
a = ap.parse_args(dash_ids(sys.argv[1:], ap))

vid = re.search(r"([A-Za-z0-9_-]{11})(?:[/?&#].*)?$", a.video.strip()).group(1)
cfg = load_config(YT / "config.yaml")
out = {"video": vid, "title": None, "description_chars": None, "description_tail": None, "ok": False}


def report(desc: str) -> None:
    """Compare the stored title (out["title"]) and description with the episode's, print the JSON line and exit."""
    norm = lambda t: re.sub(r"\s+", " ", t or "").strip()
    out["description_chars"] = len(desc)
    out["description_bytes"] = len(desc.encode())
    out["description_tail"] = desc[-120:]
    if a.episode:
        pub = KIT / "episodes" / a.episode / "publish"
        meta = json.loads(((pub / "metadata.upload.json") if (pub / "metadata.upload.json").exists() else (pub / "metadata.json")).read_text())
        want_desc, want_title = meta["description"], meta["title"]
        out["title_match"] = norm(out["title"]) == norm(want_title)
        out["description_match"] = norm(desc) == norm(want_desc)
        out["local_description_chars"] = len(want_desc)
        if not out["description_match"]:
            a_, b_ = norm(want_desc), norm(desc)
            n = next((i for i, (x, y) in enumerate(zip(a_, b_)) if x != y), min(len(a_), len(b_)))
            out["first_difference_at"] = n
            out["local_around"] = a_[max(0, n - 40):n + 60]
            out["studio_around"] = b_[max(0, n - 40):n + 60]
        out["ok"] = bool(out["title_match"] and out["description_match"])
    else:
        out["ok"] = bool(out["title"] and desc)
    print(json.dumps(out))
    sys.exit(0 if out["ok"] else 1)


if getattr(cfg, "raw", None):  # upload_method: api (ytauto/youtube_api.py): read with videos.list, not Studio
    from ytauto import youtube_api  # noqa: E402

    if youtube_api.method(cfg) == "api":
        try:
            info = youtube_api.Api(cfg, youtube_api.pipeline_channel(cfg)).read_back(vid)
        except (uploader.UploadError, uploader.NeedsLogin, uploader.WrongChannel) as exc:
            sys.exit(str(exc))
        out["title"] = (info.get("title") or "").strip()
        report((info.get("description") or "").strip())

try:
    lock = single_instance(lock_path(cfg))
    lock.__enter__()
except AlreadyRunning:
    sys.exit("the robot (tick or verifier) is running: try again in a minute")

from playwright.sync_api import sync_playwright  # noqa: E402

desc = ""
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
        title_box = uploader._first(page, uploader.SEL["title"], 60_000)
        page.wait_for_timeout(2500)
        uploader._dismiss_interstitials(page)
        out["title"] = (title_box.inner_text(timeout=5000) or "").strip()
        desc_box = uploader._first(page, uploader.SEL["description"], 20_000)
        desc = (desc_box.inner_text(timeout=5000) or "").strip()
    finally:
        ctx.close()  # nothing was changed or saved
lock.__exit__(None, None, None)
report(desc)
