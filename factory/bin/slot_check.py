#!/usr/bin/env python3
"""slot_check.py: what is PUBLIC right now? A viewer's-eye check of the 8 pieces, no login and no browser.

For every piece in ~/hermes-run/batch/status.json (uploads) it asks YouTube's public oEmbed endpoint (HTTP 200 = the
video is public or unlisted, 403/401/404 = still private/scheduled), then reads the channel's public RSS feed for the
publish time and the description YouTube serves, and compares that description with the episode's publish/metadata.json
(or metadata.upload.json for a Short). For videos it also compares the live thumbnail with publish/thumbnail.jpg when
PIL and numpy are importable (run it with ~/hermes-run/venv-media/bin/python for that).

    python3 ~/hermes-run/bin/slot_check.py            # all 8 pieces
    python3 ~/hermes-run/bin/slot_check.py deskdive   # only episodes whose folder name contains the word

Exit code 0 when every piece whose slot has passed is public, 1 otherwise. Read-only; never touches Studio.
"""
import html, json, re, sys, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOME = Path.home() / "hermes-run"
KIT = HOME / "Hermes/Motion_as_kit/episodes"
CHANNEL = "UCh_KvZVzNiyRjwrlBFp-PEA"  # @tooladay
IST = timezone(timedelta(hours=5, minutes=30))
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}


def get(url, timeout=30):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as exc:
        return exc.code, b""
    except Exception as exc:  # noqa: BLE001
        return f"ERR {type(exc).__name__}", b""


def norm(t):
    return re.sub(r"\s+", " ", t or "").strip()


def feed_entries():
    code, body = get(f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL}")
    out = {}
    if code != 200:
        return out
    for e in re.findall(r"<entry>(.*?)</entry>", body.decode("utf-8", "ignore"), re.S):
        vid = re.search(r"<yt:videoId>(.*?)</yt:videoId>", e)
        pub = re.search(r"<published>(.*?)</published>", e)
        desc = re.search(r"<media:description>(.*?)</media:description>", e, re.S)
        if vid:
            out[vid.group(1)] = {"published": pub.group(1) if pub else None, "description": html.unescape(desc.group(1)) if desc else ""}
    return out


def thumb_diff(vid, local):
    try:
        import io
        import numpy as np
        from PIL import Image
    except Exception:  # noqa: BLE001
        return None
    code, body = get(f"https://i.ytimg.com/vi/{vid}/maxresdefault.jpg")
    if code != 200 or not local.exists():
        return None
    a = np.asarray(Image.open(io.BytesIO(body)).convert("RGB").resize((320, 180))).astype(float)
    b = np.asarray(Image.open(local).convert("RGB").resize((320, 180))).astype(float)
    return round(float(abs(a - b).mean()), 2)


def main():
    pick = sys.argv[1] if len(sys.argv) > 1 else ""
    ups = json.loads((HOME / "batch/status.json").read_text())["uploads"]
    feed = feed_entries()
    now = datetime.now(IST)
    late = 0
    print(f"slot_check at {now:%a %d %b %H:%M} IST (public view: oEmbed + RSS)\n")
    for ep in sorted(ups):
        if pick and pick not in ep:
            continue
        u = ups[ep]
        vid = re.search(r"([A-Za-z0-9_-]{11})$", u["url"]).group(1)
        slot = datetime.strptime(u["slot_ist"], "%Y-%m-%d %H:%M").replace(tzinfo=IST)
        code, _ = get(f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={vid}&format=json")
        public = code == 200
        line = f"{ep:30} slot {slot:%a %d %b %H:%M} IST  {'PUBLIC' if public else 'not public yet' if now < slot else 'NOT PUBLIC AFTER ITS SLOT'}  (oEmbed {code})  {u['url']}"
        print(line)
        if now >= slot and not public:
            late += 1
        if public:
            ent = feed.get(vid)
            if ent:
                pub = datetime.fromisoformat(ent["published"].replace("Z", "+00:00")).astimezone(IST)
                meta_dir = KIT / ep / "publish"
                mf = meta_dir / "metadata.upload.json" if (meta_dir / "metadata.upload.json").exists() else meta_dir / "metadata.json"
                want = json.loads(mf.read_text())["description"]
                print(f"{'':30} published {pub:%a %d %b %H:%M:%S} IST, description {'identical to' if norm(ent['description']) == norm(want) else 'DIFFERENT FROM'} {mf.name}")
            else:
                print(f"{'':30} (not in the channel feed yet: the feed lags a few minutes)")
            if not ep.endswith("-short"):
                d = thumb_diff(vid, KIT / ep / "publish/thumbnail.jpg")
                if d is not None:
                    print(f"{'':30} live thumbnail vs publish/thumbnail.jpg: mean difference {d} / 255 ({'same picture' if d < 5 else 'DIFFERENT'})")
    sys.exit(1 if late else 0)


main()
