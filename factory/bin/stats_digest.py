#!/usr/bin/env python3
"""stats_digest.py [--min-h 24] [--max-h 48] [--late-h 96] [--max-pieces 12] [--ids ID[,ID..]] [--dry-run] [--json] [--now ISO]

The channel's ANALYTICS DIGEST (owner assistant order, Mon 21 Dec 2026 13:30 IST): what the pieces really did in their first 24-48 hours, so that the topic stage of the next
builder chooses with numbers. Read-only on YouTube: the only thing that touches Studio is bin/studio_stats.py (the robot's signed-in profile, the same lock as the tick and the verifier).

  1. every ytauto job that is `done`, has a video URL and went public --min-h .. --max-h hours ago is a piece to read; so that a skipped day does not lose a piece, an older one up to
     --late-h hours is read too when it has no reading yet;
  2. studio_stats.py prints the visible text of each video's Reach tab ("since published"); parse_reach() turns it into impressions, click-through rate, views, unique viewers, the
     traffic sources (with the YouTube search share) and the YouTube search terms. A Short has no impressions or CTR in Studio: its numbers are views and the sources, plus (from its
     Engagement tab, parse_engagement()) "Stayed to watch" and "Average percentage viewed";
  3. the readings are merged into daily/analytics.json (one record per video id, kept 30 days; a good reading is never replaced by a failed one) and daily/ANALYTICS.md is rewritten:
     piece, lane, format, impressions, CTR, views, search share, top search term, main source, plus a few computed lines. A piece is read once, 24-48 h after it went public, so the
     rows are comparable with each other;
  4. SECOND READING at 7 days (learning addendum, L2): a piece that is 7 days public (D7_MIN_H hours; up to D7_MAX_H when a day was skipped) and has no good 7-day reading is read once more
     the same way and kept as the `d7` part of its record (the 24-48 h numbers stay where they are); bin/retro.py compares the two. Studio's Reach tab also gives "engaged views from
     impressions" and "watch time from impressions (hours)": they are read as engaged_views and watch_hours.
Lane and format: the claim of the run that made the piece (daily/topics.jsonl) and the episode's publish/format.json; pieces made before the daily factory (the first batch) are lane "batch".

API MODE (Tool Man's upload_method is api in ytauto/config.yaml, since 28 Dec): the numbers come from the YouTube APIs through bin/api_stats.py instead. Views are read at the reading; retention,
traffic sources and search terms (Analytics API) are about 3 days late, so the record keeps "pending" until a later run fills them in (given up after PENDING_MAX_D days). "Stayed to watch" is the
Shorts feed's engagedViews/views. Studio is opened only for long videos, for impressions and CTR, and only while the YouTube Reporting API's reach reports are not available (a Short needs no Studio).

The supervisor calls it once a day at 14:30 IST when no run is uploading (RUNBOOK section 3 tells the topic stage to read ANALYTICS.md). By hand:  python3 ~/hermes-run/bin/stats_digest.py
Exit: 0 fine (also when nothing was due), 2 every reading failed, 3 the robot was busy (try again later; when it got busy only after some pieces were read, those are kept: status "partial"),
4 YouTube is signed out, or the API sign-in refused (the owner signs in; nothing was changed).
--json prints one summary line (the supervisor reads it).  --dry-run lists what would be read and changes nothing.  --ids reads exactly these video ids (any age).
Environment: DAILY_HOME (default ~/hermes-run); DIGEST_STATS_CMD replaces the studio_stats command and DIGEST_API_CMD the api_stats one (the tests use fakes); DIGEST_BUSY_WAIT_S (default 90):
how long to wait for the robot.
"""
from __future__ import annotations

import argparse
import fcntl
import json
import os
import re
import shlex
import signal
import sqlite3
import statistics
import subprocess
import sys
import time
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
BIN = Path(__file__).resolve().parent
DAILY = HOME / "daily"
KIT = HOME / "Hermes/Motion_as_kit"
YT = HOME / "Hermes/yt-automation"
STORE = DAILY / "analytics.json"
REPORT = DAILY / "ANALYTICS.md"
IST = ZoneInfo("Asia/Kolkata")
UTC = timezone.utc
KEEP_DAYS = 30
D7_MIN_H = float(os.environ.get("DIGEST_D7_MIN_H", 168))  # the second reading (d7) of a piece: from 7 days after it went public ...
D7_MAX_H = float(os.environ.get("DIGEST_D7_MAX_H", 288))  # ... until 12 days (a skipped day or two loses nothing; the record says the real age)
PER_CALL = 1  # videos per studio_stats call: one fresh browser each, so that no page can still show the previous video (see stale_page)
PACIFIC = ZoneInfo("America/Los_Angeles")  # the days the YouTube APIs count in
PENDING_MAX_D = 10  # API mode: days after a reading's window before the numbers it still waits for are given up
ANALYTICS_FIELDS = ("avd", "sources", "search_share", "search_total", "search_terms", "stayed_to_watch", "avg_pct_viewed")  # from the Analytics API
STUDIO_FIELDS = ("impressions", "ctr", "views", "unique_viewers", "avd", "engaged_views", "watch_hours", "duration", "search_share", "search_total", "sources", "search_terms")  # a Reach tab's
READING_FIELDS = ("title", "measured_utc", "age_h", "ok", "impressions", "ctr", "views", "unique_viewers", "avd", "engaged_views", "watch_hours", "search_share", "search_total",
                  "sources", "search_terms", "stayed_to_watch", "avg_pct_viewed", "title_differs", "error", "raw", "via", "pending")  # what one reading holds: the d7 part of a record has exactly these
LANES = ("breaking", "trend", "evergreen", "batch")

LESSON = ("**What the first numbers taught (owner, Mon 21 Dec 2026):** a video's reach is decided by how many people search the tool's name right now. So a tool that is trending THIS WEEK "
          "beats an evergreen one, the title starts with the exact tool name people type into search, and a trend loses value every day it waits. Studio shows no impressions for a Short: "
          "judge it by its views and by where they came from (Shorts feed or search).")


