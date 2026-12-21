"""One command for the Rattle Short's mix (audio helper):

    cd Hermes/Motion_as_kit && EPISODE=2026-12-20-rattle-short nice -n 10 ~/hermes-run/venv-media/bin/python episodes/2026-12-20-rattle-short/snd/remix.py [--whisper]

  1. node tools/dump_events.mjs      refreshes data/events.json from the plate's own timeline (the cue sheet reads it)      [skipped with --no-events]
  2. analysis/sfx_mix.py            runs sfx_cues.py (voice chain, music post chain, every cue): voice + sfx + music + bed -> out/mix_raw.wav, out/stems/{voice,sfx,music}.wav, out/sfx_cues.json
  3. snd/protect.py                 per-word dialogue protection: the music's 300 Hz - 4 kHz band goes down in the words whose margin over everything else is under 7 dB [skipped with --no-protect]
  4. snd/master.py                  high-pass, limiter, ONE linear gain to -14 LUFS measured after the AAC 256k encode -> out/mix.wav (the file to mux)
  5. snd/report.py --aac            every measurement -> out/mix_report.json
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
    ap.add_argument("--no-protect", action="store_true")
    ap.add_argument("--whisper", action="store_true")
    a = ap.parse_args()
    if not a.no_events:
        run(["node", "tools/dump_events.mjs"], cwd=EP)
    run([PY, KIT / "analysis" / "sfx_mix.py"], cwd=KIT)
    if not a.no_protect:
        run([PY, EP / "snd" / "protect.py"], cwd=KIT)
    run([PY, EP / "snd" / "master.py"], cwd=KIT)
    run([PY, EP / "snd" / "report.py", "--aac", "--quiet", "--json", EP / "out" / "mix_report.json"] + (["--whisper"] if a.whisper else []), cwd=KIT)
    print("done: out/mix.wav + out/mix_report.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
