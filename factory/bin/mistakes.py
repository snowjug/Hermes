#!/usr/bin/env python3
"""mistakes.py: the factory's MISTAKES register (daily/MISTAKES.md): one row per mistake, each with a GUARD that makes it impossible, or at least loud, the next time.
(DAILY-ADDENDUM-learning.md section 3.)  stdlib only; every write takes the file lock and is atomic.

  mistakes.py add --area "<piece or area>" --what "<what happened>" --cause "<root cause>" --fix "<fix>" [--guard "<guard>"] [--date YYYY-MM-DD]
        append a row (id M<n>). Builders do this at the end of a run for every mistake they made or met (RUNBOOK section 12). A row without a guard is OPEN.
  mistakes.py guard M12 --guard "<guard>"   put (or replace) the guard of a row: this is how an OPEN row gets closed
  mistakes.py list [--open] [--json]        the rows (or only the OPEN ones)
  mistakes.py status                        one line for STATUS.md / the dashboard: "N rows, M without a guard (OPEN): M3, M9"
  mistakes.py check                         every GUARD that names a test (test_x.py or test_x.py::test_name), a script (bin/x) or a RUNBOOK section must name something that exists; exit 1 if not

GUARD = a test, a lint, a supervisor rule or a RUNBOOK line. A row is OPEN while its guard is empty, "OPEN", "TODO", or "NONE" without a written reason ("NONE: <why none is possible>").
Row format (one line, cells separated by " | "): | M1 | 2026-12-18 | area | what happened | root cause | fix | GUARD |   (a "|" inside a cell is written as "/")
Environment: DAILY_HOME (default ~/hermes-run).
"""
from __future__ import annotations

import argparse
import fcntl
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
FILE = HOME / "daily" / "MISTAKES.md"
LOCK = HOME / "daily" / ".mistakes.lock"
COLS = ("id", "date", "area", "what", "cause", "fix", "guard")
ROW = re.compile(r"^\|\s*(M\d+)\s*\|(.*)\|\s*$")
HEADER = """# MISTAKES: every mistake of the factory, with the GUARD that stops it from happening again
One row per mistake: id | date | piece or area | what happened | root cause | fix | GUARD. A GUARD is a test, a lint, a supervisor rule or a RUNBOOK line. A row without a guard is OPEN:
it shows in STATUS.md until a guard exists or a written reason says why none is possible ("NONE: <why>"). Builders append their own rows at the end of a run (RUNBOOK section 12):
`python3 ~/hermes-run/bin/mistakes.py add --area .. --what .. --cause .. --fix .. --guard ..`; the daily review adds rows for what the numbers reveal. `mistakes.py check` verifies that every named test, script and RUNBOOK section exists.

| id | date | piece or area | what happened | root cause | fix | GUARD |
|--|--|--|--|--|--|--|
"""


def read_text() -> str:
    try:
        return FILE.read_text(encoding="utf-8")
    except OSError:
        return ""


def parse(text: str) -> list[dict]:
    rows = []
    for line in text.splitlines():
        if not ROW.match(line):
            continue
        cells = [c.strip() for c in line.strip()[1:-1].split("|")][:7]  # a "|" never occurs inside a cell: add() writes it as "/"
        cells += [""] * (7 - len(cells))
        rows.append(dict(zip(COLS, cells)))
    return rows


def is_open(row: dict) -> bool:
    g = (row.get("guard") or "").strip()
    if not g or re.fullmatch(r"(?i)(open|todo|tbd|-|none yet|none)\.?", g):
        return True
    m = re.match(r"(?i)none\s*[:(-]\s*(.*)", g)
    return bool(m is not None and len(re.sub(r"[\s)]", "", m.group(1))) < 8)  # "NONE:" with no real reason


def cell(s: str) -> str:
    return re.sub(r"\s+", " ", str(s or "").replace("|", "/").replace("\n", " ")).strip()


def render_row(r: dict) -> str:
    return "| " + " | ".join(cell(r.get(c, "")) for c in COLS) + " |"


def rows() -> list[dict]:
    return parse(read_text())


def open_rows() -> list[dict]:
    return [r for r in rows() if is_open(r)]


def status_line() -> str:
    rs = rows()
    op = [r for r in rs if is_open(r)]
    return f"{len(rs)} rows, {len(op)} without a guard (OPEN)" + (": " + ", ".join(r["id"] for r in op) if op else "")


def write_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


class locked:
    def __enter__(self):
        LOCK.parent.mkdir(parents=True, exist_ok=True)
        self.fh = open(LOCK, "a+")
        fcntl.flock(self.fh, fcntl.LOCK_EX)
        return self

    def __exit__(self, *a):
        fcntl.flock(self.fh, fcntl.LOCK_UN)
        self.fh.close()


