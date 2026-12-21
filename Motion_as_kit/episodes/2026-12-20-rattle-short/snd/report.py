"""Measurements of the Rattle Short's mix (audio helper). Nobody can listen: every judgement is a number.

    python snd/report.py [--mix out/mix.wav] [--stems out/stems] [--aac] [--whisper] [--json out/mix_report.json]

  loudness / true peak  of the mix, and of its AAC 256k encode (the file that is muxed): kit meter (BS.1770 + 4x true peak) and ffmpeg ebur128
  voice>music           the kit's gate definition (qa_audio.voice_margin: 400 ms windows where the voice speaks, median / 10th percentile)
  per word              the voice against everything else in the word's own window, full band and 1-4 kHz (the consonant band), mono fold (a phone speaker)
  silence               ffmpeg silencedetect -45 dB / 0.4 s on the mix and its AAC encode (the Short-craft gate), first and last 0.5 s included
  clicks                the biggest sample-to-sample jump in a 4 ms window at every cue start and at the loop seam, against the level around it
  loop seam             last 0.8 s against first 0.8 s: level and spectrum of the whole mix and of everything but the voice
  sync                  every picture event of data/events.json against the nearest sound of out/sfx_cues.json (within +-40 ms)
  density               the most cues starting inside one 100 ms window
"""
import argparse, json, math, re, subprocess, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import measure as M  # noqa: E402
from measure import SR, EP, decode, band, db  # noqa: E402
import qa_audio as Q  # noqa: E402

BANDS = {"full": (80, 12000), "int": (300, 4000), "pres": (1000, 4000), "cons": (2000, 6000), "sib": (4000, 9000)}


def mono(x):
    return x.mean(axis=0) if x.ndim == 2 else x


def pwr(x, lo, hi):
    y = band(x, lo, hi, 2)
    return float(np.mean(np.asarray(y, np.float64) ** 2) + 1e-20)


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def meter(path):
    x = decode(path, 2)
    ld = Q.loudness(x)
    tp = Q.true_peak_db(x)
    ff = Q.ffmpeg_ebur128(Path(path))
    return {"lufs": round(ld["lufs"], 2), "lra": None if ld["lra"] is None else round(ld["lra"], 1), "true_peak_db": round(tp, 2),
            "ffmpeg_lufs": None if not ff else round(ff["lufs"], 2), "ffmpeg_true_peak_db": None if not ff or ff["true_peak"] is None else round(ff["true_peak"], 2),
            "samples": int(x.shape[1]), "duration_s": round(x.shape[1] / SR, 4)}


def silences(path, noise=-45, d=0.4):
    p = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", f"silencedetect=noise={noise}dB:d={d}", "-f", "null", "-"])
    out = []
    for line in p.stderr.splitlines():
        m = re.search(r"silence_start: (-?[\d.]+)", line)
        if m:
            out.append([float(m.group(1)), None])
        m = re.search(r"silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", line)
        if m and out:
            out[-1][1] = float(m.group(2))
    return out


def longest_quiet(x, floor_db=-45.0, win=0.05):
    """longest run (s) in which no sample of a window exceeds floor_db (the silencedetect idea, on the mono fold), plus where"""
    m = np.abs(mono(x))
    n = int(win * SR)
    k = len(m) // n
    peak = m[: k * n].reshape(k, n).max(axis=1)
    q = peak < 10 ** (floor_db / 20)
    best, at, run0 = 0, 0, None
    for i, v in enumerate(np.append(q, False)):
        if v and run0 is None:
            run0 = i
        elif not v and run0 is not None:
            if (i - run0) > best:
                best, at = i - run0, run0
            run0 = None
    return best * win, at * win


def per_word(vo, others, lines):
    rows = []
    for l in lines:
        for w in l["words"]:
            i0, i1 = int(w["start"] * SR), int(w["end"] * SR)
            if i1 - i0 < int(0.05 * SR):
                continue
            seg_v, seg_o = vo[i0:i1], others[i0:i1]
            r = {"w": w["w"], "t": w["start"]}
            for k, (lo, hi) in BANDS.items():
                r[k] = round(10 * math.log10(pwr(seg_v, lo, hi)) - 10 * math.log10(pwr(seg_o, lo, hi)), 1)
            rows.append(r)
    return rows


