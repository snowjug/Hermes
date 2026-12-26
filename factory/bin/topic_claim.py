#!/usr/bin/env python3
"""topic_claim.py: the topic registry of the daily factory (stdlib only; state: <home>/daily/topics.jsonl, flock <home>/daily/.topics.lock).

  topic_claim.py claim   --run RUNID --name "X" --repo owner/name --category "C" [--ai auto|yes|no] [--aka "Other Name"]... [--lane breaking|trend|evergreen] [--format transformation|race|walkthrough|other]
        (--lane default evergreen, --format default other: both are stored in the claim and shown by `list`)
        exit 0 and a line {"ok":true,...} appended, or exit 2 and {"ok":false,"reason":...} when
          - the repo, or the normalised name (or a title) matches anything already covered or claimed (seeded from every episode, the README table and the DB titles),
          - the category is one of the categories of the last 4 claims (seeds count: the channel's own latest topics are claims too),
          - it is a 2nd AI/LLM-agent topic within 24 h of another one (a flag --ai yes, category local-ai-ml, or the words ai/llm/agent/gpt/mcp/copilot... in the name),
          - RUNID already holds a different live claim (release it first).   Asking again with the same repo/name is idempotent (exit 0).
  topic_claim.py check   (same arguments, writes nothing)
  topic_claim.py release --run RUNID [--reason R]            a failed run frees its topic
  topic_claim.py publish --run RUNID --video-url U --short-url U [--video-at "YYYY-MM-DD HH:MM"] [--short-at ...]   (a Short-only run: no --video-url)
  topic_claim.py list [--all] [--json]                       live claims (and published); --all adds the seeds
  topic_claim.py quota [--now T]                             JSON: claims by lane in the last 24 h, formats of the last 4 videos, need_trend, need_transformation
  topic_claim.py format --run RUNID --format F               change the format of the run's live claim (decided for good at the format stage)
  topic_claim.py categories                                  the allowed category slugs
  topic_claim.py seed                                        (re)build the seed entries from the repo, README table and DB (idempotent)
"""
import argparse, fcntl, json, os, re, sqlite3, sys, tempfile, unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

UTC = timezone.utc
IST = ZoneInfo("Asia/Kolkata")

CATEGORIES = {
    "terminal-cli": "terminal / CLI tools",
    "local-ai-ml": "local AI and ML",
    "creative": "creative: design, 3D, video, audio, fonts, art",
    "productivity-desktop": "productivity and desktop utilities",
    "privacy-security": "privacy and security (defensive only)",
    "web-ui-css": "web / UI components and CSS",
    "dataviz-science": "data visualisation and science",
    "education": "education and learning",
    "hardware-maker": "hardware, embedded and maker",
    "games-fun": "games and fun",
    "selfhosted-homelab": "self-hosted / homelab",
    "system-tools": "system tools: monitoring, files, backup",
    "accessibility": "accessibility",
    "maps-geo": "maps and geo",
    "finance": "personal finance tools (open source)",
    "dev-tools": "developer tools: programming languages, compilers, build systems, editors, debuggers, libraries",
}
# phrases people (and the spec) use for each slug; matched on the normalised category text
ALIASES = {
    "terminal-cli": ["terminal", "cli", "commandline", "shell"],
    "local-ai-ml": ["localai", "ai", "ml", "machinelearning", "llm"],
    "creative": ["creative", "design", "3d", "video", "audio", "fonts", "art", "music", "graphics"],
    "productivity-desktop": ["productivity", "desktop", "utilities", "utility"],
    "privacy-security": ["privacy", "security"],
    "web-ui-css": ["web", "ui", "css", "components", "frontend"],
    "dataviz-science": ["datavis", "dataviz", "visualisation", "visualization", "science", "data"],
    "education": ["education", "learning", "teaching", "course"],
    "hardware-maker": ["hardware", "embedded", "maker", "electronics", "iot"],
    "games-fun": ["games", "game", "fun", "gaming"],
    "selfhosted-homelab": ["selfhosted", "homelab", "selfhost"],
    "system-tools": ["system", "monitoring", "backup", "files", "filemanager", "disk"],
    "accessibility": ["accessibility", "a11y"],
    "maps-geo": ["maps", "map", "geo", "gis"],
    "finance": ["finance", "financial", "budget", "money", "personalfinance"],
    "dev-tools": ["compiler", "compilers", "language", "languages", "programming", "devtools", "developer", "developers", "library", "libraries", "framework", "frameworks",
                  "formalverification", "buildsystem", "debugger", "editor"],
}
LANES = ("breaking", "trend", "evergreen")
FORMATS = ("transformation", "race", "walkthrough", "other")
SEED_FORMAT = {"diagramdesign": "transformation"}  # the owner's reference video (2026-10-16): seeds keep their facts
AI_WORDS = re.compile(r"\b(ai|llm|llms|agent|agents|gpt|mcp|copilot|chatbot|rag|ml)\b", re.I)
AI_WINDOW = timedelta(hours=24)
LAST_N = 4

