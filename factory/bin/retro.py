#!/usr/bin/env python3
"""retro.py: what each piece taught us, the hit rate, and the weekly report: the learning loop's numbers side (DAILY-ADDENDUM-learning.md section 3). Stdlib only.

  retro.py run [--now ISO] [--dry-run] [--json]      write daily/retros/<piece-id>.md for every piece that has a reading in daily/analytics.json (the 24-48 h reading, and the 7-day
                                                      one when it exists) and daily/retros/INDEX.md; a file is rewritten only when its text changes
  retro.py hitrate [--json]                          the hit rate of the last 8 pieces: "hit rate of the last 8 pieces: 2 HIT / 4 OK / 1 MISS ..."
  retro.py weekly [--now ISO] [--dry-run]            write daily/WEEKLY.md: what worked, what did not, what changed in the playbook, what the owner must do (plain English, 25 lines)
  retro.py show PIECE                                print one retro (the piece id, an episode name or a video id)

The verdict compares a piece with the channel's OWN baseline, never with an outside benchmark: the median of the last 8 pieces of the same type (video or Short) that were published BEFORE it
and have a reading taken at the same point (24-48 h, or 7 days). HIT = views >= 1.5x that median (a video also needs a click-through rate >= the median CTR), MISS = views <= 0.5x the
median, otherwise OK; with fewer than 3 earlier pieces there is NO BASELINE. n is printed and nothing is called significant: with this few pieces every retro is a hint. Because the
baseline only looks backwards, a retro does not change when later pieces arrive.

Each retro lists the piece's FEATURES (lane, format, category, trend score and Hacker News points at claim time, title and whether it starts with the tool's name, title length, thumbnail text,
look, voice, music, duration, hook, slot and weekday), its metrics (impressions, CTR, views, search share, top search term, average view duration, engaged views) and 2-3 labelled
HYPOTHESES with what would confirm each. A feature that nobody recorded says "not recorded" (never a guess): builders write publish/thumb_text.txt, publish/hook.txt and publish/date_hook.txt (RUNBOOK section 5).

Environment: DAILY_HOME (default ~/hermes-run). The supervisor imports this module (daily review trigger, Monday report, STATUS line)."""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import statistics
import sys
import tempfile
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
DAILY = HOME / "daily"
KIT = HOME / "Hermes/Motion_as_kit"
STORE = DAILY / "analytics.json"
RETROS = DAILY / "retros"
WEEKLY = DAILY / "WEEKLY.md"
IST = ZoneInfo("Asia/Kolkata")
UTC = timezone.utc
BASE_N = 8  # the baseline is the median of the last 8 pieces of the same type
MIN_BASE = 3  # fewer earlier pieces than this: no baseline
HIT_X, MISS_X = 1.5, 0.5
THIN_VIEWS = 30  # fewer views than this: no hypothesis about shares (search, feed) is drawn from the reading
FEW_IMPRESSIONS = 500  # a video that reached fewer impressions than this in its first 24-48 h had little reach whatever its verdict
SLOT_NAME = {"d1": "24-48 h", "d7": "7 days"}
WEEKLY_MAX_LINES = 25
NOT_RECORDED = "not recorded"


# ---- small helpers ------------------------------------------------------------------------------------------------------------------
def read_json(p, default=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def read_text(p, default=""):
    try:
        return Path(p).read_text(encoding="utf-8")
    except OSError:
        return default


def parse_iso(s):
    if not s:
        return None
    try:
        d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=UTC)


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def when_ist(dt, fmt="%a %d %b %H:%M"):
    return dt.astimezone(IST).strftime(fmt) if dt else "?"


def write_atomic(path: Path, text: str) -> bool:
    """write text to path through a temp file; False (and nothing touched) when the file already holds exactly this text"""
    if read_text(path, None) == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.chmod(tmp, 0o644)  # mkstemp makes files 0600: the review and the builders read the retros
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise
    return True


def fmt_num(n):
    """the digest's own look: 8.9K, 12K, 1.2M"""
    if n is None:
        return "-"
    if n >= 1_000_000:
        return f"{n / 1e6:.1f}M"
    if n >= 10_000:
        return f"{n / 1e3:.0f}K"
    if n >= 1_000:
        return f"{n / 1e3:.1f}K"
    return f"{n:g}" if isinstance(n, float) else str(int(n))


def fmt_pct(p):
    return "-" if p is None else f"{p:.1f}%"


def secs(text):
    """'1:35' -> 95, '0:47' -> 47, '1:02:03' -> 3723; None when it is not a duration"""
    m = re.match(r"^(?:(\d+):)?(\d{1,2}):(\d{2})$", (text or "").strip())
    if not m:
        return None
    return int(m.group(1) or 0) * 3600 + int(m.group(2)) * 60 + int(m.group(3))


def one_line(text, limit=160):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


# ---- the data -----------------------------------------------------------------------------------------------------------------------
def load_pieces():
    """every record of daily/analytics.json, oldest first"""
    recs = [r for r in ((read_json(STORE, {}) or {}).get("pieces") or {}).values() if isinstance(r, dict)]
    recs.sort(key=lambda r: parse_iso(r.get("published_utc")) or datetime.min.replace(tzinfo=UTC))
    return recs


def reading(rec, slot):
    """the measurements of one reading ('d1' = the 24-48 h one, kept in the record itself; 'd7' = the 7-day one), None when that reading is missing or failed"""
    r = rec if slot == "d1" else rec.get("d7")
    return r if isinstance(r, dict) and r.get("ok") and r.get("views") is not None else None


def load_claims():
    """{run: the live claim of the run (name, names, lane, format, category, trend)} from daily/topics.jsonl"""
    claims = {}
    for line in read_text(DAILY / "topics.jsonl").splitlines():
        try:
            d = json.loads(line)
        except ValueError:
            continue
        run = d.get("run")
        if d.get("op") == "claim" and run:
            claims[run] = dict(d)
        elif d.get("op") == "format" and run in claims:
            claims[run]["format"] = d.get("format") or claims[run].get("format")
        elif d.get("op") == "release" and run:
            claims.pop(run, None)
    return claims


