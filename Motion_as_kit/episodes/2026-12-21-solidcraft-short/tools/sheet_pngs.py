"""Renders the stills that bin/critic_sheets.py needs, in chunks of 12 through runslot at its default nice 10
(critic_sheets.py forces nice 19, which starves vite on a loaded machine), then runs critic_sheets.py, which finds every PNG
and only lays out the sheets.

    python3 sheet_pngs.py <outdir> [samples]
"""
import json, os, subprocess, sys
from pathlib import Path

EP = Path(__file__).resolve().parents[1]
KIT = EP.parents[1]
APP = KIT / "app"
HOME = Path.home() / "hermes-run"
out = Path(sys.argv[1]).resolve()
samples = sys.argv[2] if len(sys.argv) > 2 else "2"
png = out / "png"
png.mkdir(parents=True, exist_ok=True)

au = json.loads((EP / "data/audio.json").read_text())
ly = json.loads((EP / "data/lyrics.json").read_text())
dur = float(au["duration"])
lines = ly["lines"]
r = lambda t: round(max(0.0, min(dur - 0.05, t)), 2)
times = set(r(i * 0.25) for i in range(41))
for l in lines:
    s, e = l["start"], l["end"]
    times |= {r(s - 0.2), r(s), r(s + 0.2), r((s + e) / 2)}
times |= {r(t) for t in range(int(dur / 1.0))}
times |= {r(dur - 5 + i * 0.5) for i in range(10)}
times |= {r(1), r(3), r(6)} | {r((l["start"] + l["end"]) / 2) for l in lines}
times = sorted(times)
missing = [t for t in times if not (png / f"f_{t:07.2f}.png").exists()]
print(f"{len(times)} stills, {len(missing)} missing", flush=True)
env = dict(os.environ, EPISODE=EP.name)
for i in range(0, len(missing), 12):
    chunk = missing[i:i + 12]
    cmd = ["python3", str(HOME / "bin/runslot"), "--small", "--", "node", "scripts/render-node.mjs", "stills", "--t", ",".join(f"{t:.2f}" for t in chunk), "--out", str(png), "--samples", samples]
    for attempt in range(3):
        p = subprocess.run(cmd, cwd=APP, env=env, capture_output=True, text=True)
        if p.returncode == 0:
            break
        print("retry", chunk[0], (p.stderr or p.stdout)[-300:], flush=True)
    print(f"chunk {i // 12 + 1}/{(len(missing) + 11) // 12} done", flush=True)
subprocess.run([str(HOME / "venv-media/bin/python"), str(HOME / "bin/critic_sheets.py"), str(EP), str(out), "--samples", samples], check=False)
