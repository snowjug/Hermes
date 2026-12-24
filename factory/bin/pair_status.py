#!/usr/bin/env python3
"""pair_status.py: update the run's STATUS.json atomically (and optionally LOG.md). The supervisor and the owner read these two files.

  pair_status.py stage=render [episodes=2026-12-21-foo,2026-12-21-foo-short] [topic.name="Foo"] [topic.repo=o/foo] [slots.video_at="2026-12-23 14:00"] [urls.video=https://youtu.be/ID] ...
                 [--log "one line for LOG.md"] [--run RUNID]
  pair_status.py --show

Keys with a dot go into nested objects; `episodes=a,b` is stored as a list; values 'true'/'false'/numbers keep their type; `updated` is always set.
RUNID defaults to $PAIR_RUNID.  Stages (use these words): topic facts format script look plates voice music stills critics1 render mux_gate critics2 fixes metadata freshness upload verify commit done failed blocked_login
"""
import json, os, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))


def conv(v):
    if v in ("true", "false"):
        return v == "true"
    try:
        return int(v)
    except ValueError:
        pass
    try:
        return float(v)
    except ValueError:
        return v


def main():
    args = sys.argv[1:]
    run = os.environ.get("PAIR_RUNID")
    logs = []
    show = False
    pairs = []
    i = 0
    while i < len(args):
        a = args[i]
        if a == "--run":
            run, i = args[i + 1], i + 2
        elif a == "--log":
            logs, i = logs + [args[i + 1]], i + 2
        elif a == "--show":
            show, i = True, i + 1
        else:
            pairs.append(a)
            i += 1
    if not run:
        sys.exit("pair_status: no run id (set PAIR_RUNID or pass --run)")
    d = HOME / "daily/runs" / run
    if not d.is_dir():
        sys.exit(f"pair_status: no run folder {d}")
    p = d / "STATUS.json"
    try:
        st = json.loads(p.read_text())
    except (OSError, ValueError):
        st = {"runid": run}
    if show:
        print(json.dumps(st, indent=1))
        return 0
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for kv in pairs:
        if "=" not in kv:
            sys.exit(f"pair_status: bad argument {kv!r} (use key=value)")
        k, v = kv.split("=", 1)
        val = [x for x in v.split(",") if x] if k == "episodes" else conv(v)
        cur = st
        parts = k.split(".")
        for part in parts[:-1]:
            cur = cur.setdefault(part, {})
        cur[parts[-1]] = val
    st["runid"] = run
    st["updated"] = now
    fd, tmp = tempfile.mkstemp(dir=str(d), prefix=".status.")
    with os.fdopen(fd, "w") as f:
        json.dump(st, f, indent=1, ensure_ascii=False)
    os.replace(tmp, p)
    if logs:
        with open(d / "LOG.md", "a") as f:
            f.write("".join(f"- {now} ({st.get('stage', '-')}) {line}\n" for line in logs))
    print(f"STATUS.json updated: stage={st.get('stage')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