def cue_density(cues, win=0.1):
    ts = sorted(c["start"] for c in cues if c["mode"] != "bed")
    best, at = 0, 0
    j = 0
    for i, t0 in enumerate(ts):
        while ts[j] < t0 - 1e-9:
            j += 1
        n = sum(1 for t1 in ts[i:] if t1 < t0 + win)
        if n > best:
            best, at = n, t0
    return best, at


def jump_scan(x, cues, vo, mu, sf, g):
    """every sample-to-sample jump of the final mix above 0.05 (-26 dBFS), classified by the stem that makes it: voice / music / sfx. An sfx jump that is not within
    4 ms of a cue's transient is a candidate defect (a truncated tail, a take that starts on a step). Returns (counts, the sfx candidates, the 6 biggest jumps overall)."""
    m = mono(x)
    d = np.diff(m)
    ad = np.abs(d)
    idx = np.where(ad > 0.05)[0]
    starts = np.array(sorted(c["t"] for c in cues))
    counts = {"voice": 0, "music": 0, "sfx": 0, "sfx_at_cue": 0}
    cand = []
    n = min(len(m), len(vo), len(mu), len(sf))
    dv, dm, ds = np.abs(np.diff(vo[:n] * g)), np.abs(np.diff(mu[:n] * g)), np.abs(np.diff(sf[:n] * g))
    for i in idx:
        if i >= n - 1:
            continue
        w = max(range(3), key=lambda k: (dv[i], dm[i], ds[i])[k])
        if w == 0:
            counts["voice"] += 1
        elif w == 1:
            counts["music"] += 1
        else:
            near = len(starts) and float(np.abs(starts - i / SR).min()) < 0.004
            counts["sfx_at_cue" if near else "sfx"] += 1
            if not near:
                cand.append({"t": round(i / SR, 4), "jump": round(float(ad[i]), 3)})
    top = [{"t": round(i / SR, 4), "jump": round(float(ad[i]), 3)} for i in np.argsort(-ad)[:6]]
    return counts, sorted(cand, key=lambda r_: -r_["jump"])[:8], top


def click_scan(x, cues, dur):
    """for each cue start: the largest |x[n+1]-x[n]| within +-2 ms of the start, in units of the RMS jump in the 40 ms before (the signal's own roughness)"""
    m = mono(x)
    d = np.abs(np.diff(m))
    out = []
    for c in cues:
        if c["mode"] == "bed":
            continue
        i = int(c["start"] * SR)
        if i < 2 or i > len(m) - 200:
            continue
        a, b = max(0, i - int(0.002 * SR)), i + int(0.002 * SR)
        ref = np.sqrt(np.mean(d[max(0, i - int(0.04 * SR)):i] ** 2) + 1e-12) if i > 2000 else 1e-3
        out.append({"t": round(c["start"], 3), "name": c["name"], "jump": round(float(d[a:b].max()), 4), "x_ref": round(float(d[a:b].max() / (ref + 1e-6)), 1)})
    return out


def seam(x, others):
    """x: the final mix (2, n); others: music + sfx + bed of the stems (mono, already at the final gain): the last 0.8 s against the first 0.8 s, with and without the voice"""
    m = mono(x)
    n8 = int(0.8 * SR)
    end, start = m[-n8:], m[:n8]
    others_e, others_s = others[-n8:], others[:n8]
    res = {"jump_last_to_first": round(float(abs(m[0] - m[-1])), 5), "typical_jump_last_50ms": round(float(np.abs(np.diff(m[-int(0.05 * SR):])).mean()), 5),
           "typical_jump_first_50ms": round(float(np.abs(np.diff(m[:int(0.05 * SR)])).mean()), 5)}
    for tag, a, o in (("last0.8", end, others_e), ("first0.8", start, others_s)):
        res[tag] = {"rms_db": round(db(np.mean(a ** 2)), 1), "rms_without_voice_db": round(db(np.mean(o ** 2)), 1),
                    "bands_db": {k: round(db(pwr(o, *v)), 1) for k, v in {"<200": (20, 200), "200-1k": (200, 1000), "1-4k": (1000, 4000), "4k+": (4000, 12000)}.items()}}
    return res


