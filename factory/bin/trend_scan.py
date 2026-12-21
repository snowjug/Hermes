#!/usr/bin/env python3
"""trend_scan.py: what is hot RIGHT NOW for the Tool Man daily factory (stdlib only, no login, no keys, ~25 s, never raises).

  trend_scan.py [--out DIR] [--deadline SECONDS] [--print]       writes DIR/trends.json and DIR/TRENDS.md (default DIR = ~/hermes-run/daily), atomically

SOURCES (every call goes through bin/ghget.py: shared cache, GitHub rate limits tracked for all builders together)
  1. Hacker News (Algolia): stories of the last 72 h with >= 150 points whose URL is a GitHub repo (or a Show HN that names one)
  2. github.com/trending?since=daily and ?since=weekly (HTML: repo, description, language, total stars, stars today / this week, rank)
  3. GitHub search: repos created in the last 7 days with >= 1000 stars (1 call) + new repos (<= 7 days, >= 300 stars) of watched orgs (ONE call: several `org:`
     qualifiers in one query are OR-ed, tested 20 Dec 2026)
  4. lobste.rs hottest.json (optional; its GitHub links count as a weak signal)
HARD FILTERS (a candidate that fails one is listed under "excluded" with the reason, never offered)
  - a GitHub repo with an OSI-approved or explicit free licence (SPDX id; NOASSERTION / none / other / source-available licences fail), not archived, not a fork
  - not covered or claimed already (bin/topic_claim registry by repo and by name) and not already in PRIORITY-TOPICS.md
  - not on the refuse list: crypto or trading bots, cracks / paywall bypass / game cheats, malware / offensive tooling / pentest harnesses, adult content, deepfake / impersonation
  - a README exists (raw.githubusercontent.com; its first 200 KB are also used for the demonstrability bonus)
SCORE 0-100 =  80 * A * (0.25 + 0.75 * R)  +  D  -  P
  A  attention, 0..1, noisy-or of saturating signals: sat(hn_points/600) sat(stars_per_day/2000) sat(stars_today/2000) sat(stars_week/6000) sat(lobsters/150)*0.5,
     sat(x) = 1 - exp(-1.5 x); stars_per_day counts only for repos created <= 14 days ago
  R  recency, 0..1 = 0.5 ** (hours since the freshest signal / 48): the HN story, else the repo's creation (if <= 14 days), else 24 h for trending daily / 84 h for weekly
  D  demonstrability bonus 0..20: README images / GIFs / videos (>= 1: +8, >= 4: +12), a demo or website link (+4), a visual language or topic (+4)
  P  penalties: no visual in the README -10, README under 400 characters -10, older than 180 days and no HN story -15, attention from stars only (no HN, no trending) -10
BREAKING flags (consumed by the supervisor's auto-priority; the builder still applies every refusal rule): HN >= 400 points within 72 h, OR >= 5,000 stars within 5 days of
creation, OR trending daily rank 1-3 with >= 1,500 stars today.
RADIO flag (shown in TRENDS.md, kept in trends.json, copied into an auto-priority entry): the repo name, description, topics or HN title mention something that can transmit radio signals (LTE / 5G / GSM,
SDR, LoRa, jammers, ...). It only warns: RUNBOOK section 3 step 3a says how such a project may be covered (authorisation sentence, no steps or settings for transmitting) or that it must be SKIPPED.
Offline / tests: TREND_OFFLINE_DIR=<dir> reads hn.json, trending_daily.html, trending_weekly.html, search_new.json, search_orgs.json, lobsters.json, repos/<owner>__<repo>.json
and readmes/<owner>__<repo>.md instead of the network (a missing file behaves like a failed request).
"""
import argparse, concurrent.futures as cf, hashlib, html, json, math, os, re, subprocess, sys, time
from datetime import datetime, timedelta, timezone
from pathlib import Path

UTC = timezone.utc
BIN = Path(__file__).resolve().parent
HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
OFFLINE = os.environ.get("TREND_OFFLINE_DIR")
PY = sys.executable
WATCHED_ORGS = ["anthropics", "openai", "google-deepmind", "google", "microsoft", "facebookresearch", "apple", "nvidia", "huggingface", "mistralai", "deepseek-ai",
                "vercel", "cloudflare", "astral-sh", "oven-sh"]
