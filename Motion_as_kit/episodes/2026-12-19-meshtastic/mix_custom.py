#!/usr/bin/env python3
"""mix_custom.py: the Meshtastic video's final mix = analysis/sfx_mix.py plus what the round-2 sound review asked for in the mixer itself:
  - the music ducks with a 300 ms release (the SFX keep the stock 180 ms), so the line gaps swell by ~6 dB instead of ~4 (the music's level and duck depth are set in sfx_cues.py);
  - a -3 dB bell at 200 Hz and at 2.5 kHz on the music (the voice pocket) and a -2 dB bell at 350 Hz on the voice (low-mid build-up under a male TTS voice);
  - a 1.5 ms fade-in on the tonal blips/pings/chimes (no click on the attack).
  RE-SOUND (22 Dec 2026, RUNBOOK section 18; the shipped version is mix_custom.dense.py): `import sfx_mix` already runs the cue sheet AND the sparse profile (M.CUES is the sparse list); this chain now
  also does what sfx_mix.main() does for the stock chain: the beds go to their own bus (not effects, not trimmed), the S5 trim (the whole effect stem, hero bodies included, comes down when the effects are not
  12 dB under the voice (median) / 6 dB (10th percentile)), out/stems/sfx_hits.wav (the effects without the beds) and out/sound_report.json. Voice, music, EQ, ducking and mastering are untouched.
  EPISODE=2026-12-19-meshtastic python3 episodes/2026-12-19-meshtastic/mix_custom.py     (writes out/mix.wav, out/mix_raw.wav, out/stems/*, out/sfx_cues.json, out/sound_report.json)
"""
import json, subprocess, sys, wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, lfilter, sosfilt

KIT = Path.home() / "hermes-run/Hermes/Motion_as_kit"
sys.path.insert(0, str(KIT / "analysis"))
import sfx_mix as M  # noqa: E402  (runs the episode's cue sheet: M.CUES, and its CONFIG overrides)
import sfx_sparse  # noqa: E402  (RUNBOOK section 18: voice_over_sfx / trim_needed_db for the S5 trim)

SR, EP, CONFIG, CUES = M.SR, M.EP, M.CONFIG, M.CUES
HERO = (5.755, 43.936, 73.936)   # the three reveals: their body layers (heavy_stamp, hull_knock) skip the voice ducker (round-2 A1: the ducker took 4-6 dB off the only part a phone can play)
HERO_BAND = np.vstack([butter(2, 110, "highpass", fs=M.SR, output="sos"), butter(2, 650, "lowpass", fs=M.SR, output="sos")])
HERO_LP = butter(2, 1200, "lowpass", fs=M.SR, output="sos")   # impact_large at a hero hit: its crack (1-4 kHz) sat on the word under it (round-2 A19), the thump stays
TUNED = {"radar_blip", "sonar_ping", "ui_ping", "ui_confirm", "ui_blip", "glass_chime_low", "glass_chime_mid", "glass_chime_high", "confirm_chime", "success_ding"}


def peaking(x, f0, gain_db, q):
    """RBJ peaking EQ on the last axis."""
    A = 10 ** (gain_db / 40); w0 = 2 * np.pi * f0 / SR; al = np.sin(w0) / (2 * q); c = np.cos(w0)
    b = np.array([1 + al * A, -2 * c, 1 - al * A]); a = np.array([1 + al / A, -2 * c, 1 - al / A])
    return lfilter(b / a[0], a / a[0], x, axis=-1).astype(np.float32)


def follow(env, rel_s, hop):
    """one-pole envelope follower at 5 ms steps (10 ms attack)"""
    a_att, a_rel = np.exp(-1 / (0.010 * SR)), np.exp(-1 / (rel_s * SR))
    sm = np.zeros_like(env); prev = 0.0
    for i in range(0, len(env), hop):
        e = float(env[i])
        coef = (a_att if e > prev else a_rel) ** hop
        prev = coef * prev + (1 - coef) * e
        sm[i:i + hop] = prev
    return sm


