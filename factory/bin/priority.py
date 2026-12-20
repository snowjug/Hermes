#!/usr/bin/env python3
"""priority.py: PRIORITY-TOPICS.md (owner orders and auto-detected breaking trends): parse and edit it, always under flock <home>/daily/.priority.lock (stdlib only).

  priority.py list [--json] [--open]                 every entry (id, state, name, lane, format, category, ai, repo)
  priority.py show ID                                the entry as written
  priority.py claim ID --run RUNID                   OPEN -> CLAIMED <runid>  (idempotent for the same run; exit 2 if it is not OPEN)
  priority.py reopen ID --reason R                   -> OPEN again (a failed run gives the entry back); the reason is appended as a note
  priority.py skip ID --reason R                     -> SKIPPED <reason>      (unsafe, unverifiable, cannot be shown faithfully, or out of attempts)
  priority.py done ID --run RUNID --video-url U --short-url U      CLAIMED <runid> -> DONE <runid>; both URLs are written under the entry
  priority.py note ID "text"                         append one line to the entry
  priority.py add --name "X" --repo owner/name [--category dev-tools] [--format other] [--source "..."] [--auto] [--note "line"]...
                                                     append a new OPEN entry (next free P<n>); the trend scan uses it for auto-priorities

File format (do not change the header line): `## <ID> | <STATUS> | <Name>` with STATUS = OPEN | CLAIMED <runid> | DONE <runid> | SKIPPED <reason>; the body runs to the next
`## ` header (`###` lines belong to the body).
"""
import argparse, fcntl, json, os, re, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

HEADER = re.compile(r"^## (\S+) \| (OPEN|CLAIMED \S+|DONE \S+|SKIPPED [^|]*?|SKIPPED) \| (.+?)\s*$")


def daily() -> Path:
    return Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run")) / "daily"


def path() -> Path:
    return daily() / "PRIORITY-TOPICS.md"


class Locked:
    def __enter__(self):
        daily().mkdir(parents=True, exist_ok=True)
        self.f = open(daily() / ".priority.lock", "a+")
        fcntl.flock(self.f, fcntl.LOCK_EX)
        return self

    def __exit__(self, *a):
        fcntl.flock(self.f, fcntl.LOCK_UN)
        self.f.close()


def _lines():
    try:
        return path().read_text().splitlines()
    except OSError:
        return []


def _write(lines):
    p = path()
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".priority.")
    with os.fdopen(fd, "w") as f:
        f.write("\n".join(lines) + "\n")
    try:
        os.chmod(tmp, p.stat().st_mode & 0o777)
    except OSError:
        os.chmod(tmp, 0o664)
    os.replace(tmp, p)


def _field(body, key, default=""):
    m = re.search(rf"\b{key}:\s*([^\s(][^\s(]*)", body)
    return m.group(1).strip().rstrip(",") if m else default


def _entries(lines):
    out = []
    for i, l in enumerate(lines):
        m = HEADER.match(l)
        if not m:
            continue
        out.append({"id": m.group(1), "status": m.group(2).strip(), "name": m.group(3), "start": i})
    for k, e in enumerate(out):
        e["end"] = out[k + 1]["start"] if k + 1 < len(out) else len(lines)
        state, _, arg = e["status"].partition(" ")
        e["state"], e["arg"] = state, arg
        body = "\n".join(lines[e["start"] + 1:e["end"]])
        e["lane"] = _field(body, "lane", "breaking")
        e["format"] = _field(body, "format", "other")
        e["category"] = _field(body, "category", "")
        e["ai"] = _field(body, "ai", "")
        e["repo"] = _field(body, "repo", "")
        e["auto"] = bool(re.search(r"\bauto:\s*true\b", body))
    return out


def read_entries():
    return _entries(_lines())


def get(entry_id):
    return next((e for e in read_entries() if e["id"] == entry_id), None)


def _clean(text):
    return re.sub(r"\s+", " ", str(text or "")).replace("|", "/").strip()


def _set(lines, e, status):
    lines[e["start"]] = f"## {e['id']} | {status} | {e['name']}"


def _note(lines, e, text):
    """insert a line after the last non-empty line of the entry"""
    end = e["end"]
    while end - 1 > e["start"] and not lines[end - 1].strip():
        end -= 1
    lines.insert(end, text)


def _stamp():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")


def claim(entry_id, run):
    with Locked():
        lines = _lines()
        e = next((x for x in _entries(lines) if x["id"] == entry_id), None)
        if e is None:
            return False, f"no entry {entry_id}"
        if e["state"] == "CLAIMED" and e["arg"] == run:
            return True, "already claimed by this run"
        if e["state"] != "OPEN":
            return False, f"{entry_id} is {e['status']}"
        _set(lines, e, f"CLAIMED {run}")
        _note(lines, e, f"claimed: {run} at {_stamp()}")
        _write(lines)
        return True, "claimed"


