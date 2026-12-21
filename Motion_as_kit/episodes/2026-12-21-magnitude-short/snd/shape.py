"""Shapes the stems of the Magnitude Short's mix (audio helper): run between analysis/sfx_mix.py and snd/protect.py (snd/remix.py does it). The same step as the video's, tuned for the Short.

Round-1 sound critic (21 Dec) on the Short: the bed was the wrong SHAPE (68 % of its energy under 250 Hz vanishes on a phone speaker, 2.3 % at 1-4 kHz), the voice hiss-weighted (2-5 kHz 22 dB under its
body, the siblings 12-14 dB), the form did not move the bed (3.5 dB spread over the sections) and the call to action was the quietest part (-26 LUFS against -14). What this does, on the stems
(voice, sfx, music) as sfx_mix wrote them:

  voice  presence +3 dB at 3 kHz, -2.5 dB at 250 Hz (box), -3 dB shelf above 7 kHz (the hiss), then a word leveller (every word of data/lyrics.json more than 3 dB under the median word is lifted
         toward it, never more than +4.5 dB, 25 ms ramps, words only) and a look-ahead peak limiter on the voice alone (ceiling -6.5 dBFS) so the master's limiter works on the cues, not on the speech
  music  high-pass 100 Hz (the sub that a phone cannot play), +6 dB shelf above 1.5 kHz (hats, vinyl, the air the tonal part never had), side +40 %, a section arc in dB (drops up, breakdowns down,
         0.15 s ramps on the bar lines) and the call to action lifted (BOOST: +3 dB over the outro, raised-cosine ramps; no speech there)
  sfx    no reverb: a newsroom is a dry room (--room switches the video's library room on)

Writes out/stems/{voice,sfx,music}.wav and out/mix_raw.wav (= their sum) and out/shape.json (what it did).   python snd/shape.py [--room] [--no-level]
"""
import argparse, json, sys, wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import decode, SR, EP, KIT  # noqa: E402
import synth_lib as L  # noqa: E402  (analysis/ is on the path through measure.py)

VOICE_EQ = [("peak", 3000.0, 0.8, 4.5), ("peak", 250.0, 1.0, -2.5), ("hs", 7000.0, 0.7, -3.0)]
VOICE_CEIL = -6.5
MUSIC_EQ = [("hp", 100.0, 0.7071, 0.0), ("hs", 1500.0, 0.7, 6.0)]
SIDE = 1.4
ARC = {"breakdown": -1.0, "drop": 0.3}                    # by section kind; drop2 is set by order below
ARC_DROP2 = [0.7, 0.7]
BOOST = [(27.9, 30.0, 3.0, 0.25), (5.99, 6.33, 4.0, 0.04), (19.0, 19.13, 4.0, 0.04)]   # (from s, to s, dB, ramp s): the subscribe call is the quietest part of the piece; the two true voice gaps (after "Not here." and before "77") get the bed back
ROOM = dict(rt60=0.5, predelay=0.010, damp_hz=4500.0, hi_rt=0.5, seed=11, size=0.8, send_hp=250.0)
ROOM_SFX, ROOM_VOICE = 0.06, 0.03
LEVEL_UNDER, LEVEL_CAP, LEVEL_RAMP = 3.0, 4.5, 0.025


def wav16(path, x):
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(np.ascontiguousarray(pcm).tobytes())


def rms(x):
    return float(np.sqrt(np.mean(np.asarray(x, np.float64) ** 2)) + 1e-12)


