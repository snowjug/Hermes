"""One command for the Magnitude video's mix (audio helper), the same chain as the Short's:

    cd Hermes/Motion_as_kit && EPISODE=2026-12-21-magnitude nice -n 10 ~/hermes-run/venv-media/bin/python episodes/2026-12-21-magnitude/snd/remix.py

  1. node tools/dump_events.mjs      refreshes data/events.json from tl.ts (the cue sheet reads it)      [only with --events: the plate imports tl.ts, never edit it while the render runs]
  2. analysis/sfx_mix.py            runs sfx_cues.py: voice + sfx + music bed -> out/mix_raw.wav, out/stems/{voice,sfx,music}.wav, out/sfx_cues.json
  3. snd/shape.py                   voice presence + word leveller, the library's room on the cue stem, bed EQ / width / section arc                [skipped with --no-shape]
  4. snd/protect.py                 per-word dialogue protection: the cues' and the music's 300 Hz - 4 kHz band goes down in the words whose margin is under the floor            [--no-protect]
  4b. snd/hero.py                   the stamps' 110-650 Hz body, level-matched to the voice and the bed, added after the protection (it would be carved out of its word otherwise)  [--no-hero]
  5. snd/master.py                  high-pass, limiter, ONE linear gain to -14 LUFS measured after the AAC 256k encode -> out/mix.wav (the file to mux)
  6. snd/words.py                   the per-word margins of the result
The music level and duck are set in sfx_cues.py (CONFIG), never in episode.json: the render's source hash covers episode.json.
Mux (never -shortest):  ffmpeg -y -i out/picture.mp4 -i out/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart out/final.mp4
"""
import argparse, os, subprocess, sys
from pathlib import Path

EP = Path(__file__).resolve().parents[1]
KIT = EP.parents[1]
PY = sys.executable


def run(cmd, **kw):
    print("$", " ".join(str(c) for c in cmd), flush=True)
    env = {**os.environ, "EPISODE": EP.name}
    r = subprocess.run([str(c) for c in cmd], env=env, **kw)
    if r.returncode:
        raise SystemExit(f"failed: {cmd[:3]} (exit {r.returncode})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--events", action="store_true")
    ap.add_argument("--no-shape", action="store_true")
    ap.add_argument("--no-protect", action="store_true")
    ap.add_argument("--no-hero", action="store_true")
    ap.add_argument("--floor", default="9.0")
    ap.add_argument("--pres-music", default="6.0")
    ap.add_argument("--pres-sfx", default="4.0")
    a = ap.parse_args()
    if a.events:
        run(["node", "tools/dump_events.mjs"], cwd=EP)
    run([PY, KIT / "analysis" / "sfx_mix.py"], cwd=KIT)
    if not a.no_shape:
        run([PY, EP / "snd" / "shape.py"], cwd=KIT)
    if not a.no_protect:
        run([PY, EP / "snd" / "protect.py", "--floor", a.floor, "--pres-music", a.pres_music, "--pres-sfx", a.pres_sfx], cwd=KIT)
    if not a.no_hero:
        run([PY, EP / "snd" / "hero.py"], cwd=KIT)
    run([PY, EP / "snd" / "master.py"], cwd=KIT)
    run([PY, EP / "snd" / "words.py"], cwd=KIT)
    print("done: out/mix.wav")
    return 0


if __name__ == "__main__":
    sys.exit(main())
