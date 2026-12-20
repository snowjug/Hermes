#!/usr/bin/env python3
"""recent_looks.py: what the last pieces LOOK and SOUND like, so a new pair can be different (stdlib only).

  recent_looks.py [N]        the last N episodes (default 10) by folder date: theme, voice, music mood/bpm/key, title; then the AVOID summary

A new pair must use a theme that is not in app/src/engine/palette.ts yet (all 32+ of them are listed), a voice or blend not used by the last 8 pieces and a
music mood + key + tempo band (+-12 bpm) different from the last 8 pieces.
"""
import json, os, re, sys
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
EPS = HOME / "Hermes/Motion_as_kit/episodes"
PAL = HOME / "Hermes/Motion_as_kit/app/src/engine/palette.ts"


def voice_name(v):
    x = v.get("voice") or v.get("blend") or "?"
    if isinstance(x, dict):
        return "+".join(f"{k}{'' if w == 1 else ':' + str(w)}" for k, w in x.items())
    return str(x)


def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    rows = []
    for ep in sorted(EPS.iterdir()):
        f = ep / "episode.json"
        if not f.exists():
            continue
        try:
            d = json.loads(f.read_text())
        except ValueError:
            continue
        v, m = d.get("voice", {}), d.get("music", {})
        title = ""
        mf = ep / "publish/metadata.json"
        if mf.exists():
            try:
                title = json.loads(mf.read_text()).get("title", "")
            except ValueError:
                pass
        rows.append({"ep": ep.name, "fmt": d.get("fmt", "?"), "theme": d.get("theme", "?"), "voice": voice_name(v), "speed": v.get("speed"),
                     "mood": m.get("mood"), "bpm": m.get("bpm"), "key": m.get("key"), "title": title})
    last = rows[-n:]
    for r in last:
        print(f"{r['ep']:36} {r['fmt']:5} theme={r['theme']:11} voice={r['voice']:24} music={r['mood']} {r['bpm']} {r['key']}")
    themes = sorted(set(re.findall(r"^  ([a-z][a-z0-9]*): \{", PAL.read_text(), re.M))) if PAL.exists() else []
    last8 = rows[-8:]
    print("\nAVOID (the last 8 pieces):")
    print("  voices :", ", ".join(sorted({r["voice"] for r in last8})))
    print("  moods  :", ", ".join(sorted({str(r["mood"]) for r in last8 if r["mood"]})))
    print("  keys   :", ", ".join(sorted({str(r["key"]) for r in last8 if r["key"]})), "| bpm:", ", ".join(str(r["bpm"]) for r in last8 if r["bpm"]))
    print(f"  themes ALREADY in palette.ts ({len(themes)}; your theme must be NEW): {', '.join(themes)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
