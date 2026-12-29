#!/usr/bin/env python3
"""vidiq.py: budget-guarded, READ-ONLY client for vidIQ's official MCP server (https://mcp.vidiq.com/mcp, Streamable HTTP, JSON-RPC 2.0; stdlib only).

  vidiq.py status                 key present and accepted, tool count, credit balance (the balance check is free), today's spend and budget
  vidiq.py tools [--refresh]      tool names, our cost class and descriptions; full schemas are cached in daily/vidiq/tools.json
  vidiq.py call TOOL [--args JSON | --args-file F] [--max-credits N]     ONE guarded call; prints one JSON line
  vidiq.py budget                 spent / allowed / left today (no network)

Exit codes: 0 ok | 2 refused (denied, unknown tool, bad arguments, expensive without --max-credits) | 3 no key | 4 over the credit budget | 5 auth, network or tool error.

Why this wrapper exists: vidIQ's plans give few credits (Free 150 a month, most research calls cost 5) and the same balance feeds the owner's own AI Coach. Every paid call is therefore
  - checked against a budget = at most VIDIQ_DAILY_MAX (25) a day AND a rolling 7-day pace of 80 % of the balance (spread to the reset when that is sooner),
  - measured for real (balance before and after; the balance tool is free) and logged,
  - serialised with a lock, and never retried automatically (a retry could be charged twice).
Tools that publish, edit, reply, connect accounts or generate media are refused before any network call. The key (env VIDIQ_API_KEY, else ~/hermes-run/secrets/vidiq.key, mode 600) is sent only to
mcp.vidiq.com over HTTPS (tests may use http://127.0.0.1) and is never printed or stored anywhere else.
vidIQ's terms forbid bots on the website but allow programmatic use of the MCP server as documented: this is that use, with a read-only API key.
"""
import argparse
import fcntl
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
VDIR = HOME / "daily/vidiq"
USAGE = VDIR / "usage.json"
TOOLS_CACHE = VDIR / "tools.json"
CALL_LOG = VDIR / "calls.log"
LOCK = VDIR / ".vidiq.lock"
KEY_FILE = Path(os.environ.get("VIDIQ_KEY_FILE") or (HOME / "secrets/vidiq.key"))
URL = os.environ.get("VIDIQ_MCP_URL", "https://mcp.vidiq.com/mcp")
IST = ZoneInfo("Asia/Kolkata")
PROTOCOL = "2025-06-18"
DAILY_MAX = int(os.environ.get("VIDIQ_DAILY_MAX", "25"))
SHARE = 0.8  # never plan to spend more than this share of the remaining balance
EXPENSIVE = 20  # a call estimated at or above this needs --max-credits N with N >= the estimate

DENY_TOKENS = {"publish", "schedule", "post", "posts", "update", "edit", "delete", "remove", "disconnect", "connect", "authorize", "authorise", "reply", "replies", "draft", "create",
               "import", "feedback", "clone", "upscale", "compose", "composition", "remix", "broll", "voiceover", "music", "sfx", "clip", "clips", "save", "bookmark", "bookmarks",
               "change", "cancel"}
GEN_MEDIA = {"thumbnail", "thumbnails", "clip", "clips", "video", "videos", "music", "voice", "sfx", "sound", "image", "images", "speech", "audio", "motion"}
FREE_TOKENS = {"balance", "credit", "credits", "status", "job", "jobs", "categories", "voices", "whoami"}  # deliberately tight: anything else is assumed to cost credits
ALLOW_EXACT = {"vidiq_x_trending_post_search", "vidiq_video_change_history"}  # read-only searches that the word list would block ("post", "change"); checked by hand against the tool descriptions
KNOWN_COST = {"vidiq_youtube_video_idea": 10, "vidiq_video_watch": 25, "vidiq_watch_shortform_content": 25}

KEY = ""


class VidiqError(Exception):
    def __init__(self, kind, message="", http=None):
        super().__init__(message)
        self.kind, self.http = kind, http


def scrub(text):
    text = str(text)
    return text.replace(KEY, "***") if KEY else text


def out(obj, code=0):
    print(scrub(json.dumps(obj, ensure_ascii=False, default=str)))
    sys.exit(code)


def today():
    return datetime.now(IST).strftime("%Y-%m-%d")


