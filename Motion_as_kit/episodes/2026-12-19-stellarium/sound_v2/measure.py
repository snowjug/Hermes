#!/usr/bin/env python3
"""measure.py: the round-2 sound review's measurements, for a mix folder (default audio_v2/out: mix_raw.wav, mix.wav, stems/{voice,sfx,music}.wav).
usage: measure.py [folder] [--aac]     (--aac: also round-trip mix.wav through AAC 256k and report the true peak)"""
import json, subprocess, sys, os
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal

HERE = Path(__file__).resolve().parent
EPDIR = Path.home() / "hermes-run/Hermes/Motion_as_kit/episodes/2026-12-19-stellarium"
args = [a for a in sys.argv[1:] if not a.startswith("--")]
D = Path(args[0]) if args else HERE / "out"
AAC = "--aac" in sys.argv
SR = 48000
LY = json.loads((EPDIR / "data/lyrics.json").read_text())["lines"]
WORDS = [w for l in LY for w in l["words"]]

def rd(p):
    x, sr = sf.read(p, always_2d=True)
    assert sr == SR, sr
    return x.T.astype(np.float64)

def mono(x): return x.mean(axis=0)
def db(v): return 20 * np.log10(np.maximum(v, 1e-12))
def rms(x): return np.sqrt((x ** 2).mean() + 1e-20)

mix, raw = rd(D / "mix.wav"), rd(D / "mix_raw.wav")
v, s, m = (rd(D / "stems" / f"{n}.wav") for n in ("voice", "sfx", "music"))
vm, sm, mm = mono(v), mono(s), mono(m)
n = min(len(vm), len(sm), len(mm))
print(f"== {D}")
import sys as _s
_s.path.insert(0, str(Path.home() / "hermes-run/Hermes/Motion_as_kit/analysis")); _a = _s.argv; _s.argv = ["x"]
import qa_audio as _Q; _s.argv = _a
_vm = _Q.voice_margin(v[:1].astype(np.float32), m.astype(np.float32))
print(f"QA_AUDIO.voice_margin (the real gate function on these stems): median {_vm[0]:.1f}  p10 {_vm[1]:.1f}  windows {_vm[2]}")

# 1) the gate's own measure (qa_audio.voice_margin: 400 ms windows every 100 ms where the voice speaks)
hop = SR // 10
nn = n // hop
pv = (vm[: nn * hop] ** 2).reshape(nn, hop).mean(axis=1)
pm = (mm[: nn * hop] ** 2).reshape(nn, hop).mean(axis=1)
ps = (sm[: nn * hop] ** 2).reshape(nn, hop).mean(axis=1)
cv, cm, cs = (np.concatenate([[0.0], np.cumsum(p)]) for p in (pv, pm, ps))
vv, mmw, ssw = (cv[4:] - cv[:-4]) / 4, (cm[4:] - cm[:-4]) / 4, (cs[4:] - cs[:-4]) / 4
spk = 10 * np.log10(vv + 1e-20) > -45
d = 10 * np.log10(vv[spk] + 1e-20) - 10 * np.log10(mmw[spk] + 1e-20)
print(f"GATE voice>music (400 ms windows, {spk.sum()}): median {np.median(d):.1f} dB (need >= 10), p10 {np.percentile(d, 10):.1f} (need >= 6)")

# 2) word level: voice vs music, voice vs sfx (lyrics-aligned words), broadband and 1-6 kHz
sos = signal.butter(4, [1000, 6000], "bp", fs=SR, output="sos")
vb, mb, sb = (signal.sosfilt(sos, x) for x in (vm, mm, sm))
rw, rb, rs, rsb = [], [], [], []
for w in WORDS:
    a, b = int(w["start"] * SR), int(w["end"] * SR)
    if b - a < 480 or b > n: continue
    rw.append(db(rms(vm[a:b])) - db(rms(mm[a:b]))); rb.append(db(rms(vb[a:b])) - db(rms(mb[a:b])))
    rs.append(db(rms(vm[a:b])) - db(rms(sm[a:b]))); rsb.append(db(rms(vb[a:b])) - db(rms(sb[a:b])))
pc = lambda x, p: float(np.percentile(x, p))
print(f"WORDS ({len(rw)}) voice-over-music: median {np.median(rw):.1f} p10 {pc(rw,10):.1f} p5 {pc(rw,5):.1f} | 1-6 kHz median {np.median(rb):.1f} p10 {pc(rb,10):.1f}")
print(f"WORDS voice-over-SFX: median {np.median(rs):.1f} p10 {pc(rs,10):.1f} | 1-6 kHz median {np.median(rsb):.1f} p10 {pc(rsb,10):.1f}")
worst = sorted(((x, w["w"], w["start"]) for x, w in zip(rs, [w for w in WORDS if int(w["end"]*SR) <= n and int(w["end"]*SR)-int(w["start"]*SR) >= 480])), key=lambda t: t[0])[:6]
print("   words most covered by SFX:", ", ".join(f"{t[1]}@{t[2]:.1f}s {t[0]:.1f}dB" for t in worst))

