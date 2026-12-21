#!/usr/bin/env python3
"""Ladybird SHORT mix (v3, after the Short's round-2 sound review): the video's FINAL mixer (episodes/2026-12-20-ladybird/ladybird_mix.py) with the Short's own constants.

    EPISODE=2026-12-20-ladybird-short python episodes/2026-12-20-ladybird-short/short_mix.py [--dry]

What differs from analysis/sfx_mix.py (same cue sheet, same files):
  * the SFX bus is split in three: the ordinary cues (+4 dB, ducked 3.5 dB under the voice, and each one trimmed so that no word loses its 9.5 dB voice margin: the per-word masking budget),
    the HERO hits (impacts, stamps, the block_break cracks, the end card: ducked 1.5 dB only; below 250 Hz -8.5 dB, above -1 dB: the bodies are sub-only on a phone, the cracks are not) and the room tone;
  * the duck follower has a 130 ms HOLD and a 380 ms release (it was 180 ms, no hold: the music swelled in every 0.3 s line gap and ate the phrase tails) and works in the dB domain;
  * the voice is mastered to a -5 dBFS ceiling (episode.json voice.master) and held 1.2 dB under the mix ceiling, so the final loudnorm is linear and only the hero hits touch the limiter;
  * a 5 ms fade-in at sample 0 and a 25 ms fade-out at the end, deterministic rate jitter on the repeated UI sounds;
  * a look-ahead true-peak limiter (4x detector, 5 ms) on the summed mix, sized so that after the final +dB gain the peaks sit at -1.3 dBTP: the loudnorm pass is then genuinely linear.
The acceptance numbers of the sound review are measured with the mixer's pan law (a centre cue is -3 dB per channel, the voice at unity).

SPARSE SOUND (RUNBOOK section 18, re-sound of 22 Dec 2026; the shipped dense chain is short_mix.dense.py, the dense sheet sfx_cues.dense.py): `import sfx_mix` already thins the sheet with analysis/sfx_sparse.py
(M.CUES = the cues that are left), so the voice, the music bed, the ducks, the per-word budget, the hero bus (split at 250 Hz) and the limiter are the shipped ones. What this version adds, and nothing else:
  * out/stems/sfx_hits.wav = every effect WITHOUT the room tone (what S5 `voice>sfx` measures; sfx.wav keeps the room tone as before);
  * the S5 trim (sfx_sparse.trim_needed_db, as sfx_mix.py does): when the effects are not >= 12 dB under the voice (median) / 6 dB (10th percentile) the ordinary and the hero buses come down together, never up;
  * out/sound_report.json (the profile's before / after counts, every dropped cue with its reason, the level block, the sheet's RESOUND block), which sfx_mix.main() writes and this chain did not;
  * hero_times() also lists the block_break cracks (the hero cues of this Short once the profile has thinned the stacks to one cue per event), so hero.json lists the hero cues that SURVIVED.
"""
import json, os, subprocess, sys, wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
KIT = HERE.parents[1]
sys.path.insert(0, str(KIT / "analysis"))
os.environ.setdefault("EPISODE", HERE.name)
import sfx_mix as M  # noqa: E402  (runs the cue sheet and the sparse profile: M.CUES = the cues that are left)
import sfx_sparse  # noqa: E402

