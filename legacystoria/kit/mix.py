"""Voice chain, music ducked under it, sparse effects, and the master: -14 LUFS with true peak <= -1 dBTP.

    .venv/bin/python kit/mix.py <ep>
Writes work/<ep>/mix.wav (with the original music) and work/<ep>/mix_nomusic.wav (voice and effects only).

The voice is clearly on top everywhere (owner, 23 Dec): while anyone speaks, no melody in the speech band (the leads
are cut above 650 Hz and the bed is dipped at 0.8-4.5 kHz) and the music sits far enough down that in 0.8-4 kHz the
voice leads it by 18 dB or more at the median and 12 dB or more 90 % of the time; in pauses the music comes back up
but stays 8 dB or more under the typical voice level."""
import argparse, json

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy.ndimage import find_objects, label, maximum_filter1d, minimum_filter1d
from scipy.signal import butter, resample_poly, sosfiltfilt

import synth as S
from common import ROOT, load_episode
from sfx import loudest

TARGET_LUFS = -14.0
CEILING_DB = -1.6  # leaves head-room for the AAC encode

HOLD = 0.2  # gaps shorter than this stay ducked, so the music never pumps between words
RAMP = 0.12  # seconds the music takes to come up after a phrase and to duck before the next
DROP_S = 2.5
SFX_UNDER, AMBIENCE_UNDER = 8.0, 24.0  # the loudest effects; the quiet bed under every scene

SPEECH_BAND = (800, 4000)
# under the voice, dB below it (targets with a little margin over the limits build.py checks)
MEDIAN_TARGET, BAND_MEDIAN_TARGET, BAND_P10_TARGET = 14.5, 20.0, 13.0
PAUSE_LEVEL, PAUSE_MARGIN = 10.0, 9.0  # pauses: mean full-band level; loudest window, full and speech band
BED_DIP, LEAD_GAIN, LEAD_CUTOFF = 14.0, -6.0, 650  # the under-voice version of the score


def db(x: float) -> float:
    return 10 ** (x / 20)


def band(x: np.ndarray, lo: float | None, hi: float | None, order: int = 4) -> np.ndarray:
    """Zero-phase band-pass (lo, hi), low-pass (hi only) or high-pass along the last axis."""
    if lo and hi:
        sos = butter(order, [lo, hi], "bandpass", fs=S.SR, output="sos")
    else:
        sos = butter(order, hi or lo, "lowpass" if hi else "highpass", fs=S.SR, output="sos")
    return sosfiltfilt(sos, x, axis=-1)


def compress(x: np.ndarray, threshold: float, ratio: float, attack: float, release: float) -> np.ndarray:
    """Feed-forward RMS compressor (mono)."""
    hop = 64
    frames = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, mode="same")[::hop] + 1e-12)
    level = 20 * np.log10(frames + 1e-9)
    over = np.maximum(0, level - threshold)
    target = -over * (1 - 1 / ratio)
    gain = np.empty_like(target)
    g = 0.0
    ka, kr = np.exp(-hop / (attack * S.SR)), np.exp(-hop / (release * S.SR))
    for i, t in enumerate(target):
        k = ka if t < g else kr
        g = k * g + (1 - k) * t
        gain[i] = g
    full = np.interp(np.arange(len(x)), np.arange(len(gain)) * hop, gain)
    return x * 10 ** (full / 20)


def voice_chain(v: np.ndarray) -> np.ndarray:
    v = S.filt(v, "highpass", 75, 3)
    v = v - 0.25 * S.filt(v, "bandpass", [180, 380])      # less mud
    v = v + 0.30 * S.filt(v, "bandpass", [2500, 5000])    # presence
    v = v + 0.15 * S.filt(v, "highpass", 8000)            # air
    v = compress(v / (np.max(np.abs(v)) + 1e-9), -30, 2.0, 0.004, 0.09)  # quiet syllables up, so none sink
    v = compress(v / (np.max(np.abs(v)) + 1e-9), -20, 2.6, 0.008, 0.12)
    meter = pyln.Meter(S.SR)
    return v * db(-16.0 - meter.integrated_loudness(v))