# ---- parsing the Reach tab text -----------------------------------------------------------------------------------------------------
NUM = re.compile(r"^([0-9][0-9,]*(?:\.[0-9]+)?)\s*([KMB])?$", re.I)
PCT = re.compile(r"^([0-9]+(?:\.[0-9]+)?)\s*%$")
DUR = re.compile(r"^\d{1,2}:\d{2}(?::\d{2})?$")
MULT = {"K": 1e3, "M": 1e6, "B": 1e9}


def num(tok):
    """'8.9K' -> 8900, '1,234' -> 1234, '670' -> 670; anything else None"""
    m = NUM.match((tok or "").strip())
    if not m:
        return None
    return int(round(float(m.group(1).replace(",", "")) * MULT.get((m.group(2) or "").upper(), 1)))


def pct(tok):
    m = PCT.match((tok or "").strip())
    return float(m.group(1)) if m else None


def pairs_from(toks, k):
    """(name, percent) pairs that start at toks[k]; stops at the first token that is not followed by a percent (the next block's header). Returns (pairs, next index)"""
    out = []
    while k + 1 < len(toks) and pct(toks[k]) is None and pct(toks[k + 1]) is not None:
        out.append([toks[k], pct(toks[k + 1])])
        k += 2
    return out, k


def parse_reach(text):
    """The visible text of a Studio Reach tab (lines joined with ' | ', as bin/studio_stats.py prints it) -> a dict; a field that is not on the page is None.
    ok = the views were found. kind: 'short' or 'video' as the page names itself ('How viewers found this Short')."""
    toks = [t.strip() for t in (text or "").split(" | ")]
    toks = [t for t in toks if t]
    out = {"ok": False, "kind": None, "title": None, "duration": None, "impressions": None, "ctr": None, "views": None, "unique_viewers": None, "avd": None,
           "engaged_views": None, "watch_hours": None, "sources": None, "search_share": None, "search_total": None, "search_terms": None}
    if not toks:
        return out

    def after(label, conv):  # the first `label` that is followed by a value of the right shape (the first card of the page: "Since published")
        for i in range(len(toks) - 1):
            if toks[i] == label:
                v = conv(toks[i + 1])
                if v is not None:
                    return v
        return None

    if "Your video" in toks:
        i = toks.index("Your video")
        out["title"] = toks[i + 1] if i + 1 < len(toks) else None
        out["duration"] = toks[i - 1] if i >= 1 and DUR.match(toks[i - 1]) else None
    out["impressions"] = after("Thumbnail impressions", num)
    out["views"] = after("Views", num)
    out["ctr"] = after("Thumbnail click-through rate", pct)
    out["unique_viewers"] = after("Unique viewers", num)
    out["avd"] = after("Average view duration", lambda t: t if DUR.match(t) else None)
    out["engaged_views"] = after("Engaged views from impressions", num)
    out["watch_hours"] = after("Watch time from impressions (hours)", lambda t: float(t.replace(",", "")) if re.match(r"^[0-9][0-9,]*(?:\.[0-9]+)?$", t) else None)
    for h, t in enumerate(toks):
        m = re.match(r"^How viewers found this (video|Short|live stream|premiere)", t, re.I)
        if not m:
            continue
        out["kind"] = "short" if m.group(1).lower() == "short" else "video"
        k = h + 1
        if k < len(toks) and "•" in toks[k]:  # the subtitle "Views • Since published"
            k += 1
        pairs, _ = pairs_from(toks, k)
        out["sources"] = pairs
        out["search_share"] = next((p for n, p in pairs if n.lower() == "youtube search"), 0.0 if pairs else None)
        break
    if "YouTube search terms" in toks:
        k = toks.index("YouTube search terms") + 1
        if k < len(toks) and "•" in toks[k]:
            k += 1
        if k + 1 < len(toks) and toks[k].lower().startswith("total traffic share"):
            out["search_total"] = pct(toks[k + 1])
            out["search_terms"], _ = pairs_from(toks, k + 2)
        else:
            out["search_terms"] = []  # "Not enough data"
    out["ok"] = out["views"] is not None
    return out


def parse_engagement(text):
    """The visible text of a Short's Studio Engagement tab -> {"title", "stayed_to_watch", "avg_pct_viewed"}; None when the page does not show it. Studio prints a value
    before its label ('36.9% | Stayed to watch'); a value right after the label is accepted too."""
    toks = [t.strip() for t in (text or "").split(" | ") if t.strip()]

    def near(label):
        if label in toks:
            i = toks.index(label)
            for j in (i - 1, i + 1):
                if 0 <= j < len(toks) and pct(toks[j]) is not None:
                    return pct(toks[j])
        return None

    i = toks.index("Your video") + 1 if "Your video" in toks else len(toks)
    return {"title": toks[i] if i < len(toks) else None, "stayed_to_watch": near("Stayed to watch"), "avg_pct_viewed": near("Average percentage viewed")}


# ---- the pieces ---------------------------------------------------------------------------------------------------------------------
def video_id(url):
    m = re.search(r"(?:youtu\.be/|youtube\.com/(?:shorts/|watch\?v=|embed/))([A-Za-z0-9_-]{11})", url or "")
    return m.group(1) if m else None


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def read_json(p, default=None):
    try:
        return json.loads(Path(p).read_text())
    except (OSError, ValueError):
        return default


def write_atomic(path, text):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text)
    os.replace(tmp, path)


def parse_iso(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).astimezone(UTC)
    except (TypeError, ValueError):
        return None


def load_jobs():
    """[{job, vid, url, pub (datetime), title}] of the ytauto jobs that are done and have a video url"""
    db = YT / "state.db"
    if not db.exists():
        return []
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
    try:
        rows = con.execute("SELECT id, status, publish_at, video_url FROM jobs").fetchall()
    finally:
        con.close()
    out = []
    for jid, status, pa, url in rows:
        vid, pub = video_id(url), parse_iso(pa)
        if status != "done" or not vid or not pub:
            continue
        title = (read_json(YT / "work" / jid / "metadata.json") or {}).get("title", "")
        out.append({"job": jid, "vid": vid, "url": url, "pub": pub, "title": title})
    return out