# categories and AI flags of the 21 topics the channel already covered (the last four are the Dec batch)
SEED_META = {
    "magpie": ("local-ai-ml", True), "disktree": ("system-tools", False), "voicestudio": ("local-ai-ml", True), "anyps5": ("games-fun", False),
    "opengym": ("productivity-desktop", False), "godseyeview": ("maps-geo", False), "texttocad": ("creative", True), "rea": ("local-ai-ml", True),
    "pptmaster": ("productivity-desktop", True), "jev": ("local-ai-ml", True), "artcraft": ("creative", True), "diagramdesign": ("creative", True),
    "fastanything": ("terminal-cli", False), "deskdive": ("productivity-desktop", True), "argus": ("system-tools", False),
    "liquidglassui": ("web-ui-css", False), "cloudlab": ("creative", False),
}
SEED_TS = {  # claim time for the Dec batch (plan written 18 Dec 22:05 IST); DeskDive counts from its PUBLISH time so the 24 h AI window runs to Sun 20:00 IST
    "deskdive": "2026-12-19T14:30:00+00:00", "argus": "2026-12-18T16:40:00+00:00", "liquidglassui": "2026-12-18T16:41:00+00:00",
    "cloudlab": "2026-12-18T16:42:00+00:00", "fastanything": "2026-12-18T08:20:00+00:00",
}


def home() -> Path:
    return Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))


def topics_path() -> Path:
    return home() / "daily/topics.jsonl"


def lock_file() -> Path:
    return home() / "daily/.topics.lock"


def short_only(run: str) -> bool:
    """a run of one Short and no video (the supervisor writes lane "short" into its meta.json)"""
    try:
        return json.loads((home() / "daily/runs" / run / "meta.json").read_text()).get("lane") == "short"
    except (OSError, ValueError):
        return False


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", s)


def norm_repo(r: str) -> str:
    r = (r or "").strip().lower()
    r = re.sub(r"^https?://(www\.)?github\.com/", "", r)
    r = re.sub(r"\.git$", "", r).strip("/")
    return "/".join(r.split("/")[:2]) if "/" in r else r


def names_match(a: str, b: str) -> bool:
    if not a or not b:
        return False
    if a == b:
        return True
    short, long_ = sorted((a, b), key=len)
    return len(short) >= 5 and short in long_


def canon_category(text: str):
    t = (text or "").strip().lower()
    if t in CATEGORIES:
        return t
    n = norm(t)
    for slug, desc in CATEGORIES.items():
        if n == norm(slug) or n == norm(desc):
            return slug
    words = re.findall(r"[a-z0-9]+", t)
    for slug, aliases in ALIASES.items():
        if n in aliases:
            return slug
    best = None
    for w in words:
        for slug, aliases in ALIASES.items():
            if w in aliases and best is None:
                best = slug
    return best


def parse_now(text):
    if not text:
        return datetime.now(UTC)
    try:
        d = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        d = datetime.strptime(text.strip(), "%Y-%m-%d %H:%M").replace(tzinfo=IST)
    return (d if d.tzinfo else d.replace(tzinfo=IST)).astimezone(UTC)


TREND_SNAPSHOT_MAX_AGE_H = 72  # a trend scan older than this at claim time says nothing about how hot the topic was when it was chosen