def find_episode(rec):
    """the episode folder of a piece: the record's own, or (a piece made before the daily factory) the one whose publish/metadata.json holds the same title"""
    ep = rec.get("episode")
    if ep and (KIT / "episodes" / ep).is_dir():
        return ep
    title = norm(rec.get("title"))
    if len(title) < 12:
        return None
    for meta in sorted((KIT / "episodes").glob("*/publish/metadata.json")):
        mt = norm((read_json(meta, {}) or {}).get("title"))
        if mt and (mt == title or (len(mt) >= 20 and (title.startswith(mt) or mt.startswith(title)))):
            return meta.parent.parent.name
    return None


def piece_id(rec):
    return find_episode(rec) or f"{rec.get('kind') or 'piece'}-{rec.get('video_id')}"


# ---- the verdict --------------------------------------------------------------------------------------------------------------------
def baseline(pieces, rec, slot):
    """the earlier pieces of the same type (at most BASE_N, the latest ones published before `rec`) that have a reading at this point, and the medians of their views and CTR"""
    pub = parse_iso(rec.get("published_utc"))
    earlier = []
    for r in pieces:
        rp = parse_iso(r.get("published_utc"))
        if r.get("video_id") == rec.get("video_id") or r.get("kind") != rec.get("kind") or not rp or not pub or rp >= pub or not reading(r, slot):
            continue
        earlier.append((rp, r))
    earlier.sort(key=lambda x: x[0], reverse=True)
    earlier = [r for _, r in earlier[:BASE_N]]
    views = [reading(r, slot)["views"] for r in earlier]
    ctrs = [reading(r, slot)["ctr"] for r in earlier if reading(r, slot).get("ctr") is not None]
    return {"n": len(earlier), "views": statistics.median(views) if views else None, "ctr": statistics.median(ctrs) if ctrs else None, "names": [r.get("name") for r in earlier]}


def verdict(pieces, rec, slot="d1"):
    """HIT / OK / MISS / NO BASELINE for one reading of a piece, with the numbers behind it; None when the piece has no such reading"""
    rd = reading(rec, slot)
    if not rd:
        return None
    kind = rec.get("kind") or "video"
    base = baseline(pieces, rec, slot)
    noun = "Shorts" if kind == "short" else "videos"
    out = {"slot": slot, "views": rd["views"], "ctr": rd.get("ctr"), "base": base, "label": "NO BASELINE", "ratio": None, "why": ""}
    if base["n"] < MIN_BASE:
        out["why"] = f"n = {base['n']} earlier {noun} with a {SLOT_NAME[slot]} reading (at least {MIN_BASE} are needed for a median)"
        return out
    med = base["views"]
    if not med:
        out["why"] = f"n = {base['n']} earlier {noun}, but their median views is 0, so there is nothing to compare with"
        return out
    ratio = rd["views"] / med
    out["ratio"] = round(ratio, 2)
    ctr_ok = kind == "short" or rd.get("ctr") is None or base["ctr"] is None or rd["ctr"] >= base["ctr"]
    compare = f"views {fmt_num(rd['views'])} = {ratio:.1f}x the median {fmt_num(med)} of the last {base['n']} {noun}"
    if rd["views"] <= MISS_X * med:
        out.update(label="MISS", why=f"{compare} (a MISS is {MISS_X:g}x or less)")
    elif rd["views"] >= HIT_X * med and ctr_ok:
        extra = f", CTR {fmt_pct(rd['ctr'])} against the median {fmt_pct(base['ctr'])}" if kind == "video" and rd.get("ctr") is not None and base["ctr"] is not None else ""
        out.update(label="HIT", why=f"{compare}{extra} (a HIT is {HIT_X:g}x or more)")
    elif rd["views"] >= HIT_X * med:
        out.update(label="OK", why=f"{compare}, but the CTR {fmt_pct(rd['ctr'])} is below the median {fmt_pct(base['ctr'])}: a video needs both for a HIT")
    else:
        out.update(label="OK", why=f"{compare} (between {MISS_X:g}x and {HIT_X:g}x)")
    return out


def verdicts(pieces):
    """{(video_id, slot): verdict} for every reading of every piece"""
    return {(r.get("video_id"), slot): v for r in pieces for slot in ("d1", "d7") if (v := verdict(pieces, r, slot))}


def hitrate(pieces=None, n=BASE_N):
    """the verdicts of the last n pieces (by publish time) that have a 24-48 h reading: {n, HIT, OK, MISS, NO BASELINE}"""
    pieces = load_pieces() if pieces is None else pieces
    last = [r for r in pieces if reading(r, "d1")][-n:]
    count = Counter(verdict(pieces, r, "d1")["label"] for r in last)
    return {"n": len(last), **{k: count.get(k, 0) for k in ("HIT", "OK", "MISS", "NO BASELINE")}, "ids": [r.get("video_id") for r in last]}


def hitrate_line(h=None):
    h = hitrate() if h is None else h
    if not h["n"]:
        return "hit rate: no piece has a reading yet"
    scored = [f"{h[k]} {k}" for k in ("HIT", "OK", "MISS") if h[k]]
    tail = f" ({h['NO BASELINE']} without a baseline: at least {MIN_BASE} earlier pieces of a type are needed)" if h["NO BASELINE"] else ""
    return f"hit rate of the last {h['n']} pieces: " + (" / ".join(scored) if scored else "no verdict yet") + tail