SPDX_OK = {"MIT", "MIT-0", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "BSD-3-Clause-Clear", "0BSD", "ISC", "Unlicense", "CC0-1.0", "WTFPL", "Zlib", "BSL-1.0", "MPL-2.0",
           "GPL-2.0", "GPL-3.0", "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0-only", "GPL-3.0-or-later", "LGPL-2.1", "LGPL-3.0", "LGPL-2.1-only", "LGPL-3.0-only",
           "AGPL-3.0", "AGPL-3.0-only", "AGPL-3.0-or-later", "EPL-1.0", "EPL-2.0", "Artistic-2.0", "OFL-1.1", "CC-BY-4.0", "CC-BY-SA-4.0", "MS-PL", "Python-2.0", "PostgreSQL",
           "UPL-1.0", "BlueOak-1.0.0", "OSL-3.0", "AFL-3.0", "ECL-2.0", "MulanPSL-2.0", "NCSA", "Vim"}
REFUSE = [
    (r"\b(crypto(currency|currencies)?|bitcoin|btc|ethereum|solana|memecoin|airdrop|nft|defi|trading[- ]bots?|arbitrage|forex|polymarket|hyperliquid|pump\.fun)\b", "crypto or trading"),
    (r"\b(cracked?|cracking|keygen|paywall|bypass(es|ing)? (the )?(paywall|licen[sc]e)|cheats?|cheating|aimbot|wallhack|game ?hacks?)\b", "cracks, paywall bypass or cheats"),
    (r"\b(malware|ransomware|stealers?|keyloggers?|botnets?|c2 framework|exploits?|exploitation|pentest(ing)?|penetration test(ing)?|red[- ]team(ing)?|offensive[- ]security|jailbreak|0[- ]?days?|phishing|doxx?(ing)?)\b",
     "offensive tooling or malware"),
    (r"\b(nsfw|porn|porno|adult|hentai|erotic|uncensored|nudes?)\b", "adult content"),
    (r"\b(deepfakes?|face[- ]?swap|voice cloning of real people)\b", "deepfake or impersonation"),
]
VISUAL = re.compile(r"\b(3d|webgl|canvas|visuali[sz]|graphics|render|ui|gui|animation|shader|game|map|chart|plot|design|video|image|diagram)\b", re.I)
RADIO = re.compile(  # projects that can TRANSMIT radio signals: flagged, never refused (RUNBOOK section 3 step 3a decides how, or whether, the builder may cover them)
    r"\b(lte|[345]g|gsm|umts|cellular(?! automat)|base ?band|softsim|imsi|sdr|rtl-?sdr|hackrf|bladerf|pluto ?sdr|lora(wan)?|ads-?b|ham radio|amateur radio|software[- ]defined radio|"
    r"radio (signals?|transmi\w+|frequenc\w+|spectrum|links?|waves?)|rf (signals?|transmi\w+|emissions?)|spectrum analy[sz]er|transmitters?|jamm(er|ers|ing)|gps spoof\w*|"
    r"spoofing (gps|gnss|cell)|deauth\w*|antennas?|licen[cs]ed (bands?|spectrum|frequenc\w+))\b", re.I)
CATEGORY_HINTS = [  # first match wins; only a hint for the priority entry: the builder picks the real topic_claim category
    (r"\b(esp32|arduino|raspberry|firmware|embedded|lora|fpga|hardware|robot|drone|iot|microcontroller|sdr|radio|modem|lte)\b", "hardware-maker"),
    (r"\b(compiler|programming language|language|framework|library|sdk|runtime|debugger|editor|build system|proof assistant|verified)\b", "dev-tools"),
    (r"\b(terminal|cli|command[- ]line|shell|tui)\b", "terminal-cli"),
    (r"\b(game|gaming|emulator|roguelike|minecraft)\b", "games-fun"),
    (r"\b(self[- ]hosted|homelab|docker|nas)\b", "selfhosted-homelab"),
    (r"\b(llm|ai|agents?|model|inference|neural|machine learning|gpt)\b", "local-ai-ml"),
    (r"\b(video|3d|render|design|motion|font|audio|music|animation|graphics|art|image|photo)\b", "creative"),
    (r"\b(map|maps|geo|gis|openstreetmap)\b", "maps-geo"),
    (r"\b(privacy|security|encrypt|vpn|password)\b", "privacy-security"),
    (r"\b(ui|css|component|react|frontend|design system)\b", "web-ui-css"),
    (r"\b(science|astronomy|physics|chart|plot|data)\b", "dataviz-science"),
    (r"\b(learn|education|course|tutorial|teach)\b", "education"),
    (r"\b(monitor|backup|disk|file manager)\b", "system-tools"),
    (r"\b(accessib\w*|a11y|screen reader)\b", "accessibility"),
    (r"\b(finance|budget|invoice|accounting|expense)\b", "finance"),
]


