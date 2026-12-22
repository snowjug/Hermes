#!/usr/bin/env python3
"""factory_snapshot.py [--commit] [-m MESSAGE] [--dry-run]

The daily factory's SOURCE lives in ~/hermes-run/{bin,daily}, outside the Hermes repo (it must stay there: cron, the builders' deny rules and every path in the RUNBOOK use those locations).
This copies a snapshot of that source into <repo>/factory/ so it is versioned on the local branch `daily` (never pushed):
    factory/bin/            every script of ~/hermes-run/bin (no backups, *.new, caches)
    factory/daily/         README.md, RUNBOOK.md, DAILY-SPEC.md, DAILY-ADDENDUM-*.md, LESSONS.md, MISTAKES.md, PLAYBOOK.md and the tests (daily/tests, with their fixtures)
    factory/README.md       generated: what this is and how to refresh it
NOT copied: state (topics.jsonl, runs/, STATUS.md, OWNER-TODO.md, TRENDS.md, PRIORITY-TOPICS.md, caches, logs, the owner's briefs). Files that look like secrets stop the snapshot (nothing is copied).
Files that disappeared from the source disappear from the snapshot. --commit then commits ONLY factory/ through bin/gitlock (the shared lock, branch `daily`, no push);
$GITLOCK_TRAILERS adds trailer lines. Without --commit it only copies; --dry-run lists what would change.
Environment: DAILY_HOME (default ~/hermes-run), GITLOCK_REPO (default <home>/Hermes).
"""
from __future__ import annotations

import argparse
import fnmatch
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
REPO = Path(os.environ.get("GITLOCK_REPO") or (HOME / "Hermes"))
DEST = REPO / "factory"
SKIP = ("*.bak*", "*.new", "*.new.*", "*.pyc", "__pycache__", "*.log", "*.lock", ".*")
DOCS = ("README.md", "RUNBOOK.md", "DAILY-SPEC.md", "DAILY-ADDENDUM-*.md", "LESSONS.md", "MISTAKES.md", "PLAYBOOK.md")  # knowledge the factory keeps (a history of what it learned); WEEKLY.md, ANALYTICS.md, retros/, vidiq/ are outputs or the owner's files
SECRET = re.compile(r"ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[A-Za-z0-9]{30,}|xox[bap]-[A-Za-z0-9-]{20,}")
README = """# factory: the Tool Man daily factory (source snapshot)

A snapshot of the SOURCE of the daily factory (2 videos + 2 Shorts a day on @tooladay), taken from `~/hermes-run/{bin,daily}` on the production VM by `bin/factory_snapshot.py`.
It lives there, not here, because cron, the builders' deny rules and every path in the RUNBOOK use those locations; this copy only gives it a history on the local branch `daily` (never pushed).

- `bin/`    the supervisor (`daily_supervisor.py`, run by cron every 10 minutes), the topic / priority / trend / slot / bump tools, the render queue `rq`, the gates (`final_gate.sh`, `gate_report.py`, `lint_publish.py`, `lint_format.py`, `short_craft.py`), the uploader, `gitlock`, `start-pair.sh` ...
- `daily/`  the owner's documents (README, DAILY-SPEC, the addenda), the builders' RUNBOOK and the test suite (`daily/tests`, run with `python3 -m unittest discover -s ~/hermes-run/daily/tests`).
- `critics/` the rubrics of the independent critics (`~/hermes-run/batch/critics/*.md`).

Not here: state (topic registry, runs, status pages, caches, logs). To refresh this copy after changing the live files: `python3 ~/hermes-run/bin/factory_snapshot.py --commit`.
"""


def skipped(name: str) -> bool:
    return any(fnmatch.fnmatch(name, pat) for pat in SKIP)


def collect() -> dict[str, Path]:
    """destination (relative to factory/) -> source file"""
    files: dict[str, Path] = {}
    for f in sorted((HOME / "bin").iterdir()):
        if f.is_file() and not skipped(f.name):
            files[f"bin/{f.name}"] = f
    daily = HOME / "daily"
    for f in sorted((HOME / "batch" / "critics").glob("*.md")):  # the independent critics' rubrics: the builders' quality bar
        files[f"critics/{f.name}"] = f
    for pat in DOCS:
        for f in sorted(daily.glob(pat)):
            if f.is_file():
                files[f"daily/{f.name}"] = f
    tests = daily / "tests"
    for f in sorted(tests.rglob("*")) if tests.is_dir() else []:
        if f.is_file() and not any(skipped(part) for part in f.relative_to(tests).parts):
            files[f"daily/tests/{f.relative_to(tests).as_posix()}"] = f
    return files


def leaks(files: dict[str, Path]) -> list[str]:
    bad = []
    for rel, f in files.items():
        try:
            if SECRET.search(f.read_text(encoding="utf-8", errors="ignore")):
                bad.append(rel)
        except OSError:
            continue
    return bad


def sync(files: dict[str, Path], dry: bool) -> tuple[list[str], list[str]]:
    """copy what changed, delete what vanished; returns (written, removed)"""
    written, removed = [], []
    want = set(files) | {"README.md"}
    for rel, src in files.items():
        dst = DEST / rel
        if not dst.exists() or dst.read_bytes() != src.read_bytes() or (dst.stat().st_mode & 0o111) != (src.stat().st_mode & 0o111):
            written.append(rel)
            if not dry:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
    readme = DEST / "README.md"
    if not readme.exists() or readme.read_text() != README:
        written.append("README.md")
        if not dry:
            DEST.mkdir(parents=True, exist_ok=True)
            readme.write_text(README)
    if DEST.exists():
        for f in sorted(DEST.rglob("*")):
            if f.is_file() and f.relative_to(DEST).as_posix() not in want:
                removed.append(f.relative_to(DEST).as_posix())
                if not dry:
                    f.unlink()
    return written, removed


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="snapshot the factory source into the Hermes repo")
    ap.add_argument("--commit", action="store_true", help="commit factory/ on the local branch through bin/gitlock (never pushes)")
    ap.add_argument("-m", "--message", default="factory: snapshot of the daily factory source (bin, RUNBOOK, docs, tests)")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    files = collect()
    bad = leaks(files)
    if bad:
        print("factory_snapshot: REFUSED, these files look like they contain a secret: " + ", ".join(bad), file=sys.stderr)
        return 2
    written, removed = sync(files, a.dry_run)
    print(f"factory_snapshot: {len(files)} source files, {len(written)} written, {len(removed)} removed" + (" (dry run)" if a.dry_run else ""))
    for rel in written[:40]:
        print(f"  + {rel}")
    for rel in removed[:40]:
        print(f"  - {rel}")
    if a.commit and not a.dry_run:
        p = subprocess.run([sys.executable, str(HOME / "bin" / "gitlock"), "commit", "-m", a.message, "--", "factory"], capture_output=True, text=True, env=os.environ)
        print((p.stdout + p.stderr).strip())
        return p.returncode
    return 0


if __name__ == "__main__":
    sys.exit(main())