def speech_activity(v: np.ndarray) -> np.ndarray:
    """0..1 envelope of the voice: fast to duck, slow to release."""
    hop = 480
    n = -(-len(v) // hop)  # ceil: every frame has at least one sample
    rms = np.array([np.sqrt(np.mean(v[i * hop:(i + 1) * hop + 480] ** 2) + 1e-12) for i in range(n)])
    act = np.clip((20 * np.log10(rms) + 42) / 14, 0, 1)
    # look ahead 60 ms so the music is already down when a word starts
    act = np.maximum(act, np.concatenate([act[6:], np.zeros(6)]))
    out = np.empty_like(act)
    g = 0.0
    for i, a in enumerate(act):
        g = g + (a - g) * (0.55 if a > g else 0.06)
        out[i] = g
    return np.interp(np.arange(len(v)), np.arange(n) * hop, out)


def windows(x: np.ndarray, win: float = 0.1, hop: float = 0.05) -> np.ndarray:
    """RMS level in dB of `x` (mono or stereo) in windows of `win` seconds."""
    p = np.mean(np.atleast_2d(x) ** 2, axis=0)
    w, h = int(win * S.SR), int(hop * S.SR)
    c = np.concatenate([[0.0], np.cumsum(p)])
    a = np.arange(0, len(p) - w + 1, h)
    return 10 * np.log10(np.maximum(0, c[a + w] - c[a]) / w + 1e-12)


def open_envelope(words: list[tuple[float, float]], n: int) -> np.ndarray:
    """1 where the music comes up (before the voice, in pauses of HOLD or more, after it), 0 while it speaks, with a
    quick smooth fade each way."""
    regions: list[list[float]] = []
    for s, e in words:
        if regions and s - regions[-1][1] < HOLD:
            regions[-1][1] = max(regions[-1][1], e)
        else:
            regions.append([s, e])
    t = np.arange(n) / S.SR
    o = np.ones(n)
    for s, e in regions:
        down = np.clip((s - 0.04 - t) / RAMP, 0, 1)
        up = np.clip((t - e - 0.04) / RAMP, 0, 1)
        o = np.minimum(o, np.maximum(down, up))
    return 0.5 - 0.5 * np.cos(np.pi * o)


def pause_windows(words: list[tuple[float, float]], centre: np.ndarray) -> np.ndarray:
    """The 100 ms windows where no one speaks: the lead-in, the tail and every gap between words."""
    spoken = np.zeros(len(centre), bool)
    for s, e in words:
        spoken |= (centre >= s - 0.05) & (centre <= e + 0.05)  # a window touching a word counts as spoken
    return ~spoken


def under_voice(bed: np.ndarray, lead: np.ndarray) -> np.ndarray:
    """The score while someone speaks: the bed dipped where speech lives, the melody kept only below it."""
    bed = bed - (1 - db(-BED_DIP)) * band(bed, 800, 4500)
    return bed + band(lead, None, LEAD_CUTOFF, 6) * db(LEAD_GAIN)


def typical_voice(voice_db: np.ndarray, centre: np.ndarray, words) -> tuple[np.ndarray, float]:
    """Which windows are inside a word, and the typical voice level (dB) there."""
    spoken = np.zeros(len(centre), bool)
    for s, e in words:
        spoken |= (centre >= s) & (centre <= e)
    return spoken, 10 * np.log10(np.mean(10 ** (voice_db[spoken] / 10)))


def cap_peaks(music: np.ndarray, full_max: float, band_max: float) -> np.ndarray:
    """Turn down only the windows where the score (a drum hit, say) rises above these levels, full or speech band."""
    over = np.maximum(windows(music) - full_max, windows(band(music, *SPEECH_BAND)) - band_max)
    cut = maximum_filter1d(np.maximum(0, over), 3)  # the neighbours too, so every sample of a loud window gets its cut
    centre = np.arange(len(cut)) * 0.05 + 0.05
    return music * 10 ** (-np.interp(np.arange(music.shape[-1]) / S.SR, centre, cut) / 20)


def speech_levels(voice: np.ndarray, music: np.ndarray, words, lead_part: np.ndarray | None = None) -> dict:
    """How far the music is under the voice (dB), full band and speech band, while speaking and in pauses."""
    voice_db, voice_band = windows(voice), windows(band(voice, *SPEECH_BAND))
    m, mb = windows(music), windows(band(music, *SPEECH_BAND))
    centre = np.arange(len(voice_db)) * 0.05 + 0.05
    spoken, v_typ = typical_voice(voice_db, centre, words)
    speaking = spoken & (voice_db > v_typ - 20)
    paused = pause_windows(words, centre)
    d, db_band = voice_db[speaking] - m[speaking], voice_band[speaking] - mb[speaking]
    out = {"median": round(float(np.median(d)), 1), "p10": round(float(np.percentile(d, 10)), 1),
           "speech_median": round(float(np.median(db_band)), 1), "speech_p10": round(float(np.percentile(db_band, 10)), 1),
           "pauses": round(float(v_typ - np.max(m[paused])), 1) if paused.any() else None,
           "speech_pauses": round(float(np.median(voice_band[speaking]) - np.max(mb[paused])), 1) if paused.any() else None,
           "pause_level": round(float(v_typ - 10 * np.log10(np.mean(10 ** (m[paused] / 10)))), 1) if paused.any() else None}
    if lead_part is not None:  # melody notes in 1-4 kHz while anyone speaks
        lv = windows(band(lead_part, 1000, 4000))
        vm = windows(band(voice, 1000, 4000))
        out["melody_1_4k"] = round(float(np.median(vm[speaking]) - np.percentile(lv[speaking], 98)), 1)
    return out


def music_under_voice(bed: np.ndarray, lead: np.ndarray, voice: np.ndarray, words: list[tuple[float, float]],
                      v_rms_db: float, eq: bool = True):
    """Mix the score: far under the speech band while the voice speaks, up in each pause (each opening gets its own
    gain). Returns the ducked music and the measured levels (speech_levels)."""
    n = len(voice)
    o = open_envelope(words, n)
    full = bed + lead
    under = under_voice(bed, lead) if eq else full
    voice_db, voice_band = windows(voice), windows(band(voice, *SPEECH_BAND))
    centre = np.arange(len(voice_db)) * 0.05 + 0.05
    spoken, v_typ = typical_voice(voice_db, centre, words)
    speaking = spoken & (voice_db > v_rms_db - 20)
    v_band = float(np.median(voice_band[speaking]))
    under_db, under_band = windows(under), windows(band(under, *SPEECH_BAND))
    g_under = 0.0
    d, dbd = voice_db[speaking] - under_db[speaking], voice_band[speaking] - under_band[speaking]
    g_under += min(np.median(d) - MEDIAN_TARGET, np.median(dbd) - BAND_MEDIAN_TARGET, np.percentile(dbd, 10) - BAND_P10_TARGET)
    full_db, full_band = windows(full), windows(band(full, *SPEECH_BAND))
    paused = pause_windows(words, centre)
    openings = find_objects(label(o > 0)[0])
    gain = np.full(n, g_under)
    for (k,) in openings:
        inside = paused & (centre * S.SR >= k.start) & (centre * S.SR < k.stop)
        if not inside.any():
            continue
        mean = 10 * np.log10(np.mean(10 ** (full_db[inside] / 10)))
        g_open = min(v_rms_db - PAUSE_LEVEL - mean, v_rms_db - PAUSE_MARGIN - np.max(full_db[inside]),
                     v_band - PAUSE_MARGIN - np.max(full_band[inside]), g_under + 24)
        gain[k] = g_under + o[k] * (g_open - g_under)
    music = (under * (1 - o) + full * o) * 10 ** (gain / 20)
    music = cap_peaks(music, v_typ - PAUSE_MARGIN, v_band - PAUSE_MARGIN)
    lead_part = (band(lead, None, LEAD_CUTOFF, 6) * db(LEAD_GAIN) if eq else lead) * (1 - o) * db(g_under)
    return music, speech_levels(voice, music, words, lead_part)


def limit(x: np.ndarray, ceiling_db: float) -> np.ndarray:
    """Look-ahead true-peak limiter (4x oversampled detection)."""
    c = db(ceiling_db)
    up = resample_poly(x, 4, 1, axis=1)
    peak = np.max(np.abs(up), axis=0)
    need = np.minimum(1.0, c / (peak + 1e-12))
    need = need[: (len(need) // 4) * 4].reshape(-1, 4).min(axis=1)
    look = int(0.004 * S.SR)
    need = minimum_filter1d(need, size=2 * look + 1)
    g = np.empty_like(need)
    cur = 1.0
    kr = np.exp(-1 / (0.06 * S.SR))
    for i, n in enumerate(need):
        cur = n if n < cur else kr * cur + (1 - kr) * n
        g[i] = cur
    smooth = np.convolve(g, np.ones(look) / look, mode="same")
    g = np.minimum(g, smooth)
    n = x.shape[1]
    g = np.pad(g, (0, max(0, n - len(g))), mode="edge")[:n]
    return x * g


def master(x: np.ndarray) -> tuple[np.ndarray, float, float]:
    meter = pyln.Meter(S.SR)
    gain = TARGET_LUFS - meter.integrated_loudness(x.T)
    for _ in range(4):
        y = limit(x * db(gain), CEILING_DB)
        lufs = meter.integrated_loudness(y.T)
        if abs(lufs - TARGET_LUFS) < 0.15:
            break
        gain += TARGET_LUFS - lufs
    tp = 20 * np.log10(np.max(np.abs(resample_poly(y, 4, 1, axis=1))) + 1e-12)
    return y, lufs, tp


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    a = ap.parse_args()
    d, ep = load_episode(a.episode)
    work = ROOT / "work" / ep["id"]
    voice, sr = sf.read(work / "vo.wav", dtype="float64")
    assert sr == S.SR
    n = len(voice)
    voice = voice_chain(voice)
    act = speech_activity(voice)

    def load(name):
        x, sr = sf.read(work / name, dtype="float64")
        assert sr == S.SR
        x = x.T
        return np.pad(x, ((0, 0), (0, max(0, n - x.shape[1]))))[:, :n]

    music, lead = load("music.wav"), load("sfx.wav") * 0
    sfx = load("sfx.wav")
    if (work / "music_lead.wav").exists():
        lead = load("music_lead.wav")
    meter = pyln.Meter(S.SR)
    ref = db(-18.0 - meter.integrated_loudness((music + lead).T))
    music, lead = music * ref, lead * ref
    cfg = ep.get("mix", {})
    vst = np.vstack([voice, voice])
    speaking = act > 0.6
    v_rms = np.sqrt(np.mean(voice[speaking] ** 2))
    v_rms_db = 20 * np.log10(v_rms)
    timeline = json.loads((work / "timeline.json").read_text(encoding="utf-8"))
    words = [(w["s"], w["e"]) for l in timeline["lines"] for w in l["words"]]
    info = work / "music_info.json"
    volume_only = info.exists() and json.loads(info.read_text(encoding="utf-8")).get("volume_only")
    music, levels = music_under_voice(music, lead, voice, words, v_rms_db, eq=not volume_only)
    # effects: sfx.py puts the loudest effects at -20 dBFS and each other one 0 to 4 dB below; here -20 lands 8 dB
    # under the voice, so every effect is 8 to 12 dB under it
    sfx_gain = db(v_rms_db - SFX_UNDER + 20)
    cue_levels = [c.get("level_db", 0.0) for c in json.loads((work / "sfx_cues.json").read_text(encoding="utf-8"))]
    amb = load("ambience.wav")
    amb_rms = np.sqrt(np.mean(amb ** 2))
    amb = amb * (db(v_rms_db - AMBIENCE_UNDER) / amb_rms) if amb_rms > 0 else amb
    effects = sfx * sfx_gain + amb
    with_music = vst + music + effects
    without = vst + effects
    report = {}
    for name, x in (("mix", with_music), ("mix_nomusic", without)):
        y, lufs, tp = master(x)
        sf.write(work / f"{name}.wav", y.T.astype(np.float32), S.SR, subtype="PCM_24")
        report[name] = {"lufs": round(float(lufs), 2), "true_peak_db": round(float(tp), 2)}
    report["music_under_voice_db"] = levels
    report["sfx_under_voice_db"] = [SFX_UNDER - max(cue_levels, default=0), SFX_UNDER - min(cue_levels, default=0)]
    report["sfx_bus_loudest_under_voice_db"] = round(float(v_rms_db - 20 * np.log10(loudest(sfx * sfx_gain) + 1e-12)), 1)
    (work / "mix_report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