# 3) hits on a small speaker: SFX HP 250 Hz rms in the 250 ms after each hit vs the voice rms of that moment (or the typical voice rms)
hp250 = signal.butter(4, 250, "hp", fs=SR, output="sos")
sh = signal.sosfilt(hp250, sm)
vref = db(rms(vm[np.abs(vm) > 1e-4]))
print("HIT TEST (SFX HP 250 Hz rms in the 250 ms after the hit, vs the voice's overall rms):")
for t in (6.9, 17.10, 23.37, 24.52, 36.11, 42.49, 57.90, 66.30, 72.79, 82.62, 83.02, 83.78, 89.10):
    a = int(t * SR); b = a + int(0.25 * SR)
    print(f"   {t:6.2f}s  {db(rms(sh[a:b])) - vref:6.1f} dB   (full band {db(rms(sm[a:b])) - vref:6.1f})")

# 4) cue audibility: each non-bed cue, 150 ms after its start, SFX (as mixed) vs voice+music
cues = json.loads((D / "sfx_cues.json").read_text())
aud = []
for c in cues:
    if c.get("mode") == "bed": continue
    a = int(max(0, c["start"] if c["mode"] != "onset" else c["t"]) * SR); b = a + int(0.15 * SR)
    if b > n: continue
    aud.append(db(rms(sm[a:b])) - db(rms(vm[a:b] + mm[a:b])))
aud = np.array(aud)
print(f"CUES ({len(aud)} non-bed): <-20 dB {int((aud<-20).sum())} ({100*(aud<-20).mean():.0f}%)  -20..-12 {int(((aud>=-20)&(aud<-12)).sum())}  -12..-6 {int(((aud>=-12)&(aud<-6)).sum())}  -6..0 {int(((aud>=-6)&(aud<0)).sum())}  >0 {int((aud>=0).sum())}")

# 5) stereo and loudness structure
l, r = mix[0], mix[1]
corr = float(np.corrcoef(l, r)[0, 1]); M, S = (l + r) / 2, (l - r) / 2
print(f"STEREO corr {corr:.3f}  side/mid {db(rms(S)) - db(rms(M)):.1f} dB | music corr {float(np.corrcoef(m[0], m[1])[0, 1]):.3f}  sfx corr {float(np.corrcoef(s[0], s[1])[0, 1]):.3f}")
ebu = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(D / "mix.wav"), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
tail = ebu[ebu.rindex("Summary:"):]
import re
print("EBU R128:", re.sub(r"\s+", " ", " ".join(x.strip() for x in tail.splitlines() if any(k in x for k in ("I:", "LRA:", "Peak:")))))
# 3 s short-term values over the programme
st = [float(x) for x in re.findall(r"S:\s*(-?[\d.]+)", ebu.split("Summary:")[0])]
st = [x for x in st if x > -70]
if st: print(f"SHORT-TERM S: min {min(st):.1f} max {max(st):.1f} std {np.std(st):.2f}")

# 6) limiter work inside loudnorm: 20 ms rms of mix.wav against mix_raw.wav x the linear gain
w = int(0.02 * SR)
g_lin = rms(mono(mix)[np.abs(mono(mix)) > 1e-4]) / rms(mono(raw)[np.abs(mono(raw)) > 1e-4])
a1 = np.sqrt(np.convolve(mono(mix) ** 2, np.ones(w) / w, "same"))[::w // 2]
a0 = np.sqrt(np.convolve(mono(raw) ** 2, np.ones(w) / w, "same"))[::w // 2] * g_lin
ok = a0 > 10 ** (-50 / 20)
gr = db(a0[ok]) - db(a1[ok])
print(f"LOUDNORM gain reduction vs linear (gain {db(g_lin):.2f} dB): >1 dB in {100*(gr>1).mean():.1f}% of 20 ms windows, >3 dB in {100*(gr>3).mean():.2f}%, max {gr.max():.1f} dB")

if AAC:
    tmp = D / "_aac_probe.m4a"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(D / "mix.wav"), "-af", "afade=t=in:st=0:d=0.1", "-c:a", "aac", "-b:a", "256k", str(tmp)], check=True)
    e2 = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(tmp), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    t2 = e2[e2.rindex("Summary:"):]
    print("AFTER AAC 256k:", re.sub(r"\s+", " ", " ".join(x.strip() for x in t2.splitlines() if any(k in x for k in ("I:", "Peak:")))))
    tmp.unlink()

# 7) the critic's speech-band budget: words whose 1-2.5 or 2.5-6 kHz voice-over-(music+SFX) is under 6 / 3 dB
def _band_snr():
    res = []
    for w in WORDS:
        a, b = int(w["start"] * SR), int(w["end"] * SR)
        if b - a < 480 or b + 3000 > n or a < 3000:
            continue
        row = []
        for lo, hi in ((1000, 2500), (2500, 6000)):
            so = signal.butter(4, [lo, hi], "bp", fs=SR, output="sos")
            f = lambda x: signal.sosfilt(so, x[a - 3000:b + 3000])[3000:-3000]
            e = lambda x: (f(x) ** 2).mean()
            row.append(10 * np.log10(e(vm) / (e(mm) + e(sm) + 1e-20)))
        res.append((min(row), w["w"], w["start"]))
    return res
_r = _band_snr()
_u6 = [x for x in _r if x[0] < 6]; _u3 = [x for x in _r if x[0] < 3]
print(f"SPEECH-BAND BUDGET: words with a band SNR vs music+SFX under 6 dB: {len(_u6)} of {len(_r)} (target <= 45; v2-first 64, v1 40); under 3 dB: {len(_u3)} (v2-first 37, v1 20)")
print("   worst:", ", ".join(f"{x[1]}@{x[2]:.1f}s {x[0]:.1f}" for x in sorted(_r)[:12]))
