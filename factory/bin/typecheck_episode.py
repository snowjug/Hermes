#!/usr/bin/env python3
"""typecheck_episode.py <episode> [<episode> ...]

tsc over one episode's scene code with the vite aliases (@ep, @kit, @engine, @root). Episode code is not part of the app's tsconfig,
so a made-up name (MISTAKES M89: ease.inOutSine) only showed as an error card in a still. Run by `rq add`; by hand before the stills.
Exit 0 = nothing that fails at run time (other type errors are only printed), 1 = a name, member or module that does not exist, or a
syntax error, 2 = could not check (no tsc, no such episode)."""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

KIT = Path(os.environ.get("TYPECHECK_KIT") or Path.home() / "hermes-run/Hermes/Motion_as_kit")
APP = KIT / "app"
MISSING = {"TS2304", "TS2305", "TS2307", "TS2339", "TS2551", "TS2552", "TS2614", "TS2724"}  # "does not exist" / "cannot find"


def blocks(code: str) -> bool:
    """a name that does not exist, or a syntax error (TS1000-1199): the plate fails at run time"""
    return code in MISSING or 1000 <= int(code[2:]) < 1200


def config(ep_dir: Path) -> dict:
    types = APP / "node_modules/@types"
    return {
        "extends": str(APP / "tsconfig.json"),
        "compilerOptions": {"noImplicitOverride": False, "typeRoots": [str(types)], "types": [], "paths": {
            "@root/*": [f"{KIT}/*"], "@ep/*": [f"{ep_dir}/*"], "@engine/*": [f"{APP}/src/engine/*"], "@kit/*": [f"{APP}/src/scenes/*"],
            "three": [f"{types}/three"], "three/*": [f"{types}/three/*"]}},
        "include": [f"{ep_dir}/**/*.ts", str(APP / "node_modules/vite/client.d.ts")],
    }


def check(episode: str) -> tuple[int, str]:
    """-> (0 nothing that fails at run time | 1 missing names or syntax errors | 2 could not check, every tsc line)"""
    ep_dir, tsc = KIT / "episodes" / episode, APP / "node_modules/.bin/tsc"
    if not tsc.exists() or not ep_dir.is_dir():
        return 2, f"no {'tsc' if not tsc.exists() else 'episode folder ' + str(ep_dir)}"
    with tempfile.TemporaryDirectory() as tmp:
        cfg = Path(tmp) / "tsconfig.json"
        cfg.write_text(json.dumps(config(ep_dir)))
        try:
            r = subprocess.run([str(tsc), "-p", str(cfg), "--pretty", "false"], capture_output=True, text=True, timeout=300)
        except (OSError, subprocess.TimeoutExpired) as exc:
            return 2, f"tsc did not run: {type(exc).__name__}: {exc}"
    out = (r.stdout + r.stderr).strip()
    codes = re.findall(r"error (TS\d+)", out)
    if r.returncode and not codes:
        return 2, out
    return (1 if any(blocks(c) for c in codes) else 0), out  # every line: one error often explains another (MISTAKES M109)


def main(argv=None) -> int:
    episodes = sys.argv[1:] if argv is None else argv
    if not episodes:
        print("usage: typecheck_episode.py <episode> [...]", file=sys.stderr)
        return 2
    worst = 0
    for ep in episodes:
        code, out = check(ep)
        label = ["clean" if not out else "no missing names, other type errors", "MISSING NAMES OR SYNTAX ERRORS", "not checked"][code]
        print(f"{ep}: {label}" + (f"\n{out}" if out else ""))
        worst = max(worst, code)
    return worst


if __name__ == "__main__":
    sys.exit(main())