def category_hint(c):
    blob = " ".join([c.get("repo", ""), c.get("desc", ""), " ".join(c.get("topics", [])), c.get("lang", ""), c.get("hn_title", "")])
    for pat, slug in CATEGORY_HINTS:
        if re.search(pat, blob, re.I):
            return slug
    return ""
REPO_URL = re.compile(r"https?://(?:www\.)?github\.com/([\w.-]+)/([\w.-]+?)(?:\.git)?(?=[/#?)\s\"'<]|$)", re.I)
NOT_OWNERS = {"topics", "trending", "features", "sponsors", "marketplace", "settings", "login", "orgs", "collections", "about", "pricing", "explore", "search", "apps", "enterprise"}
START = time.time()
DEADLINE_S = 50.0


def sat(x):
    return 1.0 - math.exp(-1.5 * max(x, 0.0))


def left():
    return DEADLINE_S - (time.time() - START)


# ---- fetching ------------------------------------------------------------------------------------------------------------------------
def offline_file(url):
    d = Path(OFFLINE)
    if "hn.algolia.com" in url:
        return d / "hn.json"
    if "github.com/trending" in url:
        return d / ("trending_weekly.html" if "weekly" in url else "trending_daily.html")
    if "api.github.com/search/" in url:
        return d / ("search_orgs.json" if "org%3A" in url or "org:" in url else "search_new.json")
    m = re.search(r"api\.github\.com/repos/([\w.-]+)/([\w.-]+)", url)
    if m:
        return d / "repos" / f"{m.group(1)}__{m.group(2)}.json".replace("/", "_")
    m = re.search(r"raw\.githubusercontent\.com/([\w.-]+)/([\w.-]+)/", url)
    if m:
        return d / "readmes" / f"{m.group(1)}__{m.group(2)}.md"
    if "lobste.rs" in url:
        return d / "lobsters.json"
    return d / "unknown"


def fetch(url, ttl):
    """bytes, or None (network error, rate limit, 404, nothing left of the time budget)"""
    if OFFLINE:
        f = offline_file(url)
        try:
            return f.read_bytes()
        except OSError:
            return None
    t = min(25.0, left())
    if t < 2:
        return None
    try:
        r = subprocess.run([PY, str(BIN / "ghget.py"), url, "--ttl", str(ttl)], capture_output=True, timeout=t)
    except (subprocess.TimeoutExpired, OSError):
        return None
    return r.stdout if r.returncode == 0 and r.stdout else None


def jload(b):
    try:
        return json.loads(b)
    except (TypeError, ValueError):
        return None


# ---- parsers (pure; tested on saved samples) -------------------------------------------------------------------------------------------
def repo_from_url(url):
    m = REPO_URL.match(url or "")
    if not m or m.group(1).lower() in NOT_OWNERS:
        return None
    return f"{m.group(1)}/{m.group(2)}"


def parse_hn(data, now=None):
    now = now or time.time()
    out = []
    for h in (data or {}).get("hits", []):
        repo = repo_from_url(h.get("url"))
        if not repo and (h.get("title", "").lower().startswith("show hn") or not h.get("url")):
            m = REPO_URL.search(h.get("story_text") or "")
            repo = f"{m.group(1)}/{m.group(2)}" if m and m.group(1).lower() not in NOT_OWNERS else None
        if not repo:
            continue
        out.append({"repo": repo, "hn_points": int(h.get("points") or 0), "hn_comments": int(h.get("num_comments") or 0), "hn_title": h.get("title", ""),
                    "hn_id": h.get("objectID"), "hn_age_h": max(0.0, (now - float(h.get("created_at_i") or now)) / 3600)})
    return out


def _text(frag):
    return html.unescape(re.sub(r"<[^>]+>", "", frag)).strip()