def trend_snapshot(repo, now):
    """what the trend scan (daily/trends.json) knew about this repo when the claim was made: score, Hacker News points, stars, age, why. None when the scan did not list the repo or is
    older than TREND_SNAPSHOT_MAX_AGE_H hours. bin/retro.py prints it as 'trend score and HN points at claim time' (learning addendum, L2)"""
    key = norm_repo(repo)
    if not key:
        return None
    try:
        data = json.loads((home() / "daily/trends.json").read_text())
        scan = datetime.fromisoformat(str(data.get("generated_utc")).replace("Z", "+00:00"))
        scan = scan if scan.tzinfo else scan.replace(tzinfo=UTC)
    except (OSError, ValueError, TypeError, AttributeError):
        return None
    if not (-1 <= (now - scan).total_seconds() / 3600 <= TREND_SNAPSHOT_MAX_AGE_H):
        return None
    for c in data.get("candidates") or []:
        if isinstance(c, dict) and norm_repo(c.get("repo")) == key:
            snap = {"score": c.get("score"), "hn_points": c.get("hn_points"), "stars": c.get("stars"), "age_days": c.get("age_days"), "breaking": bool(c.get("breaking")),
                    "why": [str(w)[:100] for w in (c.get("why") or [])[:2]], "scan_utc": data.get("generated_utc")}
            return snap
    return None


class Locked:
    def __enter__(self):
        lock_file().parent.mkdir(parents=True, exist_ok=True)
        self.f = open(lock_file(), "a+")
        fcntl.flock(self.f, fcntl.LOCK_EX)
        return self

    def __exit__(self, *a):
        fcntl.flock(self.f, fcntl.LOCK_UN)
        self.f.close()


def load_entries():
    p = topics_path()
    out = []
    if p.exists():
        for line in p.read_text().splitlines():
            line = line.strip()
            if line:
                try:
                    out.append(json.loads(line))
                except ValueError:
                    continue
    return out


def write_entries(entries):
    p = topics_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".topics.")
    with os.fdopen(fd, "w") as f:
        for e in entries:
            f.write(json.dumps(e, ensure_ascii=False, separators=(",", ":")) + "\n")
    os.replace(tmp, p)


def append_entry(e):
    with open(topics_path(), "a") as f:
        f.write(json.dumps(e, ensure_ascii=False, separators=(",", ":")) + "\n")


def topics(entries):
    """Replay the log: one dict per seed/claim with released/published folded in."""
    by_id, order = {}, []
    for e in entries:
        op = e.get("op")
        if op in ("seed", "claim"):
            tid = e.get("id") or f"claim:{e.get('run')}"
            t = dict(e, id=tid, kind=op, released=False, published=None)
            by_id[tid] = t
            order.append(tid)
        elif op == "release":
            t = by_id.get(f"claim:{e.get('run')}")
            if t:
                t["released"] = True
        elif op == "publish":
            t = by_id.get(f"claim:{e.get('run')}")
            if t:
                t["published"] = {k: e.get(k) for k in ("video_url", "short_url", "video_at", "short_at", "ts")}
        elif op == "format":  # the builder decided another format at the format stage
            t = by_id.get(f"claim:{e.get('run')}")
            if t:
                t["format"] = e.get("format")
    return [by_id[i] for i in order]


def ts_of(t):
    try:
        return datetime.fromisoformat(t["ts"].replace("Z", "+00:00"))
    except (KeyError, ValueError):
        return datetime(2000, 1, 1, tzinfo=UTC)


def detect_ai(name, category_text, slug, flag):
    if flag == "yes" or slug == "local-ai-ml":
        return True
    if flag == "no":
        return False
    return bool(AI_WORDS.search(f"{name} {category_text}"))


def evaluate(entries, run, name, repo, category_text, ai_flag, akas, now):
    """-> (ok, reason_or_None, info dict)"""
    slug = canon_category(category_text)
    if slug is None:
        return False, f"unknown category '{category_text}': use one of {', '.join(CATEGORIES)}", {}
    cand_names = [n for n in {norm(name), *(norm(a) for a in (akas or []))} if n]
    if not cand_names:
        return False, "empty name", {}
    cand_repo = norm_repo(repo)
    live = [t for t in topics(entries) if not t["released"]]
    mine = [t for t in live if t["kind"] == "claim" and t.get("run") == run]
    if mine:
        t = mine[0]
        if (cand_repo and cand_repo == t.get("repo")) or any(names_match(n, m) for n in cand_names for m in t.get("names", [])):
            return True, None, {"existing": True, "category": t["category"], "ai": t["ai"]}
        return False, f"run {run} already holds the topic '{t['name']}' ({t['repo']}); release it first", {}
    others = [t for t in live]
    for t in others:
        if cand_repo and t.get("repo") and cand_repo == t["repo"]:
            return False, f"repo {cand_repo} is already covered/claimed by '{t['name']}' ({t['kind']}, {t['ts'][:10]})", {}
        for n in cand_names:
            for m in t.get("names", []) + t.get("titles_norm", []):
                if names_match(n, m):
                    return False, f"name '{name}' matches '{t['name']}' ({t['kind']}, {t['ts'][:10]})", {}
    recent = sorted(others, key=ts_of)[-LAST_N:]
    for t in recent:
        if t["category"] == slug:
            return False, f"category {slug} was used by '{t['name']}' ({t['ts'][:10]}), one of the last {LAST_N} topics", {}
    ai = detect_ai(name, category_text, slug, ai_flag)
    if ai:
        for t in others:
            if t.get("ai") and now - ts_of(t) < AI_WINDOW and ts_of(t) <= now + AI_WINDOW:
                return False, f"an AI/LLM-agent topic ('{t['name']}', {t['ts'][:16]}Z) is within 24 h of now: pick a non-AI topic", {}
    return True, None, {"category": slug, "ai": ai}


