"""synth_selftest: renders every mood at 30 s and 100 s (or the lengths you give) into a scratch folder, checks every property the brief asks
for with numbers, prints one table, and deletes the folder. Also checks the sound-effect library with --sfx.

    python analysis/synth_selftest.py [--lengths 30,100] [--moods synthwave,lofi-warm] [--dir analysis/scratch/soundtest] [--keep] [--sfx]

Per piece: wall time, bpm, bars, loudness (own BS.1770 meter and ffmpeg ebur128), true peak, clipped samples, DC, NaN, the two ends of the
file (clicks), voice-band share and low/mid/high balance, stereo correlation and mono-sum loss, beat-lock (how late the audio of every kick
and snare is, measured on the drums stem against the grid in music_meta.json), the shape of the piece (intro quieter than the drop,
a riser before the drop, an impact on it, a button on the last bar line), and the consistency of music_meta.json. Then the pairwise
difference between moods (timbre fingerprint, rhythm, tempo).
"""
from __future__ import annotations

import argparse, json, re, shutil, subprocess, sys, time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth_lib as L  # noqa: E402
from synth_lib import SR  # noqa: E402
import synth_report as R  # noqa: E402
import synth_form as FORM  # noqa: E402
import synth_space as SP  # noqa: E402
import make_music as MM  # noqa: E402

HERE = Path(__file__).resolve().parent


def ffmpeg_loudness(path: Path) -> tuple[float, float]:
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    tail = r[r.rindex("Summary:"):]
    i = float(re.search(r"I:\s+(-?[\d.]+) LUFS", tail).group(1))
    tp = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", tail).group(1))
    return i, tp


def rms_db(x: np.ndarray) -> float:
    return 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-12)


def inkey_fraction(res: dict, meta: dict) -> float:
    """Share of the spectral-peak energy of bass + harmony + lead that sits on pitch classes of the key's scale (the rest: bell and
    distortion partials, detune): a check that chords and motifs are generated from the key."""
    from scipy import signal as sg
    from synth_theory import MODES, parse_key
    pc, mode, _ = parse_key(meta["key"])
    scale = {(pc + s) % 12 for s in MODES[mode]}
    st = res["stems"]
    x = (st["harmony"] + st["lead"] + st["bass"]).mean(axis=0)
    f, _, Z = sg.stft(x, SR, nperseg=8192, noverlap=4096)
    m = np.abs(Z)[(f > 50) & (f < 2000)]
    ff = f[(f > 50) & (f < 2000)]
    pk = np.zeros_like(m, dtype=bool)
    pk[1:-1] = (m[1:-1] > m[:-2]) & (m[1:-1] > m[2:]) & (m[1:-1] > 0.05 * m.max(axis=0, keepdims=True))
    pcs = np.round(12 * np.log2(ff / 440.0) + 69).astype(int) % 12
    tot = (m * pk).sum() + 1e-12
    return float(sum((m * pk * (pcs == k)[:, None]).sum() for k in scale) / tot)


def shape_checks(res: dict, meta: dict) -> dict:
    """Does the piece have the structure the metadata claims? (loudness step at the drop, riser, impact, button.)"""
    a, st = res["audio"], res["stems"]
    d = meta["drop_at"]
    out = {}
    if d:
        i = int(d * SR)
        w = 4 * SR
        pre, post = a[:, max(0, i - w): i], a[:, i: i + w]
        out["drop_step_lu"] = L.lufs(post) - L.lufs(pre) if pre.shape[1] > 24000 else float("nan")
        # riser: the fx stem gets brighter and louder in the last 1.5 s before the drop
        fx = st["fx"].mean(axis=0)
        r1, r0 = fx[i - int(1.5 * SR): i], fx[i - int(3.0 * SR): i - int(1.5 * SR)] if i > 3 * SR else fx[:1]
        hf = lambda v: rms_db(L.hp(v, 2500, 2)) if len(v) > 100 else -120
        out["riser_hf_up_db"] = hf(r1) - hf(r0)
        # impact: low-band energy in the 120 ms after the drop vs the 120 ms before
        mix = a.mean(axis=0)
        lo = L.lp(mix, 140, 2)
        out["impact_low_db"] = rms_db(lo[i: i + int(0.12 * SR)]) - rms_db(lo[i - int(0.12 * SR): i])
    t = meta["last_bar_line"]
    j = int(t * SR)
    mix = a.mean(axis=0)
    out["button_up_db"] = rms_db(mix[j: j + int(0.06 * SR)]) - rms_db(mix[j - int(0.12 * SR): j - int(0.03 * SR)])
    secs = {s["kind"]: s for s in meta["sections"]}
    if "intro" in secs and "drop" in secs:
        s0, s1 = secs["intro"], secs["drop"]
        seg0, seg1 = a[:, int(s0["start"] * SR): int(s0["end"] * SR)], a[:, int(s1["start"] * SR): int(s1["end"] * SR)]
        out["intro_vs_drop_lu"] = L.lufs(seg0) - L.lufs(seg1) if seg0.shape[1] > 24000 else float("nan")
    return out