def load_context():
    """lane, format, name of every run that made pieces (daily/topics.jsonl + daily/runs/*), the seeds of the first batch, and the video id -> (run, kind) map"""
    claims, by_vid, seeds = {}, {}, []
    try:
        lines = (DAILY / "topics.jsonl").read_text().splitlines()
    except OSError:
        lines = []
    for line in lines:
        try:
            d = json.loads(line)
        except ValueError:
            continue
        op, run = d.get("op"), d.get("run")
        if op == "claim" and run:
            claims[run] = {"name": d.get("name"), "lane": d.get("lane"), "format": d.get("format")}
        elif op == "format" and run in claims:
            claims[run]["format"] = d.get("format") or claims[run].get("format")
        elif op == "release" and run:
            claims.pop(run, None)
        elif op == "publish" and run:
            for key, kind in (("video_url", "video"), ("short_url", "short")):
                v = video_id(d.get(key))
                if v:
                    by_vid[v] = (run, kind)
        elif op == "seed":
            seeds.append({"name": d.get("name"), "titles": set(d.get("titles_norm") or [])})
    return {"claims": claims, "by_vid": by_vid, "seeds": seeds}


def describe(job, ctx, parsed_kind=None):
    """name, kind, lane, format, run, episode of a job's piece"""
    run, kind = ctx["by_vid"].get(job["vid"], (None, None))
    info = {"run": run, "episode": None, "name": None, "lane": "batch", "format": "-", "kind": parsed_kind or kind}
    if run:
        meta = read_json(DAILY / "runs" / run / "meta.json", {}) or {}
        status = read_json(DAILY / "runs" / run / "STATUS.json", {}) or {}
        claim = ctx["claims"].get(run, {})
        info["lane"] = claim.get("lane") or meta.get("lane") or "evergreen"
        info["format"] = claim.get("format") or "-"
        info["name"] = claim.get("name") or (status.get("topic") or {}).get("name")
        want_short = (info["kind"] == "short")
        for ep in [e for e in (status.get("episodes") or meta.get("episodes") or []) if isinstance(e, str)]:
            if ep.endswith("-short") == want_short:
                info["episode"] = ep
        fmt = (read_json(KIT / "episodes" / info["episode"] / "publish/format.json", {}) or {}).get("format") if info["episode"] else None
        if fmt:
            info["format"] = fmt
    else:
        t = norm(job.get("title"))
        for s in ctx["seeds"]:
            if t and t in s["titles"]:
                info["name"] = s["name"]
    info["name"] = info["name"] or ((job.get("title") or "").split(":")[0].strip()[:28] or job["vid"])
    info["kind"] = info["kind"] or ("short" if "/shorts/" in (job.get("url") or "") else "video")
    return info


def pick_due(jobs, store, now, min_h, max_h, late_h, max_pieces, ids=None):
    """the jobs to read now, newest first: public min_h..max_h hours ago, plus (a skipped day) older ones up to late_h that have no good reading yet; --ids overrides it"""
    due = []
    for j in jobs:
        age = (now - j["pub"]).total_seconds() / 3600
        j["age_h"] = round(age, 1)
        if ids is not None:
            if j["vid"] in ids:
                due.append(j)
            continue
        good = bool((store["pieces"].get(j["vid"]) or {}).get("ok"))
        if age >= min_h and (age < max_h or (not good and age < late_h)):
            due.append(j)
    due.sort(key=lambda j: j["pub"], reverse=True)
    return due[:max_pieces]


def pick_due7(jobs, store, now, max_pieces, ids=None):
    """the jobs whose SECOND reading (d7) is due: public D7_MIN_H..D7_MAX_H hours (7-12 days) and no good d7 reading yet, newest first. --ids reads the 24-48 h part only"""
    if ids is not None:
        return []
    due = []
    for j in jobs:
        age = (now - j["pub"]).total_seconds() / 3600
        j["age_h"] = round(age, 1)
        good = bool(((store["pieces"].get(j["vid"]) or {}).get("d7") or {}).get("ok"))
        if not good and D7_MIN_H <= age < D7_MAX_H:
            due.append(j)
    due.sort(key=lambda j: j["pub"], reverse=True)
    return due[:max_pieces]


def known_titles(jobs):
    """{normalised title: video id} of the pieces whose title we know (the ytauto work copy's metadata.json): what tells a Reach page of ANOTHER video from the requested one"""
    return {norm(j["title"]): j["vid"] for j in jobs if j.get("title")}


def stale_page(job, title, known):
    """the video id of the OTHER piece whose page the text shows, or None. Studio is a single-page app: a second video loaded in the same browser can still show the FIRST one's numbers
    (seen on the first scheduled run, Mon 21 Dec 14:30 IST: the DeskDive Short got the Liquid Glass video's page). The page's title is the evidence: it is not the requested piece's title
    (neither one is the start of the other) and it IS the title of a different piece we know. A title that matches nobody (the owner edited it in Studio) is accepted, flagged title_differs."""
    exp, got = norm(job.get("title")), norm(title)
    if not exp or not got or got == exp or got.startswith(exp) or exp.startswith(got):
        return None
    other = known.get(got)
    return other if other and other != job["vid"] else None


# ---- reading Studio -----------------------------------------------------------------------------------------------------------------
def stats_command():
    custom = os.environ.get("DIGEST_STATS_CMD")
    if custom:
        return shlex.split(custom)
    return ["nice", "-n", "10", "xvfb-run", "-a", str(YT / ".venv/bin/python"), str(BIN / "studio_stats.py")]


def run_group(cmd, timeout):
    """run cmd in its own process group; on a timeout kill the whole group (xvfb-run, python, Chrome). -> (rc, stdout, stderr, timed_out)"""
    try:
        p = subprocess.Popen(cmd, cwd=str(YT) if YT.is_dir() else None, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=True)
    except OSError as exc:  # nice / xvfb-run / the venv python missing: an error record, not a traceback
        return 127, "", f"{type(exc).__name__}: {exc}", False
    try:
        out, err = p.communicate(timeout=timeout)
        return p.returncode, out, err, False
    except subprocess.TimeoutExpired:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except OSError:
            pass
        try:
            out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired:  # something left the group and still holds the pipes: do not wait for it
            out, err = "", ""
        return 124, out or "", err or "", True