# ---- features -----------------------------------------------------------------------------------------------------------------------
def priority_numbers(entry):
    """Hacker News points and stars from the owner's priority entry (PRIORITY-TOPICS.md) when the claim carries no scan snapshot: (points, stars) or None"""
    text = read_text(DAILY / "PRIORITY-TOPICS.md")
    m = re.search(rf"^## {re.escape(str(entry))} \|.*?(?=^## P\d|\Z)", text, re.S | re.M)
    if not m:
        return None
    block = m.group(0)
    why = next((l for l in block.splitlines() if l.lower().startswith("why now")), block)
    points = re.search(r"([\d,]+)\s+points", why) or re.search(r"([\d,]+)\s+points", block)
    stars = re.search(r"([\d,]+)\s+stars", why) or re.search(r"([\d,]+)\s+stars", block)
    if not (points or stars):
        return None
    to_int = lambda m_: int(m_.group(1).replace(",", "")) if m_ else None
    return to_int(points), to_int(stars)


def trend_feature(claim, status):
    """(text, facts) for 'trend score and HN points at claim time': the scan's snapshot in the claim, else the numbers of the owner's priority entry, else not recorded"""
    t = (claim or {}).get("trend")
    if t:
        bits = [f"score {t.get('score')}", f"HN {t['hn_points']:,} points" if t.get("hn_points") is not None else "no Hacker News story", f"{t['stars']:,} stars" if t.get("stars") is not None else None,
                f"{t['age_days']} days old" if t.get("age_days") is not None else None]
        scan = parse_iso(t.get("scan_utc"))
        return ", ".join(b for b in bits if b) + f" (trend scan of {when_ist(scan)} IST{'; breaking' if t.get('breaking') else ''})", {"score": t.get("score"), "hn": t.get("hn_points"), "source": "scan"}
    entry = (status or {}).get("priority_entry")
    nums = priority_numbers(entry) if entry else None
    if nums:
        points, stars = nums
        bits = [f"HN {points:,} points" if points else None, f"{stars:,} stars" if stars else None]
        return ", ".join(b for b in bits if b) + f" (from the owner's priority entry {entry}, not a scan)", {"score": None, "hn": points, "source": "priority"}
    return f"{NOT_RECORDED} (the topic was not in the trend scan when it was claimed)", {"score": None, "hn": None, "source": None}


def vidiq_feature(names):
    """what vidIQ's keyword research (daily/vidiq/keywords.json, written by bin/vidiq_digest.py) says about the tool's name: (text, facts). 'not recorded' when nobody asked: never a guess"""
    cache = (read_json(DAILY / "vidiq" / "keywords.json", {}) or {}).get("keywords") or {}
    for n in names:
        e = cache.get(n)
        if isinstance(e, dict) and e.get("asked_utc"):
            s = e.get("seed") or {}
            related = [r.get("keyword") for r in (e.get("related") or [])[:3] if r.get("keyword")]
            monthly = s.get("monthly_text") or s.get("monthly")
            monthly = f"{monthly:,}" if isinstance(monthly, int) else (monthly or "?")
            text = (f"{e.get('label')} demand for {e.get('name')!r}: volume {s.get('volume', '?')}/100, competition {s.get('competition', '-')}, overall {s.get('overall', '-')}, about "
                    f"{monthly} searches a month; people also type: {', '.join(related) or '-'} (asked {when_ist(parse_iso(e['asked_utc']), '%a %d %b')}; a hint from vidIQ, not a fact)")
            return text, {"label": e.get("label"), "volume": s.get("volume"), "related": related}
    return f"{NOT_RECORDED} (no vidIQ lookup for this name)", {}


def starts_with_name(title, names):
    """does the title hold one of the tool's names within its first 4 words (the rule lint_publish enforces)? None when no name is known"""
    names = [n for n in names if n]
    if not names:
        return None
    head = norm(" ".join((title or "").split()[:4]))
    return any(n in head for n in names)


def first_sentence(text):
    """the first sentence of a spoken line ('This cursor moves. The app is 17 MB. So where is the AI?' -> 'This cursor moves.')"""
    text = re.sub(r"\s+", " ", (text or "")).strip()
    m = re.match(r"^(.+?[.!?])(?:\s|$)", text)
    return m.group(1) if m else text


def infer_hook(line):
    """what the first sentence of a script can tell about the hook: a question, or a statement (a cold open). Visual hooks (a typed headline, a moving number) are only known from the Short's
    short_craft plan or from publish/hook.txt"""
    sentence = first_sentence(line)
    if not sentence:
        return None
    return "a question" if sentence.endswith("?") else "a statement (a cold open)"