def cmd_claim(a, write=True):
    now = parse_now(a.now)
    with Locked():
        entries = load_entries()
        ok, reason, info = evaluate(entries, a.run, a.name, a.repo, a.category, a.ai, a.aka, now)
        if not ok:
            print(json.dumps({"ok": False, "reason": reason}, ensure_ascii=False))
            return 2
        if write and not info.get("existing"):
            slug = info["category"]
            names = sorted({norm(a.name), *(norm(x) for x in (a.aka or []))} - {""})
            snap = trend_snapshot(a.repo, now)
            append_entry({"op": "claim", "ts": now.isoformat(), "run": a.run, "name": a.name, "names": names, "repo": norm_repo(a.repo),
                          "category": slug, "ai": info["ai"], "lane": getattr(a, "lane", "evergreen"), "format": getattr(a, "format", "other"), **({"trend": snap} if snap else {}),
                          **({"pieces": "short"} if short_only(a.run) else {})})
        print(json.dumps({"ok": True, "run": a.run, "name": a.name, "repo": norm_repo(a.repo), "category": info["category"], "ai": info["ai"],
                          "lane": getattr(a, "lane", "evergreen"), "format": getattr(a, "format", "other"),
                          **({"existing": True} if info.get("existing") else {}), **({} if write else {"dry_run": True})}, ensure_ascii=False))
        return 0


def cmd_release(a):
    with Locked():
        entries = load_entries()
        held = [t for t in topics(entries) if t["kind"] == "claim" and t.get("run") == a.run and not t["released"] and not t["published"]]  # a published topic is never freed
        if held:
            append_entry({"op": "release", "ts": parse_now(a.now).isoformat(), "run": a.run, "reason": a.reason or ""})
        print(json.dumps({"ok": True, "released": len(held), "run": a.run}))
    return 0


def cmd_publish(a):
    with Locked():
        entries = load_entries()
        held = [t for t in topics(entries) if t["kind"] == "claim" and t.get("run") == a.run]
        if not held:
            print(json.dumps({"ok": False, "reason": f"run {a.run} has no claim"}))
            return 2
        if not a.video_url and held[-1].get("pieces") != "short":
            print(json.dumps({"ok": False, "reason": "--video-url is required: only a Short-only run has no video"}))
            return 2
        append_entry({"op": "publish", "ts": parse_now(a.now).isoformat(), "run": a.run, "video_url": a.video_url, "short_url": a.short_url,
                      "video_at": a.video_at, "short_at": a.short_at})
        print(json.dumps({"ok": True, "run": a.run, "name": held[-1]["name"]}))
    return 0


def lane_of(t):
    return t.get("lane") or "evergreen"


def cmd_format(a):
    """change the stored format of the run's live claim (the builder decides it for good at the format stage)"""
    if a.format not in FORMATS:
        print(json.dumps({"ok": False, "reason": f"unknown format '{a.format}': use one of {', '.join(FORMATS)}"}))
        return 2
    with Locked():
        held = [t for t in topics(load_entries()) if t["kind"] == "claim" and t.get("run") == a.run and not t["released"]]
        if not held:
            print(json.dumps({"ok": False, "reason": f"run {a.run} has no live claim"}))
            return 2
        append_entry({"op": "format", "ts": parse_now(getattr(a, "now", None)).isoformat(), "run": a.run, "format": a.format})
        print(json.dumps({"ok": True, "run": a.run, "name": held[-1]["name"], "format": a.format}))
    return 0


def format_of(t):
    return t.get("format") or (SEED_FORMAT.get(t["id"].split(":", 1)[-1]) if t.get("kind") == "seed" else None) or "other"


