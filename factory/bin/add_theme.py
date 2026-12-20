#!/usr/bin/env python3
"""add_theme.py: register a NEW look in app/src/engine/palette.ts without two builders ever editing that shared file at once (flock ~/hermes-run/.kit.lock).

  add_theme.py NAME --comment "what it looks like" --ink '#0A0A0B' --ink2 '#151517' --graphite '#5E5B57' --ash '#9C978F' --bone '#EEE9DF' \
               --signal '#FF4D12' --ember '#FF8A3D' --blood '#C21D0B' --acid '#D8FF3C' --halation 1.0,0.18,0.04
  add_theme.py --list

NAME: lowercase letters/digits, 3-15 chars, not used yet.  The block is inserted at the end of THEMES.  Commit palette.ts afterwards with
`~/hermes-run/bin/gitlock commit -m "theme NAME" -- Motion_as_kit/app/src/engine/palette.ts` (the wrapper commits only that path).
"""
import argparse, fcntl, os, re, sys, tempfile
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
PAL = Path(os.environ.get("PALETTE_TS") or (HOME / "Hermes/Motion_as_kit/app/src/engine/palette.ts"))
SLOTS = ["ink", "ink2", "graphite", "ash", "bone", "signal", "ember", "blood", "acid"]


def themes(text):
    return re.findall(r"^  ([a-z][a-z0-9]*): \{", text.split("export type ThemeName")[0], re.M)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("name", nargs="?")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--comment", default="")
    for s in SLOTS:
        ap.add_argument(f"--{s}")
    ap.add_argument("--halation")
    a = ap.parse_args()
    text = PAL.read_text()
    if a.list or not a.name:
        print(" ".join(themes(text)))
        return 0
    if not re.fullmatch(r"[a-z][a-z0-9]{2,14}", a.name):
        sys.exit("add_theme: NAME must be 3-15 lowercase letters/digits")
    cols = {}
    for s in SLOTS:
        v = getattr(a, s)
        if not v or not re.fullmatch(r"#[0-9A-Fa-f]{6}", v):
            sys.exit(f"add_theme: --{s} must be a #RRGGBB colour")
        cols[s] = v.upper()
    try:
        hal = [float(x) for x in (a.halation or "").split(",")]
        assert len(hal) == 3 and all(0 <= x <= 1 for x in hal)
    except (ValueError, AssertionError):
        sys.exit("add_theme: --halation needs three numbers 0..1, e.g. 1.0,0.5,0.3")
    lockp = HOME / ".kit.lock"
    lockp.parent.mkdir(parents=True, exist_ok=True)
    with open(lockp, "a+") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        text = PAL.read_text()  # re-read under the lock
        before = themes(text)
        if a.name in before:
            sys.exit(f"add_theme: '{a.name}' already exists ({len(before)} themes); pick another name")
        start = text.index("const THEMES = {")
        end = text.index("} as const;", start)
        comment = re.sub(r"\s+", " ", a.comment).strip() or a.name
        block = (f"  // {a.name}: {comment}\n  {a.name}: {{\n"
                 f"    ink: '{cols['ink']}', ink2: '{cols['ink2']}', graphite: '{cols['graphite']}', ash: '{cols['ash']}', bone: '{cols['bone']}',\n"
                 f"    signal: '{cols['signal']}', ember: '{cols['ember']}', blood: '{cols['blood']}', acid: '{cols['acid']}', halation: [{hal[0]}, {hal[1]}, {hal[2]}],\n  }},\n")
        new = text[:end] + block + text[end:]
        after = themes(new)
        if after != before + [a.name]:
            sys.exit("add_theme: sanity check failed (the theme list did not grow by exactly one); nothing written")
        fd, tmp = tempfile.mkstemp(dir=str(PAL.parent), prefix=".palette.")
        with os.fdopen(fd, "w") as f:
            f.write(new)
        os.replace(tmp, PAL)
    print(f"added theme '{a.name}' ({len(before)} -> {len(after)} themes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
