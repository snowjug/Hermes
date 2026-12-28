#!/usr/bin/env python3
"""api_stats.py [--channel toolman] -- VIDEO:START:END:short|video ...

The daily read's numbers through the official APIs (ytauto/youtube_stats.py): views now; retention, traffic sources and
search terms of the days START..END (YYYY-MM-DD, Pacific) once the Analytics API has them; thumbnail impressions and CTR
once the Reporting API's reach reports cover them. Read-only on the channel. bin/stats_digest.py calls it in api mode:
  ~/hermes-run/Hermes/yt-automation/.venv/bin/python ~/hermes-run/bin/api_stats.py -- WF1TVUDHgpE:2026-12-19:2026-12-20:video

Prints one JSON line. Exit 0, 4 when the API sign-in is refused (the owner runs `ytauto api-login`), 1 on other errors.
"""
import argparse
import json
import sys
from pathlib import Path

YT = Path.home() / "hermes-run/Hermes/yt-automation"
sys.path.insert(0, str(YT))

from ytauto import uploader, youtube_stats  # noqa: E402
from ytauto.config import load_config  # noqa: E402


def request(text: str) -> dict:
    video, start, end, kind = text.rsplit(":", 3)
    return {"video": video, "start": start, "end": end, "short": kind == "short"}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="the daily read's numbers through the YouTube APIs")
    ap.add_argument("--channel", default="toolman")
    ap.add_argument("pieces", nargs="+", type=request, metavar="VIDEO:START:END:KIND")
    a = ap.parse_args(argv)
    try:
        print(json.dumps(youtube_stats.collect(load_config(), a.channel, a.pieces), ensure_ascii=False))
    except uploader.NeedsLogin as exc:
        print(json.dumps({"error": f"NeedsLogin: {exc}"}))
        return 4
    except Exception as exc:  # noqa: BLE001 - the digest records it and tries again
        print(json.dumps({"error": f"{type(exc).__name__}: {str(exc)[:300]}"}))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