def read_studio(ids, budget_s):
    """-> (status, {id: {"text", "error"}}, note). status: ok | busy (the robot holds the lock: `results` has what was read before, not the rest) | timeout (the rest is marked)"""
    results, pending = {}, list(ids)
    wait_s = float(os.environ.get("DIGEST_BUSY_WAIT_S", 90))
    deadline = time.time() + budget_s
    waited_from = None
    while pending:
        chunk = pending[:PER_CALL]
        rc, out, err, timed_out = run_group(stats_command() + chunk, timeout=max(30, min(150 * len(chunk), deadline - time.time())))  # a Short is read on two tabs
        got = 0
        for line in out.splitlines():
            try:
                rec = json.loads(line)
            except ValueError:
                continue
            if isinstance(rec, dict) and rec.get("video") in chunk:
                results[rec["video"]] = rec
                got += 1
        if got == 0 and not timed_out and "the robot" in (out + err).lower():  # studio_stats.py: "the robot (tick or verifier) is running: try again in a minute"
            waited_from = waited_from or time.time()
            if time.time() - waited_from >= wait_s or time.time() >= deadline:
                return "busy", results, "the robot holds the lock"
            time.sleep(min(15, max(1, wait_s / 4)))
            continue
        waited_from = None
        for vid in chunk:
            results.setdefault(vid, {"video": vid, "text": None, "error": ("timeout" if timed_out else f"no output (rc {rc}) {err.strip()[-160:]}")})
        pending = pending[len(chunk):]
        if time.time() >= deadline and pending:
            for vid in pending:
                results.setdefault(vid, {"video": vid, "text": None, "error": "out of time"})
            return "timeout", results, "out of time"
    return "ok", results, ""


# ---- reading the APIs (upload_method: api) ------------------------------------------------------------------------------------------
def api_mode():
    """Tool Man's upload_method (config.yaml, read by ytauto/upload_switch.py) is api"""
    try:
        sys.path.append(str(Path.home() / "hermes-run/Hermes/yt-automation"))
        from ytauto import upload_switch
        return upload_switch.read(YT / "config.yaml", "toolman") == "api"
    except Exception:  # noqa: BLE001 - no ytauto or no readable config: the Studio way, as before
        return False


def api_command():
    custom = os.environ.get("DIGEST_API_CMD")
    if custom:
        return shlex.split(custom)
    return ["nice", "-n", "10", str(YT / ".venv/bin/python"), str(BIN / "api_stats.py")]


def read_api(requests, budget_s):
    """bin/api_stats.py for [{"video", "start", "end", "short"}] -> (answer, "") or (None, why)"""
    args = [f"{r['video']}:{r['start']}:{r['end']}:{'short' if r['short'] else 'video'}" for r in requests]
    rc, out, err, timed_out = run_group(api_command() + ["--"] + args, timeout=max(60, budget_s))  # "--": an id may start with '-'
    for line in reversed(out.strip().splitlines()):
        try:
            data = json.loads(line)
        except ValueError:
            continue
        if isinstance(data, dict):
            return (None, str(data["error"])) if data.get("error") else (data, "")
    return None, "timeout" if timed_out else f"api_stats: no output (rc {rc}) {err.strip()[-160:]}"


def window(job, now):
    """the Pacific days a reading taken now covers: publication to the day before the reading, the same span as Studio's "since published" at that moment"""
    start = job["pub"].astimezone(PACIFIC).date()
    end = max(start, now.astimezone(PACIFIC).date() - timedelta(days=1))
    return start.isoformat(), end.isoformat()


def pending_reads(store, ids=None):
    """the stored readings that still wait for API numbers"""
    out = []
    for vid, r in store["pieces"].items():
        for slot, rd in (("d1", r), ("d7", r.get("d7") or {})):
            if rd.get("pending") and (ids is None or vid in ids):
                out.append({"vid": vid, "slot": slot, "start": rd["pending"]["start"], "end": rd["pending"]["end"], "short": r.get("kind") == "short"})
    return out


def api_record(job, data, studio_rec, reach_working, win, ctx, now, known=None):
    """a reading from api_stats' `data`; a long video is completed from its Studio Reach page (`studio_rec`) while there are no reach reports. What is not there yet is listed in "pending\""""
    studio = make_record(job, studio_rec, ctx, now, known) if studio_rec is not None else None
    title = data.get("title") or job.get("title") or ""  # YouTube's own: a video retitled after the upload keeps its new name
    d = describe({**job, "title": title}, ctx)
    out = {"video_id": job["vid"], "job": job["job"], "kind": d["kind"], "name": d["name"], "title": title, "episode": d["episode"], "run": d["run"], "lane": d["lane"], "format": d["format"],
           "published_utc": job["pub"].isoformat(timespec="seconds"), "measured_utc": now.isoformat(timespec="seconds"), "age_h": job["age_h"], "via": "api"}
    out.update({k: None for k in STUDIO_FIELDS + ("stayed_to_watch", "avg_pct_viewed")})
    out["views"], out["duration"] = data.get("views"), data.get("duration")
    analytics = data.get("analytics")
    out.update({k: (analytics or {}).get(k) for k in ANALYTICS_FIELDS})
    if d["kind"] != "short":
        out["impressions"], out["ctr"] = data.get("impressions"), data.get("ctr")
        if studio and studio["ok"]:
            out.update({k: studio[k] for k in STUDIO_FIELDS if studio.get(k) is not None})
    out["ok"] = out["views"] is not None and (studio is None or studio["ok"])
    if not out["ok"]:
        out["error"] = f"Studio's Reach tab: {studio.get('error')}" if studio and not studio["ok"] else (data.get("error") or "the API gave no views")
        return out
    need = [] if analytics or (studio and studio["ok"]) else ["analytics"]
    if d["kind"] != "short" and reach_working and out["impressions"] is None:
        need.append("reach")
    if need:
        out["pending"] = {"start": win[0], "end": win[1], "need": need}
    return out