def meta_checks(meta: dict, T: float) -> list[str]:
    bad = []
    b = np.array(meta["beats"])
    if len(b) < 4 or not np.allclose(np.diff(b), meta["beat_len"], atol=2e-6):
        bad.append("beat spacing")
    dn = np.array(meta["downbeats"])
    if not np.allclose(np.diff(dn), 4 * meta["beat_len"], atol=2e-6):
        bad.append("downbeat spacing")
    if not any(abs(d - meta["downbeat_offset"]) < 1e-5 for d in dn):
        bad.append("downbeat_offset not a downbeat")
    if meta["drop_at"] is not None and not any(abs(d - meta["drop_at"]) < 1e-5 for d in dn):
        bad.append("drop not on a bar line")
    s = meta["sections"]
    if abs(s[0]["start"]) > 1e-9 or abs(s[-1]["end"] - T) > 1e-6:
        bad.append("sections do not cover 0..T")
    for x, y in zip(s[:-1], s[1:]):
        if abs(x["end"] - y["start"]) > 1e-6:
            bad.append("section gap")
        if not any(abs(d - y["start"]) < 1e-5 for d in dn):
            bad.append(f"section {y['name']} not on a bar line")
    if not (min(b) >= 0 and max(b) <= T):
        bad.append("beats outside 0..T")
    for e in meta.get("events", []):  # every riser end, impact, reverse-cymbal end, fill, downlifter and the button sits on a bar line
        ts = [e["ends"]] if e["type"] == "reverse_cymbal" else ([e["t"], e["ends"]] if e["type"] == "riser" else [e["t"]])
        for tt_ in ts:
            if not any(abs(d - tt_) < 1e-5 for d in dn):
                bad.append(f"{e['type']} at {tt_} not on a bar line")
    return bad


PIECES = {"deep-sea-pulse": (76, "D phrygian"), "mission-control": (124, "C dorian"), "synthwave": (104, "A minor"), "lofi-warm": (84, "F major"),
          "corporate-tech": (118, "G major"), "glass-ambient": (62, "E lydian"), "chiptune-arcade": (148, "C major"), "paper-folk": (100, "D major")}


def octave_db(x: np.ndarray) -> list[float]:
    """Energy per octave band (31 Hz ... 16 kHz, 10 bands) in dB re the total energy 20 Hz - 22 kHz."""
    from scipy import signal as sg
    f, p = sg.welch(x.mean(axis=0), SR, nperseg=16384)
    tot = p[f >= 20].sum() + 1e-30
    edges = [22, 44, 88, 177, 355, 710, 1420, 2840, 5680, 11360, 22000]
    return [float(10 * np.log10(p[(f >= a) & (f < b)].sum() / tot + 1e-12)) for a, b in zip(edges[:-1], edges[1:])]


def print_octaves(rows: list[dict]) -> None:
    print("\nMUSIC C: octave-band balance (dB re total energy), crest factor, stereo and the bar grid")
    print(f"{'mood':<17}{'len':>4}" + "".join(f"{h:>6}" for h in ("31", "63", "125", "250", "500", "1k", "2k", "4k", "8k", "16k")) + f"{'crest':>7}{'L/R':>6}{'mono-fold worst band':>24}{'bars: events':>14}{'max err ms':>11}")
    for r in rows:
        s = r["st"]
        fk, fv = min(r["fold"].items(), key=lambda kv: kv[1])
        print(f"{r['mood']:<17}{int(r['T']):>4}" + "".join(f"{v:>6.0f}" for v in r["oct"]) + f"{s['crest_db']:>7.1f}{s['corr_lr']:>6.2f}{('%d Hz %+.1f dB' % (fk, fv)):>24}{r['n_events']:>14}{r['bar_err']:>11.3f}")
    print("crest = peak - RMS (dB); mono-fold = level of (L+R)/2 vs the average level of L and R in that octave (0 = same signal, -3 = unrelated, below -6 = cancelling);"
          "\nbars: every section start and every riser end, impact, reverse-cymbal end, fill, downlifter and the button, as distance to the nearest downbeat of the grid")


