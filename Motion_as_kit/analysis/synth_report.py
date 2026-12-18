"""synth_report: numbers for a producer who cannot listen. Prints duration, peak and true peak, RMS, LUFS (integrated, momentary max,
short-term max), DC, clipping, stereo width, band balance (low / mid / high, and the 200 Hz - 4 kHz voice band), silences, the ends
of the file (click check) and onset times; for music, also how far the kick/snare onsets sit from the beat grid in music_meta.json.

    python analysis/synth_report.py <file.wav|mp3 | sfx name | episode folder> [--meta music_meta.json] [--onsets 20] [--band 30,200]
    python analysis/make_sfx.py --audition <name>        (same report for every take of one sound)
"""
from __future__ import annotations

import argparse, json, sys
from pathlib import Path

import numpy as np
from scipy import signal as sg
from scipy.ndimage import maximum_filter1d, uniform_filter1d

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth_lib as L  # noqa: E402
from synth_lib import SR  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
BANDS = {"sub<60": (20, 60), "low 60-250": (60, 250), "mid 250-4k": (250, 4000), "high 4k-16k": (4000, 16000)}


def load(path) -> np.ndarray:
    """(2, n) float at 48 kHz for any file ffmpeg reads (mono files are duplicated)."""
    return L.read_audio(path)


