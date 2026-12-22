"""RUNBOOK section 18, S9-S12 (owner, Tue 22 Dec 2026): background music never distracts.

While the voice speaks the music sits at least 20 dB under it (median) and 10 dB (10th percentile); in pauses at least 10 dB under the voice. The ducking
starts just before a sentence, holds through the gaps between words and sentences and opens slowly, so the bed never pumps. No lead under the voice
(analysis/make_music.py mutes the lead stem there). apply() takes the bed as it would play without any duck and returns it levelled and ducked;
measure() is what the voice>music gate of analysis/qa_audio.py checks."""
import numpy as np

SPEECH_MEDIAN_DB = 20.0
SPEECH_P10_DB = 10.0
PAUSE_UNDER_DB = 10.0
SPEAKING_DBFS = -45.0  # a 400 ms window of the voice above this is speech
ATTACK_S, HOLD_S, RELEASE_S = 0.25, 0.15, 0.6
BRIDGE_S = 0.8         # silences shorter than this inside the speech keep the music down
MIN_DUCK_DB = 6.0


def window_db(x, sr):
    """dB of the mean power of each 400 ms window, taken every 100 ms (channels averaged)."""
    x = np.atleast_2d(x)
    hop = sr // 10
    n = x.shape[1] // hop
    p = (x[:, : n * hop].astype(np.float64) ** 2).mean(axis=0).reshape(n, hop).mean(axis=1)
    c = np.concatenate([[0.0], np.cumsum(p)])
    return 10 * np.log10((c[4:] - c[:-4]) / 4 + 1e-20)


def measure(voice, music, sr):
    """{"median", "p10": voice minus music in the windows where the voice speaks; "pause": the voice's typical level minus the loud end (95th percentile)
    of the music in the other windows, None without pauses; "voice_db", "windows"}, or None for a voice without speech."""
    V, M = window_db(voice, sr), window_db(music, sr)
    n = min(len(V), len(M))
    V, M = V[:n], M[:n]
    speak = V > SPEAKING_DBFS
    if speak.sum() < 5:
        return None
    d = V[speak] - M[speak]
    ref = float(np.median(V[speak]))
    pause = ref - float(np.percentile(M[~speak], 95)) if (~speak).any() else None
    return {"median": float(np.median(d)), "p10": float(np.percentile(d, 10)), "pause": pause, "voice_db": ref, "windows": int(speak.sum())}


def ok(m):
    return m["median"] >= SPEECH_MEDIAN_DB and m["p10"] >= SPEECH_P10_DB and (m["pause"] is None or m["pause"] >= PAUSE_UNDER_DB)


def merge(spans, bridge=BRIDGE_S):
    out = []
    for a, b in sorted(spans):
        if out and a - out[-1][1] < bridge:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def speech_spans(voice, sr):
    """[start, end] seconds of speech in the voice (10 ms frames above SPEAKING_DBFS, short silences bridged)."""
    x = np.atleast_2d(voice).astype(np.float64).mean(axis=0)
    hop = sr // 100
    n = len(x) // hop
    db = 10 * np.log10((x[: n * hop] ** 2).reshape(n, hop).mean(axis=1) + 1e-20)
    on = np.flatnonzero(db > SPEAKING_DBFS)
    return merge([(i * hop / sr, (i + 1) * hop / sr) for i in on])


def duck_curve(n, sr, spans):
    """0..1 per sample: 1 during speech, a ramp down of ATTACK_S before it, HOLD_S then RELEASE_S after it (linear in dB once multiplied by the duck)."""
    s = np.zeros(n, np.float32)
    for a, b in spans:
        a0, b0 = a - ATTACK_S, b + HOLD_S + RELEASE_S
        i0, i1 = max(0, int(a0 * sr)), min(n, int(b0 * sr) + 1)
        if i1 <= i0:
            continue
        t = np.arange(i0, i1) / sr
        ramp = np.minimum(np.clip((t - a0) / ATTACK_S, 0.0, 1.0), np.clip((b0 - t) / RELEASE_S, 0.0, 1.0)).astype(np.float32)
        s[i0:i1] = np.maximum(s[i0:i1], ramp)
    return s


def apply(voice, music, sr):
    """(music levelled and ducked so that the gate passes, info). music: (channels, samples), the bed without any duck; it is only made quieter."""
    music = np.atleast_2d(music)
    before = measure(voice, music, sr)
    if before is None:
        return music, {"note": "no speech in the voice: the bed is left as it was"}
    V, M = window_db(voice, sr), window_db(music, sr)
    k = min(len(V), len(M))
    V, M = V[:k], M[:k]
    speak = V > SPEAKING_DBFS
    pause_gain = 0.0
    if (~speak).any():
        pause_gain = min(0.0, before["voice_db"] - PAUSE_UNDER_DB - 1.0 - float(np.percentile(M[~speak], 95)))
    diff = V[speak] - M[speak] - pause_gain
    duck = max(MIN_DUCK_DB, SPEECH_MEDIAN_DB + 1.0 - float(np.median(diff)), SPEECH_P10_DB + 1.0 - float(np.percentile(diff, 10)))
    spans = speech_spans(voice, sr)
    s = duck_curve(music.shape[1], sr, spans)
    for _ in range(5):
        out = music * (10 ** ((pause_gain - duck * s) / 20)).astype(np.float32)[None, :]
        res = measure(voice, out, sr)
        if ok(res):
            break
        duck += max(0.0, SPEECH_MEDIAN_DB + 0.5 - res["median"], SPEECH_P10_DB + 0.5 - res["p10"])
        if res["pause"] is not None:
            pause_gain -= max(0.0, PAUSE_UNDER_DB + 0.5 - res["pause"])
    info = {"pause_gain_db": round(pause_gain, 2), "duck_db": round(duck, 2), "spans": len(spans)}
    info.update({key: (round(v, 1) if isinstance(v, float) else v) for key, v in res.items()})
    return out, info