def reopen(entry_id, reason):
    with Locked():
        lines = _lines()
        e = next((x for x in _entries(lines) if x["id"] == entry_id), None)
        if e is None:
            return False, f"no entry {entry_id}"
        if e["state"] in ("DONE", "OPEN"):
            return False, f"{entry_id} is {e['status']}"
        _set(lines, e, "OPEN")
        _note(lines, e, f"re-opened at {_stamp()}: {_clean(reason)}")
        _write(lines)
        return True, "re-opened"


def skip(entry_id, reason):
    with Locked():
        lines = _lines()
        e = next((x for x in _entries(lines) if x["id"] == entry_id), None)
        if e is None:
            return False, f"no entry {entry_id}"
        if e["state"] == "DONE":
            return False, f"{entry_id} is {e['status']}"
        _set(lines, e, f"SKIPPED {_clean(reason) or 'no reason given'}")
        _note(lines, e, f"skipped at {_stamp()}")
        _write(lines)
        return True, "skipped"


def done(entry_id, run, video_url, short_url):
    with Locked():
        lines = _lines()
        e = next((x for x in _entries(lines) if x["id"] == entry_id), None)
        if e is None:
            return False, f"no entry {entry_id}"
        if not (e["state"] == "CLAIMED" and e["arg"] == run):
            return False, f"{entry_id} is {e['status']}, not CLAIMED by {run}"
        _set(lines, e, f"DONE {run}")
        _note(lines, e, f"published at {_stamp()}: VIDEO {video_url}   SHORT {short_url}")
        _write(lines)
        return True, "done"


def note(entry_id, text):
    with Locked():
        lines = _lines()
        e = next((x for x in _entries(lines) if x["id"] == entry_id), None)
        if e is None:
            return False, f"no entry {entry_id}"
        _note(lines, e, _clean(text))
        _write(lines)
        return True, "noted"


def add(name, repo, category="", fmt="other", source="", auto=False, notes=(), lane="breaking"):
    with Locked():
        lines = _lines()
        ids = [int(m.group(1)) for e in _entries(lines) for m in [re.match(r"P(\d+)$", e["id"])] if m]
        eid = f"P{max(ids, default=0) + 1}"
        if lines and lines[-1].strip():
            lines.append("")
        lines.append(f"## {eid} | OPEN | {_clean(name)}")
        lines.append(f"source: {_clean(source) or 'AUTO trend scan'}")
        lines.append(f"lane: {lane}      format: {fmt}      category: {category or 'dev-tools'}      ai: auto" + ("      auto: true" if auto else ""))
        lines.append(f"repo: {repo}")
        lines.append(f"added: {_stamp()}")
        for n in notes:
            lines.append(_clean(n))
        _write(lines)
        return eid


def _row(e):
    return {k: e[k] for k in ("id", "state", "arg", "name", "lane", "format", "category", "ai", "repo", "auto")} | {"status": e["status"]}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("list"); p.add_argument("--json", action="store_true"); p.add_argument("--open", action="store_true")
    p = sub.add_parser("show"); p.add_argument("id")
    p = sub.add_parser("claim"); p.add_argument("id"); p.add_argument("--run", required=True)
    p = sub.add_parser("reopen"); p.add_argument("id"); p.add_argument("--reason", default="")
    p = sub.add_parser("skip"); p.add_argument("id"); p.add_argument("--reason", required=True)
    p = sub.add_parser("done"); p.add_argument("id"); p.add_argument("--run", required=True); p.add_argument("--video-url", required=True); p.add_argument("--short-url", required=True)
    p = sub.add_parser("note"); p.add_argument("id"); p.add_argument("text")
    p = sub.add_parser("add"); p.add_argument("--name", required=True); p.add_argument("--repo", required=True); p.add_argument("--category", default="")
    p.add_argument("--format", default="other"); p.add_argument("--source", default=""); p.add_argument("--auto", action="store_true"); p.add_argument("--note", action="append", default=[])
    a = ap.parse_args(argv)
    if a.cmd == "list":
        rows = [_row(e) for e in read_entries() if not a.open or e["state"] == "OPEN"]
        if a.json:
            print(json.dumps(rows, ensure_ascii=False, indent=1))
        else:
            for r in rows:
                print(f"{r['id']:4} {r['status']:36.36} {r['lane']:9} {r['format']:14} {r['category']:12} {r['name']}  {r['repo']}")
        return 0
    if a.cmd == "show":
        lines = _lines()
        e = next((x for x in _entries(lines) if x["id"] == a.id), None)
        if e is None:
            print(f"no entry {a.id}", file=sys.stderr)
            return 2
        print("\n".join(lines[e["start"]:e["end"]]).rstrip())
        return 0
    if a.cmd == "add":
        print(add(a.name, a.repo, a.category, a.format, a.source, a.auto, a.note))
        return 0
    ok, msg = {"claim": lambda: claim(a.id, a.run), "reopen": lambda: reopen(a.id, a.reason), "skip": lambda: skip(a.id, a.reason),
               "done": lambda: done(a.id, a.run, a.video_url, a.short_url), "note": lambda: note(a.id, a.text)}[a.cmd]()
    print(json.dumps({"ok": ok, "id": a.id, "result": msg}))
    return 0 if ok else 2


if __name__ == "__main__":
    sys.exit(main())