def gather(rec, claims):
    """-> (features, facts): the features as (label, text) rows for the retro, and the facts the hypotheses use"""
    run = rec.get("run")
    claim = claims.get(run) if run else None
    status = read_json(DAILY / "runs" / run / "STATUS.json", {}) if run else {}
    ep = find_episode(rec)
    epd = KIT / "episodes" / ep if ep else None
    episode = read_json(epd / "episode.json", {}) if epd else {}
    gates = read_json(epd / "out/gates.json", {}) if epd else {}
    fmt = read_json(epd / "publish/format.json", {}) if epd else {}
    script = read_json(epd / "script.json", {}) if epd else {}
    kind = rec.get("kind") or "video"
    names = sorted({norm(n) for n in ((claim or {}).get("names") or [])} | {norm(rec.get("name"))} - {""})
    title = rec.get("title") or ""
    pub = parse_iso(rec.get("published_utc"))
    name_first = starts_with_name(title, names)
    trend_text, trend = trend_feature(claim, status)
    vidiq_text, vidiq = vidiq_feature(names)
    thumb = one_line(read_text(epd / "publish/thumb_text.txt").strip(), 120) if epd and kind == "video" else ""
    hook_file = one_line(read_text(epd / "publish/hook.txt").strip(), 160) if epd else ""
    craft = ((fmt.get("short_craft") or {}).get("hook") or {}) if isinstance(fmt, dict) else {}
    first = ""
    if isinstance(script.get("lines"), list) and script["lines"] and isinstance(script["lines"][0], dict):
        first = str(script["lines"][0].get("text") or "")
    if craft.get("kind"):
        hook = f"{str(craft['kind']).replace('_', ' ')}: {one_line(craft.get('text'), 140)} (the Short's short_craft plan)"
        hook_kind = str(craft["kind"])
    elif hook_file:
        hook, hook_kind = f"{hook_file} (publish/hook.txt)", hook_file.split(":")[0].strip().lower()
    elif first:
        hook, hook_kind = f"first spoken sentence {one_line(first_sentence(first), 100)!r}: {infer_hook(first)} (inferred from the script)", "question" if infer_hook(first) == "a question" else "cold_open"
    else:
        hook, hook_kind = NOT_RECORDED, None
    voice = episode.get("voice") or {}
    speaker = voice.get("voice") or "+".join(voice.get("blend") or {}) or ("default" if voice.get("engine") == "chatterbox" else "?")  # a blended Kokoro voice has no single name
    music = episode.get("music") or {}
    dur = gates.get("duration_v")
    duration = f"{dur:.1f} s ({int(dur // 60)}:{int(dur % 60):02d})" if isinstance(dur, (int, float)) else (rec.get("duration") or NOT_RECORDED)
    slot_dt = pub.astimezone(IST) if pub else None
    feats = [
        ("lane", rec.get("lane") or (claim or {}).get("lane") or NOT_RECORDED),
        ("format", (rec.get("format") if rec.get("format") not in (None, "", "-") else None) or (claim or {}).get("format") or "none recorded (a piece of the first batch)"),
        ("category", (claim or {}).get("category") or (status.get("topic") or {}).get("category") or NOT_RECORDED),
        ("trend at claim time", trend_text),
        ("vidIQ search demand (the name)", vidiq_text),
        ("title", f"{title!r}" if title else NOT_RECORDED),
        ("title starts with the tool's name", NOT_RECORDED if name_first is None else ("yes" if name_first else "NO (the name is not in the first 4 words)")),
        ("title length", f"{len(title)} characters" if title else NOT_RECORDED),
        ("thumbnail text", thumb or ("a Short has no custom thumbnail" if kind == "short" else f"{NOT_RECORDED} (publish/thumb_text.txt)")),
        ("look / theme", episode.get("theme") or episode.get("look") or NOT_RECORDED),
        ("voice", f"{voice.get('engine', '?')} {speaker}, speed {voice.get('speed', '?')}" if voice else NOT_RECORDED),
        ("music", f"{music.get('mood', '?')}, {music.get('bpm', '?')} bpm, {music.get('key', '?')}" if music else NOT_RECORDED),
        ("duration", duration),
        ("hook", hook),
        ("slot and weekday", f"{slot_dt:%a %d %b %H:%M} IST ({slot_dt:%A})" if slot_dt else NOT_RECORDED),
        ("news or date hook", (one_line(read_text(epd / "publish/date_hook.txt").strip(), 160) if epd else "") or f"{NOT_RECORDED} (publish/date_hook.txt)"),
    ]
    facts = {"kind": kind, "lane": rec.get("lane"), "name_first": name_first, "trend": trend, "vidiq": vidiq, "thumb": thumb, "hook_kind": hook_kind, "hook": hook, "slot": slot_dt, "names": names,
             "run": run, "episode": ep, "claim": claim}
    return feats, facts


