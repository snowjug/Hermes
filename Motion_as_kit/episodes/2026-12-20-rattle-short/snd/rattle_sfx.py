"""The Rattle Short's own sound design: the thermal printer and the till, synthesised with numpy/scipy (seeded, deterministic, no samples).

sfx_cues.py imports this module and puts every take it builds into sfx_mix.py's take cache (`_cache`), so a plain `analysis/sfx_mix.py` run needs no
generated file. Every function returns a mono float32 array at 48 kHz (DC-free, peak -1 dBFS) like a decoded library take; the beds are exactly one
episode long and periodic, so they wrap across the loop seam without a step.

    feed(length, pitch, seed)      a stepper motor feeding paper: a pulse train with a spin-up, a body ring, paper friction and a settle tick
    printer_bed(E, seed)           the room under the printer: transformer hum, fan air, head hiss, faint relay ticks (E seconds, periodic)
    tear(seed, bright)             paper ripped across the serrated bar + the cutter thunk + the ticket flying off (a whoosh); the rip is +6 dB in round 2
    marker(dur, seed, ...)         a felt marker on thermal paper: stick-slip friction with a squeal, one or several strokes
    clang(seed, punch)             an iron gate shut: inharmonic partials, a click and a body thud (+ short mid partials in round 2, so a phone speaker plays it)
    chirp(...)                     a stepper spinning up (the loop's lead-in)
    clunk_wind(length, pitch)      frame 0: the print head clunks onto the paper (thud, tak, ring) while the stepper winds down: ~0.26 s, not a feed bed
    bell(f0, length, seed)         a brass register bell (inharmonic partials, a click): the till of 'a printer and a till' (G#6 / B6), replaces the library's sine dings
"""
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000
TAU = 2 * np.pi


def _rng(seed):
    return np.random.default_rng(int(seed) & 0xFFFFFFFF)


def norm(x, peak_db=-1.0):
    x = np.asarray(x, np.float64)
    x = x - x.mean()
    pk = np.abs(x).max() + 1e-12
    return (x / pk * 10 ** (peak_db / 20)).astype(np.float32)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, min(hi, SR / 2 - 100)], "bp", fs=SR, output="sos"), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, "lp", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "hp", fs=SR, output="sos"), x)


def fade(x, fin=0.002, fout=0.006):
    """DC removed FIRST, then the fades: the take starts and ends at exactly zero (norm() subtracts the mean again, which would lift both ends off zero)"""
    x = np.array(x, np.float64)
    x = x - x.mean()
    a, b = int(fin * SR), int(fout * SR)
    if a > 1:
        x[:a] *= np.linspace(0, 1, a)
    if b > 1:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def add(dst, src, i0, g=1.0):
    i0 = int(round(i0))
    if i0 >= len(dst) or i0 + len(src) <= 0:
        return
    a = max(0, -i0)
    m = min(len(src) - a, len(dst) - max(0, i0))
    dst[max(0, i0):max(0, i0) + m] += src[a:a + m] * g


# ------------------------------------------------------------------ the printer's feed
def _step(rng, ring_hz=1250.0, amp=1.0):
    n = int(0.014 * SR)
    t = np.arange(n) / SR
    click = rng.standard_normal(n) * np.exp(-t / 0.0006)
    ring1 = np.sin(TAU * ring_hz * t + rng.uniform(0, TAU)) * np.exp(-t / 0.0035)
    ring2 = np.sin(TAU * ring_hz * 2.3 * t + rng.uniform(0, TAU)) * np.exp(-t / 0.0021) * 0.5
    thud = np.sin(TAU * 165 * t) * np.exp(-t / 0.006) * 0.55
    return (0.45 * click + ring1 + ring2 + thud) * amp


