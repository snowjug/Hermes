#!/usr/bin/env python3
"""This Short's own bed: the composed lofi-warm of analysis/synth_styles.py (copied, shared code untouched), but each bar's last
e-piano chord and bass note are held to the bar line (the original leaves a 0.3 s hole every bar), with quieter vinyl, a clap,
shaker, octave tune and crash in the drop bars, a +8 dB shelf above 700 Hz for phone speakers and a small lift after the last
word. It is rendered two bars long and trimmed, so it runs to the loop end instead of stopping on a button, and at
episode.json's 90.91 bpm the drop falls on "zero".

    EPISODE=2026-12-25-wled-short python episodes/2026-12-25-wled-short/make_bed.py
"""
import json
import sys
from pathlib import Path

import numpy as np

EP = Path(__file__).resolve().parent
sys.path.insert(0, str(EP.parents[1] / "analysis"))
import make_music as MM  # noqa: E402
import synth_lib as L  # noqa: E402
import synth_space as SP  # noqa: E402
import synth_styles as SS  # noqa: E402
from synth_lib import SR, mtof, ns  # noqa: E402


def lofi_held(P):
    rng = P.rng
    P.set_progression([1, 4, 0, 5], "9", bpc=1, octave=3, lo=53, hi=72)
    K, S, H, SH, CL = L.kick("soft"), L.snare("lofi"), L.hat(False, 1.2), L.shaker(soft=True), L.clap("tight")
    comp = [[0, 6, 10], [0, 7, 10], [0, 3, 8, 11]][int(rng.integers(3))]
    fb = SS.fill_plan(P)
    drop = next(b for b in range(P.N) if P.info(b)[3] == "drop")
    SS.bed(P, "vinyl", 0.2)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        steps = [s for k, s in enumerate(comp) if k == 0 or lv >= 0.3]
        for k, s in enumerate(steps):
            end = (P.ts(b, steps[k + 1]) if k + 1 < len(steps) else P.tb(b + 1)) + 0.12  # held into the next chord
            for j, m in enumerate(c["voiced"]):
                P.put("harmony", L.v_epiano(float(mtof(m)), ns(end - P.ts(b, s)), 0.55, 1.1), P.ts(b, s) + 0.006 * j, 0.5 * (1 if s == 0 else 0.75), pan=-0.2 + 0.13 * j)
        if P.on("bass", b) or (kind == "intro" and i >= n - 1):
            f = float(mtof(P.bass_root(b, 2)))
            for s, ln_ in ((0, 6), (10, 2 if b == drop - 1 else 6)):  # drums and bass stop for the last beat before the drop
                P.put("bass", L.v_sub(f * (1 if s == 0 else 1.5), ns(ln_ * P.beat / 4), 1.2, 0.7), P.ts(b, s), 0.9 * (1 if s == 0 else 0.7))
        if P.on("kick", b) or (kind == "intro" and i >= n - 1):
            P.pattern("drums", K, SS.cut("X.....g...x.g..." if i % 2 == 0 else "X.....g...x...g.", b, fb), b, 0.9, kick=True)
        if P.on("snare", b) or (kind == "intro" and i >= n - 1):
            P.pattern("drums", S, SS.cut("....x.......x...", b, fb), b, 0.7, snare=True)
        if P.on("hat", b) or (kind == "intro" and i >= n - 1):
            P.pattern("drums", H, SS.cut("x.o.x.o.x.o.x.og", b, fb), b, 0.3, pan=0.3)
        if P.on("perc", b) and kind in ("drop", "drop2"):
            P.pattern("drums", SH, "..g...g...g...g.", b, 0.35, pan=-0.3)
        SS.play(P, b, SS.DUSK, lambda f, n_: SS.I.v_vibes(f, n_, 1.1), 0.46, dur_scale=1.2, pan=0.2)
        if P.info(b)[3] == "drop":  # the payoff bars: claps on 2 and 4, an 8th-note shaker and the tune an octave up, so phones hear the drop
            P.pattern("drums", CL, "....x.......x...", b, 0.5, pan=0.1)
            P.pattern("drums", SH, "x.x.x.x.x.x.x.x.", b, 0.75, pan=-0.3)
            SS.play(P, b, SS.DUSK, lambda f, n_: SS.I.v_vibes(2 * f, n_, 1.1), 0.45, dur_scale=1.0, pan=-0.15)

    def fill(P_, bb):
        P_.roll("drums", S, bb, 8, 11, 4, 0.3, 0.75)

    SS.boundaries(P, riser=dict(f0=200.0, f1=6000.0, tone=None, curve=2.4, q=1.1, gain=0.14), boom_g=0.7, crash_g=0.25, boom_args=(1.4, 80.0, 38.0), fill=fill,
                  button=lambda P_, te: SS.chord_button(P_, te, lambda n_, l_: sum(L.v_epiano(float(mtof(x)), l_, 0.55, 1.4) for x in n_), 0.6))
    P.put("fx", L.crash(P.seed + 99, 2.4), P.tb(drop), 1.0)  # a bigger crash for the drop on "zero" only
    return SS.mixset(rev=dict(harmony=(2.0, 0.26, 0.015, 4500, "plate"), lead=(1.6, 0.3, 0.01, 5000, "plate"), drums=(0.9, 0.1, 0.005, 4000, "room"), fx=(2.0, 0.2, 0.01, 4500, "plate")),
                     echo=dict(lead=(P.beat * 0.75, 0.4, 0.35, 2800)), pump=(0.18, 0.25), sat=1.6, lp=9500, carve=2.0, wobble=(1.4, 0.45, ("harmony", "lead")),
                     lvl=dict(drums=-5, bass=-4, harmony=-4, lead=-7, fx=-9), width=0.8, breath=(0.5, 0.5))


