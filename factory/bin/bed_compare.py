#!/usr/bin/env python3
"""bed_compare.py <episode> [--last 8] [--against ep1,ep2]: is the new music bed a near-clone of a bed the channel already used? (MISTAKES M23)

The Ladybird Short's bed was a near-clone of the Stellarium Short's (1/3-octave spectrum correlation 0.984, chroma correlation 0.992, the same kick lattice) and only the sound critic of round 2 noticed.
This compares episodes/<id>/audio/music_raw.wav with the beds of the last N other episodes (newest first by folder name) BEFORE the mix is built:
  spectrum  Pearson correlation of the mean 1/3-octave band levels (dB) from 40 Hz to 12 kHz (the timbre)
  chroma    the pitch-class profile (12 bins) correlation, worst case of five band/weighting definitions (the key and the harmony)
  FAIL      a bed with spectrum correlation > 0.98 AND chroma correlation > 0.9 against any of them: re-key it (a new --key or --seed) or choose another mood, then run it again (the Ladybird bed passed
            after the re-key with chroma 0.14). Calibrated on the 22 beds of 21 Dec (231 pairs, median spectrum correlation 0.93 because every bed has the same 1/f slope): the incident's 0.984 / 0.992
            is a CLONE and only 3 pairs of all 231 are (Stellarium Short | SolidCraft Short 0.998 / 0.997, Meshtastic Short | Magnitude Short 0.998 / 0.955, Argus Short | Magnitude 0.997 / 0.973).
            Either number alone is not a clone (the same key with another timbre, or one timbre in another key); chroma above 0.5 with the same timbre is printed as "similar".
Exit 0 = no clone, 1 = a near-clone (the pair is named), 2 = no bed to compare.   nice -n 10 ~/hermes-run/venv-media/bin/python ~/hermes-run/bin/bed_compare.py 2026-12-22-foo
Environment: BED_KIT (default ~/hermes-run/Hermes/Motion_as_kit).
"""
import argparse, os, subprocess, sys
from pathlib import Path

import numpy as np

KIT = Path(os.environ.get("BED_KIT") or (Path.home() / "hermes-run/Hermes/Motion_as_kit"))
SR, N, HOP = 48000, 8192, 4096
SPECTRUM_CLONE, CHROMA_CLONE, CHROMA_SIMILAR = 0.98, 0.9, 0.5
FREQS = np.fft.rfftfreq(N, 1 / SR)
CHROMA_DEFS = [(40, 2000, "pow"), (80, 2000, "pow"), (120, 2000, "pow"), (65, 1000, "mag"), (100, 4000, "mag")]  # as the builder's chroma3.py (worst case = max)


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def spectra(x):
    w = np.hanning(N)
    return np.array([np.abs(np.fft.rfft(x[i:i + N] * w)) for i in range(0, len(x) - N, HOP)])


def bands(S):
    """mean power per 1/3 octave (dB), 40 Hz .. 12 kHz"""
    centres = 40 * 2 ** (np.arange(0, 3 * np.log2(12000 / 40) + 1) / 3)
    p = (S ** 2).mean(axis=0)
    out = []
    for c in centres:
        sel = (FREQS >= c / 2 ** (1 / 6)) & (FREQS < c * 2 ** (1 / 6))
        out.append(10 * np.log10(p[sel].mean() + 1e-20) if sel.any() else -200.0)
    return np.array(out)


def chroma(S, lo, hi, mode):
    sel = (FREQS >= lo) & (FREQS <= hi)
    pc = (np.round(12 * np.log2(FREQS[sel] / 440.0)).astype(int) + 9) % 12
    M = S[:, sel]
    v = M ** 2 if mode == "pow" else M
    acc = np.array([v[:, pc == k].sum() for k in range(12)])
    return acc / (acc.sum() + 1e-20)


def describe(x):
    S = spectra(x)
    return {"bands": bands(S), "chroma": [chroma(S, *d) for d in CHROMA_DEFS]}


def compare(a, b):
    """(spectrum correlation, worst-case chroma correlation) of two described beds"""
    spec = float(np.corrcoef(a["bands"], b["bands"])[0, 1])
    chro = max(float(np.corrcoef(ca, cb)[0, 1]) for ca, cb in zip(a["chroma"], b["chroma"]))
    return spec, chro


def is_clone(spec, chro):
    return spec > SPECTRUM_CLONE and chro > CHROMA_CLONE


def bed(ep):
    return KIT / "episodes" / ep / "audio" / "music_raw.wav"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("episode")
    ap.add_argument("--last", type=int, default=8, help="compare with the beds of the last N other episodes (default 8)")
    ap.add_argument("--against", help="comma-separated episode ids instead of the last N")
    a = ap.parse_args(argv)
    ep = a.episode.strip("/").split("/")[-1]
    if not bed(ep).exists():
        print(f"bed_compare: no {bed(ep)} (run analysis/make_music.py first)", file=sys.stderr)
        return 2
    if a.against:
        others = [e for e in a.against.split(",") if e and e != ep and bed(e).exists()]
    else:
        names = sorted(p.name for p in (KIT / "episodes").iterdir() if p.is_dir() and p.name != ep and bed(p.name).exists())
        others = names[-a.last:][::-1]
    if not others:
        print("bed_compare: no other bed to compare with")
        return 0
    mine = describe(load(bed(ep)))
    clones = []
    print(f"{ep}: the bed against {len(others)} other bed(s)   (clone = spectrum > {SPECTRUM_CLONE} and chroma > {CHROMA_CLONE})")
    for o in others:
        spec, chro = compare(mine, describe(load(bed(o))))
        flag = "CLONE" if is_clone(spec, chro) else ("similar" if spec > SPECTRUM_CLONE and chro > CHROMA_SIMILAR else "ok")
        print(f"  {o:34s} spectrum {spec:.3f}  chroma {chro:.3f}  {flag}")
        if flag == "CLONE":
            clones.append(o)
    if clones:
        print("FAIL: a near-clone of " + ", ".join(clones) + ": re-key the bed (make_music.py --key / --seed) or pick another mood, then run this again (RUNBOOK section 7, MISTAKES M23)")
        return 1
    print("PASS: no near-clone")
    return 0


if __name__ == "__main__":
    sys.exit(main())
