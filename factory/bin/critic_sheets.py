"""critic_sheets.py <episode-folder> <outdir> [--samples 4] [--groups hook,cuts,overview,end,detail] [--step 1.0] [--bench]

Renders the stills a critic needs and lays them out as contact sheets (JPG) under <outdir>:
  hook_N.jpg      first 10 s at 4 fps (20 frames a sheet)
  cuts_N.jpg      for every spoken line: start-0.2, start, start+0.2 and the middle of the line (a row of 4 per line)
  overview_N.jpg  one frame per second over the whole piece
  end_N.jpg       the last 5 s at 2 fps
  detail/*.jpg    the middle of every line at 1600 px (typography, faithfulness), plus 1, 3, 6 s
  index.md        what is where, with the times
--bench: only 14 frames spread over the piece (for the channel's old videos): bench.jpg + detail/.
Everything runs through bin/runslot (machine-wide CPU slots, nice 10)."""
import argparse, fcntl, json, math, os, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path.home() / "hermes-run/Hermes/Motion_as_kit"
APP = ROOT / "app"

ap = argparse.ArgumentParser()
ap.add_argument("episode"); ap.add_argument("outdir")
ap.add_argument("--samples", default="4")
ap.add_argument("--groups", default="hook,cuts,overview,end,detail")
ap.add_argument("--step", type=float, default=1.0)
ap.add_argument("--bench", action="store_true")
ap.add_argument("--keep-png", action="store_true", help="keep the full-size PNGs (default: deleted after the sheets are made, they are ~2.6 MB each)")
a = ap.parse_args()

ep = ROOT / "episodes" / a.episode
au = json.loads((ep / "data/audio.json").read_text())
ly = json.loads((ep / "data/lyrics.json").read_text())
dur = float(au["duration"])
lines = ly["lines"]
cfg = json.loads((ep / "episode.json").read_text())
tall = cfg.get("fmt") == "short"
out = Path(a.outdir).resolve(); out.mkdir(parents=True, exist_ok=True)
png = out / "png"; png.mkdir(exist_ok=True)

def r(t): return round(max(0.0, min(dur - 0.05, t)), 2)

groups = {}
if a.bench:
    ts = [0.6, 1.5, 3.0, 5.0, 8.0] + [round(dur * f, 1) for f in (0.14, 0.24, 0.34, 0.44, 0.54, 0.64, 0.74, 0.84, 0.94)]
    groups["bench"] = sorted(set(r(t) for t in ts))
else:
    want = a.groups.split(",")
    if "hook" in want: groups["hook"] = [r(i * 0.25) for i in range(41)]
    if "cuts" in want:
        for i, l in enumerate(lines):
            s, e = l["start"], l["end"]
            groups[f"cut{i:02d}"] = [r(s - 0.2), r(s), r(s + 0.2), r((s + e) / 2)]
    if "overview" in want: groups["overview"] = [r(t) for t in [x * a.step for x in range(int(dur / a.step))]]
    if "end" in want: groups["end"] = [r(dur - 5 + i * 0.5) for i in range(10)]
    if "detail" in want: groups["detail"] = sorted(set([r(1), r(3), r(6)] + [r((l["start"] + l["end"]) / 2) for l in lines]))

alltimes = sorted(set(t for g in groups.values() for t in g))
print(f"{a.episode}: {len(alltimes)} distinct stills, duration {dur:.1f}s, {'tall' if tall else 'wide'}", flush=True)
missing = [t for t in alltimes if not (png / f"f_{t:07.2f}.png").exists()]

RUNSLOT = str(Path.home() / "hermes-run/bin/runslot")

if missing:
    env = dict(os.environ, EPISODE=a.episode, RUNSLOT_NICE="15")   # background job: below the render and the builders' small checks (19 starved vite's start on a loaded VM, M205)
    for i in range(0, len(missing), 24):          # a fresh browser every 24 stills keeps memory flat and releases the slot often
        chunk = missing[i:i + 24]
        cmd = [sys.executable, RUNSLOT, "--", "node", "scripts/render-node.mjs", "stills", "--t", ",".join(f"{t:.2f}" for t in chunk), "--out", str(png), "--samples", a.samples]
        p = subprocess.run(cmd, cwd=APP, env=env, capture_output=True, text=True)
        if p.returncode: print(p.stdout[-1500:], p.stderr[-1500:], flush=True)