EP, CONFIG, SR, DUR = M.EP, M.CONFIG, M.SR, M.DUR
HERO_NAMES = {"boom_hit", "impact_large", "impact_medium", "falling_pieces", "block_break"}     # power_down is an ordinary cue here (it sat on the 0.3 s word 'different'); block_break = the crack layer
HERO_BODY = {"thunk_stamp", "hull_knock", "impact_small", "block_thud", "heavy_stamp", "sub_drop"}
JITTER = {"ui_swipe": 0.04, "ui_pop": 0.04, "whoosh_soft": 0.05, "thunk_stamp": 0.03, "block_thud": 0.03}
MUTE = None                  # the Short's music has no stop
ROOM_DIP = None
BED_RIDES: tuple = ()        # the room tone is not ridden under thin words here (the per-word budget counts it)
LAST_WORD = M.LY[-1]["words"][-1]["end"]   # after the last word the end card's cues (thump, whoosh, clicks, chime, the riser) are hero cues: they must not sit in the duck's hold
SFX_DUCK_DB, HERO_DUCK_DB = 3.5, 1.5     # the ordinary SFX sat 30 dB under the voice peaks (7 dB duck + 4 dB more in the speech band): lighter duck, +ORD_LIFT_DB, and a per-word masking budget instead
HERO_SPLIT_HZ, HERO_LO_TRIM_DB, HERO_HI_TRIM_DB = 250.0, -8.5, -1.0   # the hero bus: below 250 Hz (the bodies, 87 % of the SFX energy in v2: a phone does not play them) -8.5 dB, above (the cracks, the stamps' clicks) -1 dB; the stem's share below 250 Hz is then about 72 %
SP_LO, SP_HI, SP_EXTRA = 800, 5000, 1.5   # while the voice speaks, the ordinary SFX also lose SP_EXTRA dB inside the speech band
BED_SP_EXTRA = 4.0                         # the room tone loses this much more inside the speech band while the voice speaks
ORD_LIFT_DB = 4.0                          # ordinary cues (not hero, not the typed key_click / key_mech / ticker_tick texture)
TICKS = {"key_click", "ticker_tick", "key_mech"}
WORD_MARGIN_DB = 9.5                       # every word keeps >= this voice margin over (ordinary SFX + hero + bed + music) in 0.8-5 kHz: ordinary cues over thin words are trimmed, the rest stay loud
TRIM_FLOOR_DB = -12.0
TRIM_RAMP = 0.015                          # seconds: the dip over a thin word is eased in and out
ATT, HOLD, REL = 0.008, 0.13, 0.38
DUCK_FLOOR_DB, DUCK_FULL_DB = -40.0, -22.0   # voice level re its 99th percentile: no duck below the floor, the full duck from the second value up
MUSIC_DUCK_DB = 9.0
MUSIC_TRIM_DB = 0.0                      # episode.json music.db is -10.5: -9.5 less the 2.5 dB that the 75 Hz high-pass of short_music_post.py took out of the bed's RMS (the audible level is then unchanged), plus 1.5 dB: the new key sits 1.6 dB lower in the phone band
MUSIC_SP_EXTRA = 3.0                     # the music also loses 3 dB inside the speech band under the voice
MUSIC_FADE_AT = DUR - 0.8                # the ring-out of the last bar fades (exponentially, 1.6 /s) into the loop: the riser carries the seam
RIDES: tuple = ((9.50, 9.70, -4.0), (14.40, 14.60, -3.0), (20.14, 20.30, -3.0))   # fader rides on the music under the thinnest words: 'in' (9.56), 'as' (14.44), 'The' (20.18)
LUFS_T, TP_T = -14.0, -1.3   # integrated target and the true-peak the limiter aims at AFTER the linear gain (the spec allows -1.0)
VOICE_HEADROOM_DB = 1.2      # the voice alone is held this far under the mix ceiling, so only the hero hits ever touch the mix limiter (the louder ordinary SFX added limiter events on voice peaks)


def cue_key(c):
    """A stable integer per cue (its time in ms and its name): the rate / level jitter used to follow the cue's INDEX in the sheet, so adding one cue at 0.06 s re-rolled every later cue (a hero hit moved 0.3 dB and a limiter event appeared)."""
    return int(round(c["t"] * 1000)) * 131 + sum(ord(ch) * (k + 1) for k, ch in enumerate(c["name"]))