def fill_pending(rd, data, now):
    """put a later run's numbers into a stored reading that waited for them"""
    pending = rd["pending"]
    need = set(pending.get("need") or [])
    if data.get("analytics") is not None:
        rd.update({k: data["analytics"].get(k) for k in ANALYTICS_FIELDS if rd.get(k) in (None, [])})
        need.discard("analytics")
    if data.get("impressions") is not None:
        rd.update(impressions=data["impressions"], ctr=data.get("ctr"))
        need.discard("reach")
    if not need or (now.date() - date.fromisoformat(pending["end"])).days > PENDING_MAX_D:
        del rd["pending"]
    else:
        pending["need"] = sorted(need)


def api_run(store, due, waiting, ctx, known, now, keep, budget_s):
    """API mode for the due pieces and the waiting readings -> (status, note): "ok" | "failed" | "needs_login" | "busy" (Studio's lock: the long videos not read stay due)"""
    started = time.time()
    kinds = {j["vid"]: describe(j, ctx)["kind"] for j in due}
    requests = []
    for j in due:
        start, end = window(j, now)
        requests.append({"video": j["vid"], "start": start, "end": end, "short": kinds[j["vid"]] == "short"})
    requests += [{"video": w["vid"], "start": w["start"], "end": w["end"], "short": w["short"]} for w in waiting]
    data, error = read_api(requests, min(budget_s, 300))
    if data is None:
        return ("needs_login" if error.startswith("NeedsLogin") else "failed"), error

    def answer(r):
        return (data.get("pieces") or {}).get(f"{r['video']}:{r['start']}:{r['end']}") or {"error": "api_stats gave no answer"}

    reach = data.get("reach") or {}
    studio_ids = [j["vid"] for j in due if kinds[j["vid"]] != "short" and not reach.get("working")]  # a Short never needs Studio
    left = max(60.0, budget_s - (time.time() - started))  # the supervisor's backstop counts both reads
    status, studio, note = read_studio(studio_ids, left) if studio_ids else ("ok", {}, "")
    signed_out = {v for v, r in studio.items() if not r.get("text") and "NeedsLogin" in str(r.get("error"))}
    for j, r in zip(due, requests):
        vid = j["vid"]
        if vid in studio_ids and (vid not in studio or vid in signed_out):
            continue  # Studio was busy or signed out: the long video stays due

        def record(page):
            return api_record(j, answer(r), page, reach.get("working"), (r["start"], r["end"]), ctx, now, known)

        if keep(j, record(studio.get(vid))) and status != "busy":  # a stale Studio page: one more try in a fresh browser
            again = read_studio([vid], max(60.0, budget_s / 3))[1]
            if vid in again:
                keep(j, record(again[vid]))
    for w, r in zip(waiting, requests[len(due):]):
        rd = store["pieces"].get(w["vid"])
        rd = (rd or {}).get("d7") if w["slot"] == "d7" else rd
        if rd and rd.get("pending"):
            fill_pending(rd, answer(r), now)
    if signed_out:
        return "needs_login", f"Studio is signed out: {len(signed_out)} long video(s) not read"
    if studio_ids and reach.get("note"):
        note = "; ".join(x for x in (note, f"impressions and CTR from Studio ({reach['note']})") if x)
    return ("busy" if status == "busy" else "ok"), note


# ---- the store and the report -------------------------------------------------------------------------------------------------------
def make_record(job, rec, ctx, now, known=None):
    parsed = parse_reach(rec.get("text"))
    title = job.get("title") or parsed["title"] or ""  # the work copy (and its metadata.json) is gone after 7 days: Studio's own title then names the piece
    other = stale_page(job, parsed["title"], known or {}) if parsed["ok"] else None
    if other:  # nothing of the other piece's page may leak into this piece's record
        rec = {**rec, "error": f"stale page: Studio showed the page of {other} ({str(parsed['title'])[:50]!r}) instead of this video"}
        parsed = parse_reach(None)
    d = describe({**job, "title": title}, ctx, parsed["kind"])
    out = {"video_id": job["vid"], "job": job["job"], "kind": d["kind"], "name": d["name"], "title": parsed["title"] or title, "episode": d["episode"], "run": d["run"],
           "lane": d["lane"], "format": d["format"], "published_utc": job["pub"].isoformat(timespec="seconds"), "measured_utc": now.isoformat(timespec="seconds"),
           "age_h": job["age_h"], "ok": parsed["ok"]}
    for k in ("impressions", "ctr", "views", "unique_viewers", "avd", "engaged_views", "watch_hours", "duration", "search_share", "search_total", "sources", "search_terms"):
        out[k] = parsed[k]
    eng = parse_engagement(rec.get("engagement"))
    stale_tab = other or stale_page(job, eng["title"], known or {})
    for k in ("stayed_to_watch", "avg_pct_viewed"):
        out[k] = None if stale_tab else eng[k]
    if parsed["ok"] and job.get("title") and parsed["title"] and norm(parsed["title"]) != norm(job["title"]) and not norm(parsed["title"]).startswith(norm(job["title"])) \
            and not norm(job["title"]).startswith(norm(parsed["title"])):
        out["title_differs"] = True  # the title on the page is nobody else's: most likely edited in Studio
    if not parsed["ok"]:
        out["error"] = rec.get("error") or "the Reach text had no views (Studio's page changed?)"
        out["raw"] = (rec.get("text") or "")[:600]
    return out


def purge_stale_records(store, jobs, known):
    """drop every stored reading whose page title is another piece's title (a reading taken before the stale-page check existed): it becomes due again. Returns the video ids dropped
    (a stale 7-day reading is dropped on its own and listed as '<id> (7 days)')"""
    by_vid = {j["vid"]: j for j in jobs}
    bad = [vid for vid, r in store["pieces"].items() if vid in by_vid and r.get("ok") and stale_page(by_vid[vid], r.get("title"), known)]
    for vid in bad:
        del store["pieces"][vid]
    for vid, r in list(store["pieces"].items()):
        d7 = r.get("d7")
        if vid in by_vid and d7 and d7.get("ok") and stale_page(by_vid[vid], d7.get("title"), known):
            del r["d7"]
            bad.append(f"{vid} (7 days)")
    return bad