def band_energy(x: np.ndarray) -> dict:
    m = x.mean(axis=0) if x.ndim == 2 else x
    f, p = sg.welch(m, SR, nperseg=min(16384, max(256, len(m) // 4)), noverlap=None)
    tot = p[(f >= 20) & (f <= 20000)].sum() + 1e-30
    out = {k: float(p[(f >= a) & (f < b)].sum() / tot) for k, (a, b) in BANDS.items()}
    out["voice 200-4k"] = float(p[(f >= 200) & (f < 4000)].sum() / tot)
    out["_centroid_hz"] = float((f * p).sum() / (p.sum() + 1e-30))
    return out


def log_spectrum(x: np.ndarray, bands: int = 24) -> np.ndarray:
    """Average spectrum (dB) in log-spaced bands, 40 Hz - 16 kHz, after loudness-normalising: the 'timbre fingerprint'."""
    m = x.mean(axis=0) if x.ndim == 2 else x
    m = m * L.dbg(-14 - L.lufs(x))
    f, p = sg.welch(m, SR, nperseg=8192)
    edges = np.geomspace(40, 16000, bands + 1)
    return np.array([10 * np.log10(p[(f >= a) & (f < b)].mean() + 1e-20) for a, b in zip(edges[:-1], edges[1:])])


def detect_onsets(y: np.ndarray, lo=None, hi=None, min_gap: float = 0.045, rise_db: float = 10.0, floor_db: float = -40.0, order: int = 2) -> list[float]:
    """Onset times (s) of a mono signal: 1 ms envelope; a hit is where the level rises `rise_db` within 6 ms (first rising edge only,
    then `min_gap` of silence for new hits); the time is refined back (<= 15 ms) to where the rise leaves the level before it."""
    if lo or hi:
        if lo and hi:
            sos = sg.butter(order, [lo, hi], btype="band", fs=SR, output="sos")
        elif lo:
            sos = sg.butter(order, lo, btype="high", fs=SR, output="sos")
        else:
            sos = sg.butter(order, hi, btype="low", fs=SR, output="sos")
        y = sg.sosfilt(sos, y)  # causal: a zero-phase filter would smear the attack backwards in time
    pad = 30 * (SR // 1000)  # 30 ms of silence in front, so a sound that starts on its first sample is still seen rising
    y = np.concatenate([np.zeros(pad), np.asarray(y, dtype=np.float64)])
    w = SR // 1000
    ww = 3 * w  # trailing 3 ms RMS: smooth for low-frequency kicks (no zero-crossing dips) and causal (no pre-ringing)
    p = np.concatenate([[0.0], np.cumsum(y ** 2)])
    env = np.concatenate([np.zeros(ww - 1), np.sqrt(np.maximum(p[ww:] - p[:-ww], 0) / ww)])
    mx = env.max() + 1e-12
    ms = 20 * np.log10(env[::w] / mx + 1e-9)  # 1 ms grid
    cand, last = [], -10 ** 9
    for i in range(8, len(ms) - 1):
        if ms[i] > floor_db and ms[i] - ms[i - 6:i - 1].min() > rise_db and ms[i] >= ms[i - 1] and ms[i] >= ms[max(0, i - 30):i - 1].max() - 3.0:
            if i - last > int(min_gap * 1000):
                cand.append(i)
                last = i
            elif ms[i] > ms[cand[-1]] + 6.0:  # a clearly stronger hit right after a weak trigger (ripple in a tail) replaces it
                cand[-1] = i
                last = i
    out = []
    for i in cand:
        s = i * w
        a = max(0, s - 15 * w)
        base = env[a: max(a + 1, s - 3 * w)].min()
        pk = env[s: s + 12 * w].max()
        thr = base + 0.15 * (pk - base)
        below = np.where(env[a: s + 1] <= thr)[0]  # walk back from the rising edge to where the level was still under the threshold
        out.append((a + (below[-1] + 1 if len(below) else 0) - pad) / SR)
    return [o for o in out if o >= 0]


def grid_points(meta: dict, subdiv: int = 4) -> np.ndarray:
    """Beat-grid times: every 16th of every beat with the piece's swing (as Piece.ts places it); subdiv=8 adds the straight 32nds between."""
    d0, beat, sw, lvl = meta["downbeat_offset"], meta["beat_len"], meta.get("swing", 0.0), meta.get("swing_level", "16")
    pts = []
    for k in range(-8, int((meta["duration"] - d0) / beat) + 2):
        for s in range(4):
            off = 0.0
            if sw:
                off = (1 / 6) * sw if (lvl == "8" and s >= 2) else ((1 / 12) * sw if (lvl != "8" and s % 2) else 0.0)
            pts.append(d0 + (k + s / 4 + off) * beat)
            if subdiv >= 8:
                pts.append(d0 + (k + s / 4 + 0.125) * beat)
    return np.array(pts)


def grid_error(onsets: list[float], meta: dict, subdiv: int = 4) -> dict:
    """Distance (ms) of each onset from the nearest beat-grid point (see grid_points)."""
    pts = grid_points(meta, subdiv)
    err = np.array([(o - pts[np.argmin(np.abs(pts - o))]) * 1000 for o in onsets])
    return dict(n=len(err), median_ms=float(np.median(err)) if len(err) else 0.0, p95_abs_ms=float(np.percentile(np.abs(err), 95)) if len(err) else 0.0,
                max_abs_ms=float(np.abs(err).max()) if len(err) else 0.0, errs=err)


def beatlock(drums: np.ndarray, meta: dict, kicks, snares=(), lo: float = 300.0, rise_db: float = 10.0, floor_db: float = -34.0) -> dict:
    """Beat-lock proof from the audio: for every kick and snare placed at a grid time, the first onset heard within [-3, +20] ms of it
    (latency in ms: how late the sound really starts), and how far every detected drum onset is from the nearest grid point."""
    mono = drums.mean(axis=0) if drums.ndim == 2 else drums
    det = np.array(detect_onsets(mono, lo, None, min_gap=0.03, rise_db=rise_db, floor_db=floor_db))

    def lat(times):
        out = []
        for t in times:
            c = det[(det >= t - 0.003) & (det <= t + 0.02)] if len(det) else []
            if len(c):
                out.append((c[0] - t) * 1000)
        a = np.array(out)
        return dict(placed=len(times), heard=len(a), median_ms=float(np.median(a)) if len(a) else 0.0, p95_ms=float(np.percentile(np.abs(a), 95)) if len(a) else 0.0,
                    max_ms=float(np.abs(a).max()) if len(a) else 0.0)

    return dict(kick=lat(sorted(kicks)), snare=lat(sorted(snares)), grid=grid_error(list(det), meta, 8) if len(det) else None, detected=len(det))


def stats(x: np.ndarray, name: str = "") -> dict:
    n = x.shape[-1]
    mono = x.mean(axis=0)
    rms = float(np.sqrt((x ** 2).mean()))
    st = dict(name=name, duration=n / SR, finite=bool(np.isfinite(x).all()), peak_db=L.peak_db(x), true_peak_db=L.true_peak_db(x), rms_db=L.todb(rms),
              lufs=L.lufs(x), momentary_max=L.momentary_max(x), short_term_max=float(L.short_term(x).max()) if n > 3 * SR else None,
              dc=[float(x[0].mean()), float(x[1].mean())], clipped=int((np.abs(x) >= 0.9999).sum()))
    st["crest_db"] = st["peak_db"] - st["rms_db"]
    a = np.abs(x).max(axis=0)
    st["lead_silence_s"] = float(np.argmax(a > 10 ** (-60 / 20)) / SR) if (a > 10 ** (-60 / 20)).any() else n / SR
    st["tail_silence_s"] = float((n - 1 - (np.where(a > 10 ** (-60 / 20))[0][-1] if (a > 10 ** (-60 / 20)).any() else 0)) / SR)
    st["first_sample"], st["last_sample"] = float(np.abs(x[:, 0]).max()), float(np.abs(x[:, -1]).max())
    st["end_jump"] = float(np.abs(np.diff(x[:, -480:], axis=1)).max()) if n > 480 else 0.0
    if x[0].std() > 1e-9 and x[1].std() > 1e-9:
        st["corr_lr"] = float(np.corrcoef(x[0], x[1])[0, 1])
    else:
        st["corr_lr"] = 1.0
    s = (x[0] - x[1]) / 2
    st["side_db"] = L.todb(np.sqrt((s ** 2).mean()) / (np.sqrt((mono ** 2).mean()) + 1e-12))
    st["mono_loss_lu"] = L.lufs(mono[None, :].repeat(2, 0)) - st["lufs"]
    st["bands"] = band_energy(x)
    hop = SR // 4
    blk = np.sqrt(np.array([(mono[i:i + hop] ** 2).mean() for i in range(0, n - hop, hop)]) + 1e-20) if n > hop else np.array([1.0])
    st["dropouts_250ms"] = int((20 * np.log10(blk) < -70).sum())
    d = np.diff(x, axis=1)
    sig = np.sqrt(np.maximum(uniform_filter1d(d ** 2, 2400, axis=1, mode="nearest"), 0)) + 1e-6
    st["clicks"] = int((np.abs(d) / sig > 30).sum())  # single-sample jumps thirty times the local RMS of the sample-to-sample difference
    return st


def fmt(st: dict) -> str:
    b = st["bands"]
    lines = [
        f"{st['name']}: {st['duration']:.3f} s  finite={st['finite']}  clipped samples={st['clipped']}",
        f"  level   peak {st['peak_db']:.1f} dBFS  true-peak {st['true_peak_db']:.1f}  rms {st['rms_db']:.1f}  crest {st['crest_db']:.1f} dB",
        f"  loudness LUFS-I {st['lufs']:.1f}  momentary-max {st['momentary_max']:.1f}" + (f"  short-term-max {st['short_term_max']:.1f}" if st["short_term_max"] is not None else ""),
        f"  bands   " + "  ".join(f"{k} {100 * b[k]:.0f}%" for k in BANDS) + f"   voice 200-4k {100 * b['voice 200-4k']:.0f}%   centroid {b['_centroid_hz']:.0f} Hz",
        f"  stereo  L/R corr {st['corr_lr']:.2f}  side {st['side_db']:.1f} dB re mid  mono-sum loss {st['mono_loss_lu']:.1f} LU   DC {st['dc'][0]:.1e}/{st['dc'][1]:.1e}",
        f"  edges   first sample {st['first_sample']:.1e}  last sample {st['last_sample']:.1e}  last-10ms max jump {st['end_jump']:.1e}   lead silence {st['lead_silence_s']:.3f} s  tail silence {st['tail_silence_s']:.3f} s  dropouts {st['dropouts_250ms']}  click-like jumps {st['clicks']}",
    ]
    return "\n".join(lines)


def sfx_takes(name: str) -> list[Path]:
    return sorted((ROOT / "audio" / "sfx").glob(f"{name}_*.mp3"))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("target", help="audio file, sfx name (audio/sfx/<name>_*.mp3) or episode id (its audio/music_raw.wav)")
    ap.add_argument("--meta", default=None, help="music_meta.json (default: next to the file)")
    ap.add_argument("--onsets", type=int, default=12, help="how many onset times to print")
    ap.add_argument("--band", default=None, help="onset band 'lo,hi' in Hz (default: broadband; kick check uses 30,200)")
    args = ap.parse_args()
    p = Path(args.target)
    files: list[Path]
    if p.exists() and p.is_file():
        files = [p]
    elif (ROOT / "episodes" / args.target / "audio" / "music_raw.wav").exists():
        files = [ROOT / "episodes" / args.target / "audio" / "music_raw.wav"]
    else:
        files = sfx_takes(args.target)
        if not files:
            raise SystemExit(f"nothing found for {args.target!r}")
    lo, hi = (None, None) if not args.band else [float(v) for v in args.band.split(",")]
    for f in files:
        x = load(f)
        print(fmt(stats(x, f.name)))
        ons = detect_onsets(x.mean(axis=0), lo, hi)
        print(f"  onsets  {len(ons)}: " + ", ".join(f"{o:.3f}" for o in ons[: args.onsets]) + (" ..." if len(ons) > args.onsets else ""))
        meta_p = Path(args.meta) if args.meta else f.with_name("music_meta.json")
        if meta_p.exists():
            meta = json.loads(meta_p.read_text(encoding="utf-8"))
            drums = f.parent / "stems" / "drums.wav"
            src, what = (load(drums), "drums stem") if drums.exists() else (x, "full mix (run make_music.py --stems for the drums alone)")
            k = detect_onsets(src.mean(axis=0), 300, None, min_gap=0.03, rise_db=10.0, floor_db=-34.0)
            g = grid_error(k, meta, 8)
            within = 100 * float((np.abs(g["errs"]) <= 5).mean()) if len(k) else 0.0
            print(f"  grid    {what}: {g['n']} onsets, {within:.0f}% within 5 ms of the beat grid, median {g['median_ms']:+.2f} ms, p95 |err| {g['p95_abs_ms']:.2f} ms "
                  f"(bpm {meta['bpm']:g}, bar 1 at {meta['downbeat_offset']:g} s; stray onsets of tails and pads count against it)")
            print(f"  meta    {meta['mood']} {meta['key']}  drop {meta['drop_at']}  sections " + ", ".join(f"{s['name']}@{s['start']:.1f}" for s in meta["sections"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