def loudnorm_stats(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    return json.loads(r[r.rindex("{"): r.rindex("}") + 1])


def speech_split(x):
    """(speech band 0.8-5 kHz, the rest): zero-phase, so band + rest == x."""
    from scipy.signal import butter, sosfiltfilt
    sos = butter(2, [SP_LO, SP_HI], btype="band", fs=SR, output="sos")
    b = sosfiltfilt(sos, x, axis=1)
    return b, x - b


def write_pcm(path, mix):
    pcm = (np.clip(mix.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(pcm.tobytes())


def tp_limit(mix, ceil_db, look=0.005):
    """Look-ahead true-peak limiter: 4x oversampled detector, linked channels, min-then-average gain over +-`look` (the smoothed gain never exceeds the needed gain)."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    from scipy.signal import resample_poly
    n = mix.shape[1]
    pk = np.zeros(n)
    for ch in mix:
        up = np.abs(resample_poly(ch.astype(np.float64), 4, 1))[: 4 * n].reshape(n, 4).max(1)
        pk = np.maximum(pk, up)
    need = np.minimum(1.0, 10 ** (ceil_db / 20) / np.maximum(pk, 1e-9))
    w = int(look * SR)
    gain = uniform_filter1d(minimum_filter1d(need, size=2 * w + 1), size=2 * w + 1)
    return (mix * gain[None, :]).astype(np.float32), gain


def hero_times():
    t = [c["t"] for c in M.CUES if c["name"] in ("boom_hit", "impact_large", "impact_medium", "impact_small", "block_break")]
    t += [c["t"] for c in M.CUES if c["name"] == "heavy_stamp"]
    return sorted(set(round(x, 2) for x in t))


def is_hero(c, ht):
    if c["mode"] == "bed":
        return False
    if c["name"] in HERO_NAMES or c["t"] >= LAST_WORD + 0.15:     # the end card's cues after the last word must not sit in the duck's hold
        return True
    return c["name"] in HERO_BODY and any(abs(c["t"] - x) < 0.15 for x in ht)


def follower(env, hop):
    steps = len(env) // hop + 1
    e = env[::hop][:steps]
    a_att, a_rel = np.exp(-hop / (ATT * SR)), np.exp(-hop / (REL * SR))
    hold_steps = int(HOLD * SR / hop)
    out = np.zeros(steps); prev = 0.0; h = 0
    for i, x in enumerate(e):
        if x > prev:
            prev = a_att * prev + (1 - a_att) * x; h = hold_steps
        elif h > 0:
            h -= 1
        else:
            prev = a_rel * prev + (1 - a_rel) * x
        out[i] = prev
    sm = np.repeat(out, hop)[: len(env)]
    return np.pad(sm, (0, len(env) - len(sm)), mode="edge")


def duck_curve(vo):
    """0..1 duck depth per sample from the (mastered) voice: dB-domain target (DUCK_FLOOR_DB..DUCK_FULL_DB re the voice's 99th percentile), then attack / hold / release."""
    hop = int(0.005 * SR)
    env = np.sqrt(np.convolve(vo ** 2, np.ones(hop * 4) / (hop * 4), mode="same"))
    env_db = 20 * np.log10(env / (np.percentile(env, 99) + 1e-9) + 1e-6)
    return np.clip(follower(np.clip((env_db - DUCK_FLOOR_DB) / (DUCK_FULL_DB - DUCK_FLOOR_DB), 0, 1), hop), 0, 1)


def window(n, t0, t1, ramp_in, ramp_out, depth):
    """1 everywhere, `depth` between t0 and t1 (smooth ramps)."""
    g = np.ones(n)
    a, b = int(t0 * SR), int(t1 * SR)
    ri, ro = max(1, int(ramp_in * SR)), max(1, int(ramp_out * SR))
    g[a:b] = depth
    g[max(0, a - ri):a] = np.linspace(1, depth, a - max(0, a - ri), endpoint=False)
    g[b:min(n, b + ro)] = np.linspace(depth, 1, min(n, b + ro) - b)
    return g


def render():
    n = int(DUR * SR)
    ht = hero_times()
    hero, bed = (np.zeros((2, n), np.float32) for _ in range(2))
    ordc = []                       # ordinary cues: (start sample, stereo segment at its sheet gain + lift, index in `report`)
    report = []
    for i, c in enumerate(M.CUES):
        c = dict(c)
        if c["name"] in JITTER and c["mode"] != "bed" and not is_hero(c, ht):      # the hero hits are one-offs: no jitter
            key = cue_key(c)
            c["rate"] *= M.jitter(key, JITTER[c["name"]])
            c["db"] += (((key * 29) % 5) - 2) * 0.5
        tk = M.takes(c["name"])
        x = tk[(c["take"] - 1) % len(tk)] if c["take"] else tk[c["k"] % len(tk)]
        x = M.resample(x, c["rate"])
        mode = c["mode"]
        if mode == "onset":
            x = x[M.onset(x):]; start = c["t"]
        elif mode == "peak":
            start = c["t"] - M.peak_at(x) / SR
        elif mode == "end":
            start = c["t"] - len(x) / SR
        else:
            start = c["t"]
        if mode == "bed":
            L = int(c["length"] * SR)
            x = np.tile(x, int(np.ceil(L / len(x))) + 1)[:L].copy()
            fi = int(c.get("fin", 0.06) * SR)
            if fi:
                x[:fi] *= np.linspace(0, 1, fi)
        if c.get("length") and mode != "bed":
            x = x[: int(c["length"] * SR)].copy()
        fo = min(len(x), int(c["fade"] * SR))
        if fo > 1:
            x[-fo:] *= np.linspace(1, 0, fo)
        is_h = is_hero(c, ht)
        gain = 10 ** ((c["db"] + (0.0 if (mode == "bed" or is_h or c["name"] in TICKS) else ORD_LIFT_DB)) / 20)
        a = (c["pan"] + 1) * np.pi / 4
        i0 = int(round(start * SR)); j0 = max(0, -i0); i0 = max(0, i0)
        seg = x[j0:]; m = min(len(seg), n - i0)
        if m <= 0:
            continue
        stereo = np.stack([seg[:m] * gain * np.cos(a), seg[:m] * gain * np.sin(a)]).astype(np.float32)
        report.append({**{k: c[k] for k in ("t", "name", "db", "pan", "rate", "mode")}, "start": round(start, 3), "hero": bool(is_h)})
        if mode == "bed":
            bed[:, i0:i0 + m] += stereo
        elif is_h:
            hero[:, i0:i0 + m] += stereo
        else:
            ordc.append((i0, stereo, len(report) - 1))
    # the voice (mastered, -5 dBFS ceiling)
    from scipy.signal import butter, sosfiltfilt
    vo = M.decode(EP / "audio" / "voiceover.mp3")[:n]
    vo = np.pad(vo, (0, n - len(vo)))
    sm = duck_curve(vo)
    duck_sfx = 10 ** (-SFX_DUCK_DB * sm / 20)
    duck_hero = 10 ** (-HERO_DUCK_DB * sm / 20)
    duck_sp = 10 ** (-(SFX_DUCK_DB + SP_EXTRA) * sm / 20)
    if ROOM_DIP:
        bed = bed * window(n, ROOM_DIP[0], ROOM_DIP[1], 0.25, 0.4, 10 ** (-12 / 20))[None, :]
    for r0_, r1_, rdb in BED_RIDES:
        bed = bed * window(n, r0_, r1_, 0.04, 0.08, 10 ** (rdb / 20))[None, :]
    bed_b, bed_r = speech_split(bed)
    # the hero bus: split at 250 Hz, the bodies below lose HERO_LO_TRIM_DB, the cracks / clicks above lose HERO_HI_TRIM_DB (the broadband -3.5 dB trim of v2 cut an RMS that was all sub)
    hero_lo = sosfiltfilt(butter(4, HERO_SPLIT_HZ, btype="lowpass", fs=SR, output="sos"), hero, axis=1)
    hero = (hero_lo * 10 ** (HERO_LO_TRIM_DB / 20) + (hero - hero_lo) * 10 ** (HERO_HI_TRIM_DB / 20)).astype(np.float32)
    hero_hits = hero * duck_hero[None, :]                                                                                                        # the hero hits, after the duck
    bed_post = bed_r * duck_sfx[None, :] + bed_b * (10 ** (-(SFX_DUCK_DB + BED_SP_EXTRA) * sm / 20))[None, :]                                  # the room tone, after the duck
    hero_post = hero_hits + bed_post                                                                                                             # hero bus + room tone, after the duck
    # the music bed
    mus = CONFIG.get("music"); music_stem = None
    if mus and mus.get("file"):
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(EP / "audio" / mus["file"]), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        mu = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()[:, :n]
        mu = np.pad(mu, ((0, 0), (0, n - mu.shape[1])))
        vo_db = 20 * np.log10(np.sqrt((vo[np.abs(vo) > 1e-4] ** 2).mean()) + 1e-9)
        mu_db = 20 * np.log10(np.sqrt((mu ** 2).mean()) + 1e-9)
        g = 10 ** ((vo_db + mus.get("db", -17) + MUSIC_TRIM_DB - mu_db) / 20)
        fi = int(mus.get("fade_in", 0.1) * SR)
        ramp = np.ones(n, np.float32); ramp[:fi] = np.linspace(0, 1, fi)
        tail = np.arange(n) / SR
        k = tail >= MUSIC_FADE_AT
        ramp[k] *= np.exp(-(tail[k] - MUSIC_FADE_AT) * 1.6).astype(np.float32)          # exponential fade of the last bar's ring-out
        ramp[-int(0.03 * SR):] *= np.linspace(1, 0, int(0.03 * SR))
        mute = np.ones(n)
        if MUTE:
            a, b = int(MUTE[0] * SR), int(MUTE[1] * SR)
            mute[a:b] = 0
            r0, r1 = int(0.03 * SR), int(0.18 * SR)
            mute[a - r0:a] = np.linspace(1, 0, r0, endpoint=False)
            mute[b:b + r1] = np.linspace(0, 1, r1)
        mduck = 10 ** (-MUSIC_DUCK_DB * sm / 20)
        ride = np.ones(n)
        for r0_, r1_, rdb in RIDES:
            ride *= window(n, r0_, r1_, 0.04, 0.08, 10 ** (rdb / 20))
        mu_b, mu_r = speech_split(mu)
        duck_msp = 10 ** (-MUSIC_SP_EXTRA * sm / 20)
        music_stem = (mu_r + mu_b * duck_msp[None, :]) * (g * ramp * mduck * mute * ride)[None, :]
        print(f"music {mus['file']}: {mu_db:.1f} dB RMS, gain {20*np.log10(g):.1f} dB, ducked {MUSIC_DUCK_DB} dB under the voice (hold {HOLD*1000:.0f} ms, release {REL*1000:.0f} ms)")
    # the ordinary cues: duck, then a per-word masking budget (S18: loud where the voice leaves room, trimmed on thin words)
    from scipy.signal import sosfilt
    sos_b = butter(2, [SP_LO, SP_HI], btype="band", fs=SR, output="sos")      # the zero-phase split that shapes the ducks
    sos_m = butter(4, [SP_LO, SP_HI], btype="band", fs=SR, output="sos")      # the meter: the same 4th-order band the sound reviews use for the per-word margins
    band = lambda x: sosfilt(sos_m, x)
    lyr = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))
    words = [(w["w"], int(w["start"] * SR), int(w["end"] * SR)) for l in lyr["lines"] for w in l["words"] if int((w["end"] - w["start"]) * SR) >= 480]
    cs = lambda x: np.concatenate([[0.0], np.cumsum(np.square(x, dtype=np.float64))])
    c_vo = cs(band(vo))
    c_mu = cs(band(music_stem.mean(0))) if music_stem is not None else np.zeros(n + 1)
    c_hb = cs(band(hero_post.mean(0)))
    ms = lambda c, a, b: (c[b] - c[a]) / (b - a)
    posts, wk = [], [[] for _ in words]
    starts = np.array([w[1] for w in words]); ends = np.array([w[2] for w in words])
    for ci, (i0, st, ri) in enumerate(ordc):
        m = st.shape[1]
        if m > 32:
            bnd = sosfiltfilt(sos_b, st, axis=1)
            post = ((st - bnd) * duck_sfx[None, i0:i0 + m] + bnd * duck_sp[None, i0:i0 + m]).astype(np.float32)
            pm = band(post.mean(0))
        else:
            post = (st * duck_sfx[None, i0:i0 + m]).astype(np.float32)
            pm = np.zeros(m)
        posts.append(post)
        cc = cs(pm)
        for k in np.where((starts < i0 + m) & (ends > i0))[0]:
            a, b = max(starts[k], i0) - i0, min(ends[k], i0 + m) - i0
            if b > a:
                wk[k].append((ci, (cc[b] - cc[a]) / (ends[k] - starts[k])))
    # one scale per word: all ordinary cues inside the word window share the budget (hero + bed + music are not touched); the music's own share is not chased below -17 dB re the voice
    floor = 10 ** (TRIM_FLOOR_DB / 20)
    s_word = np.ones(len(words))
    for k, (_, a, b) in enumerate(words):
        if not wk[k]:
            continue
        v = ms(c_vo, a, b)
        allowed = max(v * 10 ** (-WORD_MARGIN_DB / 10) - ms(c_mu, a, b) - ms(c_hb, a, b), v * 10 ** (-1.7))
        o = sum(e for _ci, e in wk[k])
        if o > allowed:
            s_word[k] = max(floor, np.sqrt(allowed / o))
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    ramp_n = int(TRIM_RAMP * SR)
    sfx_ord = np.zeros((2, n), np.float32)
    deepest = np.zeros(len(ordc))
    dipped = np.zeros(len(ordc))
    for ci, (i0, st, ri) in enumerate(ordc):
        m = st.shape[1]
        gc = np.ones(m)
        for k in np.where((starts < i0 + m) & (ends > i0) & (s_word < 1.0))[0]:
            a, b = max(starts[k], i0) - i0, min(ends[k], i0 + m) - i0
            if b > a:
                gc[a:b] = np.minimum(gc[a:b], s_word[k])
        if gc.min() < 1.0:
            gc = uniform_filter1d(minimum_filter1d(gc, size=2 * ramp_n + 1, mode="nearest"), size=2 * ramp_n + 1, mode="nearest")
        sfx_ord[:, i0:i0 + m] += posts[ci] * gc[None, :]
        deepest[ci] = 20 * np.log10(gc.min())
        dipped[ci] = (gc < 0.89).sum() / SR
        report[ri]["trim_db"] = round(float(deepest[ci]), 1)
    nw = int((s_word < 0.89).sum())
    top = sorted(((deepest[ci], report[ordc[ci][2]]["t"], report[ordc[ci][2]]["name"], dipped[ci]) for ci in range(len(ordc)) if deepest[ci] < -3.0))[:14]
    print(f"ordinary cues {len(ordc)} (+{ORD_LIFT_DB:g} dB lift, duck {SFX_DUCK_DB:g}+{SP_EXTRA:g} dB): {nw} of {len(words)} words need a dip (> 1 dB, ramps {TRIM_RAMP*1000:.0f} ms); cues dipped > 3 dB: {int((deepest < -3).sum())}, > 6 dB: {int((deepest < -6).sum())}, "
          f"total dip time {dipped.sum():.1f} s of {sum(st.shape[1] for _, st, _ in ordc) / SR:.1f} s of cues; deepest: " + ", ".join(f"{t:.2f}s {nm} {d:.1f} ({dt * 1000:.0f} ms)" for d, t, nm, dt in top))
    # S5 (RUNBOOK section 18): where the voice speaks the effects (no room tone) sit >= 12 dB under it (median) and >= 6 dB at the 10th percentile; a louder mix is trimmed as a whole, never raised
    level = {"median_min_db": sfx_sparse.VOICE_OVER_SFX_MEDIAN_DB, "p10_min_db": sfx_sparse.VOICE_OVER_SFX_P10_DB, "trim_db": 0.0}
    m_before = sfx_sparse.voice_over_sfx(vo[None, :], sfx_ord + hero_hits, SR)
    level["voice_over_sfx_before"] = m_before
    need = 0.0 if M.DENSE else min(sfx_sparse.trim_needed_db(m_before), 12.0)
    if need > 0:
        k_trim = 10 ** (-need / 20)
        sfx_ord = (sfx_ord * k_trim).astype(np.float32)
        hero_hits = (hero_hits * k_trim).astype(np.float32)
        level["trim_db"] = round(-need, 2)
        print(f"effects trimmed by {need:.1f} dB: voice over effects was {m_before['median']:.1f} dB (median) / {m_before['p10']:.1f} dB (10th percentile)")
    hits_stem = sfx_ord + hero_hits                       # every effect, no room tone: out/stems/sfx_hits.wav
    level["voice_over_sfx_after"] = sfx_sparse.voice_over_sfx(vo[None, :], hits_stem, SR)
    sfx_stem = hits_stem + bed_post                       # the older stem sfx.wav: the effects and the room tone
    mix = sfx_stem + vo[None, :]
    if music_stem is not None:
        mix = mix + music_stem
    c_sb = cs(band(sfx_stem.mean(0)))
    dbm = lambda x: 10 * np.log10(x + 1e-30)
    (EP / "out" / "word_budget.json").write_text(json.dumps([{"w": nm, "t": round(a / SR, 2), "voice": round(dbm(ms(c_vo, a, b)), 1), "music": round(dbm(ms(c_mu, a, b)), 1), "hero_bed": round(dbm(ms(c_hb, a, b)), 1),
                                                         "sfx_total": round(dbm(ms(c_sb, a, b)), 1), "margin": round(dbm(ms(c_vo, a, b)) - dbm(ms(c_sb, a, b) + ms(c_mu, a, b)), 1)} for nm, a, b in words]), encoding="utf-8")
    mg = sorted((10 * np.log10(ms(c_vo, a, b) / (ms(c_sb, a, b) + ms(c_mu, a, b) + 1e-30)), nm, a / SR) for nm, a, b in words)
    print(f"per-word voice margin over SFX+music (0.8-5 kHz): min {mg[0][0]:.1f} dB ('{mg[0][1]}' {mg[0][2]:.2f}s), words under 8 dB: {sum(1 for x in mg if x[0] < 8)}, under 6 dB: {sum(1 for x in mg if x[0] < 6)}: "
          + ", ".join(f"'{nm}' {t:.2f}s {m:.1f}" for m, nm, t in mg[:6]))
    # a clean start and end
    f0 = int(0.005 * SR); mix[:, :f0] *= np.linspace(0, 1, f0)
    f1 = int(0.025 * SR); mix[:, -f1:] *= np.linspace(1, 0, f1)
    out = EP / "out" / "mix_raw.wav"
    # stage 1: the unlimited mix gives the loudness, hence the final gain, hence the ceiling the limiter must hold before that gain
    write_pcm(out, mix)
    j0 = loudnorm_stats(out)
    gain_db = LUFS_T - float(j0["input_i"])
    ceil_db = TP_T - gain_db
    vo_l, vlim = tp_limit(vo[None, :].astype(np.float64), ceil_db - VOICE_HEADROOM_DB)
    print(f"voice held under {ceil_db - VOICE_HEADROOM_DB:.2f} dBTP: max reduction {-20 * np.log10(vlim.min()):.2f} dB over {int((vlim < 0.99).sum())} samples")
    mix = mix + (vo_l[0] - vo)[None, :]
    vo = vo_l[0]
    mix, lim = tp_limit(mix, ceil_db)
    red = -20 * np.log10(np.maximum(lim, 1e-9))
    hot = np.where(red > 0.3)[0]
    ev = []
    for i in hot:
        if ev and (i - ev[-1][1]) / SR < 0.05:
            ev[-1][1] = i; ev[-1][2] = max(ev[-1][2], red[i])
        else:
            ev.append([i, i, red[i]])
    print(f"limiter: ceiling {ceil_db:.2f} dBTP before the +{gain_db:.2f} dB gain; reduction max {red.max():.2f} dB, {len(ev)} events over 0.3 dB: "
          + ", ".join(f"{a / SR:.2f}s -{m:.1f}dB" for a, b, m in ev[:14]))
    peak = np.abs(mix).max()
    stems = EP / "out" / "stems"; stems.mkdir(exist_ok=True)
    for name, x in (("voice", vo[None, :]), ("sfx", sfx_stem), ("sfx_hits", hits_stem), ("music", music_stem)):
        if x is not None:
            M.wav16(stems / f"{name}.wav", x)
    (EP / "out" / "stems" / "hero.json").write_text(json.dumps({"hero_times": ht}), encoding="utf-8")
    level["voice_over_sfx_final"] = sfx_sparse.voice_over_sfx(vo[None, :], hits_stem, SR)     # on the stems as written (the voice after its limiter)
    write_pcm(out, mix)
    (EP / "out" / "sfx_cues.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    (EP / "out" / "sound_report.json").write_text(json.dumps({**(M.SPARSE_REPORT or {"profile": "dense"}), "episode": EP.name, "level": level, "resound": getattr(M, "RESOUND", None)}, indent=1), encoding="utf-8")
    print("S5 voice over effects (stems as written): " + (", ".join(f"{k} {v:.1f}" if isinstance(v, float) else f"{k} {v}" for k, v in level["voice_over_sfx_final"].items()) if level["voice_over_sfx_final"] else "n/a"))
    sfx_rms = float(np.sqrt((sfx_stem ** 2).mean())); vo_rms = float(np.sqrt((vo ** 2).mean()))
    print(f"{len(report)} cues ({sum(1 for r in report if r['hero'])} hero); SFX stem {20*np.log10(sfx_rms+1e-9):.1f} dB RMS vs voice {20*np.log10(vo_rms+1e-9):.1f} dB RMS "
          f"(= {20*np.log10(sfx_rms/vo_rms):.1f} dB); mix peak {20*np.log10(peak+1e-9):.1f} dBFS; voice peak {20*np.log10(np.abs(vo).max()):.1f} dBFS")
    # stage 2: the limited mix is measured again and normalised with a LINEAR gain (the peaks fit, so ffmpeg stays in linear mode)
    j = loudnorm_stats(out)
    gain_db = LUFS_T - float(j["input_i"])
    print(f"loudnorm: input {j['input_i']} LUFS (LRA {j['input_lra']}), true peak {j['input_tp']} dBTP -> gain {gain_db:+.2f} dB, peak after {float(j['input_tp']) + gain_db:+.2f} dBTP")
    def linear_pass(measured_i):
        af = (f"loudnorm=I=-14:TP=-1.0:LRA=11:measured_I={measured_i:.2f}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
              f"measured_thresh={j['input_thresh']}:linear=true:print_format=json")
        r = subprocess.run(["ffmpeg", "-hide_banner", "-y", "-i", str(out), "-af", af, "-ar", str(SR), str(EP / "out" / "mix.wav")], capture_output=True, text=True, check=True).stderr
        return json.loads(r[r.rindex("{"): r.rindex("}") + 1])
    j2 = linear_pass(float(j["input_i"]))
    if abs(float(j2["target_offset"])) > 0.02:          # its own output landed off the target (-13.92 -> offset -0.08): shift the measured value by that much and run once more
        j2 = linear_pass(float(j["input_i"]) - float(j2["target_offset"]))
    print(f"final pass: {j2['normalization_type']} mode, output {j2['output_i']} LUFS, true peak {j2['output_tp']} dBTP, LRA {j2['output_lra']}")
    if j2["normalization_type"] != "linear":
        print("ERROR: loudnorm fell back to dynamic mode; lower the hero cues or the limiter target"); return 3
    print("wrote out/mix.wav")
    return 0


if __name__ == "__main__":
    sys.exit(M.dry_run() if "--dry" in sys.argv else render())