def feed_table(cues, ev):
    """every printer-feed window of data/events.json rows (f0..f1) against the stepper burst of the cue sheet (same selection rule as sfx_cues.py: a feed of >= 35 ms that starts after the
    frame-0 burst, which covers the first row): the offset of each burst's start from the row's f0"""
    feeds = [r for r in ev["rows"] if r["f0"] > -50 and r["f1"] - r["f0"] >= 0.035 and r["f0"] > 0.27]
    fc = sorted([c for c in cues if c["name"].startswith("rtfeed") and c["name"] != "rtfeedhook"], key=lambda c: c["name"])
    offs = [{"row": r["id"], "f0": r["f0"], "dur": round(r["f1"] - r["f0"], 3), "off_ms": round((c["t"] - r["f0"]) * 1000, 1)} for r, c in zip(feeds, fc)]
    hook = [c for c in cues if c["name"] == "rtclunk"]
    return {"rows_with_a_feed_window": len([r for r in ev["rows"] if r["f0"] > -50]), "bursts": len(fc), "rows_that_get_a_burst": len(feeds), "frame0_clunk_at": hook[0]["t"] if hook else None,
            "max_abs_offset_ms": max((abs(o["off_ms"]) for o in offs), default=None), "worst": sorted(offs, key=lambda o: -abs(o["off_ms"]))[:3],
            "rows_without_a_burst": [r["id"] + f" {r['f0']}-{r['f1']}" for r in ev["rows"] if r["f0"] > -50 and r not in feeds],
            "ans_totals_and_seal": [o for o in offs if o["row"] in ("ansT", "seal", "foot", "listL")]}


def sync_table(cues, ev):
    T = ev["T"]
    LEAD = {"rttear": 0.14}                      # the transient of these takes sits this long after the take's start (rattle_sfx.TEAR_LEAD)
    want = {}
    for i, t in enumerate(ev["tears"]):
        want[f"tear{i + 1}"] = (t, ("rttear",))
    for k, names in {"moved": ("rtthunkL",), "crash": ("rtglitch", "rtthunkL"), "gateHit": ("rtclang",), "refused": ("rtstampL",), "proof": ("rtstampLp", "success_ding"),
                     "strike": ("rtmarker",), "roll0": ("ticker_tick",), "tick0": ("ui_tick",), "tick2": ("ui_tick",), "ringReq": ("rtmarker",), "lookBr0": ("rtmarker",),
                     "noCheck0": ("rtwrite",), "ringLic": ("rtmarker",), "underBy0": ("rtmarker",), "starsUp0": ("ticker_tick",), "ringStars": ("rtmarker",),
                     "boxProd": ("rtmarker",), "listPtr1": ("ui_tick",), "sub0": ("whoosh_soft",), "panicType0": ("ticker_tick", "key_mech")}.items():
        if k in T:
            want[k] = (T[k], names)
    if "span0" in T:
        want["span0 + 0.08 (A6: the squeal starts 80 ms into the slow ease-in, after 'under')"] = (T["span0"] + 0.08, ("rtmarker",))
    if "boxProd" in T:
        want["boxProd thunk"] = (T["boxProd"], ("rtthunkL",))
    want["frame 0 clunk"] = (0.0, ("rtclunk",))
    if "tick0" in T:
        want["tick1"] = (T["tick0"] + T["tickSp"], ("ui_tick",))
        want["tick1b"] = (T["tick0"] + 2 * T["tickSp"], ("ui_tick",))
    if "span1" in T:
        want["span1-0.04 label settled"] = (T["span1"] - 0.04, ("rtthunkL",))      # the label UNDER 3 DAYS fades in over span1-0.2 .. span1-0.06: the thunk sits on its settle

    def when(c):
        return c["t"] + LEAD.get(c["name"], 0.0) / c["rate"]      # the cue time is where the sound's transient / peak / end lands (raw takes: their start)

    rows = []
    for k, (t, names) in want.items():
        cand = [c for c in cues if c["name"] in names]
        if not cand:
            rows.append({"event": k, "t": round(t, 3), "sound": None})
            continue
        c = min(cand, key=lambda c: abs(when(c) - t))
        tt = when(c)
        rows.append({"event": k, "t": round(t, 3), "sound": c["name"], "cue_t": round(tt, 3), "off_ms": round((tt - t) * 1000, 1)})
    return rows


PHONE = (350.0, 9000.0)       # what a phone speaker plays: a 350 Hz high-pass (and a 9 kHz low-pass)


def _pk_db(x):
    return 20 * math.log10(float(np.abs(x).max()) + 1e-9)