# ---- hypotheses ---------------------------------------------------------------------------------------------------------------------
def hypotheses(rec, facts, v1, v7):
    """2-3 labelled hypotheses [(playbook rule id, text, what would confirm it)] from what this one piece shows; a hypothesis is a candidate for the review, never a finding"""
    d1 = reading(rec, "d1") or {}
    out = []
    kind, lane, tr = facts["kind"], rec.get("lane") or "batch", facts["trend"]
    views, impr, ctr = d1.get("views"), d1.get("impressions"), d1.get("ctr")
    thin = (views or 0) < THIN_VIEWS  # a share of a handful of views says nothing: hypotheses about where the views came from need a few dozen
    share = None if thin else d1.get("search_share")
    terms = [] if thin else (d1.get("search_terms") or [])
    sources = [] if thin else (d1.get("sources") or [])
    label = (v1 or {}).get("label")
    ratio = (v1 or {}).get("ratio")
    vs = f" ({ratio:.1f}x the median of its type)" if ratio else ""
    age = d1.get("age_h")
    reach = f"{fmt_num(impr)} impressions" if impr is not None else f"{fmt_num(views)} views"
    hot = ", ".join(b for b in (f"trend score {tr['score']}" if tr.get("score") is not None else None, f"HN {tr['hn']:,} points" if tr.get("hn") else None) if b)
    # 1. the topic: did what people were looking for that week decide the reach (PLAYBOOK TOP-1, TOP-3)
    if lane in ("breaking", "trend"):
        if label == "HIT":
            out.append(("TOP-1", f"A topic that was hot when it was chosen ({hot or 'trend lane'}) reached {fmt_num(views)} views{vs}: a trending tool beats an evergreen one.",
                        "the next two breaking or trend pieces also land at or above the median of their type while the evergreen pieces of the same weeks stay at or below it (n >= 3 each)"))
        elif label in ("OK", "MISS"):
            out.append(("TOP-3", f"The trend lane did not carry this piece ({hot or 'trend lane'}; {fmt_num(views)} views{vs}): the trend may have peaked before it went public, or the title missed what people typed.",
                        "pieces of this lane that go public within a day of the trend's start do better than ones that go public later (compare the publish delay of the next three)"))
        else:
            out.append(("TOP-1", f"The topic was in the {lane} lane ({hot or 'no trend numbers recorded'}) and reached {reach} and {fmt_num(views)} views at {age} h; there is no baseline to compare with yet.",
                        "once 3 earlier pieces of its type have readings, this piece's verdict and the verdicts of the next breaking or trend pieces show whether the lane beats the evergreen ones"))
    elif share is not None and share >= 50 and terms and norm(terms[0][0]) and any(norm(terms[0][0]) in n or n in norm(terms[0][0]) for n in facts["names"]):
        out.append(("TOP-1", f"People were searching for the tool's own name: {share:g}% of the views came from YouTube search and the top term was {terms[0][0]!r} ({terms[0][1]:g}%): demand for the name decided the reach{vs}.",
                    "the next evergreen pieces show a search share well under 50% (nobody searches their names) and fewer views, while a piece on a searched name shows a share over 50% again"))
    else:
        what = "An evergreen topic" if lane == "evergreen" else "A topic chosen without trend data (the first batch)"
        out.append(("TOP-1", f"{what} reached {reach}{'' if share is None else f' and {share:g}% of its views came from search'}{vs}: reach follows what is searched that week, not how good the piece is.",
                    "evergreen pieces keep landing at or below the median of their type while trend pieces land above it (n >= 3 each)"))
    # 1b. vidIQ said the name is searched, and yet few people saw the piece: the name probably means something else to searchers (PLAYBOOK TOP-4)
    vq = facts.get("vidiq") or {}
    if vq.get("label") in ("high", "medium") and (label == "MISS" or (impr is not None and impr < FEW_IMPRESSIONS)):
        around = ", ".join(vq.get("related") or []) or "its related searches"
        out.append(("TOP-4", f"vidIQ called the search demand for the name {vq['label']} (volume {vq.get('volume', '?')}/100), yet the piece reached only {reach}: the name probably means something else to the people "
                             f"who search it (around it they type: {around}).", "a name whose related searches describe the tool reaches far more people than one whose related searches are about something else, "
                             "volume being equal (compare the next topics that were looked up before their claim)"))
    # 2. videos: the name in the title, the thumbnail, the retention; Shorts: where the views came from
    if kind == "video":
        nf = facts["name_first"]
        if nf and share is not None and share >= 50:
            out.append(("TIT-2", f"A title that starts with the tool's name was found by search: {share:g}% of the views came from YouTube search ({terms[0][0]!r} {terms[0][1]:g}%)." if terms else f"A title that starts with the tool's name was found by search: {share:g}% of the views.",
                        "the next three name-first videos also show a search share of 50% or more, and a video whose title leaves the name out shows a lower one"))
        elif nf and share is not None:
            out.append(("TIT-2", f"The title starts with the tool's name, yet only {share:g}% of the views came from search: not enough people were typing the name that week.",
                        "a tool with a higher trend score gets a higher search share with the same title shape"))
        elif nf is False:
            tail = f"; {share:g}% of the views came from search" if share is not None else ""
            out.append(("TIT-2", f"The title does not start with the tool's name{tail}.", "a name-first title on a comparable tool gets a higher search share"))
        base_ctr = ((v1 or {}).get("base") or {}).get("ctr") if ((v1 or {}).get("base") or {}).get("n", 0) >= MIN_BASE else None  # a median of fewer than 3 pieces is no baseline
        thumb = f" ({facts['thumb']!r})" if facts.get("thumb") else ""
        if ctr is not None and base_ctr is not None and ctr >= base_ctr:
            out.append(("THU-1", f"The title and thumbnail{thumb} got a click-through rate of {ctr:g}% against the median {base_ctr:g}% on {fmt_num(impr)} impressions: what viewers saw made them click.",
                        "the next three videos with the same thumbnail pattern also reach a CTR at or above the median"))
        elif ctr is not None and base_ctr is not None:
            out.append(("THU-1", f"{fmt_num(impr)} people saw it but few clicked ({ctr:g}% against the median {base_ctr:g}%): the thumbnail or the title did not promise what this audience wanted{thumb}.",
                        "the next videos with a different thumbnail pattern reach a higher CTR than this one"))
        avd, dur = secs(d1.get("avd")), secs(d1.get("duration") or rec.get("duration"))
        if avd and dur and not thin:
            frac = avd / dur
            if frac >= 0.5:
                out.append(("HOK-3", f"Viewers stayed: the average view duration was {d1['avd']} of {d1.get('duration') or rec.get('duration')} ({frac:.0%}), at or above the playbook's baseline of about half.",
                            "the next videos with the same hook type also keep half of their length or more"))
            elif frac < 0.4:
                out.append(("HOK-3", f"Viewers left early: the average view duration was {d1['avd']} of {d1.get('duration') or rec.get('duration')} ({frac:.0%}), under the playbook's baseline of about half.",
                            "videos with a different hook type (see the hook feature) keep a bigger share of their length"))
    else:
        main = sources[0] if sources else None
        if main and str(main[0]).lower().startswith("shorts feed") and main[1] >= 60:
            out.append(("SHO-1", f"The views came from the Shorts feed ({main[1]:g}%), only {fmt_pct(share)} from search: the hook and the loop earned them, not the tool's name.",
                        "the next Shorts also get 60% or more of their views from the feed, whatever the trend score of their topic"))
        elif share is not None and share >= 25:
            out.append(("SHO-1", f"{share:g}% of the views came from YouTube search: this Short was found by the tool's name, not only offered by the feed.",
                        "Shorts on a searched name keep a search share of 25% or more while Shorts on unsearched names stay below it"))
        hk = facts.get("hook_kind")
        if hk and views is not None and not thin:
            out.append(("HOK-1", f"The Short's hook was {str(hk).replace('_', ' ')} and it reached {fmt_num(views)} views{vs}.",
                        "three or more Shorts with this hook type compared with three or more with another type show the same direction in views"))
        uv = d1.get("unique_viewers")
        if views and uv and views / uv >= 2.5 and not thin:
            out.append(("SHO-2", f"Viewers came back to it: {views / uv:.1f} views per unique viewer, so the loop works.", "the next Shorts keep 2.5 views per unique viewer or more"))
    # 3. timing: the weakest hypothesis, used when fewer than two others apply
    slot = facts.get("slot")
    if len(out) < 2 and slot:
        out.append(("TIM-2", f"It went public at {slot:%a %H:%M} IST ({slot:%A}); the slot may matter, but a single piece cannot tell.", "compare three or more pieces of the same type at this slot with three or more at another"))
    return out[:3]