# ---- key and url ---------------------------------------------------------------------------------------------------------------------

def check_url(url):
    p = urllib.parse.urlparse(url)
    if not ((p.scheme == "https" and p.hostname == "mcp.vidiq.com") or (p.scheme == "http" and p.hostname in ("127.0.0.1", "localhost"))):
        out({"ok": False, "error": "refused", "why": f"the key is only ever sent to https://mcp.vidiq.com (got host {p.hostname})"}, 2)


def load_key():
    k = os.environ.get("VIDIQ_API_KEY", "").strip()
    if not k and KEY_FILE.exists():
        try:
            if KEY_FILE.stat().st_mode & 0o077:
                KEY_FILE.chmod(0o600)
        except OSError:
            pass
        k = KEY_FILE.read_text().strip()
    if k and (len(k) < 8 or len(k) > 600 or re.search(r"\s", k)):
        out({"ok": False, "error": "bad_key", "why": "the stored key does not look like an API key (spaces or wrong length): store it again"}, 3)
    return k


# ---- usage and budget ----------------------------------------------------------------------------------------------------------------

class Locked:
    def __enter__(self):
        VDIR.mkdir(parents=True, exist_ok=True)
        self.f = open(LOCK, "a+")
        fcntl.flock(self.f, fcntl.LOCK_EX)
        return self

    def __exit__(self, *a):
        fcntl.flock(self.f, fcntl.LOCK_UN)
        self.f.close()


def load_usage():
    try:
        return json.loads(USAGE.read_text())
    except (OSError, ValueError):
        return {"days": {}, "balance": None, "auth_style": None}


def save_usage(u):
    VDIR.mkdir(parents=True, exist_ok=True)
    tmp = USAGE.with_name(USAGE.name + ".new")
    tmp.write_text(json.dumps(u, indent=1))
    os.replace(tmp, USAGE)


def spent_today(u):
    return int((u.get("days", {}).get(today()) or {}).get("spent", 0))


def period_start(balance):
    """First day of the monthly credit period that ends at the balance's reset date, or None."""
    try:
        end = date.fromisoformat((balance or {}).get("reset"))
    except (TypeError, ValueError):
        return None
    prev = end.replace(day=1) - timedelta(days=1)
    return prev.replace(day=min(end.day, prev.day))


def spent_last_days(u, n=7):
    now_day = datetime.now(IST).date()
    cutoff = now_day - timedelta(days=n - 1)
    start = period_start(u.get("balance"))
    if start and start <= now_day:
        cutoff = max(cutoff, start)  # spending before the last reset came out of the previous month's credits
    total = 0
    for k, v in u.get("days", {}).items():
        try:
            if date.fromisoformat(k) >= cutoff:
                total += int(v.get("spent", 0))
        except ValueError:
            continue
    return total


def days_left(balance):
    reset = (balance or {}).get("reset")
    if reset:
        try:
            return max(1, (date.fromisoformat(reset) - datetime.now(IST).date()).days)
        except ValueError:
            pass
    return 30


def week_allowance(u):
    """What the balance can pay for over the next 7 days (or until the reset) while keeping 1 - SHARE of it for the owner's own vidIQ use. A rolling window, so that 5-credit calls
    are never starved by a tiny daily slice on a small plan (Free = 150 credits a month)."""
    b = u.get("balance") or {}
    if b.get("credits") is None:
        return None
    dl = days_left(b)
    return int(int(b["credits"]) * SHARE * min(7, dl) / dl)


def left_now(u):
    left_day = DAILY_MAX - spent_today(u)
    wa = week_allowance(u)
    left_week = left_day if wa is None else wa - spent_last_days(u)
    return max(0, min(left_day, left_week))


def budget_today(u):
    """Everything that may be spent today in total (what is already spent plus what is left)."""
    return spent_today(u) + left_now(u)


