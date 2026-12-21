#!/usr/bin/env python3
"""vidiq_digest.py: how the factory spends its few vidIQ credits (learning addendum 5b and the owner assistant's spend plan of Mon 21 Dec 15:50 IST). Stdlib only.

The Free plan gives about 150 credits a month: roughly FIVE paid calls (5 credits each) a week, shared with the owner's own AI Coach. Everything goes through bin/vidiq.py, the budget-guarded, read-only
client of vidIQ's official MCP server; this script never sees the key (it never opens ~/hermes-run/secrets/), never retries a paid call and never calls a tool that is not named below.

  SPEND PLAN, in this order of priority (RUNBOOK sections 3 and 5):
  P1  keyword NAME      keyword research (mode research) for the ONE topic about to be claimed: is the tool's name searched, and what do people type around it?
  P2  radar             once a week (the supervisor, Mondays 06:30 IST): a trend radar, alternating rising keywords for the niche (even ISO weeks) and trending posts on X (odd weeks)
  P3  title TITLE       the vidIQ title score for the 2 best title candidates of a piece (5 credits each)
  P4  forecast URL      the view forecast of the next video about to publish (a scheduled video's URL), only while at least 10 credits are left
  plan                  prints the plan, the budget left and the lookups of the last 14 days (free);  show  prints daily/vidiq/LATEST.md

Every paid subcommand needs --why TEXT: the reason is appended to the run's LOG.md ($PAIR_RUNID) and to daily/vidiq/why.log. Before a paid call the budget (`vidiq.py budget`, local and free) is read:
with fewer credits left than the call needs (5; P4 needs 10) nothing is asked and the exit code is 0, so a builder simply carries on without vidIQ. A name that was asked in the last 3 days and a title
that was scored in the last 14 days are answered from the cache (daily/vidiq/keywords.json) without spending anything. vidIQ's numbers are HINTS for the topic and title stages, never facts for a video.

Search demand label of a keyword (vidIQ's own numbers: volume is its 0-100 index, estimatedMonthlySearch the searches a month, "<750" when too small to count):
  high = 20,000 searches or volume 65 and up;  medium = 3,000 or volume 50;  low = 750 or any volume above 0;  none = volume 0 and under 750;  unknown = no number.
Exit: 0 fine (also: answered from the cache, no budget left), 3 no key or not accepted (silent: the factory works without vidIQ), 5 the call failed.  --json prints one summary line.
Environment: DAILY_HOME; VIDIQ_CMD replaces the client command (the tests use a fake); PAIR_RUNID (set for every builder).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
BIN = Path(__file__).resolve().parent
DAILY = HOME / "daily"
VDIR = DAILY / "vidiq"
CACHE = VDIR / "keywords.json"
LATEST = VDIR / "LATEST.md"
WHY_LOG = VDIR / "why.log"
IST = ZoneInfo("Asia/Kolkata")
UTC = timezone.utc
CALL_COST = 5
MIN_LEFT = {"keyword": 5, "radar": 5, "title": 5, "forecast": 10}  # credits that must be left for a call; the forecast (P4) leaves room for one more P1 or P3
KEYWORD_AGAIN_DAYS = 3
TITLE_AGAIN_DAYS = 14
SHOW_DAYS = 14
NICHE = "free open source developer tools"
CALL_TIMEOUT_S = 120
KEEP_RELATED = 6
PLAN = """vidIQ spend plan (a week is about five 5-credit calls; the balance is shared with the owner's AI Coach):
  P1  keyword NAME --why ..    the ONE topic about to be claimed (5)           python3 ~/hermes-run/bin/vidiq_digest.py keyword "<tool name>" --why "<reason>"
  P2  radar                    once a week, Mondays 06:30 IST, by the supervisor (5)
  P3  title "<title>" --why .. the 2 best title candidates of a piece (5 each)  python3 ~/hermes-run/bin/vidiq_digest.py title "<title>" --type long --why "<reason>"
  P4  forecast <url> --why ..  the next video about to publish, only with 10+ credits left (5)
Never more than `python3 ~/hermes-run/bin/vidiq.py budget` says is left; without credits or a key carry on without vidIQ."""


# ---- small helpers ------------------------------------------------------------------------------------------------------------------
def read_json(p, default=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except (OSError, ValueError):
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


def write_atomic(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.chmod(tmp, 0o644)  # mkstemp makes files 0600: the other readers of the factory's files (the review, the builders) must be able to read them
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def ist_text(dt, fmt="%a %d %b %H:%M"):
    return dt.astimezone(IST).strftime(fmt) + (" IST" if "%H" in fmt else "")


def vidiq_cmd():
    return shlex.split(os.environ.get("VIDIQ_CMD") or f"{sys.executable} {BIN / 'vidiq.py'}")


def run_vidiq(args, timeout=CALL_TIMEOUT_S):
    """-> (returncode, parsed JSON of the last JSON line or None, tail of the raw text). The client scrubs the key from everything it prints"""
    try:
        p = subprocess.run(vidiq_cmd() + list(args), capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        return 124, None, "timeout"
    except OSError as exc:
        return 127, None, str(exc)
    text = (p.stdout or "").strip()
    parsed = None
    for line in reversed(text.splitlines()):
        if line.startswith("{"):
            try:
                parsed = json.loads(line)
                break
            except ValueError:
                continue
    return p.returncode, parsed, text[-300:]


# ---- parsing what vidIQ returns -----------------------------------------------------------------------------------------------------------
def num(text):
    """'32.7K' -> 32700, '1,234' -> 1234, '<750' -> None, 'null' -> None"""
    t = str(text or "").strip().replace(",", "")
    m = re.match(r"^([0-9]+(?:\.[0-9]+)?)\s*([KMB])?$", t, re.I)
    if not m:
        return None
    return round(float(m.group(1)) * {"K": 1e3, "M": 1e6, "B": 1e9}.get((m.group(2) or "").upper(), 1), 6)


def as_int(text):
    n = num(text)
    return None if n is None else int(round(n))


def markdown_tables(markdown):
    """every Markdown table of a response as {'heading', 'header' (lower case), 'rows' (dicts keyed by header)}"""
    tables, heading, header, current = [], None, None, None
    for line in str(markdown or "").splitlines():
        h = re.match(r"^#{2,4}\s+(.+?)\s*$", line)
        if h:
            heading, header, current = h.group(1), None, None
            continue
        if not line.startswith("|"):
            header, current = None, None
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if header is None:
            header = [c.lower() for c in cells]
            current = {"heading": heading, "header": header, "rows": []}
            tables.append(current)
        elif not set("".join(cells)) <= set("-: "):
            current["rows"].append(dict(zip(header, cells)))
    return tables


def parse_keyword_tables(markdown):
    """vidiq_keyword_research (mode research) returns Markdown: '### seedKeyword (1)' and '### relatedKeywords (n)' tables with the columns keyword | volume | competition | overall |
    estimatedMonthlySearch | searchDemandGrowthPct | topMarkets. -> {'seed': row or None, 'related': [rows]}; null is unknown, never 0"""
    out = {"seed": None, "related": []}
    for t in markdown_tables(markdown):
        which = (t["heading"] or "").split(" ")[0]
        for row in t["rows"]:
            monthly_text = row.get("estimatedmonthlysearch")
            item = {"keyword": row.get("keyword"), "volume": as_int(row.get("volume")), "competition": as_int(row.get("competition")), "overall": as_int(row.get("overall")),
                    "monthly": as_int(monthly_text), "monthly_text": None if monthly_text in (None, "null") else monthly_text,
                    "markets": None if row.get("topmarkets (top 3)") in (None, "none", "null") else row.get("topmarkets (top 3)")}
            if which == "seedKeyword" and out["seed"] is None:
                out["seed"] = item
            elif which == "relatedKeywords":
                out["related"].append(item)
    return out


def demand_label(seed):
    """high / medium / low / none / unknown from vidIQ's own numbers (see the module docstring)"""
    if not seed:
        return "unknown"
    vol, monthly = seed.get("volume"), seed.get("monthly")
    if vol is None and monthly is None and not seed.get("monthly_text"):
        return "unknown"
    if (monthly or 0) >= 20000 or (vol or 0) >= 65:
        return "high"
    if (monthly or 0) >= 3000 or (vol or 0) >= 50:
        return "medium"
    if (monthly or 0) >= 750 or (vol or 0) > 0:
        return "low"
    return "none"


def answer_text(result):
    """the text of a tool result: a string, or the 'answer' of a dict, else its JSON"""
    if isinstance(result, str):
        return result
    if isinstance(result, dict) and isinstance(result.get("answer"), str):
        return result["answer"]
    return json.dumps(result, ensure_ascii=False)


def parse_score(result):
    """the 0-100 title score from whatever form it comes in ('score': 72, 'Score: 72/100', '72/100', a dict): None when there is none"""
    if isinstance(result, dict):
        for key in ("score", "titleScore", "overallScore"):
            v = result.get(key)
            if isinstance(v, (int, float)) and 0 <= v <= 100:
                return int(round(v))
    text = answer_text(result)
    for pattern in (r'"?(?:title)?score"?\s*[:=]\s*(\d{1,3}(?:\.\d+)?)', r"\b(\d{1,3})\s*/\s*100\b"):
        m = re.search(pattern, text, re.I)
        if m and 0 <= float(m.group(1)) <= 100:
            return int(round(float(m.group(1))))
    return None


# ---- the cache, the why log and LATEST.md -------------------------------------------------------------------------------------------------
def load_cache():
    d = read_json(CACHE, {}) or {}
    d.setdefault("keywords", {})
    for key in ("titles", "forecasts"):
        d.setdefault(key, [])
    return d


def log_why(now, tool, what, why, ok, credits, note=""):
    """the reason of every call: one line in daily/vidiq/why.log and, for a builder ($PAIR_RUNID), one line in its run's LOG.md"""
    run = os.environ.get("PAIR_RUNID")
    rec = {"ts": now.isoformat(timespec="seconds"), "run": run, "tool": tool, "what": what, "why": why, "ok": ok, "credits": credits, **({"note": note} if note else {})}
    try:
        VDIR.mkdir(parents=True, exist_ok=True)
        with open(WHY_LOG, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        log = DAILY / "runs" / run / "LOG.md" if run else None
        if log and log.exists():
            with open(log, "a", encoding="utf-8") as f:
                f.write(f"- {now.isoformat(timespec='seconds')} (vidiq) {tool} {what}: {credits} credits, {'ok' if ok else 'not asked or failed' + (' (' + note + ')' if note else '')}. Why: {why}\n")
    except OSError:
        pass


def render_latest(cache, now, budget):
    left = (budget or {}).get("left", "?")
    bal = (budget or {}).get("balance") or {}
    L = [f"# vidIQ lookups (updated {ist_text(now)}): hints from vidIQ, never facts for a video", "",
         f"Credits left today: {left} (balance {bal.get('credits', '?')}, reset {bal.get('reset', '?')}). Written by `bin/vidiq_digest.py` through the budget-guarded `bin/vidiq.py`. Read by the topic stage "
         "(RUNBOOK section 3), the title stage (section 5), `bin/trend_scan.py` (+10 for high demand, -5 for none) and `bin/retro.py`. " + PLAN.splitlines()[0]]
    cutoff = now - timedelta(days=SHOW_DAYS)
    rows = sorted([v for v in cache["keywords"].values() if parse_iso(v.get("asked_utc")) and parse_iso(v["asked_utc"]) >= cutoff], key=lambda v: v["asked_utc"], reverse=True)
    L += ["", f"## Search demand (keyword research of the last {SHOW_DAYS} days)", ""]
    if rows:
        L += ["| name | search demand | volume (0-100) | competition | overall | searches a month | asked | for |", "|--|--|--|--|--|--|--|--|"]
        for v in rows:
            s = v.get("seed") or {}
            L.append(f"| {v.get('name')} | **{v.get('label')}** | {s.get('volume') if s.get('volume') is not None else '-'} | {s.get('competition') if s.get('competition') is not None else '-'} | "
                     f"{s.get('overall') if s.get('overall') is not None else '-'} | {s.get('monthly_text') or s.get('monthly') or '-'} | {ist_text(parse_iso(v['asked_utc']), '%a %d %b')} | {v.get('why', '')[:60]} |")
        for v in rows:
            rel = [r for r in (v.get("related") or []) if r.get("volume")][:KEEP_RELATED]
            if rel:
                L.append(f"- people also type, around {v.get('name')}: " + ", ".join(f"{r['keyword']} ({r['volume']})" for r in rel))
    else:
        L.append("Nothing asked yet.")
    radar = cache.get("radar")
    L += ["", f"## Trend radar{' (' + radar.get('source', '?') + ', asked ' + ist_text(parse_iso(radar['asked_utc']), '%a %d %b') + ')' if radar else ''}", ""]
    L += [str(radar.get("text", ""))[:1800]] if radar else ["Not asked yet (the supervisor asks every Monday 06:30 IST while credits remain)."]
    titles = [t for t in cache["titles"] if parse_iso(t.get("asked_utc")) and parse_iso(t["asked_utc"]) >= cutoff]
    L += ["", f"## Title scores (last {SHOW_DAYS} days)", ""]
    L += [f"- {t.get('score') if t.get('score') is not None else '?'}/100 ({t.get('type', 'long')}): \"{t.get('title')}\"" for t in titles[-10:]] or ["None yet."]
    fc = [f for f in cache["forecasts"] if parse_iso(f.get("asked_utc")) and parse_iso(f["asked_utc"]) >= cutoff]
    if fc:
        L += ["", f"## View forecasts (last {SHOW_DAYS} days)", ""]
        for f in fc[-3:]:
            L += [f"### {f.get('url')} ({ist_text(parse_iso(f['asked_utc']), '%a %d %b')})", "", str(f.get("text", ""))[:900], ""]
    return "\n".join(L).rstrip() + "\n"


# ---- one paid call ------------------------------------------------------------------------------------------------------------------------
def say(a, summary, text=None, code=0):
    if a.json:
        print(json.dumps(summary, ensure_ascii=False))
    elif text:
        print(text)
    return code


def paid_call(a, kind, tool, args, what, now):
    """key check, budget check, ONE call. -> (exit code or None, result dict or None, budget dict). On None the caller parses the result; otherwise it returns the exit code (already reported)"""
    rc, status, _raw = run_vidiq(["status"], timeout=60)
    if rc == 3 or not isinstance(status, dict) or status.get("key") != "accepted":
        return say(a, {"ok": False, "status": "no_key"}, "vidIQ: no key (or it was not accepted): carry on without vidIQ.", 3), None, None
    rc, budget, _raw = run_vidiq(["budget"], timeout=30)
    left = int((budget or {}).get("left") or 0) if rc == 0 and isinstance(budget, dict) else 0
    need = MIN_LEFT[kind]
    if left < need:
        log_why(now, tool, what, a.why, False, 0, note=f"not asked: {left} credits left, {need} needed")
        return say(a, {"ok": True, "status": "no_budget", "left": left, "needed": need},
                   f"vidIQ: not asked: {left} credits left today and this call needs {need}. Carry on without vidIQ (`python3 ~/hermes-run/bin/vidiq.py budget` shows the budget)."), None, None
    rc, res, raw = run_vidiq(["call", tool, "--args", json.dumps(args, ensure_ascii=False), "--max-credits", str(CALL_COST)])
    if rc == 4:
        log_why(now, tool, what, a.why, False, 0, note="over the credit budget")
        return say(a, {"ok": True, "status": "no_budget", "left": 0}, "vidIQ: the vidIQ client says the credit budget is used up: carry on without vidIQ."), None, None
    if rc != 0 or not isinstance(res, dict) or not res.get("ok"):
        log_why(now, tool, what, a.why, False, 0, note=f"rc {rc}")
        return say(a, {"ok": False, "status": "failed", "rc": rc, "error": str((res or {}).get("error") or raw)[:160]},
                   f"vidIQ: the call failed (rc {rc}): {str((res or {}).get('error') or raw)[:160]}. It is not retried; carry on without vidIQ.", 5), None, None
    credits = int(res.get("credits_charged") or 0)
    log_why(now, tool, what, a.why, True, credits)
    budget = {**(budget or {}), "left": max(left - credits, 0)}
    return None, res, budget


def finish(cache, now, budget):
    cache["updated"] = now.isoformat(timespec="seconds")
    VDIR.mkdir(parents=True, exist_ok=True)
    write_atomic(CACHE, json.dumps(cache, indent=1, ensure_ascii=False))
    write_atomic(LATEST, render_latest(cache, now, budget))


def cmd_keyword(a, now):
    cache = load_cache()
    key = norm(a.name)
    old = cache["keywords"].get(key)
    asked = parse_iso((old or {}).get("asked_utc"))
    cached = bool(old and asked and (now - asked) < timedelta(days=KEYWORD_AGAIN_DAYS) and not a.force)
    if not cached:
        code, res, budget = paid_call(a, "keyword", "vidiq_keyword_research", {"keyword": a.name, "mode": "research", "limit": 10}, f'"{a.name}"', now)
        if code is not None:
            return code
        parsed = parse_keyword_tables(answer_text(res.get("result")))
        related = sorted([r for r in parsed["related"] if r.get("volume")], key=lambda r: r["volume"], reverse=True)[:KEEP_RELATED]
        old = {"name": a.name, "repo": a.repo, "group": a.group, "asked_utc": now.isoformat(timespec="seconds"), "seed": parsed["seed"], "label": demand_label(parsed["seed"]), "related": related,
               "why": a.why[:200]}
        cache["keywords"][key] = old
        finish(cache, now, budget)
    s = old.get("seed") or {}
    text = (f"vidIQ search demand for \"{old['name']}\": {old['label'].upper()} (volume {s.get('volume', '?')}/100, competition {s.get('competition', '-')}, overall {s.get('overall', '-')}, "
            f"about {s.get('monthly_text') or s.get('monthly') or '?'} searches a month)" + (f" [from the cache: asked {ist_text(parse_iso(old['asked_utc']), '%a %d %b')}, nothing spent]" if cached else " [5 credits]")
            + ("\nPeople also type: " + ", ".join(f"{r['keyword']} ({r['volume']})" for r in old.get("related") or []) if old.get("related") else ""))
    return say(a, {"ok": True, "status": "cached" if cached else "asked", "name": old["name"], "label": old["label"], "seed": s, "related": old.get("related")}, text)


def cmd_title(a, now):
    cache = load_cache()
    kind = a.type
    hit = next((t for t in reversed(cache["titles"]) if t.get("title") == a.title and t.get("type") == kind and parse_iso(t.get("asked_utc")) and (now - parse_iso(t["asked_utc"])) < timedelta(days=TITLE_AGAIN_DAYS)), None)
    if hit:
        return say(a, {"ok": True, "status": "cached", "score": hit.get("score")}, f"vidIQ title score {hit.get('score')}/100 for \"{a.title}\" [from the cache, nothing spent]")
    code, res, budget = paid_call(a, "title", "vidiq_score_title", {"title": a.title, "type": kind}, f'"{a.title}"', now)
    if code is not None:
        return code
    score = parse_score(res.get("result"))
    cache["titles"].append({"title": a.title, "type": kind, "score": score, "asked_utc": now.isoformat(timespec="seconds"), "run": os.environ.get("PAIR_RUNID"), "why": a.why[:200],
                            "text": answer_text(res.get("result"))[:600]})
    finish(cache, now, budget)
    text = f"vidIQ title score {score if score is not None else '?'}/100 for \"{a.title}\" [5 credits]" + ("" if score is not None else "\n" + answer_text(res.get("result"))[:600])
    return say(a, {"ok": True, "status": "asked", "score": score}, text)


def cmd_forecast(a, now):
    code, res, budget = paid_call(a, "forecast", "vidiq_view_forecast", {"platform": "youtube", "postUrl": a.url}, a.url, now)
    if code is not None:
        return code
    cache = load_cache()
    text = answer_text(res.get("result"))
    cache["forecasts"].append({"url": a.url, "asked_utc": now.isoformat(timespec="seconds"), "run": os.environ.get("PAIR_RUNID"), "why": a.why[:200], "text": text[:1500]})
    finish(cache, now, budget)
    return say(a, {"ok": True, "status": "asked", "text": text[:1500]}, f"vidIQ view forecast for {a.url} [5 credits]\n{text[:1500]}")


def radar_source(now, wanted):
    if wanted in ("rising", "x"):
        return wanted
    return "rising" if now.astimezone(IST).isocalendar()[1] % 2 == 0 else "x"


def cmd_radar(a, now):
    cache = load_cache()
    last = parse_iso((cache.get("radar") or {}).get("asked_utc"))
    if last and (now - last) < timedelta(days=6) and not a.force:
        return say(a, {"ok": True, "status": "cached"}, f"vidIQ trend radar: asked {ist_text(last, '%a %d %b')}, once a week is enough (nothing spent).")
    source = radar_source(now, a.source)
    if source == "rising":
        tool, args, what = "vidiq_keyword_research", {"mode": "rising", "niche": NICHE, "period": "week", "language": "en", "limit": 25}, "rising keywords, niche, week"
    else:
        tool, args, what = ("vidiq_x_trending_post_search", {"query": "free open source tool github", "publishedWithin": "week", "viewsMin": 10000, "sort": "views", "limit": 10}, "trending X posts, week")
    code, res, budget = paid_call(a, "radar", tool, args, what, now)
    if code is not None:
        return code
    text = answer_text(res.get("result"))
    tables = markdown_tables(text)
    rows = tables[0]["rows"][:15] if tables else []
    cache["radar"] = {"asked_utc": now.isoformat(timespec="seconds"), "source": source, "text": text[:1800], "rows": rows}
    finish(cache, now, budget)
    return say(a, {"ok": True, "status": "asked", "source": source, "rows": len(rows)}, f"vidIQ trend radar ({source}) [5 credits]\n{text[:1200]}")


def cmd_plan(a, now):
    rc, budget, _raw = run_vidiq(["budget"], timeout=30)
    left = (budget or {}).get("left") if rc == 0 else None
    print(PLAN)
    print(f"\nCredits left today: {left if left is not None else 'unknown (no key yet?)'}.")
    cache = load_cache()
    print(f"Lookups on file: {len(cache['keywords'])} keywords, {len(cache['titles'])} title scores, radar {'asked ' + ist_text(parse_iso(cache['radar']['asked_utc']), '%a %d %b') if cache.get('radar') else 'not asked yet'}.")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="the factory's vidIQ spend plan")
    ap.add_argument("--json", action="store_true", help="print one summary line instead of text")
    ap.add_argument("--now", help="ISO time that replaces the clock (tests)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("keyword", help="P1: search demand of the topic about to be claimed")
    p.add_argument("name")
    p.add_argument("--why", required=True)
    p.add_argument("--group", choices=("candidate", "published", "topic"), default="topic")
    p.add_argument("--repo")
    p.add_argument("--force", action="store_true", help="ask again although it was asked in the last 3 days")
    p = sub.add_parser("title", help="P3: vidIQ's title score")
    p.add_argument("title")
    p.add_argument("--type", choices=("long", "short"), default="long")
    p.add_argument("--why", required=True)
    p = sub.add_parser("forecast", help="P4: view forecast of a video about to publish (its URL or id)")
    p.add_argument("url")
    p.add_argument("--why", required=True)
    p = sub.add_parser("radar", help="P2: the weekly trend radar")
    p.add_argument("--why", default="weekly trend radar (supervisor)")
    p.add_argument("--source", choices=("auto", "rising", "x"), default="auto")
    p.add_argument("--force", action="store_true")
    sub.add_parser("plan", help="the spend plan and the budget left (free)")
    sub.add_parser("show", help="print LATEST.md")
    a = ap.parse_args(argv)
    now = parse_iso(a.now) if a.now else datetime.now(UTC)
    if a.cmd == "plan":
        return cmd_plan(a, now)
    if a.cmd == "show":
        print(LATEST.read_text(encoding="utf-8") if LATEST.exists() else "nothing asked yet")
        return 0
    return {"keyword": cmd_keyword, "title": cmd_title, "forecast": cmd_forecast, "radar": cmd_radar}[a.cmd](a, now)


if __name__ == "__main__":
    sys.exit(main())