def level_words(vo, words):
    """lift the words that sit more than LEVEL_UNDER dB under the median word level; returns the shaped voice and the list of lifts"""
    lv = []
    for w in words:
        i0, i1 = int(w["start"] * SR), int(w["end"] * SR)
        lv.append(20 * np.log10(rms(vo[i0:i1]) + 1e-9) if i1 - i0 > 480 else None)
    med = float(np.median([v for v in lv if v is not None]))
    gdb = np.zeros(len(vo))
    lifts = []
    r = int(LEVEL_RAMP * SR)
    for w, v in zip(words, lv):
        if v is None or v >= med - LEVEL_UNDER:
            continue
        d = min(LEVEL_CAP, (med - LEVEL_UNDER) - v)
        i0, i1 = max(0, int(w["start"] * SR) - r), min(len(vo), int(w["end"] * SR) + r)
        if i1 <= i0:
            continue
        shape = np.ones(i1 - i0)
        k = min(r, (i1 - i0) // 2)
        shape[:k] = 0.5 - 0.5 * np.cos(np.pi * np.arange(k) / k)
        shape[-k:] = shape[:k][::-1]
        gdb[i0:i1] = np.maximum(gdb[i0:i1], d * shape)
        lifts.append((round(w["start"], 2), w["w"], round(d, 1)))
    return vo * 10 ** (gdb / 20), lifts, med


def section_arc(n, sections):
    gdb = np.zeros(n)
    d2 = 0
    pts = []
    for s in sections:
        if s["kind"] == "drop2":
            a = ARC_DROP2[min(d2, len(ARC_DROP2) - 1)]
            d2 += 1
        else:
            a = ARC.get(s["kind"], ARC.get(s["name"], 0.0))
        pts.append((s["start"], a))
    t = np.arange(n) / SR
    for i, (t0, a) in enumerate(pts):
        prev = pts[i - 1][1] if i else a
        k = np.clip((t - (t0 - 0.075)) / 0.15, 0, 1)
        k = 0.5 - 0.5 * np.cos(np.pi * k)
        gdb = np.where(t >= t0 - 0.075, prev + (a - prev) * k, gdb)
    return gdb, pts


def boost_curve(n, windows, ramp=0.25):
    """a gain in dB that is `db` inside each window (from, to, db[, ramp s]) with raised-cosine ramps on both sides (the ramps lie inside the window)"""
    gdb = np.zeros(n)
    t = np.arange(n) / SR
    for w in windows:
        t0, t1, d = w[:3]
        r = w[3] if len(w) > 3 else ramp
        k_in = 0.5 - 0.5 * np.cos(np.pi * np.clip((t - t0) / r, 0, 1))
        k_out = 0.5 - 0.5 * np.cos(np.pi * np.clip((t1 - t) / r, 0, 1))
        gdb = np.maximum(gdb, d * np.minimum(k_in, k_out))
    return gdb


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--room", action="store_true")
    ap.add_argument("--no-level", action="store_true")
    a = ap.parse_args()
    st = EP / "out" / "stems"
    vo = decode(st / "voice.wav", 1)[0].astype(np.float64)
    # the 24 kHz WAV of the voice is the same signal without the lossy generation of the 192 kbps MP3 that sfx_mix decodes: swap it in at the stem's own level
    wavp = EP / "audio" / "voiceover.wav"
    if wavp.exists():
        wav = decode(wavp, 1)[0].astype(np.float64)
        m_ = min(len(vo), len(wav))
        k_ = rms(vo[:m_]) / rms(wav[:m_])
        vo = np.pad(wav[:m_] * k_, (0, len(vo) - m_))
    sf = decode(st / "sfx.wav", 2).astype(np.float64)
    mu = decode(st / "music.wav", 2).astype(np.float64)
    n = min(len(vo), sf.shape[1], mu.shape[1])
    vo, sf, mu = vo[:n], sf[:, :n], mu[:, :n]
    ly = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
    words = [w for l in ly for w in l["words"]]
    info = {}
    # voice
    for kind, fc, q, g in VOICE_EQ:
        vo = L.filt(vo, kind, fc, q, g)
    if not a.no_level:
        vo, lifts, med = level_words(vo, words)
        info["voice_leveller"] = {"median_word_db": round(med, 1), "words_lifted": len(lifts), "lifts": lifts}
    from master import limiter  # noqa: E402  (the master's look-ahead peak limiter, here on the voice alone)
    vo2, gr = limiter(vo[None, :], VOICE_CEIL, look_ms=3, rel_ms=60.0)
    vo = vo2[0]
    info["voice_limiter"] = {"ceiling_dbfs": VOICE_CEIL, "max_reduction_db": round(gr, 2)}
    # music
    for kind, fc, q, g in MUSIC_EQ:
        mu = L.filt(mu, kind, fc, q, g)
    m, s = (mu[0] + mu[1]) / 2, (mu[0] - mu[1]) / 2 * SIDE
    mu = np.stack([m + s, m - s])
    meta = json.loads((EP / "audio" / "music_meta.json").read_text(encoding="utf-8"))
    gdb, pts = section_arc(n, meta["sections"])
    gdb = gdb + boost_curve(n, BOOST)
    mu = mu * (10 ** (gdb / 20))[None, :]
    info["music_arc_db"] = [(round(t0, 2), a_) for t0, a_ in pts]
    info["music_boost"] = BOOST
    if a.room:
        r_sfx = L.reverb(sf, wet=ROOM_SFX, wet_only=True, **ROOM)[:, :n]
        r_vo = L.reverb(vo, wet=ROOM_VOICE, wet_only=True, **ROOM)[:, :n]
        sf = sf + r_sfx + r_vo
        info["room"] = {**ROOM, "sfx_wet": ROOM_SFX, "voice_wet": ROOM_VOICE}
    wav16(st / "voice.wav", vo[None, :])
    wav16(st / "sfx.wav", sf)
    wav16(st / "music.wav", mu)
    wav16(EP / "out" / "mix_raw.wav", np.stack([vo, vo]) + sf + mu)
    (EP / "out" / "shape.json").write_text(json.dumps(info, indent=1), encoding="utf-8")
    print(f"shaped: voice EQ {VOICE_EQ}, leveller {info.get('voice_leveller', {}).get('words_lifted', 'off')} words, music EQ {MUSIC_EQ} side x{SIDE} boost {BOOST}, room {'on' if a.room else 'off'}")
    print(f"  stems rms dB: voice {20*np.log10(rms(vo)):.1f}  sfx {20*np.log10(rms(sf)):.1f}  music {20*np.log10(rms(mu)):.1f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