def run_music(lengths, moods, folder: Path, keep: bool, pieces: bool = False) -> list[dict]:
    """pieces=True: the tempo of each of the eight pieces and a form whose drops sit on the bars nearest to three reveals (as a builder would set it)."""
    rows = []
    for T in lengths:
        for mood in moods:
            t0 = time.time()
            kw = {}
            if pieces and mood in PIECES:
                bpm = PIECES[mood][0]
                kw = dict(bpm=bpm, d0=0.3, form=FORM.suggest_form(T, bpm, 0.3, [0.2 * T, 0.5 * T, 0.75 * T], 2.4))
            res = MM.render(mood, T, **kw)
            dt = time.time() - t0
            meta, a, P = res["meta"], res["audio"], res["piece"]
            out = MM.write_outputs(res, folder / f"{mood}_{int(T)}s")
            back = L.read_audio(out)
            st = R.stats(a, mood)
            ff_i, ff_tp = ffmpeg_loudness(out)
            bl = R.beatlock(res["stems"]["drums"], meta, P.kicks, P.snares)
            sh = shape_checks(res, meta)
            sh["in_key"] = inkey_fraction(res, meta)
            bad = meta_checks(meta, T)
            n_file = back.shape[1]
            step = np.abs(np.diff(a[:, -240:], axis=1)).max()
            mono = a.mean(axis=0)[int((meta["downbeat_offset"] + 0.05) * SR): int(meta["last_bar_line"] * SR)]
            win = SR // 4
            blk = np.array([rms_db(mono[i: i + win]) for i in range(0, len(mono) - win, win)])
            dropouts = int((blk < -70).sum())  # 250 ms of digital silence between the first downbeat and the last bar line
            dn = np.array(meta["downbeats"])
            bar_err = max([float(np.abs(dn - s["start"]).min()) * 1000 for s in meta["sections"][1:]] + [float(np.abs(dn - e.get("ends", e["t"])).min()) * 1000 for e in meta.get("events", [])] + [0.0])
            rows.append(dict(mood=mood, T=T, time=dt, meta=meta, st=st, ff_i=ff_i, ff_tp=ff_tp, bl=bl, sh=sh, bad=bad, n_file=n_file, step=step, dropouts=dropouts,
                             oct=octave_db(a), fold=SP.mono_fold_report(a), bar_err=bar_err, n_events=len(meta.get("events", [])),
                             wav_err=float(np.abs(back - a.astype(np.float32)).max()), res=res))
    return rows


def fingerprint(res: dict, meta: dict) -> dict:
    """What makes a piece sound like itself: the loudness-matched 24-band spectrum, the arrangement (each stem's level and brightness), the rhythm
    (onset-in-bar histogram of the drums and bass stems, each hit weighted by its loudness: kicks and snares decide the groove, hats do not)."""
    st = res["stems"]
    mono = (st["drums"] + st["bass"]).mean(axis=0)
    ons = np.array(R.detect_onsets(mono, 200, None, min_gap=0.03, rise_db=10.0, floor_db=-34.0))
    h = np.zeros(48)
    if len(ons):
        w = np.array([np.abs(mono[int(o * SR): int(o * SR) + int(0.03 * SR)]).max() for o in ons]) ** 2
        ph = ((ons - meta["downbeat_offset"]) / meta["bar_len"]) % 1.0
        h, _ = np.histogram(ph, bins=48, range=(0, 1), weights=w)
        h = h / (h.sum() + 1e-12)
    lv, ce = [], []
    for k in ("drums", "bass", "harmony", "lead", "fx"):
        x = st[k]
        lv.append(L.lufs(x) if np.abs(x).max() > 1e-6 else -70.0)
        ce.append(np.log2(R.band_energy(x)["_centroid_hz"] + 1.0) if np.abs(x).max() > 1e-6 else 0.0)
    return dict(spec=R.log_spectrum(res["audio"]), rhythm=h, arr=np.array(lv + [c * 4 for c in ce]) / 4.0, mode=meta["key"].split()[-1], swing=meta["swing"])