def parse_trending(page, period):
    out = []
    for rank, art in enumerate(re.findall(r'<article class="Box-row">.*?</article>', page or "", re.S), 1):
        t = re.sub(r"\s+", " ", art)
        m = re.search(r'<h2 class="h3 lh-condensed">\s*<a[^>]*href="/([^"/]+/[^"/]+)"', t)
        if not m:
            continue
        desc = re.search(r'<p class="col-9[^>]*>(.*?)</p>', t)
        lang = re.search(r'itemprop="programmingLanguage">([^<]+)<', t)
        stars = re.search(r'href="/[^"]+/stargazers"[^>]*>(.*?)</a>', t)
        gain = re.search(r"([\d,]+)\s*stars?\s*(today|this week|this month)", t)
        num = lambda s: int(re.sub(r"[^\d]", "", s) or 0)
        out.append({"repo": m.group(1), "rank": rank, "desc": _text(desc.group(1)) if desc else "", "lang": lang.group(1).strip() if lang else "",
                    "stars": num(_text(stars.group(1))) if stars else 0, ("stars_today" if period == "daily" else "stars_week"): num(gain.group(1)) if gain else 0,
                    "period": period})
    return out


def parse_search(data):
    out = []
    for it in (data or {}).get("items", []) or []:
        out.append({"repo": it.get("full_name"), "stars": it.get("stargazers_count") or 0, "created": it.get("created_at"), "desc": it.get("description") or "",
                    "lang": it.get("language") or "", "spdx": (it.get("license") or {}).get("spdx_id"), "archived": bool(it.get("archived")), "fork": bool(it.get("fork")), "repo_data": True,
                    "topics": it.get("topics") or [], "homepage": it.get("homepage") or "", "pushed": it.get("pushed_at")})
    return [o for o in out if o["repo"]]


def parse_lobsters(data):
    out = []
    for it in data or []:
        repo = repo_from_url(it.get("url"))
        if repo:
            out.append({"repo": repo, "lobsters": int(it.get("score") or 0)})
    return out


# ---- filters and scoring ---------------------------------------------------------------------------------------------------------------
def refuse_reason(*texts):
    blob = " ".join(t for t in texts if t)
    for pat, why in REFUSE:
        if re.search(pat, blob, re.I):
            return why
    return None


def readme_stats(text):
    if not text:
        return {"has_readme": False, "chars": 0, "media": 0, "demo": False}
    media = len(set(re.findall(r"!\[[^\]]*\]\(([^)\s]+)", text) + re.findall(r"<img[^>]+src=[\"']([^\"']+)", text) + re.findall(r"(\S+\.(?:gif|mp4|webm))\b", text, re.I)))
    demo = bool(re.search(r"\b(demo|playground|try it|live)\b[^\n]{0,100}https?://", text, re.I))
    return {"has_readme": True, "chars": len(text), "media": media, "demo": demo}


def age_days(created, now):
    try:
        return max(0.0, (now - datetime.fromisoformat(created.replace("Z", "+00:00"))).total_seconds() / 86400)
    except (AttributeError, ValueError):
        return None


def score(c, now):
    """-> (score, why list). c holds the merged signals; see the header for the formula"""
    why = []
    age = age_days(c.get("created"), now)
    spd = c.get("stars", 0) / max(age, 0.5) if age is not None and age <= 14 else 0.0
    comps = [sat(c.get("hn_points", 0) / 600), sat(spd / 2000), sat(c.get("stars_today", 0) / 2000), sat(c.get("stars_week", 0) / 6000), 0.5 * sat(c.get("lobsters", 0) / 150)]
    a = 1.0
    for x in comps:
        a *= 1.0 - x
    a = 1.0 - a
    hours = []
    if c.get("hn_points"):
        hours.append(c.get("hn_age_h", 72.0))
    if age is not None and age <= 14:
        hours.append(age * 24)
    if c.get("stars_today"):
        hours.append(24.0)
    if c.get("stars_week"):
        hours.append(84.0)
    r = 0.5 ** (min(hours or [96.0]) / 48.0)
    d = 0.0
    media = c.get("media", 0)
    if media >= 1:
        d += 8
    if media >= 4:
        d += 4
    if c.get("demo") or c.get("homepage"):
        d += 4
    if VISUAL.search(" ".join([c.get("desc", ""), " ".join(c.get("topics", [])), c.get("lang", "")])):
        d += 4
    p = 0.0
    if c.get("has_readme") and media < 1:
        p += 10
    if c.get("has_readme") and c.get("readme_chars", 0) < 400:
        p += 10
    if age is not None and age > 180 and not c.get("hn_points"):
        p += 15
    if not c.get("hn_points") and not c.get("stars_today") and not c.get("stars_week"):
        p += 10
    if c.get("hn_points"):
        why.append(f"HN {c['hn_points']} points ({c.get('hn_age_h', 0):.0f} h ago)")
    if age is not None and age <= 14:
        why.append(f"created {age:.1f} days ago, {c.get('stars', 0):,} stars (~{spd:,.0f}/day)")
    if c.get("stars_today"):
        why.append(f"trending daily #{c.get('rank_daily', '?')}: +{c['stars_today']:,} stars today")
    if c.get("stars_week"):
        why.append(f"trending weekly: +{c['stars_week']:,} stars this week")
    if c.get("lobsters"):
        why.append(f"lobste.rs {c['lobsters']}")
    return max(0.0, min(100.0, 80 * a * (0.25 + 0.75 * r) + d - p)), why