def main():
    n = int(M.DUR * SR)
    bus = np.zeros((2, n), np.float32)
    bus_nd = np.zeros((2, n), np.float32)
    bed_bus = np.zeros((2, n), np.float32)  # the beds (room tone, rolls, streams): not effects, not trimmed
    report = []
    for c in CUES:
        tk = M.takes(c["name"])
        x = tk[(c["take"] - 1) % len(tk)] if c["take"] else tk[c["k"] % len(tk)]
        x = M.resample(x, c["rate"])
        mode = c["mode"]
        if mode == "onset":
            x = x[M.onset(x):]
            if c["name"] in TUNED:
                x = x.copy(); k = min(len(x), int(0.0015 * SR)); x[:k] *= np.linspace(0, 1, k)
            start = c["t"]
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
            x = x.copy(); x[-fo:] *= np.linspace(1, 0, fo)
        g = 10 ** (c["db"] / 20)
        a = (c["pan"] + 1) * np.pi / 4
        i0 = int(round(start * SR)); j0 = max(0, -i0); i0 = max(0, i0)
        seg = x[j0:]; m = min(len(seg), n - i0)
        if m <= 0:
            continue
        seg = seg[:m]
        tgt = bed_bus if mode == "bed" else bus
        near_hero = any(abs(c["t"] - T) < 0.06 for T in HERO)
        if c["name"] in ("heavy_stamp", "hull_knock") and near_hero:
            tgt = bus_nd; seg = sosfilt(HERO_BAND, seg).astype(np.float32)   # only the 110-650 Hz body: no clank over the words (1-4 kHz) and no extra sub peak
        elif c["name"] == "impact_large" and near_hero:
            seg = sosfilt(HERO_LP, seg).astype(np.float32)
        tgt[0, i0:i0 + m] += seg * g * np.cos(a)
        tgt[1, i0:i0 + m] += seg * g * np.sin(a)
        report.append({**{k: c[k] for k in ("t", "name", "db", "pan", "rate", "mode")}, "start": round(start, 3), **({"length": c["length"]} if c.get("length") else {})})
    # the voice (a -2 dB bell at 350 Hz against the boxiness)
    vo = M.decode(EP / "audio" / "voiceover.mp3")[:n]
    vo = np.pad(vo, (0, n - len(vo)))
    vo = peaking(vo, 350, -2.0, 1.0)
    hop = int(0.005 * SR)
    env = np.sqrt(np.convolve(vo ** 2, np.ones(hop * 4) / (hop * 4), mode="same"))
    env = env / (np.percentile(env, 99) + 1e-9)
    sm_sfx, sm_mus = follow(env, 0.180, hop), follow(env, 0.300, hop)
    duck = 10 ** (-7 * np.clip(sm_sfx, 0, 1) / 20)
    # S5 (RUNBOOK section 18): where the voice speaks the effects sit >= 12 dB under it (median) and >= 6 dB at the 10th percentile; a louder stem is trimmed as a whole (hero bodies too), never raised
    level = {"median_min_db": sfx_sparse.VOICE_OVER_SFX_MEDIAN_DB, "p10_min_db": sfx_sparse.VOICE_OVER_SFX_P10_DB, "trim_db": 0.0}
    m_before = sfx_sparse.voice_over_sfx(vo[None, :], bus * duck[None, :] + bus_nd, SR)
    level["voice_over_sfx_before"] = m_before
    if not M.DENSE:
        need = min(sfx_sparse.trim_needed_db(m_before), 12.0)
        if need > 0:
            bus *= 10 ** (-need / 20)
            bus_nd *= 10 ** (-need / 20)
            level["trim_db"] = round(-need, 2)
            print(f"effects trimmed by {need:.1f} dB: voice over effects was {m_before['median']:.1f} dB (median) / {m_before['p10']:.1f} dB (10th percentile)")
        level["voice_over_sfx_after"] = sfx_sparse.voice_over_sfx(vo[None, :], bus * duck[None, :] + bus_nd, SR)
    hits_stem = bus * duck[None, :] + bus_nd
    bus = bus + bed_bus
    mix = bus * duck[None, :] + bus_nd + vo[None, :]
    mus = CONFIG["music"]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(EP / "audio" / mus["file"]), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    mu = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()[:, :n]
    mu = np.pad(mu, ((0, 0), (0, n - mu.shape[1])))
    mu = peaking(peaking(mu, 200, -3.0, 1.0), 2500, -3.0, 0.7)
    vo_db = 20 * np.log10(np.sqrt((vo[np.abs(vo) > 1e-4] ** 2).mean()) + 1e-9)
    m_db = 20 * np.log10(np.sqrt((mu ** 2).mean()) + 1e-9)
    gm = 10 ** ((vo_db + mus.get("db", -17) - m_db) / 20)
    fi, fo = int(mus.get("fade_in", 0.6) * SR), int(mus.get("fade_out", 1.8) * SR)
    ramp = np.ones(n, np.float32); ramp[:fi] = np.linspace(0, 1, fi); ramp[n - fo:] = np.linspace(1, 0, fo)
    mduck = 10 ** (-mus.get("duck", 8) * np.clip(sm_mus, 0, 1) / 20)
    music_stem = mu * (gm * ramp * mduck)[None, :]
    mix = mix + music_stem
    print(f"music {mus['file']}: {m_db:.1f} dB RMS, gain {20 * np.log10(gm):.1f} dB (db {mus.get('db')}), ducked {mus.get('duck')} dB under the voice")
    peak = np.abs(mix).max()
    if peak > 0.99:
        mix *= 0.99 / peak
    k = 0.99 / peak if peak > 0.99 else 1.0
    sd = EP / "out" / "stems"; sd.mkdir(exist_ok=True)
    for name, x in (("voice", vo[None, :]), ("sfx", bus * duck[None, :] + bus_nd), ("sfx_hits", hits_stem), ("music", music_stem)):
        M.wav16(sd / f"{name}.wav", x * k)
    out = EP / "out" / "mix_raw.wav"
    pcm = (np.clip(mix.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(out), "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(pcm.tobytes())
    (EP / "out" / "sfx_cues.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    sound_report = {**(M.SPARSE_REPORT or {"profile": "dense"}), "episode": EP.name, "level": level}
    (EP / "out" / "sound_report.json").write_text(json.dumps(sound_report, indent=1), encoding="utf-8")
    print(f"{len(report)} cues; SFX bus {20 * np.log10(np.sqrt(((bus + bus_nd) ** 2).mean()) + 1e-9):.1f} dB RMS vs voice {20 * np.log10(np.sqrt((vo ** 2).mean()) + 1e-9):.1f} dB RMS; mix peak {20 * np.log10(peak + 1e-9):.1f} dBFS")
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(out), "-af", "loudnorm=I=-14:TP=-2.0:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(meas[meas.rindex("{"): meas.rindex("}") + 1])
    af = (f"loudnorm=I=-14:TP=-2.0:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
          f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-af", af, "-ar", str(SR), str(EP / "out" / "mix.wav")], check=True)
    print(f"input {j['input_i']} LUFS -> -14 LUFS; wrote out/mix.wav")


if __name__ == "__main__":
    main()