def reading_part(rec):
    """the measurement fields of a record: the d7 part of a piece's record"""
    return {k: rec[k] for k in READING_FIELDS if k in rec}


def d7_only_shell(rec):
    """the record of a piece that was never read at 24-48 h and now has its 7-day reading: the descriptive fields, marked d1_missing, so that the report and the retro can say so"""
    shell = {k: rec.get(k) for k in ("video_id", "job", "kind", "name", "title", "episode", "run", "lane", "format", "published_utc")}
    shell.update(ok=False, d1_missing=True, error="no 24-48 h reading (the first reading is the 7-day one)", age_h=rec.get("age_h"))
    return shell


def fmt_num(n):
    if n is None:
        return "-"
    if n >= 1_000_000:
        return f"{n / 1e6:.1f}M"
    if n >= 10_000:
        return f"{n / 1e3:.0f}K"
    if n >= 1_000:
        return f"{n / 1e3:.1f}K"
    return str(int(n))


def fmt_pct(p):
    return "-" if p is None else f"{p:.1f}%"


def med(values):
    values = [v for v in values if v is not None]
    return statistics.median(values) if values else None


def own_name(rec):
    """is the top search term the tool's own name (the lesson: people search the name)?"""
    terms = rec.get("search_terms") or []
    if not terms:
        return None
    t, n = norm(terms[0][0]), norm(rec.get("name"))
    return bool(t and n and (t in n or n in t))


def waits(rec, part):
    """this reading still waits for numbers of the API `part` ("analytics" or "reach"): its empty cells show "…", not "-\""""
    return part in ((rec.get("pending") or {}).get("need") or [])


def source_line(store):
    if store.get("source") != "api":
        return ("Read this BEFORE you choose a topic (RUNBOOK section 3). Source: YouTube Studio, Reach tab, \"since published\", read-only through `bin/studio_stats.py`. Each piece is read once, "
                "24-48 h after it went public, so the rows are comparable, and once more at 7 days (own table below; `bin/retro.py` writes daily/retros/ from both).")
    return ("Read this BEFORE you choose a topic (RUNBOOK section 3). Source: the YouTube APIs, read-only through `bin/api_stats.py`: views since published; retention, traffic sources and search terms "
            "from the Analytics API, about 3 days late (\"…\" until a later refresh fills them in); stayed to watch = the Shorts feed's engaged views per view. Impressions and CTR of long videos come "
            "from Studio's Reach tab while the YouTube Reporting API is not enabled. Each piece is read once, 24-48 h after it went public, so the rows are comparable, and once more at 7 days "
            "(own table below; `bin/retro.py` writes daily/retros/ from both).")