def print_music(rows: list[dict]) -> int:
    fails = 0
    names = ("LUFS", "ffLUFS", "TP", "ffTP", "clip", "DC", "NaN", "length", "start", "end", "step", "meta", "dropouts", "clicks", "kick", "snare", "drop", "riser", "impact", "button", "intro", "in-key")
    print("\nMUSIC A: file integrity and loudness (measured on the written 24-bit WAV; ff = ffmpeg ebur128 as an independent meter)")
    print(f"{'mood':<17}{'len':>4}{'time s':>7}{'bpm':>6}{'bars':>5}{'LUFS':>7}{'ffLUFS':>7}{'TP':>6}{'ffTP':>6}{'clip':>5}{'DC':>8}{'samples':>9}{'1st':>6}{'last':>6}{'dropouts':>9}{'clicks':>7}  meta")
    verdict = []
    for r in rows:
        m, s, b, sh = r["meta"], r["st"], r["bl"], r["sh"]
        k, sn = b["kick"], b["snare"]
        dc = max(abs(v) for v in s["dc"])
        ok = [
            abs(s["lufs"] + 14) < 0.35, abs(r["ff_i"] + 14) < 0.5, s["true_peak_db"] <= -1.5, r["ff_tp"] <= -1.4, s["clipped"] == 0, dc < 0.004,
            s["finite"], r["n_file"] == int(round(r["T"] * SR)), s["first_sample"] < 1e-3, s["last_sample"] < 1e-6, r["step"] < 0.02, not r["bad"], r["dropouts"] == 0, s["clicks"] == 0,
            (k["max_ms"] < 5 and (k["heard"] >= 0.5 * k["placed"])) if k["placed"] else True, (sn["max_ms"] < 5 and sn["heard"] >= 0.5 * sn["placed"]) if sn["placed"] else True,
            sh.get("drop_step_lu", 3) > -1.0, sh.get("riser_hf_up_db", 4) > 1.5, sh.get("impact_low_db", 6) > 3, sh["button_up_db"] > 2, sh.get("intro_vs_drop_lu", -4) < -1.5, sh["in_key"] > 0.75,
        ]
        verdict.append(ok)
        fails += not all(ok)
        print(f"{r['mood']:<17}{int(r['T']):>4}{r['time']:>7.1f}{m['bpm']:>6.0f}{m['bars']:>5}{s['lufs']:>7.1f}{r['ff_i']:>7.1f}{s['true_peak_db']:>6.1f}{r['ff_tp']:>6.1f}{s['clipped']:>5}"
              f"{dc:>8.0e}{r['n_file']:>9}{s['first_sample']:>6.0e}{s['last_sample']:>6.0e}{r['dropouts']:>9}{s['clicks']:>7}  {'ok' if not r['bad'] else ','.join(r['bad'])}")
    print("\nMUSIC B: balance, beat-lock and shape")
    print(f"{'mood':<17}{'len':>4}{'voice%':>7}{'low/mid/high %':>16}{'L/R corr':>9}{'mono loss':>10}{'kicks heard/placed':>20}{'median/max ms':>15}{'snares':>9}{'max ms':>8}"
          f"{'drop LU':>8}{'riser dB':>9}{'impact dB':>10}{'button dB':>10}{'intro-drop LU':>14}{'in-key %':>9}")
    for r, ok in zip(rows, verdict):
        s, b, sh = r["st"], r["bl"], r["sh"]
        bd = s["bands"]
        k, sn = b["kick"], b["snare"]
        lo, mid, hi = 100 * (bd["sub<60"] + bd["low 60-250"]), 100 * bd["mid 250-4k"], 100 * bd["high 4k-16k"]
        kc = "%d/%d" % (k["heard"], k["placed"]) if k["placed"] else "-"
        kl = "%+.2f/%.2f" % (k["median_ms"], k["max_ms"]) if k["placed"] else "-"
        sc = "%d/%d" % (sn["heard"], sn["placed"]) if sn["placed"] else "-"
        sl = "%.2f" % sn["max_ms"] if sn["placed"] else "-"
        print(f"{r['mood']:<17}{int(r['T']):>4}{100 * bd['voice 200-4k']:>7.0f}{lo:>8.0f}/{mid:<3.0f}/{hi:<3.0f}{s['corr_lr']:>9.2f}{s['mono_loss_lu']:>10.1f}"
              f"{kc:>20}{kl:>15}{sc:>9}{sl:>8}"
              f"{sh.get('drop_step_lu', float('nan')):>8.1f}{sh.get('riser_hf_up_db', float('nan')):>9.1f}{sh.get('impact_low_db', float('nan')):>10.0f}{sh['button_up_db']:>10.0f}"
              f"{sh.get('intro_vs_drop_lu', float('nan')):>14.1f}{100 * sh['in_key']:>9.0f}"
              + ("" if all(ok) else "   <-- CHECK " + ",".join(n for n, o in zip(names, ok) if not o)))
    print("time = wall seconds at nice 10 (render + mix); TP = true peak dBFS; kick/snare latency = how many ms the audio onset in the drums stem lags the grid time (heard = onsets found);"
          "\ndrop LU = loudness step at the drop (4 s after minus 4 s before); riser dB = brightening of the fx stem in the 1.5 s before the drop; impact dB = low-end step on the drop;"
          "\nbutton dB = step on the last bar line; intro-drop = intro loudness minus drop loudness (negative: the intro is quieter)")
    return fails


