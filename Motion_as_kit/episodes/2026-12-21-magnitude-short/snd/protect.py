"""Per-word dialogue protection of the Magnitude Short's mix (audio helper): run between analysis/sfx_mix.py and snd/master.py (snd/remix.py does it).

The mixer's duck follows the voice's AMPLITUDE, so a quiet function word ('the', 'a', "it's") gets almost no duck: the voice's margin over the cues and the music in 300 Hz - 4 kHz falls to a few dB
in that word's window. Here the margin is MEASURED in every word's own window (voice stem against sfx + music stems) and wherever it is under FLOOR_DB the louder of the two (the cues or the music) has its
300 Hz - 4 kHz band taken down for that word only (raised-cosine ramps, never more than CAP_DB, a few passes): the bodies below 300 Hz (the stamps' knock, the kick) and the air above 4 kHz stay.
Writes out/stems/{sfx,music}.wav, out/mix_raw.wav (= voice + sfx + music again) and out/protect.json (every dip).

    python snd/protect.py [--floor 8.5] [--cap 10.0]
"""
import argparse, json, sys, wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import decode, SR, EP  # noqa: E402


def wav16(path, x):
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(np.ascontiguousarray(pcm).tobytes())


def edge(n, a, b, r):
    """1 inside [a, b] seconds, raised-cosine ramps of r seconds outside"""
    t = np.arange(n) / SR
    w = np.ones(n)
    w = np.where(t < a, 0.5 - 0.5 * np.cos(np.pi * np.clip((t - (a - r)) / r, 0, 1)), w)
    w = np.where(t > b, 0.5 + 0.5 * np.cos(np.pi * np.clip((t - b) / r, 0, 1)), w)
    return w