def breaking_reasons(c, now):
    out = []
    age = age_days(c.get("created"), now)
    if c.get("hn_points", 0) >= 400:
        out.append(f"HN {c['hn_points']} points within 72 h")
    if c.get("stars", 0) >= 5000 and age is not None and age <= 5:
        out.append(f"{c['stars']:,} stars within {age:.1f} days of creation")
    if c.get("rank_daily") and c["rank_daily"] <= 3 and c.get("stars_today", 0) >= 1500:
        out.append(f"trending #{c['rank_daily']} today with {c['stars_today']:,} stars today")
    return out


def covered(repo, name):
    """repo or name already covered / claimed (topics registry) or already a priority entry -> reason or None"""
    try:
        sys.path.insert(0, str(BIN))
        import topic_claim as TC
        entries = TC.load_entries()
        norm_r = TC.norm_repo(repo)
        names = {TC.norm(name), TC.norm(repo.split("/")[-1])} - {""}
        for t in TC.topics(entries):
            if t.get("released"):
                continue
            if norm_r and t.get("repo") == norm_r:
                return f"already covered or claimed ('{t['name']}')"
            for n in names:
                if any(TC.names_match(n, m) for m in t.get("names", []) + t.get("titles_norm", [])):
                    return f"name matches '{t['name']}'"
    except Exception:  # noqa: BLE001 - a broken registry must not stop the scan
        return None
    try:
        import priority as PRIO
        for e in PRIO.read_entries():
            if e.get("repo", "").lower() == repo.lower():
                return f"already priority entry {e['id']} ({e['status']})"
    except Exception:  # noqa: BLE001
        pass
    return None


# ---- the scan -----------------------------------------------------------------------------------------------------------------------
def merge(into, sig):
    c = into.setdefault(sig["repo"].lower(), {"repo": sig["repo"], "sources": []})
    for k, v in sig.items():
        if k in ("repo",):
            continue
        if k in ("hn_points", "stars", "stars_today", "stars_week", "lobsters", "hn_comments"):
            c[k] = max(c.get(k, 0), v or 0)
        elif k == "rank":
            c["rank_" + sig["period"]] = v
        elif k not in ("period",) and v not in (None, "", []):
            c.setdefault(k, v)
    return c