# ---- the retro ----------------------------------------------------------------------------------------------------------------------
def metric_rows(rec):
    d1, d7 = reading(rec, "d1"), reading(rec, "d7")

    def cell(r, key, conv=fmt_num):
        return conv(r.get(key)) if r else "-"

    def term(r):
        t = (r or {}).get("search_terms") or []
        return f"{t[0][0]} ({t[0][1]:g}%)" if t else "-"

    def main(r):
        s = (r or {}).get("sources") or []
        return f"{s[0][0]} {s[0][1]:g}%" if s else "-"

    ident = lambda x: "-" if x is None else str(x)
    stay = [(label, cell(d1, key, fmt_pct), cell(d7, key, fmt_pct)) for label, key in (("stayed to watch", "stayed_to_watch"), ("average percentage viewed", "avg_pct_viewed"))
            if any(r and r.get(key) is not None for r in (d1, d7))]  # Shorts only (Engagement tab)
    return stay + [("impressions", cell(d1, "impressions"), cell(d7, "impressions")), ("click-through rate", cell(d1, "ctr", fmt_pct), cell(d7, "ctr", fmt_pct)),
            ("views", cell(d1, "views"), cell(d7, "views")), ("unique viewers", cell(d1, "unique_viewers"), cell(d7, "unique_viewers")),
            ("search share", cell(d1, "search_share", fmt_pct), cell(d7, "search_share", fmt_pct)), ("top search term", term(d1), term(d7)), ("main source", main(d1), main(d7)),
            ("average view duration", cell(d1, "avd", ident), cell(d7, "avd", ident)), ("engaged views (from impressions)", cell(d1, "engaged_views"), cell(d7, "engaged_views")),
            ("watch hours (from impressions)", cell(d1, "watch_hours", ident), cell(d7, "watch_hours", ident)),
            ("age at the reading", f"{d1['age_h']} h" if d1 and d1.get("age_h") is not None else "-", f"{d7['age_h']} h" if d7 and d7.get("age_h") is not None else "-")]


def render_retro(pieces, rec, claims, vd):
    pid = piece_id(rec)
    feats, facts = gather(rec, claims)
    v1, v7 = vd.get((rec.get("video_id"), "d1")), vd.get((rec.get("video_id"), "d7"))
    kind = "Short" if rec.get("kind") == "short" else "video"
    pub = parse_iso(rec.get("published_utc"))
    url = f"https://youtube.com/shorts/{rec['video_id']}" if kind == "Short" else f"https://youtu.be/{rec['video_id']}"
    L = [f"# Retro: {rec.get('title') or pid}", "",
         f"piece: {pid} ({kind})   url: {url}   run: {rec.get('run') or 'none (made before the daily factory)'}   public since: {when_ist(pub)} IST", ""]
    for slot, v in (("d1", v1), ("d7", v7)):
        if v:
            L.append(f"RESULT at {SLOT_NAME[slot]}: **{v['label']}**: {v['why']}.")
        elif slot == "d1":
            L.append("RESULT at 24-48 h: not read (the first reading is a failed or missing one).")
        else:
            L.append("RESULT at 7 days: not read yet (the second reading is taken 7-12 days after the piece went public).")
    L += ["", f"Rule: HIT = views >= {HIT_X:g}x the median of the last {BASE_N} pieces of the same type published before this one (a video also needs a CTR at or above the median CTR); MISS = views <= {MISS_X:g}x; "
          f"otherwise OK; fewer than {MIN_BASE} earlier pieces = NO BASELINE. n is printed; with this few pieces a verdict is a hint, never a finding. Numbers grow with age: compare pieces read at a similar age.", "",
          "## Features", "", "| feature | value |", "|--|--|"]
    L += [f"| {k} | {str(v).replace('|', '/')} |" for k, v in feats]
    L += ["", "## Metrics (since published: the YouTube APIs since 28 Dec, Studio's Reach and Engagement tabs before and for impressions/CTR)", "", "| metric | 24-48 h | 7 days |", "|--|--|--|"]
    L += [f"| {a} | {b} | {c} |" for a, b, c in metric_rows(rec)]
    d1, d7 = reading(rec, "d1"), reading(rec, "d7")
    if d1 and d7 and d1.get("views"):
        L += ["", f"Growth: {fmt_num(d1['views'])} views at {d1.get('age_h')} h became {fmt_num(d7['views'])} at {d7.get('age_h')} h (x{d7['views'] / d1['views']:.1f})."]
    hs = hypotheses(rec, facts, v1, v7)
    L += ["", "## Hypotheses (labelled: one piece is an anecdote; the review decides what goes into the PLAYBOOK)", ""]
    for i, (rule, text, confirm) in enumerate(hs, 1):
        L += [f"{i}. HYPOTHESIS (n = 1, relates to PLAYBOOK {rule}): {text}", f"   Would confirm it: {confirm}."]
    if not hs:
        L.append("(no hypothesis: the reading holds too little)")
    return pid, "\n".join(L) + "\n"


def run(now=None, dry=False):
    """write the retros and INDEX.md; returns {'written': [...], 'unchanged': [...], 'pieces': n}"""
    pieces = load_pieces()
    claims = load_claims()
    vd = verdicts(pieces)
    written, unchanged, index = [], [], []
    for rec in sorted(pieces, key=lambda r: parse_iso(r.get("published_utc")) or datetime.min.replace(tzinfo=UTC), reverse=True):
        if not (reading(rec, "d1") or reading(rec, "d7")):
            continue
        pid, text = render_retro(pieces, rec, claims, vd)
        path = RETROS / f"{pid}.md"
        if dry:
            (written if read_text(path, None) != text else unchanged).append(pid)
        elif write_atomic(path, text):
            written.append(pid)
        else:
            unchanged.append(pid)
        v1, v7 = vd.get((rec.get("video_id"), "d1")), vd.get((rec.get("video_id"), "d7"))
        index.append(f"| {when_ist(parse_iso(rec.get('published_utc')))} | [{pid}]({pid}.md) | {rec.get('kind')} | {rec.get('lane')} | {(v1 or {}).get('label', '-')} | {(v7 or {}).get('label', '-')} | "
                     f"{fmt_num((reading(rec, 'd1') or {}).get('views'))} | {fmt_num((reading(rec, 'd7') or {}).get('views'))} |")
    head = ["# Retros: one file per piece that has a reading", "", f"Written by `bin/retro.py` from daily/analytics.json ({hitrate_line()}). The verdict is against the channel's own baseline (README of the learning loop).",
            "", "| published (IST) | retro | type | lane | verdict 24-48 h | verdict 7 days | views 24-48 h | views 7 days |", "|--|--|--|--|--|--|--|--|"]
    if index and not dry:
        write_atomic(RETROS / "INDEX.md", "\n".join(head + index) + "\n")
    return {"written": written, "unchanged": unchanged, "pieces": len(index)}