def hero_phone(sm, vo, ev):
    """The hero hits through a phone speaker, on the SFX stem (post duck, pre master): for each hit the 0.32 s window [t-0.02, t+0.3] of the sum of every cue: the peak in dBFS, the loss of the peak
    through the 350 Hz high-pass, the share of its energy below 110 Hz / 110-650 Hz / above 650 Hz, and the peak of its phone band against the phone-band peak of the whole voice stem."""
    T = ev["T"]
    v_ph = _pk_db(band(vo, *PHONE, 4))
    ph = band(sm, *PHONE, 4)
    hits = {"moved": T.get("moved", 1.6) + 0.02, "crash": T["crash"], "gateHit": T["gateHit"], "refused": T["refused"], "proof": T["proof"]}
    if "boxProd" in T:
        hits["boxProd"] = T["boxProd"]
    rows = {}
    for k, t0 in hits.items():
        a, b = int((t0 - 0.02) * SR), int((t0 + 0.30) * SR)
        seg, sph = sm[a:b], ph[a:b]
        tot = float(np.mean(seg ** 2)) + 1e-20
        lo, mid, hi = (float(np.mean(band(seg, *r, 4) ** 2)) for r in ((20, 110), (110, 650), (650, 12000)))
        rows[k] = {"t": round(t0, 3), "peak_dbfs": round(_pk_db(seg), 1), "loss_at_350hp_db": round(_pk_db(sph) - _pk_db(seg), 1),
                   "energy_pct_lt110_110_650_gt650": [round(100 * v / (lo + mid + hi), 0) for v in (lo, mid, hi)], "phone_peak_vs_voice_phone_peak_db": round(_pk_db(sph) - v_ph, 1)}
    tp = [t for t in ev["tears"]]
    tr = [round(_pk_db(ph[int((t0 - 0.11) * SR):int((t0 + 0.12) * SR)]) - v_ph, 1) for t0 in tp]
    rows["tears_phone_peak_vs_voice_db"] = {"min": min(tr), "median": round(float(np.median(tr)), 1), "max": max(tr)}
    rows["voice_phone_peak_dbfs"] = round(v_ph, 1)
    return rows


