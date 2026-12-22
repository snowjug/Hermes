# The sound cue sheet of the Cinetic Short (analysis/sfx_mix.py runs it with cue, bed, takes, resample, _cache, SR, LY, DUR, EP in scope).
# SPARSE (RUNBOOK section 18): the voice first, effects are punctuation, one per change the viewer must notice. The world is a gallery at night; the ONE
# signature sound is the wet ink splat of the video (ink_splat): the opening splash and the two repaints; a riser into the loop takes its place at the end.
# Every time is read from data/events.json (tools/dump_events.mjs runs the plate's own timetable), so a moved picture event moves its sound.
# flake8: noqa
import json
from pathlib import Path

import numpy as np
from cues_lib import Sheet

SIGNATURE = "ink_splat"
S = Sheet(globals())
_EP = Path(EP)
_cat = json.loads((_EP.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
EV = json.loads((_EP / "data" / "events.json").read_text(encoding="utf-8"))
T = EV["T"]
assert abs(float(EV["E"]) - DUR) < 0.05, "data/events.json and data/audio.json disagree: run node tools/dump_events.mjs"


def _splat(seed):
    """one wet splat: the body of a paper slap, a pitched-down bubble burst and a short band-limited splatter tail with a few falling droplets"""
    rng = np.random.default_rng(seed)
    n = int(0.46 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    body = takes("paper_slap")[0]
    m = min(n, len(body)); out[:m] += body[:m] * 0.7
    pop = resample(takes("bubble_burst")[(seed - 1) % 3], 0.8)
    off = int(0.010 * SR); m = min(n - off, len(pop)); out[off:off + m] += pop[:m] * 0.95
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec *= np.exp(-(np.log2((f + 1.0) / 1300.0) ** 2) / (2 * 0.85 ** 2))
    noise = np.fft.irfft(spec, n)
    noise /= np.abs(noise).max() + 1e-9
    out += noise * np.clip(t / 0.008, 0, 1) * np.exp(-np.maximum(0.0, t - 0.015) / 0.085) * 0.62
    for _ in range(7):
        t0, f0, d = rng.uniform(0.09, 0.36), rng.uniform(700, 1900), rng.uniform(0.018, 0.035)
        u = (t - t0) / d
        env = np.where((u > 0) & (u < 1), np.sin(np.pi * np.clip(u, 0, 1)) ** 2, 0.0)
        out += env * np.sin(2 * np.pi * (f0 * (t - t0) + 0.5 * f0 * 9.0 * (t - t0) ** 2)) * rng.uniform(0.10, 0.2)
    out *= np.clip((0.46 - t) / 0.05, 0, 1)
    out *= 10 ** (-1 / 20) / (np.abs(out).max() + 1e-9)
    return out.astype(np.float32)


_cache["ink_splat"] = [_splat(s) for s in (1, 2, 3)]

bed("room_tone", 0.0, DUR, -40.0, fin=0.02, fout=0.02)

# the bed: tools/duck.py's copy (phone-band EQ, one word-keyed duck, groove repeated and swelling into the loop); set here because
# episode.json is part of the render hash, and the mix's own duck stays off
_duck = json.loads((_EP / "audio" / "music_duck.json").read_text(encoding="utf-8"))
CONFIG["music"] = {**CONFIG["music"], "file": "music_duck.wav", "db": -12.0 - _duck["rms_drop_db"], "duck": 0, "fade_in": 0.01, "fade_out": 0.01}

# the hook: the print's splash is wet; the painting turns into code
S.hit(0.0, "ink_splat", -10.0, take=1)
S.hit(T["ascii0"], "glitch_stutter", -18.0)
# the placard word is retyped, then the ink lands (twice)
S.hit(T["del1"], "key_burst", -22.0, length=0.45)
S.hit(T["wave1"] + 0.02, "ink_splat", -9.5, take=2)
S.hit(T["wave2"] + 0.02, "ink_splat", -10.0, take=3)
# CINETIC lands; the brief slides in; the proof opens and the stars count up
S.hit(T["name"] + 0.02, "paper_slap", -13.0)
S.hit(T["slide1"] + 0.16, "page_turn", -15.0)
S.hit(T["flood2"] + 0.2, "whoosh_soft", -17.0, take=1)
S.hit(T["stars"] + 0.02, "success_ding", -18.0)
# into THE CATCH, which is stamped
S.hit(T["stamp"] - 0.58, "rise_short", -18.0, mode="raw")
S.hit(T["stamp"] + 0.07, "heavy_stamp", -10.0, take=1)
# back to the gallery, the card says subscribed, a riser leads into the loop's splash
S.hit(T["flood4"] + 0.2, "whoosh_long", -19.0)
S.hit(T["sub0"] + 1.45 / 1.3, "confirm_chime", -18.0)
S.hit(DUR - 0.016, "rise_mid", -18.0)