def readings(pieces=None):
    """every complete reading on file: {'key': 'video_id:slot', 'piece', 'name', 'kind', 'slot', 'views', 'verdict', ...}. The supervisor compares the keys with the readings the last review covered;
    a reading still waiting for API numbers ("pending", stats_digest.py) joins once they are filled in"""
    pieces = load_pieces() if pieces is None else pieces
    vd = verdicts(pieces)
    out = []
    for rec in pieces:
        for slot in ("d1", "d7"):
            rd = reading(rec, slot)
            if rd and not rd.get("pending"):
                out.append({"key": f"{rec.get('video_id')}:{slot}", "video_id": rec.get("video_id"), "slot": slot, "piece": piece_id(rec), "name": rec.get("name"), "kind": rec.get("kind"),
                            "title": rec.get("title"), "views": rd.get("views"), "verdict": (vd.get((rec.get("video_id"), slot)) or {}).get("label"), "measured_utc": rd.get("measured_utc")})
    return out


# ---- the weekly report --------------------------------------------------------------------------------------------------------------
def week_due(now):
    """the latest Monday 09:00 IST at or before now (aware, IST)"""
    n = now.astimezone(IST)
    due = n.replace(hour=9, minute=0, second=0, microsecond=0) - timedelta(days=n.weekday())
    return due - timedelta(days=7) if due > n else due


def published_this_week(start, end):
    """(videos, shorts) that the ytauto database lists as done and published in [start, end), read-only; None when the database is missing or unreadable (the report then leaves the count out)"""
    db = HOME / "Hermes/yt-automation/state.db"
    if not db.exists():
        return None
    try:
        con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
        try:
            rows = con.execute("SELECT status, publish_at, video_url FROM jobs").fetchall()
        finally:
            con.close()
    except sqlite3.Error:
        return None
    videos = shorts = 0
    for status, publish_at, url in rows:
        at = parse_iso(publish_at)
        if status != "done" or not url or not at or not (start <= at < end):
            continue
        if "/shorts/" in url:
            shorts += 1
        else:
            videos += 1
    return videos, shorts


def playbook_changes(start, now):
    out = []
    for line in read_text(DAILY / "PLAYBOOK.md").splitlines():
        m = re.match(r"^- (\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))?(?: IST)? (.+)$", line)
        if not m:
            continue
        try:
            at = datetime.strptime(f"{m.group(1)} {m.group(2) or '00:00'}", "%Y-%m-%d %H:%M").replace(tzinfo=IST)
        except ValueError:
            continue
        if start <= at <= now:
            out.append(f"{at:%a %d %b %H:%M}: {one_line(m.group(3), 150)}")
    return out


def mistakes_this_week(start, now):
    """(ids of the rows dated in [start, now], total rows, rows without a guard)"""
    ids, total, open_ids = [], 0, []
    for line in read_text(DAILY / "MISTAKES.md").splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 7 or not re.match(r"^M\d+$", cells[0]):
            continue
        total += 1
        guard = cells[6].strip()
        if not guard or guard.lower() in ("todo", "open") or (guard.upper().startswith("NONE") and len(guard) <= 5):
            open_ids.append(cells[0])
        try:
            day = datetime.strptime(cells[1], "%Y-%m-%d").replace(tzinfo=IST)
        except ValueError:
            continue
        if start - timedelta(days=1) <= day <= now:
            ids.append(cells[0])
    return ids, total, open_ids


def owner_items():
    """short lines about what only the owner can do: sign in, ALERT.md, and the open items of OWNER-TODO.md per run"""
    out = []
    if (HOME / "Hermes/yt-automation/NEEDS_LOGIN").exists():
        out.append("sign in to YouTube (`ytauto login`): the robot is blocked until you do")
    if (DAILY / "ALERT.md").exists():
        out.append("read daily/ALERT.md (the disk is nearly full)")
    section, counts = None, []
    for line in read_text(DAILY / "OWNER-TODO.md").splitlines():
        if line.startswith("## "):
            section = re.sub(r"\s*\(.*$", "", line[3:]).strip()
            counts.append([section, 0])
        elif line.startswith("- ") and counts:
            counts[-1][1] += 1
    counts = [c for c in counts if c[1]]
    if counts:
        out.append(f"{sum(c[1] for c in counts)} open items in daily/OWNER-TODO.md ({', '.join(f'{c[0]} {c[1]}' for c in counts[:4])}{', ...' if len(counts) > 4 else ''}); each is a small Studio or e-mail chore")
    return out