def print_distinct(rows: list[dict]) -> None:
    sel = [r for r in rows if r["T"] == min(x["T"] for x in rows)]
    fp = [fingerprint(r["res"], r["meta"]) for r in sel]
    names = [r["mood"] for r in sel]
    n = len(sel)
    M = {k: np.zeros((n, n)) for k in ("timbre", "arrangement", "rhythm", "tempo")}
    for i in range(n):
        for j in range(n):
            M["timbre"][i, j] = np.sqrt(((fp[i]["spec"] - fp[j]["spec"]) ** 2).mean())
            M["arrangement"][i, j] = np.sqrt(((fp[i]["arr"] - fp[j]["arr"]) ** 2).mean())
            a, b = fp[i]["rhythm"], fp[j]["rhythm"]
            M["rhythm"][i, j] = 1 - float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9)) + 0.5 * abs(fp[i]["swing"] - fp[j]["swing"])
            M["tempo"][i, j] = abs(np.log2(sel[i]["meta"]["bpm"] / sel[j]["meta"]["bpm"]))
    iu = np.triu_indices(n, 1)
    print(f"\nDISTINCTNESS at {int(sel[0]['T'])} s  ({n} moods, {len(iu[0])} pairs; the lowest value of each axis is the most alike pair)")
    desc = {"timbre": "RMS difference of the 24-band loudness-matched spectra (dB)", "arrangement": "RMS difference of stem levels (LU) and stem brightness (octaves/4)",
            "rhythm": "1 - cosine of the loudness-weighted onset-in-bar histograms + swing", "tempo": "|log2 bpm ratio|"}
    for k, v in M.items():
        i, j = min(zip(*iu), key=lambda p: v[p])
        print(f"  {k:<12} min {v[iu].min():5.2f} ({names[i]} / {names[j]})  median {np.median(v[iu]):5.2f}  max {v[iu].max():5.2f}   {desc[k]}")
    med = {k: np.median(v[iu]) + 1e-9 for k, v in M.items()}
    score = lambda i, j: sum(M[k][i, j] / med[k] for k in M) / len(M)
    pairs = sorted((score(i, j), names[i], names[j]) for i, j in zip(*iu))
    print("  combined (mean of the four axes, each divided by its median; 1.0 = a typical pair), the three most alike pairs: " + "; ".join(f"{a} / {b} {s:.2f}" for s, a, b in pairs[:3]))
    print(f"  pairs in the lowest quartile on all four axes at once: {[(a, b) for a, b in [(names[i], names[j]) for i, j in zip(*iu) if all(M[k][i, j] < np.percentile(M[k][iu], 25) for k in M)]] or 'none'}")
    print("  per mood: bpm, key, nearest other mood (combined score)")
    for i, nm in enumerate(names):
        sc = min((score(i, j), names[j]) for j in range(n) if j != i)
        m = sel[i]["meta"]
        print(f"    {nm:<17}{m['bpm']:>6.0f} bpm  {m['key']:<15} nearest: {sc[1]} ({sc[0]:.2f})")