def scan(now=None):
    now = now or datetime.now(UTC)
    errors, sources, cand = [], {}, {}
    t72 = int((now - timedelta(hours=72)).timestamp())
    d7 = (now - timedelta(days=7)).date().isoformat()
    orgs = "+".join(f"org:{o}" for o in WATCHED_ORGS)
    jobs = {
        "hn": (f"https://hn.algolia.com/api/v1/search?tags=story&numericFilters=created_at_i%3E{t72},points%3E150&hitsPerPage=100", 1800),
        "trending_daily": ("https://github.com/trending?since=daily", 1800),
        "trending_weekly": ("https://github.com/trending?since=weekly", 3600),
        "search_new": (f"https://api.github.com/search/repositories?q=created:%3E{d7}+stars:%3E%3D1000&sort=stars&order=desc&per_page=30", 1800),
        "search_orgs": (f"https://api.github.com/search/repositories?q=created:%3E{d7}+stars:%3E%3D300+{orgs}&sort=stars&order=desc&per_page=30", 1800),
        "lobsters": ("https://lobste.rs/hottest.json", 1800),
    }
    with cf.ThreadPoolExecutor(max_workers=6) as ex:
        futs = {k: ex.submit(fetch, u, ttl) for k, (u, ttl) in jobs.items()}
        raw = {k: f.result() for k, f in futs.items()}
    for k, b in raw.items():
        if b is None:
            errors.append(f"{k}: no data")
    sigs = []
    sigs += [dict(s, src="hn") for s in parse_hn(jload(raw["hn"]), now.timestamp())] if raw["hn"] else []
    sigs += [dict(s, src="trending") for s in parse_trending(raw["trending_daily"].decode("utf-8", "ignore"), "daily")] if raw["trending_daily"] else []
    sigs += [dict(s, src="trending") for s in parse_trending(raw["trending_weekly"].decode("utf-8", "ignore"), "weekly")] if raw["trending_weekly"] else []
    sigs += [dict(s, src="search") for s in parse_search(jload(raw["search_new"]))] if raw["search_new"] else []
    sigs += [dict(s, src="orgs") for s in parse_search(jload(raw["search_orgs"]))] if raw["search_orgs"] else []
    sigs += [dict(s, src="lobsters") for s in parse_lobsters(jload(raw["lobsters"]))] if raw["lobsters"] else []
    for s in sigs:
        c = merge(cand, s)
        if s["src"] not in c["sources"]:
            c["sources"].append(s["src"])
    for k in ("hn", "trending_daily", "trending_weekly", "search_new", "search_orgs", "lobsters"):
        want_src, want_period = {"trending_daily": ("trending", "daily"), "trending_weekly": ("trending", "weekly"), "search_new": ("search", None), "search_orgs": ("orgs", None)}.get(k, (k, None))
        sources[k] = sum(1 for s in sigs if s["src"] == want_src and (want_period is None or s.get("period") == want_period)) if raw[k] else None
    # pre-rank on the cheap signals, then enrich the best ~16 with repo data + README (the rest stays unverified and is dropped)
    for c in cand.values():
        c["pre"] = score(c, now)[0]
    pool = sorted(cand.values(), key=lambda c: -c["pre"])[:16]

    def enrich(c):
        if not c.get("repo_data"):  # a candidate that came from HN / trending / lobste.rs only: ask for its licence, creation date and so on (1 cached core call)
            data = jload(fetch(f"https://api.github.com/repos/{c['repo']}", 21600))
            if data and data.get("full_name"):
                c.update({"spdx": (data.get("license") or {}).get("spdx_id"), "archived": bool(data.get("archived")), "fork": bool(data.get("fork")), "created": data.get("created_at"),
                          "stars": max(c.get("stars", 0), data.get("stargazers_count") or 0), "desc": c.get("desc") or data.get("description") or "", "topics": data.get("topics") or [],
                          "lang": c.get("lang") or data.get("language") or "", "homepage": data.get("homepage") or "", "pushed": data.get("pushed_at"), "repo_data": True})
        else:
            c["repo_data"] = True
        text = None
        for fn in ("README.md", "readme.md", "README.rst", "README"):
            b = fetch(f"https://raw.githubusercontent.com/{c['repo']}/HEAD/{fn}", 21600)
            if b:
                text = b[:200000].decode("utf-8", "ignore")
                break
        st = readme_stats(text)
        c.update({"has_readme": st["has_readme"], "readme_chars": st["chars"], "media": st["media"], "demo": st["demo"], "readme_checked": text is not None or left() > 3})
        return c

    with cf.ThreadPoolExecutor(max_workers=6) as ex:
        list(ex.map(enrich, pool))
    good, excluded = [], []
    for c in pool:
        name = c["repo"].split("/")[-1]
        why = None
        if not c.get("repo_data"):
            why = "no repo data (rate limit or timeout)"
        elif (c.get("spdx") or "") not in SPDX_OK:
            why = f"licence {c.get('spdx') or 'none'} is not an OSI-approved / explicit free licence"
        elif c.get("archived"):
            why = "archived"
        elif c.get("fork"):
            why = "a fork"
        elif not c.get("has_readme"):
            why = "no README"
        else:
            why = refuse_reason(name, c.get("desc"), " ".join(c.get("topics", [])), c.get("hn_title")) and f"refuse list: {refuse_reason(name, c.get('desc'), ' '.join(c.get('topics', [])), c.get('hn_title'))}"
            why = why or covered(c["repo"], name)
        if why:
            excluded.append({"repo": c["repo"], "why": why, "stars": c.get("stars", 0), "hn_points": c.get("hn_points", 0)})
            continue
        c["score"], c["why"] = score(c, now)
        c["breaking"] = breaking_reasons(c, now)
        c["category_hint"] = category_hint(c)
        if RADIO.search(" ".join([name, c.get("desc") or "", " ".join(c.get("topics", [])), c.get("hn_title") or ""])):
            c["radio"] = True
        good.append(c)
    good.sort(key=lambda c: (bool(c["breaking"]), c["score"]), reverse=True)  # a candidate that meets a breaking threshold always ranks above the rest
    keep = ("repo", "score", "why", "breaking", "radio", "category_hint", "spdx", "stars", "created", "hn_points", "hn_title", "hn_id", "stars_today", "stars_week", "rank_daily", "lang", "desc", "sources", "media", "demo", "homepage")
    top = [{k: c.get(k) for k in keep if c.get(k) not in (None, "", [])} | {"age_days": round(age_days(c.get("created"), now) or 0, 1)} for c in good[:12]]
    for t in top:
        t["score"] = round(t["score"], 1)
    return {"ok": bool(sigs), "generated_utc": now.isoformat(timespec="seconds"), "sources": sources, "errors": errors, "candidates": top,
            "excluded": excluded[:15], "elapsed_s": round(time.time() - START, 1)}