def weekly_text(now=None):
    now = now or datetime.now(UTC)
    due = week_due(now)
    start, end = due - timedelta(days=7), due
    pieces = load_pieces()
    vd = verdicts(pieces)
    week = [r for r in pieces if (p := parse_iso(r.get("published_utc"))) and start <= p < end]
    read = [r for r in week if reading(r, "d1")]
    counted = published_this_week(start, end)

    def line(r):
        d = reading(r, "d1")
        v = vd.get((r.get("video_id"), "d1"), {})
        bits = [f"{fmt_num(d['views'])} views"] + ([f"{fmt_num(d['impressions'])} impressions"] if d.get("impressions") is not None else []) + [f"at {d.get('age_h')} h"]
        if d.get("ctr") is not None:
            bits.append(f"CTR {fmt_pct(d['ctr'])}")
        if d.get("search_share") is not None:
            bits.append(f"{fmt_pct(d['search_share'])} from search")
        return f"{r.get('name')} {'Short' if r.get('kind') == 'short' else 'video'} ({r.get('lane')}): " + ", ".join(bits) + (f" [{v['label']}]" if v.get("label") not in (None, "NO BASELINE") else "")

    by_views = sorted(read, key=lambda r: reading(r, "d1")["views"], reverse=True)
    verdict_of = lambda r: vd.get((r.get("video_id"), "d1"), {}).get("label")
    hits = [r for r in by_views if verdict_of(r) == "HIT"]
    misses = [r for r in reversed(by_views) if verdict_of(r) == "MISS"]
    k = max(1, min(2, len(by_views) // 2))  # without verdicts the best and the weakest readings are the top and the bottom k, never the same piece twice
    best = hits[:3] if hits else [r for r in by_views if r not in misses][:k]
    worst = misses[:3] if misses else [r for r in reversed(by_views) if r not in best and r not in hits][:k]
    worked = [line(r) for r in best]
    failed = [line(r) for r in worst]
    if worked and not hits:
        worked[0] = "(no HIT yet, so simply the best readings) " + worked[0]
    if failed and not misses:
        failed[0] = "(no MISS yet, so simply the weakest readings) " + failed[0]
    total = counted[0] + counted[1] if counted else len(week)
    ids, n_rows, open_ids = mistakes_this_week(start, now)
    h = hitrate(pieces)
    mist = f"mistakes recorded this week: {len(ids)} ({', '.join(ids[:6])}{', ...' if len(ids) > 6 else ''}); rows without a guard: {len(open_ids)} of {n_rows}." if ids else None
    sections = {"worked": worked[:3] or ["nothing to report yet: no piece of this week has a reading."], "failed": failed[:3] or ["nothing to report yet."],
                "changes": playbook_changes(start, now)[:2] or ["nothing: no rule was added, promoted or retired (the review does that when it has new evidence)."],
                "owner": owner_items()[:3] or ["nothing: the factory runs by itself."]}

    def compose(mist_line):
        L = [f"# WEEKLY: {start:%a %d %b} to {(end - timedelta(days=1)):%a %d %b %Y}", "",
             "Written " + f"{now.astimezone(IST):%a %d %b %H:%M} IST by bin/retro.py from the numbers (no model); the review may add to it. Small samples: hints, not findings.",
             (f"Published: {counted[0]} videos and {counted[1]} Shorts. " if counted else "") + f"Read so far: {len(read)} of {total} pieces ({max(total - len(read), 0)} not readable yet: under 24 h public, or the reading failed).",
             hitrate_line(h)[0].upper() + hitrate_line(h)[1:] + ".", "", "## What worked"]
        L += [f"- {t}" for t in sections["worked"]] + ["", "## What did not"] + [f"- {t}" for t in sections["failed"]] + ([f"- {mist_line}"] if mist_line else [])
        L += ["", "## What changed in the playbook"] + [f"- {t}" for t in sections["changes"]] + ["", "## What the owner must do"] + [f"- {t}" for t in sections["owner"]]
        return L

    L = compose(mist)
    for key in ("failed", "worked", "changes", "failed", "worked", "changes", "owner", "owner"):  # keep the promise of the file (25 lines at most): shorten the least important lists first, the owner's last
        if len(L) <= WEEKLY_MAX_LINES:
            break
        if len(sections[key]) > 1:
            sections[key].pop()
            L = compose(mist)
    if len(L) > WEEKLY_MAX_LINES:
        L = compose(None)[:WEEKLY_MAX_LINES]
    return "\n".join(L) + "\n", due


def weekly(now=None, dry=False):
    text, due = weekly_text(now)
    return {"week_of": (due - timedelta(days=7)).date().isoformat(), "due": due.isoformat(), "written": False if dry else write_atomic(WEEKLY, text), "lines": text.count("\n")}


# ---- command line -------------------------------------------------------------------------------------------------------------------
def main(argv=None):
    ap = argparse.ArgumentParser(description="the learning loop's retros, hit rate and weekly report")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("run", help="write the retros")
    p.add_argument("--now")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--json", action="store_true")
    p = sub.add_parser("hitrate", help="the hit rate of the last 8 pieces")
    p.add_argument("--json", action="store_true")
    p = sub.add_parser("weekly", help="write WEEKLY.md")
    p.add_argument("--now")
    p.add_argument("--dry-run", action="store_true")
    p = sub.add_parser("show", help="print one retro")
    p.add_argument("piece")
    a = ap.parse_args(argv)
    if a.cmd == "run":
        res = run(parse_iso(a.now) if a.now else None, a.dry_run)
        print(json.dumps(res, ensure_ascii=False) if a.json else f"retro: {len(res['written'])} written, {len(res['unchanged'])} unchanged, {res['pieces']} pieces with a reading" + (" (dry run)" if a.dry_run else ""))
        return 0
    if a.cmd == "hitrate":
        h = hitrate()
        print(json.dumps(h) if a.json else hitrate_line(h))
        return 0
    if a.cmd == "weekly":
        res = weekly(parse_iso(a.now) if a.now else None, a.dry_run)
        print(json.dumps(res))
        return 0
    if a.cmd == "show":
        pieces, claims = load_pieces(), load_claims()
        vd = verdicts(pieces)
        for rec in pieces:
            if a.piece in (rec.get("video_id"), piece_id(rec)):
                print(render_retro(pieces, rec, claims, vd)[1])
                return 0
        print(f"no piece {a.piece!r} in daily/analytics.json", file=sys.stderr)
        return 2
    return 2


if __name__ == "__main__":
    sys.exit(main())