def render_report(store, now):
    recs = sorted(store["pieces"].values(), key=lambda r: r.get("published_utc") or "", reverse=True)
    good = [r for r in recs if r.get("ok")]
    last = store.get("last_run") or {}
    L = [f"# ANALYTICS: how the channel's pieces did in their first 24-48 hours and at 7 days (read {now.astimezone(IST):%a %d %b %H:%M} IST)", "",
         source_line(store) + " The supervisor refreshes this file every day at 14:30 IST when no run is uploading (`bin/stats_digest.py`; the raw numbers are in `daily/analytics.json`).",
         "", LESSON, "", "## Readings at 24-48 h (newest first)", ""]
    if not recs:
        L.append("No piece has been read yet (the first reading is 24 h after a piece goes public).")
    else:
        L += ["| published (IST) | piece | lane | format | impressions | CTR | views | search share | top search term | main source | age at reading | title |", "|--|--|--|--|--|--|--|--|--|--|--|--|"]
        for r in recs:
            pub = parse_iso(r.get("published_utc"))
            when = pub.astimezone(IST).strftime("%a %d %b %H:%M") if pub else "?"
            piece = f"{r.get('name')} {'Short' if r.get('kind') == 'short' else 'video'}"
            if not r.get("ok"):
                L.append(f"| {when} | {piece} | {r.get('lane')} | {r.get('format')} | not read: {str(r.get('error'))[:70]} | | | | | | {r.get('age_h')} h | {str(r.get('title'))[:60]} |")
                continue
            terms, src = r.get("search_terms") or [], r.get("sources") or []
            gap, gap_reach = "…" if waits(r, "analytics") else "-", "…" if waits(r, "reach") else "-"
            L.append(f"| {when} | {piece} | {r.get('lane')} | {r.get('format')} | {gap_reach if r.get('impressions') is None else fmt_num(r['impressions'])} | "
                     f"{gap_reach if r.get('ctr') is None else fmt_pct(r['ctr'])} | {fmt_num(r.get('views'))} | {gap if r.get('search_share') is None else fmt_pct(r['search_share'])} | "
                     f"{f'{terms[0][0]} ({terms[0][1]:g}%)' if terms else gap} | {f'{src[0][0]} {src[0][1]:g}%' if src else gap} | {r.get('age_h')} h | {str(r.get('title'))[:60]} |")
    vids = [r for r in good if r.get("kind") != "short"]
    shorts = [r for r in good if r.get("kind") == "short"]
    with7 = [r for r in recs if (r.get("d7") or {}).get("ok")]
    kept = [r for r in shorts if r.get("stayed_to_watch") is not None or r.get("avg_pct_viewed") is not None]
    if kept:
        L += ["", "## Shorts: did people stay? (24-48 h)", "", "| published (IST) | Short | stayed to watch | average percentage viewed | views |", "|--|--|--|--|--|"]
        for r in kept:
            pub = parse_iso(r.get("published_utc"))
            L.append(f"| {pub.astimezone(IST).strftime('%a %d %b %H:%M') if pub else '?'} | {r.get('name')} | {fmt_pct(r.get('stayed_to_watch'))} | {fmt_pct(r.get('avg_pct_viewed'))} | {fmt_num(r.get('views'))} |")
    L += ["", "## Readings at 7 days (the second reading of a piece, 7-12 days after it went public)", ""]
    if not with7:
        L.append("No piece has a 7-day reading yet (the first is due 7 days after the first piece went public).")
    else:
        L += ["| published (IST) | piece | views at 24-48 h | views at 7 d | growth | impressions | CTR | search share | avg view duration | engaged views | age at reading |", "|--|--|--|--|--|--|--|--|--|--|--|"]
        for r in with7:
            d7, pub = r["d7"], parse_iso(r.get("published_utc"))
            first = r.get("views") if r.get("ok") else None
            growth = f"x{d7['views'] / first:.1f}" if first and d7.get("views") is not None else "-"
            gap, gap_reach = "…" if waits(d7, "analytics") else "-", "…" if waits(d7, "reach") else "-"
            L.append(f"| {pub.astimezone(IST).strftime('%a %d %b %H:%M') if pub else '?'} | {r.get('name')} {'Short' if r.get('kind') == 'short' else 'video'} | {fmt_num(first)} | {fmt_num(d7.get('views'))} | {growth} | "
                     f"{gap_reach if d7.get('impressions') is None else fmt_num(d7['impressions'])} | {gap_reach if d7.get('ctr') is None else fmt_pct(d7['ctr'])} | "
                     f"{gap if d7.get('search_share') is None else fmt_pct(d7['search_share'])} | {d7.get('avd') or gap} | {fmt_num(d7.get('engaged_views'))} | {d7.get('age_h')} h |")
    L += ["", "## What the numbers say (small samples: read them as hints)", ""]
    if not good:
        L.append("- nothing to compare yet.")
    if vids:
        L.append(f"- videos read: {len(vids)}; median impressions {fmt_num(med([r.get('impressions') for r in vids]))}, median CTR {fmt_pct(med([r.get('ctr') for r in vids]))}, "
                 f"median views {fmt_num(med([r.get('views') for r in vids]))}, median search share {fmt_pct(med([r.get('search_share') for r in vids]))}.")
        for lane in LANES:
            sel = [r for r in vids if r.get("lane") == lane]
            if sel:
                L.append(f"  - lane {lane} ({len(sel)}): median impressions {fmt_num(med([r.get('impressions') for r in sel]))}, CTR {fmt_pct(med([r.get('ctr') for r in sel]))}, "
                         f"views {fmt_num(med([r.get('views') for r in sel]))}, search share {fmt_pct(med([r.get('search_share') for r in sel]))}")
        flags = [own_name(r) for r in vids if own_name(r) is not None]
        if flags:
            L.append(f"- the top YouTube search term is the tool's own name in {sum(flags)} of {len(flags)} videos that have search terms.")
        best = max(vids, key=lambda r: r.get("impressions") or 0)
        L.append(f"- most impressions: {best.get('name')} video, {fmt_num(best.get('impressions'))} (CTR {fmt_pct(best.get('ctr'))}, search share {fmt_pct(best.get('search_share'))}).")
    if shorts:
        main = Counter(r["sources"][0][0] for r in shorts if r.get("sources"))
        L.append(f"- Shorts read: {len(shorts)}; median views {fmt_num(med([r.get('views') for r in shorts]))}; main source: " + (", ".join(f"{n} in {c}" for n, c in main.most_common()) or "-") + ".")
        if kept:
            L.append(f"- Shorts with retention numbers: {len(kept)}; median stayed to watch {fmt_pct(med([r.get('stayed_to_watch') for r in kept]))}, "
                     f"median average percentage viewed {fmt_pct(med([r.get('avg_pct_viewed') for r in kept]))} (set the channel's own pass mark after 6).")
    failed = [r for r in recs if not r.get("ok") and not r.get("d1_missing")]
    if failed:
        L += ["", f"## Not readable yet ({len(failed)}): tried again at the next refresh while the piece is under 96 h old"]
        L += [f"- {r.get('name')} {r.get('kind')}: {str(r.get('error'))[:120]}" for r in failed]
    L += ["", f"Last run: {last.get('status', '?')}, {last.get('measured', 0)} read, {last.get('failed', 0)} failed" + (f" ({last.get('note')})" if last.get("note") else "") + "."]
    return "\n".join(L) + "\n"


def load_store():
    d = read_json(STORE, {}) or {}
    d.setdefault("pieces", {})
    return d


