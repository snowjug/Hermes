# Sound cues of the Cinetic video (run by analysis/sfx_mix.py; cue, bed, takes, resample, _cache, SR, LY, DUR, EP in scope). SPARSE (RUNBOOK section 18): one hit for every change the viewer must notice.
# The signature sound is a wet ink splat: it lands with every ink flood and with each new colour. Times are the same word anchors the plate uses; splats pan with their flood.
# flake8: noqa
import numpy as np
from cues_lib import Sheet

S = Sheet(globals())
SIGNATURE = "ink_splat"
L = [l["start"] for l in S.lines]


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


def t(q, w, end=False):
    return S.t(q, w, end=end)


cut = lambda i: L[i] - (0.25 if i == 9 else 0.2)          # the plate's section starts (the flood covers the screen on these)
pan = lambda x: max(-0.5, min(0.5, (x - 960) / 960 * 0.6))
splat = lambda tt, db=-13.0, x=960, **kw: S.hit(tt, "ink_splat", db, pan=pan(x), **kw)

bed("room_tone", 0.0, DUR, -41.0, fin=0.3, fout=1.0)

# 0 hook
splat(0.0, -12.5)                                              # the splash lands on frame 0
S.hit(t("Change one word", "blue") + 0.14, "key_burst", -22.0, length=0.45, fade=0.15)   # "Coral" is typed
S.hit(t("Change one word", "turns") - 0.02, "whoosh_fast", -16.0)   # the new ink starts to travel
splat(t("Change one word", "red") - 0.02, -13.0)
# 1 the name (CINETIC lands right after the section cut); the ink turns lagoon on "skill"
S.hit(L[1] + 0.32, "thunk_stamp", -19.0, take=2)
splat(t("It's a demo", "skill") - 0.05, -16.0, x=1550)
# 2 licence, stars, trending
splat(cut(2) - 0.05, x=1500)
S.hit(t("MIT licensed", "2") - 0.03, "heavy_stamp", -15.0, take=1)       # the #2 stamp
# 3 install, brief
splat(cut(3) - 0.05, x=420)
# 4 the four helps
splat(cut(4) - 0.05, x=1420)
# 5 film + code, then three inks (the second wow)
splat(cut(5) - 0.05, x=520)
S.hit(t("You get the film", "new") - 0.2, "whoosh_fast", -19.0, take=2)
splat(t("You get the film", "Cobalt") - 0.05, -14.0, x=360)
S.hit(t("You get the film", "Coral") - 0.05, "ui_bubble", -15.0)
S.hit(t("You get the film", "Lagoon") - 0.05, "bubble_burst", -14.0, pan=pan(1560))
# 6 creative decisions
S.hit(t("The README frames", "move") - 0.33, "thunk_stamp", -17.0, take=1)
# 7 the pace script
splat(cut(7) - 0.05, x=1300)
S.hit(t("For that one", "little") - 0.08, "camera_shutter", -16.0)     # the brackets
# 8 more in the folder
splat(cut(8) - 0.05, x=640)
# 9 the catch: the music stops for a beat (tools/music_post.py), a splat, a reverse whoosh, the impact
splat(t("The catch", "catch") - 0.44, -13.0)
S.hit(t("The catch", "catch") - 0.12, "whoosh_reverse", -17.0, mode="end")
S.hit(t("The catch", "catch") - 0.07, "impact_large", -10.0, length=1.1, fade=0.45)
# 10 its own tests
S.hit(t("Its own tests", "7") - 0.13, "ui_confirm", -14.0)            # seven dots light
S.hit(t("Its own tests", "triple") - 0.12, "whoosh_soft", -19.0, take=2)
# 11 sources
splat(cut(11) - 0.05, x=1500)
S.hit(t("And the sound list", "check") - 0.04, "heavy_stamp", -16.0, take=2)
# 12 outro
splat(t("Free, MIT", "Free") - 0.44, -13.0)
S.hit(t("Free, MIT", "Free") - 0.04, "impact_large", -14.0, length=1.0, fade=0.45)
S.hit(t("Free, MIT", "Subscribe") - 0.15 + 1.45, "confirm_chime", -19.0, pan=-0.2)   # SUBSCRIBED