def cmd_list(a):
    ts = topics(load_entries())
    rows = [t for t in ts if (a.all or t["kind"] == "claim")]
    if a.json:
        print(json.dumps([dict(t, lane=lane_of(t), format=format_of(t)) for t in rows], ensure_ascii=False, indent=1))
        return 0
    for t in sorted(rows, key=ts_of):
        state = "released" if t["released"] else ("published" if t["published"] else ("seed" if t["kind"] == "seed" else "claimed"))
        print(f"{t['ts'][:16]}Z  {t['kind']:5} {state:9} {t['category']:20} {lane_of(t):9} {format_of(t):14} {'AI ' if t.get('ai') else '   '}{t['name']}  {t.get('repo') or '-'}  {t.get('run') or ''}")
    return 0


def cmd_quota(a):
    """What the next builder owes the channel: a trend/breaking topic in the last 24 h, and a transformation video among the last 4."""
    now = parse_now(a.now)
    with Locked():
        ts = topics(load_entries())
    live = [t for t in ts if not t["released"]]
    claims = [t for t in live if t["kind"] == "claim"]
    by_lane = {lane: 0 for lane in LANES}
    for t in claims:
        if now - ts_of(t) <= timedelta(hours=24):
            by_lane[lane_of(t)] = by_lane.get(lane_of(t), 0) + 1
    # a trend or breaking claim made in the last 24 h, or one that is not published yet, satisfies the trend quota
    need_trend = not any(lane_of(t) in ("trend", "breaking") and (now - ts_of(t) <= timedelta(hours=24) or not t["published"]) for t in claims)
    by_format = {}
    for t in sorted((t for t in live if t.get("pieces") != "short"), key=ts_of)[-LAST_N:]:  # Short-only runs make no video
        by_format[format_of(t)] = by_format.get(format_of(t), 0) + 1
    print(json.dumps({"today_ist": now.astimezone(IST).date().isoformat(), "claims_by_lane_last_24h": by_lane, "last4_videos_by_format": by_format,
                      "need_trend": need_trend, "need_transformation": by_format.get("transformation", 0) < 1}, ensure_ascii=False))
    return 0


# ---- seeding ----------------------------------------------------------------------------------------------------------------------

def _readme_tools(readme: Path):
    rows = []
    if not readme.exists():
        return rows
    lines = readme.read_text().splitlines()
    try:
        start = next(i for i, l in enumerate(lines) if l.startswith("## Published"))
    except StopIteration:
        return rows
    for l in lines[start + 2:]:
        if l.startswith("## "):
            break
        if not l.startswith("|"):
            continue
        cells = [c.strip() for c in l.strip().strip("|").split("|")]
        if len(cells) < 4 or not re.match(r"\d+ \w+ \d{4}", cells[0]):
            continue
        m = re.match(r"\[([^\]]+)\]\(([^)]+)\)", cells[3])
        if m:
            try:
                d = datetime.strptime(cells[0], "%d %b %Y").replace(hour=12, tzinfo=UTC)
            except ValueError:
                d = datetime(2026, 10, 1, tzinfo=UTC)
            rows.append((m.group(1), m.group(2), d))
    return rows