def feed(length, pitch=1.0, seed=0, spin=0.02, settle=True):
    """A thermal printer's paper feed: `length` seconds of stepper pulses (about 215 steps/s x pitch) with a spin-up, friction hiss and a settle tick."""
    rng = _rng(seed)
    n = int((length + 0.03) * SR)
    out = np.zeros(n)
    fs = 215.0 * pitch
    t, k = 0.0, 0
    dec = 0.03
    while t < length - 0.002:
        u = min(1.0, t / max(spin, 1e-3), max(0.0, (length - t) / dec))
        r = fs * (0.38 + 0.62 * u)
        amp = (1.0 if k % 2 == 0 else 0.72) * (1 + 0.12 * rng.standard_normal())
        add(out, _step(rng, 1250 * (1 + 0.04 * rng.standard_normal()) * pitch ** 0.5, amp), t * SR)
        t += (1.0 / r) * (1 + 0.025 * rng.standard_normal())
        k += 1
    tt = np.arange(n) / SR
    env = np.clip(np.minimum(tt / 0.012, (length - tt) / 0.03 + 0.2), 0, 1)
    hiss = bp(rng.standard_normal(n), 2400, 7200, 2) * env * (1 + 0.6 * np.sin(TAU * fs * tt))
    out = out + hiss * 0.22
    if settle:
        add(out, _step(rng, 880.0, 1.5), length * SR)
    return norm(fade(hp(out, 80, 2), 0.0015, 0.012))


def chirp(length=0.7, f_start=60.0, f_end=230.0, seed=0):
    """A stepper spinning up: the pulse rate climbs from f_start to f_end (the printer winds up into the loop)."""
    rng = _rng(seed)
    n = int((length + 0.03) * SR)
    out = np.zeros(n)
    t, k = 0.0, 0
    while t < length:
        u = t / length
        r = f_start * (f_end / f_start) ** (u ** 1.3)
        amp = (0.35 + 0.65 * u) * (1.0 if k % 2 == 0 else 0.75)
        add(out, _step(rng, 1250 * (1 + 0.15 * u), amp), t * SR)
        t += 1.0 / r
        k += 1
    tt = np.arange(n) / SR
    out = out + bp(rng.standard_normal(n), 2400, 7000, 2) * np.clip(tt / length, 0, 1) ** 1.5 * 0.2
    return norm(fade(hp(out, 80, 2), 0.002, 0.004))


# ------------------------------------------------------------------ the room under it
def printer_bed(E, seed=11):
    """A bed of exactly E seconds whose components all complete whole cycles in E: it wraps across the loop seam without a step."""
    rng = _rng(seed)
    n = int(round(E * SR))
    t = np.arange(n) / SR

    def sin_k(f, ph):
        return np.sin(TAU * round(f * E) / E * t + ph)

    hum = sin_k(100, 0.3) + 0.38 * sin_k(150, 1.1) + 0.2 * sin_k(200, 2.0) + 0.11 * sin_k(300, 0.7) + 0.16 * sin_k(50, 2.7)
    hum = hum * (1 + 0.1 * sin_k(0.35, 0.9))
    # fan air: periodic noise (shaped in the frequency domain), rolling off above 1.6 kHz
    w = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    shape = (1.0 / np.sqrt(np.maximum(f, 30.0))) * 1.0 / (1 + (f / 1600.0) ** 3) * (f > 25)
    air = np.fft.irfft(w * shape, n)
    air = air / (np.abs(air).max() + 1e-9)
    # thermal head hiss: a thread of 4-9 kHz noise, breathing slowly
    hiss = bp(rng.standard_normal(n), 4200, 9000, 2)
    hiss = hiss / (np.abs(hiss).max() + 1e-9) * (0.6 + 0.4 * sin_k(0.55, 0.4))
    x = 0.20 * hum / np.abs(hum).max() + 0.13 * air + 0.022 * hiss
    # faint relay / paper-fibre ticks, never on the loop seam
    times = []
    tc = 0.3
    while tc < E - 0.25:
        times.append(tc)
        tc += 0.35 + 1.1 * rng.random()
    for j, tj in enumerate(times):
        m = int(0.006 * SR)
        tk = bp(rng.standard_normal(m), 1800, 3600, 2) * np.exp(-np.arange(m) / SR / 0.0012)
        add(x, tk / (np.abs(tk).max() + 1e-9), tj * SR, 0.07 * (0.5 + 0.5 * rng.random()))
    return norm(x, -1.0)


# ------------------------------------------------------------------ the tear
def _swept_whoosh(n, rng, c0, c1, peak_t, width):
    """noise whose bright part sweeps from c0 to c1 Hz: octave bands weighted by a bump that moves up in frequency"""
    edges = np.geomspace(max(c0 * 0.35, 120), min(c1 * 2.2, 12000), 9)
    tt = np.arange(n) / SR
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    for a, b in zip(edges[:-1], edges[1:]):
        fc = np.sqrt(a * b)
        # the time at which the sweep passes this band's centre
        u = np.clip(np.log(fc / c0) / np.log(c1 / c0), 0, 1)
        tc = peak_t - width * 0.9 + 1.8 * width * u
        g = np.exp(-0.5 * ((tt - tc) / (width * 0.55)) ** 2)
        out += bp(noise, a, b, 2) * g
    return out


