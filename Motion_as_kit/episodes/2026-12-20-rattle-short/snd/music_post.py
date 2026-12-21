"""Post chain of the Rattle Short's music (audio helper, round 2). audio/music_raw.wav stays EXACTLY what analysis/make_music.py renders from the episode.json
music block; this module turns it into the file the mixer reads (work/audio/music_mix.wav), at mix time, from data/events.json and data/lyrics.json, so a moved picture event moves its dip:

  1. phone EQ (SND-A3): -3 dB below 250 Hz (the low end a phone cannot play, and the voice's body), +3.5 dB over 500 Hz - 3 kHz so the blips, hats and the pad carry
  2. a pocket for the voice: while a phrase of lyrics.json is spoken the 1.2 kHz band is dipped 3 dB, and the 300 Hz - 4 kHz band follows the voice's level in dB (0.4 dB of extra duck per dB the
     voice is under its loud words, at most 8 dB: the mixer's own duck follows the amplitude and leaves the quiet function words almost unducked)
  3. width (SND-A8): the side signal above 500 Hz up 4 dB (the bass, kick and everything below 500 Hz stay centred; the correlation is measured by snd/report.py)
  4. an air gap before every hero hit (SND-A7): the music drops 7 dB for the 150 ms before CRASHED / BUILD REFUSED / PROOF and comes back over 120 ms after the hit
  5. the button rings longer (SND-A10): a gain ramp holds the decay of the last bar-line hit up by 6 dB so the last second still carries energy into the first typed letter

    python snd/music_post.py [--src audio/music_raw.wav] [--out work/audio/music_mix.wav] [--measure]
"""
import argparse, json, sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import measure as M  # noqa: E402
from measure import SR, EP, decode, band  # noqa: E402
import synth_lib as L  # noqa: E402   (the kit's biquads: measure.py puts analysis/ on the path)
import synth_space as SP  # noqa: E402

P = {
    "ls_hz": 250.0, "ls_db": -3.0,                                   # low shelf
    "bells": [(800.0, 0.9, 3.5), (2200.0, 0.9, 3.5)],                # (Hz, Q, dB): +3.5 dB from ~500 Hz to ~3 kHz
    "pocket_hz": 1200.0, "pocket_q": 0.5, "pocket_db": 3.0,          # a dynamic dip of this band while the voice speaks (word windows of lyrics.json), so the boost lives in the gaps and the hook
    "follow_k": 0.4, "follow_cap": 8.0,                              # extra duck of the music's 300 Hz - 4 kHz band that follows the voice's level in dB (see follow_curve)
    "hits": ["crash", "refused", "proof"],                           # events.json T keys that get an air gap before them
    "dip_db": 7.0, "dip_lead": 0.15, "dip_in": 0.008, "dip_release": 0.12,
    "ring_db": 6.0, "ring_from": 0.10, "ring_to": 0.55,              # seconds after the last bar line: the button's decay held up by ring_db at ring_to
    "side_db": 4.0, "side_corner": 500.0,
}


def eq(x):
    y = L.filt(x, "ls", P["ls_hz"], 0.7, P["ls_db"])
    for f, q, g in P["bells"]:
        y = L.filt(y, "peak", f, q, g)
    return y


def pocket(y, mask):
    if not P["pocket_db"]:
        return y
    dipped = L.filt(y, "peak", P["pocket_hz"], P["pocket_q"], -P["pocket_db"])
    return y * (1 - mask)[None, :] + dipped * mask[None, :]


def dip_curve(n, times, depth_db=None, lead=None, t_in=None, release=None):
    depth_db = P["dip_db"] if depth_db is None else depth_db
    lead = P["dip_lead"] if lead is None else lead
    t_in = P["dip_in"] if t_in is None else t_in
    release = P["dip_release"] if release is None else release
    g = np.ones(n)
    d = 10 ** (-depth_db / 20)
    for t in times:
        i0, i1, i2, i3 = (int(round(v * SR)) for v in (t - lead, t - lead + t_in, t, t + release))
        if i0 < 0 or i3 >= n:
            continue
        c = np.ones(n)
        c[i0:i1] = 1 - (1 - d) * (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, i1 - i0)))
        c[i1:i2] = d
        c[i2:i3] = d + (1 - d) * (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, i3 - i2)))
        g = np.minimum(g, c)
    return g