def main():
    cfg = json.loads((EP / "episode.json").read_text(encoding="utf-8"))
    mus = cfg["music"]
    dur = float(json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))["duration"])
    lines = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
    MM.synth_moods.MOODS["lofi-warm"]["fn"] = lofi_held
    res = MM.render("lofi-warm", dur + 2 * 240.0 / mus["bpm"], bpm=mus["bpm"], key=mus["key"], seed=mus["seed"], d0=mus["downbeat_offset"],
                    form=mus["form"], tail=mus["tail"], target=-14.0, voice_windows=SP.speech_windows_from_lyrics(lines), voice_dip_db=float(mus["voice_dip"]), verbose=True)
    n = int(round(dur * SR))
    a = L.filt(res["audio"][:, :n], "hs", 700.0, 0.707, 8.0)
    a *= 10 ** ((-14.0 - L.lufs(a)) / 20)
    end = max(l["end"] for l in lines)  # a little lift once the question is asked, so the loop does not die away
    a *= 10 ** (np.interp(np.arange(n) / SR, [end + 0.1, end + 0.5], [0.0, 3.0]) / 20)
    a = L.limiter(a, -4.0)
    m = res["meta"]
    m["beats"] = [x for x in m["beats"] if x <= dur]
    m["downbeats"] = [x for x in m["downbeats"] if x <= dur]
    m["sections"] = [dict(s, end=min(s["end"], round(dur, 6))) for s in m["sections"] if s["start"] < dur]
    m.update(duration=round(dur, 6), last_bar_line=m["downbeats"][-1], lufs=round(L.lufs(a), 2), true_peak_db=round(L.true_peak_db(a), 2))
    res["audio"] = a
    out = MM.write_outputs(res, EP / "audio", mus["file"])
    print(f"wrote {out}: {m['duration']:.2f} s, {m['bpm']:g} bpm, drop {m['drop_at']}, {m['lufs']} LUFS, TP {m['true_peak_db']} dBTP")


if __name__ == "__main__":
    main()