def run_sfx() -> int:
    import make_sfx as MS
    print("\nSFX LIBRARY  (audio/sfx, decoded exactly as sfx_mix.py does)")
    MS.check_names()
    bad, ntakes = [], 0
    for name, meta in MS.REG.items():
        fs = sorted(MS.OUT.glob(f"{name}_*.mp3"))
        ntakes += len(fs)
        if len(fs) != meta["takes"]:
            bad.append((name, f"{len(fs)} takes, expected {meta['takes']}"))
        xs = [L.read_audio(f, mono=True).astype(np.float64) for f in fs]
        for k, x in enumerate(xs):
            pk = np.abs(x).max()
            xn = x / (pk + 1e-12)
            if not np.isfinite(x).all() or pk < 0.05:
                bad.append((name, f"take {k + 1} silent or NaN"))
            if abs(x.mean()) / (pk + 1e-12) > 0.02:
                bad.append((name, f"take {k + 1} DC"))
            if not meta["loop"] and name not in MS.synth_sfx.LEGACY and (abs(xn[0]) > 0.04 or abs(xn[-1]) > 0.01):
                bad.append((name, f"take {k + 1} click at an end"))
            if meta["mode"] == "onset" and MS.onset_point(x) / SR > 0.025:
                bad.append((name, f"take {k + 1} main transient {MS.onset_point(x) / SR * 1000:.0f} ms in"))
            if pk > 1.0:
                bad.append((name, f"take {k + 1} decoded peak {L.todb(pk):.1f} dB"))
        if len(xs) > 1 and name not in MS.synth_sfx.LEGACY:
            n = min(len(xs[0]), len(xs[1]))
            if abs(np.corrcoef(xs[0][:n], xs[1][:n])[0, 1]) > 0.97:
                bad.append((name, "takes almost identical"))
        if meta["loop"]:
            x = xs[0]
            if name != "projector_run" and abs(x[0] - x[-1]) > 4.0 * np.sqrt((np.diff(x) ** 2).mean()):  # the step at the wrap is no bigger than the usual steps
                bad.append((name, "loop does not wrap smoothly"))
    cat = json.loads(MS.CATALOG.read_text(encoding="utf-8"))["sounds"] if MS.CATALOG.exists() else {}
    missing = [n for n in MS.REG if n not in cat]
    mixm = [v for s in cat.values() if not s["loop"] for v in s["mix_lufs_m"]]
    durs = [d for s in cat.values() for d in s["durations"]]
    print(f"  {len(MS.REG)} sounds ({len(MS.REG) - len(MS.synth_sfx.LEGACY)} new, {len(MS.synth_sfx.LEGACY)} from the first library), {ntakes} takes, {min(durs):.2f}-{max(durs):.1f} s, "
          f"catalogue entries {len(cat)} (missing: {missing or 'none'})")
    if mixm:
        print(f"  recommended gain puts a typical cue at {np.percentile(mixm, 5):.0f} .. {np.percentile(mixm, 95):.0f} LUFS momentary (5th..95th percentile) in the pre-master bus")
    print("  problems: " + ("none" if not bad else "; ".join(f"{n}: {w}" for n, w in bad)))
    return len(bad) + len(missing)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lengths", default="30,100")
    ap.add_argument("--moods", default="")
    ap.add_argument("--dir", default=str(HERE / "scratch" / "soundtest"))
    ap.add_argument("--keep", action="store_true", help="do not delete the rendered pieces afterwards")
    ap.add_argument("--pieces", action="store_true", help="the eight pieces of the batch: their tempo, downbeat 0.3 s and a form with drops on the bars nearest to three reveals")
    ap.add_argument("--sfx", action="store_true", help="also check the sound-effect library")
    args = ap.parse_args()
    folder = Path(args.dir)
    lengths = [float(v) for v in args.lengths.split(",") if v]
    moods = [m for m in args.moods.split(",") if m] or (list(PIECES) if args.pieces else list(MM.MOODS))
    t0 = time.time()
    rows = run_music(lengths, moods, folder, args.keep, args.pieces)
    fails = print_music(rows)
    print_octaves(rows)
    if len(moods) > 2:
        print_distinct(rows)
    if args.sfx:
        fails += run_sfx()
    longest = max(r["time"] for r in rows)
    print(f"\n{len(rows)} pieces rendered in {time.time() - t0:.0f}s (slowest piece {longest:.1f}s); rows needing a look: {fails}")
    if not args.keep:
        shutil.rmtree(folder, ignore_errors=True)
        print(f"deleted {folder}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
