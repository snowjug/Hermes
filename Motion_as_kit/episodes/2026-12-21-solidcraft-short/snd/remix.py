"""One command for the SolidCraft Short's mix (audio helper; the stack of the Magnitude Short, adapted):

    cd Hermes/Motion_as_kit && EPISODE=2026-12-21-solidcraft-short nice -n 10 ~/hermes-run/venv-media/bin/python episodes/2026-12-21-solidcraft-short/snd/remix.py

  1. node tools/dump_events.mjs      refreshes data/events.json from the plate's own timeline (the cue sheet reads it)      [skipped with --no-events]
  2. analysis/sfx_mix.py            runs sfx_cues.py: voice + sfx + music + bed -> out/mix_raw.wav, out/stems/{voice,sfx,music}.wav, out/sfx_cues.json
  3. snd/shape.py                   voice presence / hiss shelf + word leveller + voice peak limiter, bed EQ (high-pass 100 Hz, +6 dB air) / width / section arc / outro lift  [--no-shape]
  4. snd/protect.py                 per-word dialogue protection: the cues' and the music's 300 Hz - 6 kHz band goes down in the words whose margin is under the floor (10 dB); the unconditional presence duck only takes 250 Hz - 2 kHz  [--no-protect]
  4b. snd/hero.py                   the stamps' and the drops' 110-650 Hz body, level-matched to the voice and the bed, added after the protection  [--no-hero]
  5. snd/master.py                  high-pass, limiter, ONE linear gain to -14 LUFS measured after the AAC 256k encode -> out/mix.wav (the file to mux)
  6. snd/words.py                   the per-word margins of the result
Mux (never -shortest):  ffmpeg -y -i out/picture.mp4 -i out/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart out/final.mp4
"""
import argparse, os, subprocess, sys
from pathlib import Path

EP = Path(__file__).resolve().parents[1]
KIT = EP.parents[1]
PY = sys.executable


def run(cmd, **kw):
    print("$", " ".join(str(c) for c in cmd), flush=True)
    (EP / "work" / "tmp").mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "EPISODE": EP.name, "TMPDIR": str(EP / "work" / "tmp")}      # this episode, and no scratch file outside its own folder
    r = subprocess.run([str(c) for c in cmd], env=env, **kw)
    if r.returncode:
        raise SystemExit(f"failed: {cmd[:3]} (exit {r.returncode})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-events", action="store_true")
    ap.add_argument("--no-shape", action="store_true")
    ap.add_argument("--no-protect", action="store_true")
    ap.add_argument("--no-hero", action="store_true")
    ap.add_argument("--floor", default="10.0")
    ap.add_argument("--pres-music", default="6.0")
    ap.add_argument("--pres-sfx", default="4.0")
    ap.add_argument("--keep-sfx", default="", help="words whose start times the cues are never dipped in (a payoff cue that lands on them)")
    a = ap.parse_args()
    if not a.no_events:
        run(["node", "tools/dump_events.mjs"], cwd=EP)
    run([PY, KIT / "analysis" / "sfx_mix.py"], cwd=KIT)
    if not a.no_shape:
        run([PY, EP / "snd" / "shape.py"], cwd=KIT)
    if not a.no_protect:
        run([PY, EP / "snd" / "protect.py", "--floor", a.floor, "--pres-music", a.pres_music, "--pres-sfx", a.pres_sfx, "--keep-sfx", a.keep_sfx], cwd=KIT)
    if not a.no_hero:
        run([PY, EP / "snd" / "hero.py"], cwd=KIT)
    # sfx_mix.py (sparse profile) also writes a hits-only stem; shape / protect / hero change out/stems/sfx.wav (beds and the hero bodies included) but not that file, so it would be stale:
    # delete it and the gates (qa_audio.py voice>sfx) fall back to sfx.wav, the stricter measure
    (EP / "out" / "stems" / "sfx_hits.wav").unlink(missing_ok=True)
    run([PY, EP / "snd" / "master.py"], cwd=KIT)
    run([PY, EP / "snd" / "words.py"], cwd=KIT)
    print("done: out/mix.wav")
    return 0


if __name__ == "__main__":
    sys.exit(main())