def limiter_words(lines):
    """the master limiter's gain reduction (dB, 1 ms steps written by snd/master.py) inside every word window: the worst words and the key ones"""
    f = EP / "work" / "audio" / "master_gr.npy"
    if not f.exists():
        return None
    gr = np.load(f)
    rows = []
    for l in lines:
        for w in l["words"]:
            a, b = int(w["start"] * 1000), int(w["end"] * 1000) + 1
            rows.append({"w": w["w"], "t": w["start"], "max_gr_db": round(float(gr[a:b].max()), 2)})
    key = {"crashes", "build.", "bounds", "proof.", "preview.", "three", "days.", "check.", "check", "go?", "list.", "runs."}
    return {"overall_max_db": round(float(gr.max()), 2), "overall_max_at_s": round(float(gr.argmax()) / 1000, 2), "worst_words": sorted(rows, key=lambda r: -r["max_gr_db"])[:8],
            "key_words": [r for r in rows if r["w"] in key], "key_words_max_db": max(r["max_gr_db"] for r in rows if r["w"] in key),
            "ms_over_1.5db_total": int((gr > 1.5).sum())}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mix", default=str(EP / "out" / "mix.wav"))
    ap.add_argument("--stems", default=str(EP / "out" / "stems"))
    ap.add_argument("--aac", action="store_true", help="also encode AAC 256k (as muxed) and measure it")
    ap.add_argument("--whisper", action="store_true")
    ap.add_argument("--json", default=None)
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()
    mixp, stems = Path(a.mix), Path(a.stems)
    rep = {"mix": str(mixp)}
    x = decode(mixp, 2)
    dur = x.shape[1] / SR
    rep["mix_meter"] = meter(mixp)
    rep["silence_mix_-45dB_0.4s"] = silences(mixp)
    q, at = longest_quiet(x)
    rep["longest_below_-45dB_peak_s"] = [round(q, 2), round(at, 2)]
    ev = json.loads((EP / "data" / "events.json").read_text(encoding="utf-8"))
    ly = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
    cues = json.loads((EP / "out" / "sfx_cues.json").read_text(encoding="utf-8")) if (EP / "out" / "sfx_cues.json").exists() else []
    if (stems / "voice.wav").exists():
        vo = decode(stems / "voice.wav", 1)[0]
        mu = decode(stems / "music.wav", 2)
        sf = decode(stems / "sfx.wav", 2)
        n = min(len(vo), mu.shape[1], sf.shape[1])
        vo, mu, sf = vo[:n], mu[:, :n], sf[:, :n]
        mm, sm = mono(mu), mono(sf)
        r = Q.voice_margin(vo[None, :], mu)
        rep["voice_over_music_kit"] = {"median_db": round(r[0], 1), "p10_db": round(r[1], 1), "windows": r[2]}
        rows = per_word(vo, mm + sm, ly)
        rows_m = per_word(vo, mm, ly)
        rows_s = per_word(vo, sm, ly)
        rep["per_word_vs_everything"] = {k: {"median": round(float(np.median([r_[k] for r_ in rows])), 1), "min": min(r_[k] for r_ in rows)} for k in BANDS}
        rep["per_word_vs_music_only"] = {k: {"median": round(float(np.median([r_[k] for r_ in rows_m])), 1), "min": min(r_[k] for r_ in rows_m)} for k in BANDS}
        rep["per_word_vs_sfx_only"] = {k: {"median": round(float(np.median([r_[k] for r_ in rows_s])), 1), "min": min(r_[k] for r_ in rows_s)} for k in BANDS}
        rep["worst_words_int_300-4k"] = sorted(rows, key=lambda r_: r_["int"])[:14]
        rep["worst_words_cons_2-6k"] = sorted(rows, key=lambda r_: r_["cons"])[:12]
        rep["worst_words_full"] = sorted(rows, key=lambda r_: r_["full"])[:8]
        rep["worst_words_vs_sfx_int"] = sorted(rows_s, key=lambda r_: r_["int"])[:10]
        rep["words_at_hits"] = [r_ for r_ in rows if any(abs(r_["t"] - q) < 0.1 for q in [ev["T"].get(k, -9) for k in ("crash", "gateHit", "refused", "proof", "moved")] + list(ev["tears"]))]
        mjson = EP / "out" / "master.json"
        g_lin = 10 ** (json.loads(mjson.read_text(encoding="utf-8"))["gain_db"] / 20) if mjson.exists() else 1.0
        oth = (mm + sm)[: x.shape[1]] * g_lin
        rep["seam"] = seam(x, np.pad(oth, (0, max(0, x.shape[1] - len(oth)))))
        rep["hero_hits_phone_350hp"] = hero_phone(sm, vo, ev)
        rep["limiter_in_words"] = limiter_words(ly)
        pj = EP / "out" / "protect.json"
        if pj.exists():
            rep["protect"] = json.loads(pj.read_text(encoding="utf-8"))
        rep["stereo"] = {"corr_full_mix": round(float(np.corrcoef(x[0], x[1])[0, 1]), 4), "corr_music": round(float(np.corrcoef(mu[0], mu[1])[0, 1]), 4),
                         "side_vs_mid_db": round(db(np.mean(((x[0] - x[1]) / 2) ** 2)) - db(np.mean(((x[0] + x[1]) / 2) ** 2)), 1)}
    if cues:
        n_, at_ = cue_density(cues)
        rep["max_cues_in_100ms"] = [n_, round(at_, 2)]
        rep["sync"] = sync_table(cues, ev)
        rep["feeds"] = feed_table(cues, ev)
        rep["jumps_over_0.05"] = dict(zip(("by_stem", "sfx_not_at_a_cue", "biggest"), jump_scan(x, cues, vo, mm, sm, g_lin)))
        rep["clicks_at_cue_starts_worst"] = sorted(click_scan(x, cues, dur), key=lambda r_: -r_["x_ref"])[:5]
    if a.aac:
        aac = EP / "work" / "audio" / "mix_aac.m4a"
        aac.parent.mkdir(parents=True, exist_ok=True)
        p = run(["ffmpeg", "-v", "error", "-y", "-i", str(mixp), "-c:a", "aac", "-b:a", "256k", str(aac)])
        if p.returncode:
            rep["aac_error"] = p.stderr[:300]
        else:
            rep["aac_meter"] = meter(aac)
            rep["silence_aac_-45dB_0.4s"] = silences(aac)
            xa = decode(aac, 2)
            q2, at2 = longest_quiet(xa)
            rep["aac_longest_below_-45dB_peak_s"] = [round(q2, 2), round(at2, 2)]
    if a.whisper:
        import qa_audio  # noqa
        sc = json.loads((EP / "script.json").read_text(encoding="utf-8"))
        sim, diff, heard, sims = Q.whisper_check(mixp, sc, 3, "base.en")
        rep["whisper"] = {"similarity": round(sim, 3), "heard": heard, "mismatches": diff[:10]}
    # the headline numbers against the targets of the brief (measured after the AAC 256k encode, the file that is muxed)
    am = rep.get("aac_meter") or rep["mix_meter"]
    vm = rep.get("voice_over_music_kit") or {}
    ev_ok = all(s.get("sound") is not None and abs(s.get("off_ms", 999)) <= 40 for s in rep.get("sync", []))
    sm_ = rep.get("seam", {})
    summary = {
        "duration_s": rep["mix_meter"]["duration_s"],
        "lufs_after_aac": am["lufs"], "true_peak_after_aac_dbtp": am["true_peak_db"],
        "voice_over_music_median_db": vm.get("median_db"), "voice_over_music_p10_db": vm.get("p10_db"),
        "silences_over_0.4s_at_-45dB": len(rep.get("silence_aac_-45dB_0.4s", rep["silence_mix_-45dB_0.4s"])),
        "quietest_50ms_window_peak_dbfs": None,
        "loop_seam_sample_jump": sm_.get("jump_last_to_first"),
        "min_word_margin_300_4k_db": rep.get("per_word_vs_everything", {}).get("int", {}).get("min"),
        "max_cues_in_100ms": (rep.get("max_cues_in_100ms") or [None])[0],
        "limiter_max_gr_in_key_words_db": (rep.get("limiter_in_words") or {}).get("key_words_max_db"),
        "limiter_max_gr_anywhere_db": (rep.get("limiter_in_words") or {}).get("overall_max_db"),
        "hero_hits_phone_peak_vs_voice_db": {k: v["phone_peak_vs_voice_phone_peak_db"] for k, v in (rep.get("hero_hits_phone_350hp") or {}).items() if isinstance(v, dict) and "t" in v},
        "stereo_corr_full_mix": (rep.get("stereo") or {}).get("corr_full_mix"),
        "events_without_sound_within_40ms": [s["event"] for s in rep.get("sync", []) if s.get("sound") is None or abs(s.get("off_ms", 999)) > 40],
        "feed_bursts_max_offset_ms": (rep.get("feeds") or {}).get("max_abs_offset_ms"),
        "feed_bursts": f"{(rep.get('feeds') or {}).get('bursts')} bursts for {(rep.get('feeds') or {}).get('rows_that_get_a_burst')} rows (+ the frame-0 clunk)",
        "whisper_similarity": (rep.get("whisper") or {}).get("similarity"),
    }
    xm = mono(x)
    n50 = int(0.05 * SR)
    k50 = len(xm) // n50
    summary["quietest_50ms_window_peak_dbfs"] = round(float(20 * math.log10(np.abs(xm[: k50 * n50]).reshape(k50, n50).max(axis=1).min() + 1e-9)), 1)
    summary["targets_met"] = {
        "duration_29.792_+-0.02": abs(summary["duration_s"] - 29.792) <= 0.02,
        "lufs_-14_+-0.7_after_aac": abs(am["lufs"] + 14.0) <= 0.7,
        "true_peak_<=-1_after_aac": am["true_peak_db"] <= -1.0,
        "voice_over_music_median_>=10": (vm.get("median_db") or 0) >= 10.0,
        "no_silence_>0.4s_at_-45dB": summary["silences_over_0.4s_at_-45dB"] == 0 and rep["longest_below_-45dB_peak_s"][0] <= 0.4,
        "no_clipping": max(float(np.abs(x).max()), 0) < 0.999,
        "loop_seam_no_jump": (summary["loop_seam_sample_jump"] or 0) < 0.002,
        "every_event_has_a_sound_within_40ms": ev_ok,
        "every_feed_burst_within_40ms_of_its_row": ((rep.get("feeds") or {}).get("max_abs_offset_ms") or 0) <= 40 and (rep.get("feeds") or {}).get("bursts") == (rep.get("feeds") or {}).get("rows_that_get_a_burst"),
        "min_word_margin_>=6dB": (summary["min_word_margin_300_4k_db"] or 0) >= 6.0,
        "cues_per_100ms_<=6": (summary["max_cues_in_100ms"] or 0) <= 6,
    }
    rep = {"summary": summary, **rep}
    if a.json:
        Path(a.json).write_text(json.dumps(rep, indent=1), encoding="utf-8")
    if not a.quiet:
        print(json.dumps(rep, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
