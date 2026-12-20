#!/usr/bin/env python3
"""readme_publish.py: add the Published-table row of a finished pair to the repo README (flock ~/hermes-run/.kit.lock), newest first, idempotent.

  readme_publish.py --date "23 Dec 2026" --video-title T --video-url https://youtu.be/ID --short-title T2 --short-url https://youtube.com/shorts/ID \
                    --tool "Name" --tool-url https://github.com/owner/name --video-ep 2026-12-21-foo --short-ep 2026-12-21-foo-short

--date is the IST date the VIDEO goes public.  Then commit with `~/hermes-run/bin/gitlock commit -m "README: published row for <tool>" -- README.md`.
"""
import argparse, fcntl, os, sys, tempfile
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
README = Path(os.environ.get("README_MD") or (HOME / "Hermes/README.md"))


def main():
    ap = argparse.ArgumentParser()
    for k in ("date", "video-title", "video-url", "short-title", "short-url", "tool", "tool-url", "video-ep", "short-ep"):
        ap.add_argument(f"--{k}", required=True)
    a = ap.parse_args()
    row = (f"| {a.date} | [{a.video_title}]({a.video_url}) | [{a.short_title}]({a.short_url}) | [{a.tool}]({a.tool_url}) · "
           f"[video episode](Motion_as_kit/episodes/{a.video_ep}/) · [Short episode](Motion_as_kit/episodes/{a.short_ep}/) |")
    lockp = HOME / ".kit.lock"
    with open(lockp, "a+") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        lines = README.read_text().split("\n")
        try:
            h = next(i for i, l in enumerate(lines) if l.startswith("## Published"))
            sep = next(i for i in range(h, len(lines)) if lines[i].startswith("|---"))
        except StopIteration:
            sys.exit("readme_publish: the Published table was not found")
        if any(a.video_url in l for l in lines[sep:sep + 400]):
            print("readme_publish: a row for this video already exists")
            return 0
        lines.insert(sep + 1, row)
        fd, tmp = tempfile.mkstemp(dir=str(README.parent), prefix=".readme.")
        with os.fdopen(fd, "w") as f:
            f.write("\n".join(lines))
        os.replace(tmp, README)
    print("row added")
    return 0


if __name__ == "__main__":
    sys.exit(main())