def ring_curve(n, t_button, t_end):
    """gain (1 .. +ring_db .. held) over the button's decay"""
    g = np.ones(n)
    a, b = int((t_button + P["ring_from"]) * SR), int((t_button + P["ring_to"]) * SR)
    if b <= a or a < 0 or b >= n:
        return g
    up = 10 ** (P["ring_db"] / 20)
    g[a:b] = 1 + (up - 1) * (np.linspace(0, 1, b - a) ** 1.3)
    g[b:] = up
    return g


def follow_curve(vo, k, cap_db, ref_pct=90.0):
    """A dB-domain follower of the voice: the louder the voice is under its own reference (the 90th percentile of its 30 ms level while it speaks), the further the mid band of the music
    goes down: k dB of extra duck per dB the voice is under the reference, capped at cap_db. The mixer's own duck follows the voice's AMPLITUDE (a quiet function word gets almost no duck), this one
    keeps the margin of the quiet words close to the margin of the loud ones. Returns the gain (linear, per sample) to apply to the music's 300 Hz - 4 kHz band."""
    n = len(vo)
    hop = int(0.005 * SR)
    w = int(0.03 * SR)
    p = np.convolve(vo.astype(np.float64) ** 2, np.ones(w) / w, mode="same")[::hop]
    lv = 10 * np.log10(p + 1e-12)
    speech = lv > -62.0
    ref = np.percentile(lv[speech], ref_pct)
    # fast attack (a word starts: the music is already down), slow release (a quiet word keeps the duck of the loud one before it for ~60 ms)
    sm = np.empty_like(lv)
    cur = lv[0]
    for i, v in enumerate(lv):
        cur = v if v < cur else cur + (v - cur) * (1 - np.exp(-hop / (0.06 * SR)))
        sm[i] = cur
    deficit = np.where(speech, np.clip(ref - sm, 0.0, 24.0), 0.0)
    gdb = -np.minimum(k * deficit, cap_db)
    return 10 ** (np.interp(np.arange(n), np.arange(len(gdb)) * hop, gdb) / 20)


def process(src, ev, meta=None, voice=None):
    x = decode(src, 2).astype(np.float64)
    n = x.shape[1]
    y = eq(x)
    if P["pocket_db"]:
        ly = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8")).get("lines", [])
        y = pocket(y, SP.voice_mask(SP.speech_windows_from_lyrics(ly), n, pre=0.03, post=0.12, attack=0.012, release=0.2))
    if P["follow_k"] and voice is not None:
        mid = band(y, 300.0, 4000.0, 2)
        y = (y - mid) + mid * follow_curve(np.pad(voice, (0, max(0, n - len(voice))))[:n], P["follow_k"], P["follow_cap"])[None, :]
    if P["side_db"]:
        y = SP.widen_ms(y, P["side_db"], P["side_corner"])
    T = ev["T"]
    y = y * dip_curve(n, [T[k] for k in P["hits"] if k in T])[None, :]
    last_bar = (meta or {}).get("last_bar_line")
    if last_bar:
        y = y * ring_curve(n, float(last_bar), n / SR)[None, :]
    y[:, -1] = 0.0
    return y


def build(src=None, out=None, ev=None, voice=None):
    src = Path(src or EP / "audio" / "music_raw.wav")
    out = Path(out or EP / "work" / "audio" / "music_mix.wav")
    ev = ev or json.loads((EP / "data" / "events.json").read_text(encoding="utf-8"))
    mp = EP / "audio" / "music_meta.json"
    meta = json.loads(mp.read_text(encoding="utf-8")) if mp.exists() else None
    y = process(src, ev, meta, voice)
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out), y.T.astype(np.float32), SR, subtype="FLOAT")
    return out


def response_db(freqs):
    """measured gain of the EQ at `freqs` (Hz): sine sweeps through eq()"""
    t = np.arange(SR) / SR
    res = []
    for f in freqs:
        s = np.sin(2 * np.pi * f * t)[None, :]
        y = eq(s)[0][SR // 4:]
        res.append(round(float(20 * np.log10(np.sqrt((y ** 2).mean()) / np.sqrt((s[0][SR // 4:] ** 2).mean()))), 2))
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=None)
    ap.add_argument("--out", default=None)
    ap.add_argument("--measure", action="store_true")
    a = ap.parse_args()
    if a.measure:
        fr = [60, 125, 250, 400, 500, 700, 1000, 1400, 2000, 3000, 4000, 6000, 10000]
        print(dict(zip(fr, response_db(fr))))
    else:
        print("wrote", build(a.src, a.out))