TEAR_LEAD = 0.14   # seconds from the start of a tear take to its cutter thunk (the moment the ticket comes off): cue it at tear time - TEAR_LEAD


def tear(seed=0, bright=1.0, length=0.78):
    """A ticket torn off the printer. The rip across the serrated bar (grains of paper fibre, 2-8 kHz) comes first and ends in the pause before the line
    that starts on the tear; at TEAR_LEAD the cutter lets go: a low thump (100-145 Hz), a short click and the bar's tink (above 3 kHz); then the ticket whips
    away (a swept whoosh, 1.3-6 kHz, kept low). Nothing sits in the vowel band (300-1200 Hz) at the moment the thump lands."""
    rng = _rng(seed)
    n = int(length * SR)
    out = np.zeros(n)
    t0 = TEAR_LEAD
    # the rip: grains whose rate climbs, ending at the thunk
    rip_len = t0 - 0.004
    tg = 0.004
    while tg < rip_len:
        u = tg / rip_len
        gl = int((0.002 + 0.003 * rng.random()) * SR)
        g = bp(rng.standard_normal(gl), 2200 + 1200 * rng.random(), 6000 + 2400 * rng.random(), 2) * np.exp(-np.arange(gl) / SR / 0.0017)
        amp = (0.25 + 0.75 * u ** 1.2) * (0.55 + 0.45 * rng.random())
        add(out, g / (np.abs(g).max() + 1e-9), tg * SR, amp * 1.6 * bright)      # round 2: the rip is +6 dB (2-8 kHz), audible on a phone in the 110 ms before the line
        tg += 1.0 / (80 + 150 * u) * (0.8 + 0.4 * rng.random())
    # the cutter: thump + click + tink at t0
    m = int(0.25 * SR)
    t = np.arange(m) / SR
    f_th = 100 + 45 * rng.random()
    thump = np.sin(TAU * f_th * t) * np.exp(-t / 0.04) * 1.0
    thump += 0.35 * np.sin(TAU * f_th * 2.1 * t) * np.exp(-t / 0.02)
    click = bp(rng.standard_normal(m), 2500, 7000, 2) * np.exp(-t / 0.0025) * 0.55
    tink = np.sin(TAU * (3400 + 1200 * rng.random()) * t) * np.exp(-t / 0.011) * 0.22 * bright
    add(out, thump + click + tink, t0 * SR)
    # the ticket whips away
    wh = _swept_whoosh(n, rng, 1300 + 250 * rng.random(), 5200 + 800 * rng.random(), t0 + 0.13 + 0.03 * rng.random(), 0.1)
    wh = hp(wh / (np.abs(wh).max() + 1e-9), 1100, 2)
    out += wh * 0.17
    return norm(fade(out, 0.0008, 0.06), -1.0)


# ------------------------------------------------------------------ marker on thermal paper
def marker(dur, seed=0, f0=2300.0, f1=3000.0, strokes=1, rough=105.0, gap=0.018):
    """A felt-tip marker: noise through a gliding resonance, gated by stick-slip at `rough` Hz, plus a faint squeal; `strokes` strokes with a gap between."""
    rng = _rng(seed)
    n = int(dur * SR)
    tt = np.arange(n) / SR
    noise = rng.standard_normal(n)
    a = bp(noise, f0 * 0.8, f0 * 1.25, 2)
    b = bp(noise, f1 * 0.8, f1 * 1.25, 2)
    u = np.clip(tt / dur, 0, 1)
    body = a * (1 - u) + b * u
    ph = np.cumsum(rough * (1 + 0.12 * np.sin(TAU * 7 * tt + 1.0) + 0.05 * rng.standard_normal(n))) / SR
    slip = 0.55 + 0.45 * (np.sin(TAU * ph) > -0.25)
    slip = lp(slip, 900, 1)
    fq = (f0 * 1.25) * (1 - u) + (f1 * 1.25) * u
    squeal = np.sin(TAU * np.cumsum(fq * (1 + 0.01 * np.sin(TAU * 11 * tt))) / SR) * 0.18
    x = (body / (np.abs(body).max() + 1e-9) * slip + squeal) * (0.8 + 0.2 * np.sin(TAU * 3.3 * tt + 0.7))
    # strokes: attack 10 ms, release 22 ms, a short gap between
    env = np.zeros(n)
    sl = (dur - gap * (strokes - 1)) / strokes
    for s in range(strokes):
        a0 = s * (sl + gap)
        m0, m1 = int(a0 * SR), int(min(dur, a0 + sl) * SR)
        seg = np.ones(m1 - m0)
        ra, rb = min(len(seg), int(0.010 * SR)), min(len(seg), int(0.022 * SR))
        seg[:ra] = np.linspace(0, 1, ra)
        seg[-rb:] *= np.linspace(1, 0, rb)
        # each stroke a little different in loudness
        env[m0:m1] = seg * (0.75 + 0.25 * rng.random())
    return norm(x * env, -1.0)