rms = lambda x: float(np.sqrt(np.mean(np.asarray(x, np.float64) ** 2)) + 1e-12)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--floor", type=float, default=8.5, help="dB: the voice over everything else in 800 Hz - 5 kHz, in every word's window")
    ap.add_argument("--cap", type=float, default=18.0, help="dB: the deepest dip of a band for one word (all passes together)")
    ap.add_argument("--passes", type=int, default=5)
    ap.add_argument("--pres-music", type=float, default=6.0, help="dB: extra duck of the music's 300 Hz - 4 kHz band whenever the voice is PRESENT, soft words included (the mixer's own duck follows the amplitude)")
    ap.add_argument("--pres-sfx", type=float, default=4.0, help="dB: the same for the cues' 300 Hz - 4 kHz band")
    ap.add_argument("--pres-lo", type=float, default=250.0, help="Hz: the presence duck only takes the voice's own body band, from here ...")
    ap.add_argument("--pres-hi", type=float, default=2000.0, help="Hz: ... to here (its 2-5 kHz is ~22 dB under its body, so the bed and the cues keep their upper mids and their air)")
    ap.add_argument("--keep-sfx", default="", help="comma list of word start times (s): the cues are never dipped in these words (a payoff cue that lands on them, e.g. the till ding on 77)")
    a = ap.parse_args()
    keep = [float(x) for x in a.keep_sfx.split(",") if x.strip()]
    st = EP / "out" / "stems"
    vo = decode(st / "voice.wav", 1)[0].astype(np.float64)
    sf = decode(st / "sfx.wav", 2).astype(np.float64)
    mu = decode(st / "music.wav", 2).astype(np.float64)
    n = min(len(vo), sf.shape[1], mu.shape[1])
    vo, sf, mu = vo[:n], sf[:, :n], mu[:, :n]
    ly = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
    words = [w for l in ly for w in l["words"]]
    cut = butter(2, [300.0, 6000.0], "bp", fs=SR, output="sos")              # the band that is dipped (covers the measured band)
    mea = butter(4, [800.0, 5000.0], "bp", fs=SR, output="sos")              # the band the margin is measured in
    v_mea = sosfiltfilt(mea, vo)
    gs, gm = np.ones(n), np.ones(n)
    dips = {}
    # presence duck: the voice's level in dB mapped to 0..1 (none under -42 dB re its 99th percentile, full above -22 dB), attack 8 ms, hold 130 ms, release 380 ms
    hop = int(0.01 * SR)
    nb = n // hop
    lev = np.array([rms(vo[i * hop:(i + 1) * hop]) for i in range(nb)])
    ref = np.percentile(lev, 99)
    pres = np.clip((20 * np.log10(lev / ref + 1e-9) + 42.0) / 20.0, 0, 1)
    held = np.zeros(nb); cur = 0.0; hold = 0
    for i in range(nb):
        if pres[i] >= cur:
            cur = cur + (pres[i] - cur) * (1 - np.exp(-hop / (0.008 * SR))); hold = int(0.13 / 0.01)
        elif hold > 0:
            hold -= 1
        else:
            cur = cur * np.exp(-hop / (0.38 * SR))
        held[i] = cur
    pcurve = np.interp(np.arange(n), (np.arange(nb) + 0.5) * hop, held)
    # the presence duck only takes the voice's own body band (250 Hz - 2 kHz by default); the per-word dips below still work on the whole 300 Hz - 6 kHz band
    pb = butter(2, [a.pres_lo, a.pres_hi], "bp", fs=SR, output="sos")
    sf = sf + sosfiltfilt(pb, sf, axis=-1) * (10 ** (-a.pres_sfx * pcurve / 20) - 1)[None, :]
    mu = mu + sosfiltfilt(pb, mu, axis=-1) * (10 ** (-a.pres_music * pcurve / 20) - 1)[None, :]
    s_mid, m_mid = sosfiltfilt(cut, sf, axis=-1), sosfiltfilt(cut, mu, axis=-1)
    s_rest, m_rest = sf - s_mid, mu - m_mid
    for p in range(a.passes):
        sf2, mu2 = s_rest + s_mid * gs[None, :], m_rest + m_mid * gm[None, :]
        s_mea, m_mea = sosfiltfilt(mea, sf2.mean(axis=0)), sosfiltfilt(mea, mu2.mean(axis=0))
        todo, worst = 0, 99.0
        for w in words:
            i0, i1 = int(w["start"] * SR), int(min(w["end"], w["start"] + 0.5) * SR)
            if i1 - i0 < 480:
                continue
            ev, es, em = rms(v_mea[i0:i1]), rms(s_mea[i0:i1]), rms(m_mea[i0:i1])
            margin = 20 * np.log10(ev / rms(s_mea[i0:i1] + m_mea[i0:i1]))
            worst = min(worst, margin)
            if margin >= a.floor:
                continue
            key = f"{w['w']}@{w['start']:.2f}"
            side = "sfx" if es >= em else "music"
            if side == "sfx" and any(abs(w["start"] - kt) < 0.015 for kt in keep):
                continue
            done = dips.get(key + " " + side, 0.0)
            d = min(a.cap - done, a.floor - margin + 0.5)                   # compounding: each pass takes the missing dB off on top of the dips already made, up to the cap in total
            if d <= 0.05:
                continue
            fade = 1 - (1 - 10 ** (-d / 20)) * edge(n, w["start"] - 0.01, w["end"] + 0.02, 0.015)
            if side == "sfx":
                gs = gs * fade
            else:
                gm = gm * fade
            dips[key + " " + side] = round(done + d, 1)
            todo += 1
        print(f"pass {p}: weakest word margin {worst:.1f} dB, {todo} words dipped")
        if not todo:
            break
    sf2, mu2 = s_rest + s_mid * gs[None, :], m_rest + m_mid * gm[None, :]
    wav16(st / "sfx.wav", sf2)
    wav16(st / "music.wav", mu2)
    wav16(EP / "out" / "mix_raw.wav", np.stack([vo, vo]) + sf2 + mu2)
    (EP / "out" / "protect.json").write_text(json.dumps({"floor_db": a.floor, "cap_db": a.cap, "dips_db": dips}, indent=1), encoding="utf-8")
    print(f"{len(dips)} dips; out/mix_raw.wav rebuilt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
