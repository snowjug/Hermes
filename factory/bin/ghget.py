#!/usr/bin/env python3
"""ghget.py: a polite, cached HTTP GET for the topic research of several builders sharing ONE IP (stdlib only).

  ghget.py URL [--ttl SECONDS] [--no-cache] [--status]

Prints the body to stdout.  Responses are cached in ~/hermes-run/daily/cache/ (default 6 h; 1 h for hn.algolia.com), so two builders asking for the same
search pay once.  For api.github.com the unauthenticated limits (60 core + 10 search requests per hour per IP) are tracked from the X-RateLimit headers in
cache/_gh_rate.json: when the bucket is empty the call sleeps until the reset (at most 15 minutes, otherwise exit 3 with the reset time).  5xx and network
errors are retried twice.  Exit codes: 0 ok, 1 HTTP error (body of the error on stderr), 3 rate limited for too long.
Examples:
  ghget.py 'https://api.github.com/search/repositories?q=stars:%3E300+pushed:%3E2026-11-01+topic:cli&sort=stars&per_page=20'
  ghget.py 'https://api.github.com/repos/owner/name' ;  ghget.py 'https://api.github.com/repos/owner/name/releases/latest'
  ghget.py 'https://raw.githubusercontent.com/owner/name/HEAD/README.md'
  ghget.py 'https://hn.algolia.com/api/v1/search?tags=show_hn&numericFilters=points%3E100&hitsPerPage=30'
  ghget.py 'https://lobste.rs/newest.json'
"""
import argparse, fcntl, hashlib, json, os, sys, time, urllib.error, urllib.request
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
CACHE = HOME / "daily/cache"
RATE = CACHE / "_gh_rate.json"
UA = "Mozilla/5.0 (X11; Linux x86_64) tooladay-factory/1.0"


def bucket(url):
    return "search" if "api.github.com/search/" in url else "core"


def load_rate():
    try:
        return json.loads(RATE.read_text())
    except (OSError, ValueError):
        return {}


def save_rate(d):
    CACHE.mkdir(parents=True, exist_ok=True)
    tmp = RATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(d))
    os.replace(tmp, RATE)


def wait_for_budget(url):
    if "api.github.com" not in url:
        return
    b = bucket(url)
    with open(CACHE / ".rate.lock", "a+") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        st = load_rate().get(b)
        if st and st.get("remaining", 99) <= 1 and st.get("reset", 0) > time.time():
            wait = st["reset"] - time.time() + 2
            if wait > 15 * 60:
                print(f"ghget: GitHub {b} rate limit exhausted until {time.strftime('%H:%M:%S', time.localtime(st['reset']))}", file=sys.stderr)
                sys.exit(3)
            time.sleep(wait)


def note_rate(url, headers):
    if "api.github.com" not in url:
        return
    try:
        rem = int(headers.get("X-RateLimit-Remaining"))
        reset = int(headers.get("X-RateLimit-Reset"))
    except (TypeError, ValueError):
        return
    with open(CACHE / ".rate.lock", "a+") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        d = load_rate()
        d[bucket(url)] = {"remaining": rem, "reset": reset, "seen": time.time()}
        save_rate(d)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url", nargs="?")
    ap.add_argument("--ttl", type=int)
    ap.add_argument("--no-cache", action="store_true")
    ap.add_argument("--status", action="store_true", help="print the rate-limit state and exit")
    a = ap.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    if not a.url and not a.status:
        ap.error("url required")
    if a.status:
        print(json.dumps(load_rate()))
        return 0
    ttl = a.ttl if a.ttl is not None else (3600 if "algolia" in a.url or "lobste.rs" in a.url else 21600)
    key = CACHE / (hashlib.sha1(a.url.encode()).hexdigest() + ".body")
    if not a.no_cache and key.exists() and time.time() - key.stat().st_mtime < ttl:
        sys.stdout.buffer.write(key.read_bytes())
        return 0
    last = None
    for attempt in range(3):
        wait_for_budget(a.url)
        req = urllib.request.Request(a.url, headers={"User-Agent": UA, "Accept": "application/vnd.github+json, application/json, text/plain, */*"})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read()
                note_rate(a.url, r.headers)
            tmp = key.with_suffix(".tmp")
            tmp.write_bytes(body)
            os.replace(tmp, key)
            sys.stdout.buffer.write(body)
            return 0
        except urllib.error.HTTPError as exc:
            note_rate(a.url, exc.headers)
            msg = exc.read()[:400].decode("utf-8", "ignore")
            if exc.code in (403, 429) and "rate limit" in msg.lower():
                st = load_rate().get(bucket(a.url), {})
                st["remaining"] = 0
                d = load_rate(); d[bucket(a.url)] = st; save_rate(d)
                last = f"HTTP {exc.code}: {msg}"
                continue
            if exc.code >= 500:
                last = f"HTTP {exc.code}"
                time.sleep(3 * (attempt + 1))
                continue
            print(f"ghget: HTTP {exc.code} for {a.url}: {msg}", file=sys.stderr)
            return 1
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last = str(exc)
            time.sleep(3 * (attempt + 1))
    print(f"ghget: failed for {a.url}: {last}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