# ------------------------------------------------------------------ the gate
def clang(seed=0, f0=150.0, length=1.0, punch=1.0):
    """An iron gate dropped shut. The body is low (a thud and a plate partial under 500 Hz) and the metal is HIGH: inharmonic partials above 4 kHz that ring out
    over 0.1-0.4 s, so the clang reads as iron without sitting in the vowel band (1-4 kHz) of the voice that talks over it. punch > 0 (round 2: the picture's hit at the gate is
    bigger and a phone does not play the thud): four inharmonic partials between 0.6 and 3 kHz that die within 0.07-0.16 s (the voice says 'range.' 50 ms after the hit), so the hit still reads as iron through a phone speaker."""
    rng = _rng(seed)
    n = int(length * SR)
    t = np.arange(n) / SR
    body_r, body_a, body_t = [1.0, 2.32], [1.0, 0.45], [0.22, 0.12]
    x = np.zeros(n)
    for r, a, tau in zip(body_r, body_a, body_t):
        x += a * np.sin(TAU * f0 * r * (1 + 0.003 * rng.standard_normal()) * t + rng.uniform(0, TAU)) * np.exp(-t / tau)
    ring_f = [4150.0, 5380.0, 6930.0, 8800.0]
    ring_a = [0.5, 0.42, 0.32, 0.22]
    ring_t = [0.36, 0.26, 0.17, 0.10]
    for f_, a, tau in zip(ring_f, ring_a, ring_t):
        x += a * (1.0 + 0.3 * punch) * np.sin(TAU * f_ * (1 + 0.004 * rng.standard_normal()) * t + rng.uniform(0, TAU)) * np.exp(-t / tau)
    if punch:
        for f_, a, tau in zip([612.0, 1130.0, 2010.0, 3050.0], [0.5, 0.45, 0.38, 0.32], [0.16, 0.12, 0.09, 0.07]):
            x += punch * a * np.sin(TAU * f_ * (1 + 0.004 * rng.standard_normal()) * t + rng.uniform(0, TAU)) * np.exp(-t / tau)
    click = bp(rng.standard_normal(n), 3000, 9000, 2) * np.exp(-t / 0.0025) * 1.0
    thud = np.sin(TAU * 68 * t) * np.exp(-t / 0.07) * 1.3
    x = x + click + thud
    echo = np.zeros(n)
    d = int(0.085 * SR)
    echo[d:] = x[:-d] * 0.25
    return norm(fade(x + echo, 0.0006, 0.05), -1.0)