def render_md(res):
    lines = [f"# TRENDS: what is hot right now (scan of {res['generated_utc']} UTC, {res.get('elapsed_s', 0)} s)", ""]
    if not res.get("ok"):
        lines += ["**The scan found no data** (network or sources down): " + "; ".join(res.get("errors", [])), ""]
    lines += ["Score 0-100 = attention x recency + demonstrability - penalties (formula in bin/trend_scan.py). BREAKING = candidate meets an auto-priority threshold. "
              "Builders: pick the top unclaimed candidate, re-verify every fact from primary sources, apply the refusal rules.", "",
              "| # | repo | score | licence | age | stars | HN | why it is hot | flags |", "|--|--|--|--|--|--|--|--|--|"]
    for i, c in enumerate(res.get("candidates", []), 1):
        flags = ("BREAKING: " + "; ".join(c["breaking"])) if c.get("breaking") else ""
        if c.get("radio"):
            flags += ("; " if flags else "") + "RADIO: can transmit, RUNBOOK 3a (authorisation sentence, no steps or settings for transmitting, SKIP if not safe)"
        lines.append(f"| {i} | {c['repo']} | {c['score']} | {c.get('spdx', '?')} | {c.get('age_days', '?')} d | {c.get('stars', 0):,} | {c.get('hn_points', '')} | {'; '.join(c.get('why', []))} | {flags} |")
    if not res.get("candidates"):
        lines.append("| - | none | | | | | | | |")
    if res.get("excluded"):
        lines += ["", "Excluded (never offered):", *[f"- {e['repo']}: {e['why']}" for e in res["excluded"]]]
    if res.get("errors"):
        lines += ["", "Source problems: " + "; ".join(res["errors"])]
    return "\n".join(lines) + "\n"


def write_atomic(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + f".tmp{os.getpid()}")
    tmp.write_text(text)
    os.replace(tmp, path)


def main(argv=None):
    global DEADLINE_S
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default=str(HOME / "daily"))
    ap.add_argument("--deadline", type=float, default=50.0)
    ap.add_argument("--print", action="store_true")
    a = ap.parse_args(argv)
    DEADLINE_S = a.deadline
    out = Path(a.out)
    try:
        res = scan()
    except Exception as exc:  # noqa: BLE001 - never raises
        res = {"ok": False, "generated_utc": datetime.now(UTC).isoformat(timespec="seconds"), "sources": {}, "errors": [f"scan crashed: {exc}"], "candidates": [], "excluded": []}
    old = None
    try:
        old = json.loads((out / "trends.json").read_text())
    except (OSError, ValueError):
        pass
    if not res.get("ok") and old and old.get("ok"):  # keep the last good picture, mark it stale
        res = dict(old, stale=True, errors=res["errors"], generated_utc=res["generated_utc"])
    write_atomic(out / "trends.json", json.dumps(res, ensure_ascii=False, indent=1))
    write_atomic(out / "TRENDS.md", render_md(res))
    if a.print:
        print(render_md(res))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001
        sys.exit(0)