# ---- main ---------------------------------------------------------------------------------------------------------------------------
def main(argv=None):
    ap = argparse.ArgumentParser(description="channel analytics digest: ANALYTICS.md from the Studio Reach tab of the pieces that are 24-48 h public")
    ap.add_argument("--min-h", type=float, default=24)
    ap.add_argument("--max-h", type=float, default=48)
    ap.add_argument("--late-h", type=float, default=96)
    ap.add_argument("--max-pieces", type=int, default=12)
    ap.add_argument("--ids", help="read exactly these video ids (comma separated), whatever their age")
    ap.add_argument("--timeout", type=float, default=720, help="budget in seconds for all readings together")
    ap.add_argument("--now", help="ISO time that replaces the clock (tests, or a look at a past window)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--json", action="store_true", help="print one summary line")
    a = ap.parse_args(argv)
    now = parse_iso(a.now) if a.now else datetime.now(UTC)
    t0 = time.time()
    DAILY.mkdir(parents=True, exist_ok=True)
    lock = open(DAILY / ".analytics.lock", "a+")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return emit(a, {"ok": False, "status": "busy", "note": "another digest is running"}, 3)
    store = load_store()
    try:
        jobs = load_jobs()
    except sqlite3.Error as exc:
        return emit(a, {"ok": False, "status": "failed", "note": f"ytauto database: {exc}"}, 2)
    try:
        ctx = load_context()
    except Exception as exc:  # noqa: BLE001 - lane and format are nice to have, the numbers are not
        ctx = {"claims": {}, "by_vid": {}, "seeds": []}
        print(f"context unreadable: {exc}", file=sys.stderr)
    ids = {x.strip() for x in a.ids.split(",") if x.strip()} if a.ids else None
    known = known_titles(jobs)
    purged = purge_stale_records(store, jobs, known)  # readings taken before the stale-page check: they are due again below
    due1 = pick_due(jobs, store, now, a.min_h, a.max_h, a.late_h, a.max_pieces, ids)
    due7 = [j for j in pick_due7(jobs, store, now, a.max_pieces, ids) if j not in due1]
    for j in due1:
        j["slot"] = "d1"
    for j in due7:
        j["slot"] = "d7"
    due = due1 + due7  # the 24-48 h readings first, then the 7-day ones: every piece is read by its own studio_stats call anyway
    api = api_mode()
    waiting = pending_reads(store, ids) if api else []
    if a.dry_run:
        for j in due:
            d = describe(j, ctx)
            print(f"would read {j['vid']}  {d['name']} {d['kind']}  lane {d['lane']}  public {j['age_h']} h" + ("  (7-day reading)" if j["slot"] == "d7" else ""))
        for w in waiting:
            print(f"would fill {w['vid']} ({w['slot']}): waiting for the API numbers of {w['start']}..{w['end']}")
        for vid in purged:
            print(f"would drop the stored reading of {vid}: its page title is another piece's")
        return emit(a, {"ok": True, "status": "dry_run", "due": len(due)}, 0)
    status, note, ok_vids, failed_vids = "nothing_due", "", set(), set()

    def keep(j, rec):
        """merge one reading into the store: a 7-day reading goes into the `d7` part of the piece's record and never touches the 24-48 h numbers; a good reading (of either kind)
        is never replaced by a failed one. True when the Studio page it was read from was another piece's"""
        old = store["pieces"].get(j["vid"])
        seven = j.get("slot") == "d7"
        replaced = (old or {}).get("d7") if seven else old
        stale = False
        if rec["ok"]:
            ok_vids.add(j["vid"])
            failed_vids.discard(j["vid"])
        else:
            failed_vids.add(j["vid"])
            stale = "stale page" in str(rec.get("error"))
            if replaced and replaced.get("ok"):  # a good reading is never replaced by a failed one
                return stale
        if seven:
            piece = old if old is not None else d7_only_shell(rec)
            piece["d7"] = reading_part(rec)
            store["pieces"][j["vid"]] = piece
        else:
            if old and old.get("d7"):
                rec["d7"] = old["d7"]
            # a later read keeps what was read before where it could not read it now: the Engagement tab did not load, or the API numbers are not there yet
            for k in ANALYTICS_FIELDS if rec.get("via") == "api" else ("stayed_to_watch", "avg_pct_viewed"):
                if rec.get(k) is None and (old or {}).get(k) is not None:
                    rec[k] = old[k]
            store["pieces"][j["vid"]] = rec
        return stale

    if api and (due or waiting):
        status, note = api_run(store, due, waiting, ctx, known, now, keep, a.timeout)
    elif due and not api:
        status, results, note = read_studio([j["vid"] for j in due], a.timeout)
        if status == "busy" and not results:
            return emit(a, {"ok": False, "status": "busy", "due": len(due), "note": note}, 3)
        errors = [r.get("error") or "" for r in results.values() if not r.get("text")]
        if results and len(errors) == len(results) and all("NeedsLogin" in e for e in errors):
            store["last_run"] = {"at": now.isoformat(timespec="seconds"), "status": "needs_login", "measured": 0, "failed": len(due), "note": "YouTube is signed out: the owner signs in (ytauto login)"}
            write_atomic(STORE, json.dumps(store, indent=1, ensure_ascii=False))
            write_atomic(REPORT, render_report(store, now))
            return emit(a, {"ok": False, "status": "needs_login", "due": len(due), "note": "YouTube is signed out"}, 4)

        def ingest(batch, got):
            """turn Studio readings into records; returns the jobs whose page was stale (another piece's)"""
            stale = []
            for j in batch:
                if j["vid"] not in got:  # the robot got busy before this one: it stays due, nothing is recorded for it
                    continue
                if keep(j, make_record(j, got[j["vid"]], ctx, now, known)):
                    stale.append(j)
            return stale

        stale = ingest(due, results)
        if stale and status != "busy":  # one more try, each in a fresh browser: the stale page was most likely a slow render
            again_status, again, _n = read_studio([j["vid"] for j in stale], max(60.0, a.timeout / 3))
            ingest(stale, again)
            if again_status == "busy":
                status = "busy"
    if status == "busy":
        status, note = "partial", f"{len(ok_vids) + len(failed_vids)} of {len(due)} read, then the robot was busy"  # what was read is kept; exit 3 so that the supervisor tries again
    elif status == "ok":
        status = "ok" if ok_vids or not failed_vids else "failed"
    measured, failed = len(ok_vids), len(failed_vids)
    if purged:
        note = (note + "; " if note else "") + f"dropped {len(purged)} stored reading(s) that showed another piece's page"
    cutoff = (now - timedelta(days=KEEP_DAYS)).isoformat()
    store["pieces"] = {k: v for k, v in store["pieces"].items() if (v.get("published_utc") or "9") >= cutoff}
    store["updated"] = now.isoformat(timespec="seconds")
    store["source"] = "api" if api else "studio"
    store["last_run"] = {"at": now.isoformat(timespec="seconds"), "status": status, "due": len(due), "measured": measured, "failed": failed, "note": note}
    write_atomic(STORE, json.dumps(store, indent=1, ensure_ascii=False))
    write_atomic(REPORT, render_report(store, now))
    code = {"partial": 3, "needs_login": 4}.get(status, 0 if status in ("ok", "nothing_due") or measured > 0 else 2)
    return emit(a, {"ok": status in ("ok", "nothing_due") or measured > 0, "status": status, "due": len(due), "due7": len(due7), "measured": measured, "failed": failed, "pieces": len(store["pieces"]),
                    "elapsed_s": round(time.time() - t0, 1), "note": note}, code)


def emit(a, summary, code):
    if a.json:
        print(json.dumps(summary, ensure_ascii=False))
    else:
        print(f"stats_digest: {summary.get('status')}" + "".join(f", {k} {summary[k]}" for k in ("due", "measured", "failed", "pieces") if k in summary) + (f" ({summary['note']})" if summary.get("note") else ""))
        if code == 0 and summary.get("status") != "dry_run":
            print(f"ANALYTICS.md: {REPORT}")
    return code


if __name__ == "__main__":
    sys.exit(main())