def add(area: str, what: str, cause: str, fix: str, guard: str = "", date: str | None = None) -> dict:
    with locked():
        text = read_text() or HEADER
        ids = [int(r["id"][1:]) for r in parse(text)]
        row = {"id": f"M{max(ids, default=0) + 1}", "date": date or datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d"),
               "area": area, "what": what, "cause": cause, "fix": fix, "guard": guard}
        lines = text.rstrip("\n").splitlines()
        last = max((i for i, l in enumerate(lines) if ROW.match(l)), default=None)
        if last is None:
            last = max((i for i, l in enumerate(lines) if l.startswith("|--")), default=len(lines) - 1)
        lines.insert(last + 1, render_row(row))
        write_atomic(FILE, "\n".join(lines) + "\n")
    return row


def set_guard(rid: str, guard: str) -> dict | None:
    with locked():
        text = read_text()
        out, done = [], None
        for line in text.splitlines():
            m = ROW.match(line)
            if m and m.group(1) == rid:
                r = parse(line)[0]
                r["guard"] = guard
                line, done = render_row(r), r
            out.append(line)
        if done:
            write_atomic(FILE, "\n".join(out) + "\n")
        return done


def check(rs: list[dict] | None = None) -> list[str]:
    """problems: a guard that names a test file / test function / script / RUNBOOK section that does not exist"""
    problems = []
    runbook = ""
    try:
        runbook = (HOME / "daily" / "RUNBOOK.md").read_text(encoding="utf-8")
    except OSError:
        pass
    for r in rs if rs is not None else rows():
        g = r.get("guard") or ""
        for m in re.finditer(r"(test_[A-Za-z0-9_]+\.py)(?:::([A-Za-z0-9_]+))?", g):
            f = next((d / m.group(1) for d in (HOME / "daily" / "tests", HOME / "Hermes" / "yt-automation" / "tests") if (d / m.group(1)).is_file()), None)
            if f is None:
                problems.append(f"{r['id']}: {m.group(1)} does not exist")
            elif m.group(2) and not re.search(rf"def {re.escape(m.group(2))}\(", f.read_text(encoding="utf-8")):
                problems.append(f"{r['id']}: {m.group(1)} has no test {m.group(2)}")
        for m in re.finditer(r"\bbin/([A-Za-z0-9_.-]+)", g):
            if not (HOME / "bin" / m.group(1)).exists():
                problems.append(f"{r['id']}: bin/{m.group(1)} does not exist")
        for m in re.finditer(r"RUNBOOK (?:section |§)(\d+)", g):
            if runbook and not re.search(rf"^## {m.group(1)}\.", runbook, re.M):
                problems.append(f"{r['id']}: RUNBOOK has no section {m.group(1)}")
    return problems


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="the MISTAKES register of the factory")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add")
    a.add_argument("--area", required=True)
    a.add_argument("--what", required=True)
    a.add_argument("--cause", required=True)
    a.add_argument("--fix", required=True)
    a.add_argument("--guard", default="")
    a.add_argument("--date")
    g = sub.add_parser("guard")
    g.add_argument("id")
    g.add_argument("--guard", required=True)
    ls = sub.add_parser("list")
    ls.add_argument("--open", action="store_true")
    ls.add_argument("--json", action="store_true")
    sub.add_parser("status")
    sub.add_parser("check")
    args = ap.parse_args(argv)
    if args.cmd == "add":
        row = add(args.area, args.what, args.cause, args.fix, args.guard, args.date)
        print(json.dumps({"added": row["id"], "open": is_open(row)}))
    elif args.cmd == "guard":
        row = set_guard(args.id, args.guard)
        if not row:
            print(f"mistakes: no row {args.id}", file=sys.stderr)
            return 2
        print(json.dumps({"guarded": row["id"], "open": is_open(row)}))
    elif args.cmd == "list":
        rs = [r for r in rows() if is_open(r)] if args.open else rows()
        if args.json:
            print(json.dumps(rs, ensure_ascii=False))
        else:
            for r in rs:
                print(f"{r['id']:<4} {r['date']}  {'OPEN ' if is_open(r) else 'ok   '} {r['area'][:40]:<40} {r['what'][:90]}")
    elif args.cmd == "status":
        print(status_line())
    elif args.cmd == "check":
        probs = check()
        for p in probs:
            print("PROBLEM", p)
        print(f"checked {len(rows())} rows: {len(probs)} problem(s)")
        return 1 if probs else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