def img(t): return Image.open(png / f"f_{t:07.2f}.png").convert("RGB")

def sheet(times, cols, cw, name, labels=None):
    ims = [(labels[i] if labels else f"{t:.2f}s", img(t)) for i, t in enumerate(times) if (png / f"f_{t:07.2f}.png").exists()]
    if not ims: return None
    ch = round(ims[0][1].height * cw / ims[0][1].width)
    rows = math.ceil(len(ims) / cols); lab, pad = 18, 4
    sh = Image.new("RGB", (cols * (cw + pad) + pad, rows * (ch + lab + pad) + pad), (34, 34, 34))
    d = ImageDraw.Draw(sh)
    for k, (nm, im) in enumerate(ims):
        x, y = pad + (k % cols) * (cw + pad), pad + (k // cols) * (ch + lab + pad)
        d.text((x + 2, y + 3), nm, fill=(235, 235, 235))
        sh.paste(im.resize((cw, ch), Image.LANCZOS), (x, y + lab))
    dst = out / name
    sh.save(dst, quality=88)
    return dst

index = [f"# Critic sheets for {a.episode}\n", f"duration {dur:.2f}s, {'1080x1920 Short' if tall else '1920x1080 video'}, {len(lines)} spoken lines, stills at {a.samples} motion-blur samples\n"]
files = []
def add(dst, note):
    if dst: files.append(dst); index.append(f"- {dst.name}: {note}")

if a.bench:
    add(sheet(groups["bench"], 4 if not tall else 7, 470 if not tall else 260, "bench.jpg"), "times " + ", ".join(f"{t}" for t in groups["bench"]))
else:
    if "hook" in groups:
        h = groups["hook"]
        for n in range(0, len(h), 20):
            part = h[n:n + 20]
            add(sheet(part, 5 if not tall else 10, 372 if not tall else 186, f"hook_{n // 20 + 1}.jpg"), f"hook {part[0]:.2f}-{part[-1]:.2f}s at 4 fps")
    cut_keys = [k for k in groups if k.startswith("cut")]
    per = 2 if not tall else 3
    for n in range(0, len(cut_keys), per):
        ks = cut_keys[n:n + per]
        ts, labs = [], []
        for k in ks:
            i = int(k[3:]); ts += groups[k]
            labs += [f"L{i} {t:.2f}s {tag}" for t, tag in zip(groups[k], ["start-0.2", "start", "start+0.2", "middle"])]
        add(sheet(ts, 4 if not tall else 8, 470 if not tall else 232, f"cuts_{n // per + 1}.jpg", labs), f"lines {ks[0][3:]}-{ks[-1][3:]}: start-0.2, start, start+0.2, middle (one row per line)")
    if "overview" in groups:
        o = groups["overview"]; per_o = 30 if not tall else 40
        for n in range(0, len(o), per_o):
            part = o[n:n + per_o]
            add(sheet(part, 6 if not tall else 10, 316 if not tall else 186, f"overview_{n // per_o + 1}.jpg"), f"every {a.step:g} s, {part[0]:.0f}-{part[-1]:.0f}s")
    if "end" in groups:
        add(sheet(groups["end"], 5 if not tall else 10, 372 if not tall else 186, "end_1.jpg"), "last 5 s at 2 fps")
if "detail" in groups or a.bench:
    dd = out / "detail"; dd.mkdir(exist_ok=True)
    for t in (groups.get("detail") or groups.get("bench", [])):
        p = png / f"f_{t:07.2f}.png"
        if p.exists():
            im = img(t); w = 1600 if not tall else 900
            im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(dd / f"t{t:07.2f}.jpg", quality=90)
    index.append(f"- detail/t<seconds>.jpg: full-size stills ({'900' if tall else '1600'} px wide) of the middle of every line, for typography and faithfulness")
(out / "index.md").write_text("\n".join(index) + "\n")
print("\n".join(str(f) for f in files)); print(out / "index.md")
if not a.keep_png:
    import shutil; shutil.rmtree(png, ignore_errors=True)
