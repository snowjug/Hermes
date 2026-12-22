#!/usr/bin/env python3
"""lesson.py "<one line>" ["<one line>" ...]: append lessons to ~/hermes-run/daily/LESSONS.md, the shared append-only log every builder reads before it starts.

The append is made under a file lock (daily/.lessons.lock), so two builders that finish together never lose or interleave a line, and nobody has to write the shared file with a shell
redirection or a patch script (MISTAKES M31). Each argument is one lesson: line breaks become spaces, a leading "- " is added when missing, an empty argument and a line that is
already in the file are skipped. Prints one JSON line {"added": n, "skipped": m}.   DAILY_HOME overrides ~/hermes-run (tests)."""
import fcntl
import json
import os
import sys
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
LESSONS = HOME / "daily" / "LESSONS.md"


def clean(text: str) -> str:
    line = " ".join(str(text).split())
    if not line:
        return ""
    return line if line.startswith("- ") else "- " + line.lstrip("-").lstrip()


def append(lines) -> dict:
    LESSONS.parent.mkdir(parents=True, exist_ok=True)
    with open(LESSONS.parent / ".lessons.lock", "a+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        have = set(LESSONS.read_text(encoding="utf-8").splitlines()) if LESSONS.exists() else set()
        old = LESSONS.read_text(encoding="utf-8") if LESSONS.exists() else ""
        out, added, skipped = [], 0, 0
        for raw in lines:
            line = clean(raw)
            if not line or line in have:
                skipped += 1
                continue
            have.add(line)
            out.append(line)
            added += 1
        if out:
            with open(LESSONS, "a", encoding="utf-8") as f:
                f.write(("" if not old or old.endswith("\n") else "\n") + "\n".join(out) + "\n")
        return {"added": added, "skipped": skipped}


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__)
        return 0 if argv else 2
    print(json.dumps(append(argv)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