def tokens_of(name):
    return [t for t in re.split(r"[^a-z0-9]+", re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", name).lower()) if t]


def is_denied(name):
    if name in ALLOW_EXACT:
        return False
    toks = tokens_of(name)
    if any(t in DENY_TOKENS for t in toks):
        return True
    return "generate" in toks and any(t in GEN_MEDIA for t in toks)


def estimate(name):
    if name in KNOWN_COST:
        return KNOWN_COST[name]
    toks = tokens_of(name)
    if FREE_TOKENS & set(toks):
        return 0
    if {"short", "shorts", "reel", "reels", "tiktok"} & set(toks) and {"analyze", "analysis", "analyse", "watch"} & set(toks):
        return 10
    if "watch" in toks:
        return 25
    return 5


def parse_balance(p):
    credits, reset = None, None

    def walk(x, key=""):
        nonlocal credits, reset
        if isinstance(x, dict):
            for k, v in x.items():
                walk(v, str(k))
        elif isinstance(x, list):
            for v in x:
                walk(v, key)
        elif isinstance(x, bool):
            return
        elif isinstance(x, (int, float)):
            if credits is None and re.search(r"(remaining|available|balance|credits?_left|credits)$", key, re.I):
                credits = int(x)
        elif isinstance(x, str):
            if reset is None and re.search(r"(reset|renew|refresh)", key, re.I):
                m = re.search(r"\d{4}-\d{2}-\d{2}", x)
                if m:
                    reset = m.group(0)

    walk(p)
    if credits is None and isinstance(p, str):
        m = re.search(r"(\d[\d,]*)\s+(?:ai\s+)?credits?", p, re.I)
        if m:
            credits = int(m.group(1).replace(",", ""))
    return {"credits": credits, "reset": reset}


# ---- the MCP transport ---------------------------------------------------------------------------------------------------------------

class Mcp:
    def __init__(self, key, url, style):
        self.key, self.url, self.style, self.n, self.session = key, url, style, 0, None

    def _post(self, payload, timeout):
        headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": PROTOCOL, "User-Agent": "toolman-vidiq/1"}
        if self.style == "bearer":
            headers["Authorization"] = "Bearer " + self.key
        else:
            headers["X-API-Key"] = self.key
        if self.session:
            headers["Mcp-Session-Id"] = self.session
        req = urllib.request.Request(self.url, data=json.dumps(payload).encode(), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                self.session = r.headers.get("Mcp-Session-Id") or self.session
                ctype, status, body = r.headers.get("Content-Type", ""), r.status, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            kind = "auth" if e.code in (401, 403) else "rate_limited" if e.code == 429 else "http"
            raise VidiqError(kind, scrub(e.read().decode("utf-8", "replace")[:300]), e.code)
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise VidiqError("network", scrub(e))
        if status == 202 or not body.strip():
            return None
        if "text/event-stream" in ctype:
            return self._sse(body, payload.get("id"))
        try:
            return json.loads(body)
        except ValueError:
            raise VidiqError("protocol", "the server answered with something that is not JSON")

    @staticmethod
    def _sse(body, rid):
        for block in re.split(r"\r?\n\r?\n", body):
            data = "\n".join(ln[5:].strip() for ln in block.splitlines() if ln.startswith("data:"))
            if not data:
                continue
            try:
                msg = json.loads(data)
            except ValueError:
                continue
            if isinstance(msg, dict) and msg.get("id") == rid:
                return msg
        raise VidiqError("protocol", "no response for the request in the event stream")

    def rpc(self, method, params=None, timeout=60):
        self.n += 1
        msg = {"jsonrpc": "2.0", "id": self.n, "method": method}
        if params is not None:
            msg["params"] = params
        resp = self._post(msg, timeout)
        if resp is None:
            raise VidiqError("protocol", "empty response")
        if "error" in resp:
            raise VidiqError("tool", scrub((resp["error"] or {}).get("message", "error")))
        return resp.get("result") or {}

    def connect(self):
        self.rpc("initialize", {"protocolVersion": PROTOCOL, "capabilities": {}, "clientInfo": {"name": "toolman-factory", "version": "1"}})
        self._post({"jsonrpc": "2.0", "method": "notifications/initialized"}, 30)

    def tools(self):
        res, cursor = [], None
        for _ in range(20):
            r = self.rpc("tools/list", {"cursor": cursor} if cursor else {})
            res += r.get("tools", [])
            cursor = r.get("nextCursor")
            if not cursor:
                break
        return res

    def call(self, name, args):
        return self.rpc("tools/call", {"name": name, "arguments": args or {}}, timeout=180)


def open_session(u):
    """initialize with the remembered auth style; on a rejection try the other style once (the key is never shown)."""
    styles = [u.get("auth_style") or "bearer"]
    styles.append("x-api-key" if styles[0] == "bearer" else "bearer")
    last = None
    for st in styles:
        m = Mcp(KEY, URL, st)
        try:
            m.connect()
            if u.get("auth_style") != st:
                u["auth_style"] = st
            return m
        except VidiqError as e:
            last = e
            if e.kind != "auth":
                raise
    raise last


def result_payload(res):
    if res.get("structuredContent") is not None:
        return res["structuredContent"]
    text = "\n".join(c.get("text", "") for c in res.get("content", []) if c.get("type") == "text").strip()
    try:
        return json.loads(text)
    except ValueError:
        return text


def tool_class(name):
    return "denied" if is_denied(name) else ("free" if estimate(name) == 0 else "paid")


def find_balance_tool(tools):
    names = [t["name"] for t in tools]
    for pat in (r"balance", r"credit"):
        for n in names:
            if re.search(pat, n, re.I) and not re.search(r"history|log|activity|cost", n, re.I):
                return n
    return None


def read_balance(m, tools):
    name = find_balance_tool(tools)
    if not name:
        return None
    try:
        res = m.call(name, {})
    except VidiqError:
        return None
    b = parse_balance(result_payload(res))
    return b if b["credits"] is not None else None


def cached_tools(m, refresh=False):
    if not refresh and TOOLS_CACHE.exists():
        try:
            c = json.loads(TOOLS_CACHE.read_text())
            age = (datetime.now(timezone.utc) - datetime.fromisoformat(c["at"])).total_seconds()
            if age < 86400 and c.get("tools"):
                return c["tools"]
        except (OSError, ValueError, KeyError):
            pass
    tools = m.tools()
    VDIR.mkdir(parents=True, exist_ok=True)
    TOOLS_CACHE.write_text(json.dumps({"at": datetime.now(timezone.utc).isoformat(), "tools": tools}, indent=1))
    return tools


def fail(e):
    hint = {"auth": "the key was rejected: create a new one at app.vidiq.com > Account Settings > MCP and store it again (Set-VidiqKey.ps1)",
            "rate_limited": "vidIQ asked us to slow down: try again later"}.get(e.kind, "")
    out({"ok": False, "error": e.kind, "http": e.http, "message": scrub(str(e))[:300], "hint": hint}, 5)


# ---- commands ------------------------------------------------------------------------------------------------------------------------

def cmd_budget(a):
    u = load_usage()
    spent, allowed = spent_today(u), budget_today(u)
    out({"ok": True, "day": today(), "spent_today": spent, "budget_today": allowed, "left": left_now(u), "spent_7d": spent_last_days(u), "week_allowance": week_allowance(u),
         "balance": u.get("balance"), "daily_max": DAILY_MAX})


def cmd_status(a):
    if not KEY:
        out({"ok": False, "key": "missing", "hint": "store the API key with Set-VidiqKey.ps1 (see daily/vidiq/README.md)"}, 3)
    with Locked():
        u = load_usage()
        try:
            m = open_session(u)
            tools = cached_tools(m, refresh=True)
            bal = read_balance(m, tools)
        except VidiqError as e:
            fail(e)
        if bal:
            u["balance"] = {**bal, "at": datetime.now(timezone.utc).isoformat()}
        save_usage(u)
        out({"ok": True, "key": "accepted", "auth_style": u.get("auth_style"), "tools": len(tools), "balance": u.get("balance"), "spent_today": spent_today(u), "budget_today": budget_today(u)})


def cmd_tools(a):
    if not KEY:
        out({"ok": False, "key": "missing"}, 3)
    with Locked():
        u = load_usage()
        try:
            m = open_session(u)
            tools = cached_tools(m, refresh=a.refresh)
        except VidiqError as e:
            fail(e)
        save_usage(u)
    for t in tools:
        print(f"{t['name']} | {tool_class(t['name'])} (est {estimate(t['name'])}) | {(t.get('description') or '').strip().splitlines()[0][:110] if (t.get('description') or '').strip() else ''}")


def cmd_call(a):
    name = a.tool
    if is_denied(name):
        out({"ok": False, "error": "denied", "tool": name, "why": "read-only wrapper: tools that publish, edit, reply, connect accounts or generate media are blocked"}, 2)
    try:
        args = json.loads(Path(a.args_file).read_text()) if a.args_file else json.loads(a.args or "{}")
        if not isinstance(args, dict):
            raise ValueError("arguments must be a JSON object")
    except (OSError, ValueError) as e:
        out({"ok": False, "error": "bad_arguments", "message": str(e)}, 2)
    est = estimate(name)
    if a.max_credits is not None and est > a.max_credits:
        out({"ok": False, "error": "over_max_credits", "estimate": est, "max_credits": a.max_credits}, 2)
    if est >= EXPENSIVE and (a.max_credits is None or a.max_credits < est):
        out({"ok": False, "error": "expensive", "estimate": est, "why": f"estimated at {est} credits: pass --max-credits {est} to confirm"}, 2)
    if not KEY:
        out({"ok": False, "key": "missing", "hint": "store the API key with Set-VidiqKey.ps1"}, 3)
    with Locked():
        u = load_usage()
        try:
            m = open_session(u)
            tools = cached_tools(m)
            if name not in [t["name"] for t in tools]:
                tools = cached_tools(m, refresh=True)
            if name not in [t["name"] for t in tools]:
                out({"ok": False, "error": "unknown_tool", "tool": name, "known": [t["name"] for t in tools][:60]}, 2)
            bal_tool = find_balance_tool(tools)
            measure = bal_tool is not None and name != bal_tool  # always measure the real cost: the balance check is free and a wrongly "free"-looking tool must not slip through
            before = read_balance(m, tools) if measure else None
            if before:
                u["balance"] = {**before, "at": datetime.now(timezone.utc).isoformat()}
            allowed, spent = budget_today(u), spent_today(u)
            if est > 0 and spent + est > allowed:
                save_usage(u)
                out({"ok": False, "error": "budget", "estimate": est, "spent_today": spent, "budget_today": allowed, "left": max(0, allowed - spent),
                     "balance": u.get("balance"), "why": "the daily credit budget protects the owner's own vidIQ credits; try again tomorrow"}, 4)
            try:
                res = m.call(name, args)
            except VidiqError as e:
                _record(u, name, args, 0, False)
                save_usage(u)
                fail(e)
            after = read_balance(m, tools) if measure else None
        except VidiqError as e:
            fail(e)
        charged = est
        if measure and before and after:
            charged = max(0, before["credits"] - after["credits"])
        if after:
            u["balance"] = {**after, "at": datetime.now(timezone.utc).isoformat()}
        ok = not res.get("isError")
        _record(u, name, args, charged, ok)
        save_usage(u)
        out({"ok": ok, "tool": name, "credits_charged": charged, "balance_after": (u.get("balance") or {}).get("credits"), "spent_today": spent_today(u),
             "budget_today": budget_today(u), "result": result_payload(res)}, 0 if ok else 5)


def _record(u, name, args, cost, ok):
    day = u.setdefault("days", {}).setdefault(today(), {"spent": 0, "calls": 0})
    day["spent"] = int(day.get("spent", 0)) + int(cost)
    day["calls"] = int(day.get("calls", 0)) + 1
    for old in sorted(u["days"])[:-45]:
        u["days"].pop(old, None)
    try:
        with open(CALL_LOG, "a") as f:
            f.write(json.dumps({"ts": datetime.now(IST).isoformat(timespec="seconds"), "tool": name, "args": scrub(json.dumps(args, ensure_ascii=False))[:200], "credits": cost, "ok": ok}) + "\n")
    except OSError:
        pass


def main(argv=None):
    global KEY
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    sub.add_parser("budget")
    p = sub.add_parser("tools")
    p.add_argument("--refresh", action="store_true")
    p = sub.add_parser("call")
    p.add_argument("tool")
    p.add_argument("--args")
    p.add_argument("--args-file")
    p.add_argument("--max-credits", type=int)
    a = ap.parse_args(argv)
    if a.cmd == "budget":
        return cmd_budget(a)
    check_url(URL)
    KEY = load_key()
    return {"status": cmd_status, "tools": cmd_tools, "call": cmd_call}[a.cmd](a)


if __name__ == "__main__":
    main()