def build_seeds():
    kit = home() / "Hermes/Motion_as_kit/episodes"
    readme = home() / "Hermes/README.md"
    seeds = {}  # key -> entry
    for name, url, d in _readme_tools(readme):
        key = norm(name)
        slug, ai = SEED_META.get(key, (None, False))
        seeds[key] = {"op": "seed", "id": f"seed:{key}", "ts": SEED_TS.get(key, d.isoformat()), "name": name, "names": [key], "titles_norm": [],
                      "repo": norm_repo(url) if "github.com" in url else "", "category": slug or "productivity-desktop", "ai": ai, "source": "readme"}
    if kit.exists():
        for ep in sorted(kit.iterdir()):
            mf = ep / "publish/metadata.json"
            if not mf.exists():
                continue
            try:
                meta = json.loads(mf.read_text())
            except ValueError:
                continue
            title = meta.get("title", "")
            desc = meta.get("description", "")
            slug_part = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", ep.name)
            slug_part = re.sub(r"-short$", "", slug_part)
            key = next((k for k, s in seeds.items() if norm(slug_part) == k or norm(slug_part) in s["names"] or k.startswith(norm(slug_part)) or norm(slug_part).startswith(k)), None)
            src = re.search(r"Source:\s*(https?://github\.com/[\w.-]+/[\w.-]+)", desc)
            if key is None:
                tool = title.split(":")[0].strip() if ":" in title and len(title.split(":")[0]) < 30 else slug_part
                key = norm(tool)
                slug, ai = SEED_META.get(key, SEED_META.get(norm(slug_part), ("productivity-desktop", False)))
                seeds[key] = {"op": "seed", "id": f"seed:{key}", "ts": SEED_TS.get(key, SEED_TS.get(norm(slug_part), datetime.fromtimestamp(ep.stat().st_mtime, UTC).isoformat())),
                              "name": tool, "names": sorted({key, norm(slug_part)}), "titles_norm": [], "repo": "", "category": slug, "ai": ai, "source": "episode"}
            s = seeds[key]
            if norm(slug_part) and norm(slug_part) not in s["names"]:
                s["names"].append(norm(slug_part))
            if title:
                s["titles_norm"].append(norm(title)[:80])
                head = title.split(":")[0].strip()
                if ":" in title and len(head) <= 30 and norm(head) not in s["names"]:
                    s["names"].append(norm(head))
            if src and not s["repo"]:
                s["repo"] = norm_repo(src.group(1))
    # job titles from the ytauto DB (the same pieces, but also anything queued that has no episode folder)
    db = home() / "Hermes/yt-automation/state.db"
    if db.exists():
        try:
            con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
            titles = []
            for (jid,) in con.execute("SELECT id FROM jobs WHERE status NOT IN ('failed','cancelled')"):
                mj = home() / "Hermes/yt-automation/work" / jid / "metadata.json"
                if mj.exists():
                    try:
                        titles.append(json.loads(mj.read_text()).get("title", ""))
                    except ValueError:
                        pass
            con.close()
            for t in titles:
                head = t.split(":")[0].strip()
                k = norm(head)
                hit = next((s for s in seeds.values() if k and any(names_match(k, n) for n in s["names"])), None)
                if hit is not None:
                    hit["titles_norm"].append(norm(t)[:80])
        except sqlite3.Error:
            pass
    for s in seeds.values():
        s["names"] = sorted(set(s["names"]))
        s["titles_norm"] = sorted(set(s["titles_norm"]))
    return list(seeds.values())


def cmd_seed(a):
    with Locked():
        entries = [e for e in load_entries() if e.get("op") != "seed"]
        seeds = build_seeds()
        write_entries(seeds + entries)
        print(json.dumps({"ok": True, "seeds": len(seeds), "kept": len(entries)}))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for nm in ("claim", "check"):
        p = sub.add_parser(nm)
        p.add_argument("--run", required=True)
        p.add_argument("--name", required=True)
        p.add_argument("--repo", default="")
        p.add_argument("--category", required=True)
        p.add_argument("--ai", choices=["auto", "yes", "no"], default="auto")
        p.add_argument("--aka", action="append", default=[])
        p.add_argument("--lane", choices=LANES, default="evergreen")
        p.add_argument("--format", choices=FORMATS, default="other")
        p.add_argument("--now")
    p = sub.add_parser("release"); p.add_argument("--run", required=True); p.add_argument("--reason"); p.add_argument("--now")
    p = sub.add_parser("publish"); p.add_argument("--run", required=True); p.add_argument("--video-url"); p.add_argument("--short-url", required=True)
    p.add_argument("--video-at"); p.add_argument("--short-at"); p.add_argument("--now")
    p = sub.add_parser("list"); p.add_argument("--all", action="store_true"); p.add_argument("--json", action="store_true")
    p = sub.add_parser("quota"); p.add_argument("--now")
    p = sub.add_parser("format"); p.add_argument("--run", required=True); p.add_argument("--format", required=True); p.add_argument("--now")
    sub.add_parser("categories")
    sub.add_parser("seed")
    a = ap.parse_args(argv)
    if a.cmd == "claim":
        return cmd_claim(a, write=True)
    if a.cmd == "check":
        return cmd_claim(a, write=False)
    if a.cmd == "release":
        return cmd_release(a)
    if a.cmd == "publish":
        return cmd_publish(a)
    if a.cmd == "list":
        return cmd_list(a)
    if a.cmd == "quota":
        return cmd_quota(a)
    if a.cmd == "format":
        return cmd_format(a)
    if a.cmd == "categories":
        for k, v in CATEGORIES.items():
            print(f"{k:20} {v}")
        return 0
    return cmd_seed(a)


if __name__ == "__main__":
    sys.exit(main())
