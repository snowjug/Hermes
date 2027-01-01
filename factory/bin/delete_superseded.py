#!/usr/bin/env python3
"""delete_superseded.py OLD_ID NEW_ID [--unschedule]: delete the upload that a verified replacement supersedes (owner, 1 Jan: private leftovers look clunky).

Only when NEW is Scheduled or Public. OLD must be private with no schedule; with --unschedule its schedule is dropped first. A scheduled or public video is
never deleted, and the local final.mp4 stays. Logs to daily/deleted-uploads.log. Run with yt-automation/.venv/bin/python."""
import argparse, sys, time
from datetime import datetime, timezone
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent
LOG = HOME / "daily/deleted-uploads.log"


def _status(api, vid):
    items = api.videos([vid], "status")
    return items[0]["status"] if items else None


def _scheduled(st, now) -> bool:
    at = st.get("publishAt")
    return st.get("privacyStatus") == "private" and bool(at) and datetime.fromisoformat(at.replace("Z", "+00:00")) > now


def run(api, old: str, new: str, unschedule: bool = False, now: datetime | None = None, say=print, log: Path = LOG, pause: float = 20) -> int:
    now = now or datetime.now(timezone.utc)
    if old == new:
        say("refused: OLD and NEW are the same video")
        return 2
    st_new = _status(api, new)
    if not st_new or not (st_new.get("privacyStatus") == "public" or _scheduled(st_new, now)):
        say(f"refused: the replacement {new} is not Scheduled or Public ({st_new})")
        return 2
    st = _status(api, old)
    if st is None:
        say(f"{old} is already gone")
        return 0
    if st.get("privacyStatus") != "private":
        say(f"refused: {old} is {st.get('privacyStatus')}: only private uploads are deleted")
        return 2
    if st.get("publishAt"):
        if not unschedule:
            say(f"refused: {old} is still scheduled for {st['publishAt']} (--unschedule drops that first)")
            return 2
        api.set_visibility(old, "private")
        st = _status(api, old)
        if st is None or st.get("privacyStatus") != "private" or st.get("publishAt"):
            say(f"failed: {old} still has its schedule: {st}")
            return 1
    api.delete_video(old)
    for _ in range(6):  # the listing can lag a moment
        if _status(api, old) is None:
            with open(log, "a", encoding="utf-8") as f:
                f.write(f"{now:%Y-%m-%dT%H:%M:%SZ} deleted {old} (replaced by {new})\n")
            say(f"deleted {old} (replaced by {new})")
            return 0
        time.sleep(pause)
    say(f"failed: {old} is still listed after the delete")
    return 1


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("old"); ap.add_argument("new")
    ap.add_argument("--unschedule", action="store_true")
    a = ap.parse_args(argv)
    if (Path.home() / "YOUTUBE-STOPPED").exists():
        print("refused: ~/YOUTUBE-STOPPED")
        return 2
    sys.path.insert(0, str(HOME / "Hermes/yt-automation"))
    from ytauto import youtube_api
    from ytauto.config import load_config

    cfg = load_config(HOME / "Hermes/yt-automation/config.yaml")
    api = youtube_api.Api(cfg, youtube_api.pipeline_channel(cfg))
    return run(api, a.old, a.new, a.unschedule)


if __name__ == "__main__":
    sys.exit(main())