def clunk_wind(length=0.26, pitch=1.15, seed=0):
    """Frame 0 of the loop: the print head clunks down onto the paper (a low thud, a metal tak and a short spring ring at 1.25 / 2.9 kHz, so a phone plays it) while the stepper,
    already running at the speed the loop's wind-up (chirp) ended on, winds down over the take: ~0.26 s, a clunk and a wind, not a feed bed. It starts 6 ms in (the file's own
    4 ms edge fade must not eat the transient)."""
    rng = _rng(seed)
    n = int((length + 0.04) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    t0 = 0.006
    m = int(0.18 * SR)
    tm = np.arange(m) / SR
    f = 70.0 + 110.0 * np.exp(-tm / 0.02)
    thud = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-tm / 0.05) * 1.0
    tak = bp(rng.standard_normal(m), 1400, 5200, 2) * np.exp(-tm / 0.004) * 0.9
    ring = np.sin(TAU * 1250 * tm) * np.exp(-tm / 0.03) * 0.5 + np.sin(TAU * 2900 * tm) * np.exp(-tm / 0.014) * 0.35
    add(out, thud + tak + ring, t0 * SR)
    # the motor: pulses from `pitch` x 215 steps/s down to 55 % of it, a little quieter than the clunk, fading out over the last 60 ms
    fs = 215.0 * pitch
    tk, k = t0 + 0.012, 0
    while tk < length - 0.004:
        u = (tk - t0) / length
        r = fs * (1.0 - 0.45 * u)
        g = min(1.0, (length - tk) / 0.06) * 0.42 * (1.0 if k % 2 == 0 else 0.72) * (1 + 0.1 * rng.standard_normal())
        add(out, _step(rng, 1250 * (1 + 0.04 * rng.standard_normal()) * pitch ** 0.5, g), tk * SR)
        tk += (1.0 / r) * (1 + 0.025 * rng.standard_normal())
        k += 1
    hiss = bp(rng.standard_normal(n), 2400, 7200, 2) * np.clip(1 - np.maximum(t - 0.05, 0) / (length - 0.05), 0, 1) * 0.05
    out = out + hiss
    return norm(fade(hp(out, 60, 2), 0.0, 0.012), -1.0)


# ------------------------------------------------------------------ the digital crash that goes with CRASHED
def bell(f0=1661.2, length=0.8, seed=0):
    """A brass register bell (the till of 'a printer and a till'): the inharmonic partials of a struck bell (ratios 1, 2.0, 2.76, 4.07, 5.4, 6.9) with a decay of their own, a 2 ms metallic click and
    a faint strike thud; f0 = the pitch of the note (G#6 = 1661.2 Hz, the key's tonic, B6 = 1975.5 Hz, its minor third). Replaces the sine-partial library dings (round 2, SND-A9)."""
    rng = _rng(seed)
    n = int(length * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for r, a, tau in zip([1.0, 2.0, 2.76, 4.07, 5.4, 6.9], [1.0, 0.45, 0.6, 0.3, 0.22, 0.12], [0.30, 0.18, 0.22, 0.10, 0.07, 0.05]):
        x += a * np.sin(TAU * f0 * r * (1 + 0.002 * rng.standard_normal()) * t + rng.uniform(0, TAU)) * np.exp(-t / tau)
    click = bp(rng.standard_normal(n), 3000, 9000, 2) * np.exp(-t / 0.002) * 0.5
    thud = np.sin(TAU * 420 * t) * np.exp(-t / 0.012) * 0.3
    return norm(fade(x + click + thud, 0.0004, 0.08), -1.0)


# ------------------------------------------------------------------ the digital crash that goes with CRASHED
def crash_glitch(seed=0, length=0.4):
    """A bit-crushed digital error for CRASHED: a falling square tone and a noise burst, crushed to 5 bits and sample-held, a short stutter; filtered so the
    energy sits below 400 Hz (the body) and above 3.5 kHz (the glitch), not in the middle where the word 'crashes' is spoken."""
    rng = _rng(seed)
    n = int(length * SR)
    t = np.arange(n) / SR
    f = 900 * np.exp(-t * 6.5) + 110
    tone = np.sign(np.sin(TAU * np.cumsum(f) / SR)) * np.exp(-t / 0.14)
    nz = bp(rng.standard_normal(n), 800, 11000, 2) * np.exp(-t / 0.07)
    x = 0.5 * tone + 0.8 * nz
    q = 2 ** 5
    x = np.round(x / (np.abs(x).max() + 1e-9) * q) / q
    x = np.repeat(x[::4], 4)[:n]
    s0 = x[: int(0.05 * SR)].copy()
    for k, g in enumerate((0.6, 0.35, 0.18)):
        add(x, s0, (0.06 + 0.055 * k) * SR, g)
    x = hp(x, 3500, 2) * 1.0 + 0.5 * lp(x, 400, 2)
    t2 = np.arange(n) / SR
    thump = np.sin(TAU * 62 * t2) * np.exp(-t2 / 0.09)
    return norm(fade(x * 0.8 + thump * 0.9, 0.0008, 0.04), -1.0)
