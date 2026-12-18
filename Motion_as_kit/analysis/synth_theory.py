"""synth_theory: music theory, a motif generator and the bar/beat grid for make_music.py.

Piece is the canvas: it knows the tempo, the key, where bar 1 sits in the final timeline (downbeat_offset), the section plan, and it
owns the five stem buffers (drums, bass, harmony, lead, fx). Instruments are placed with Piece.put(), always at exact sample
positions computed from the grid (the only timing displacement is the deterministic swing), so kicks and snares are beat-locked.
"""
from __future__ import annotations

import re

import numpy as np

from synth_lib import SR, mix_into, pan2, mtof
from synth_form import plan_form, LAYER_MIN, LAYER_STEM

NOTE_PC = {"C": 0, "C#": 1, "DB": 1, "D": 2, "D#": 3, "EB": 3, "E": 4, "F": 5, "F#": 6, "GB": 6, "G": 7, "G#": 8, "AB": 8, "A": 9, "A#": 10, "BB": 10, "B": 11}
MODES = {
    "major": [0, 2, 4, 5, 7, 9, 11], "minor": [0, 2, 3, 5, 7, 8, 10], "dorian": [0, 2, 3, 5, 7, 9, 10], "phrygian": [0, 1, 3, 5, 7, 8, 10],
    "lydian": [0, 2, 4, 6, 7, 9, 11], "mixolydian": [0, 2, 4, 5, 7, 9, 10], "harmonic minor": [0, 2, 3, 5, 7, 8, 11],
}
CHORD_STEPS = {"triad": [0, 2, 4], "7": [0, 2, 4, 6], "9": [0, 2, 4, 6, 8], "sus2": [0, 1, 4], "sus4": [0, 3, 4], "add9": [0, 2, 4, 8], "power": [0, 4, 7], "6": [0, 2, 4, 5], "cluster": [0, 1, 4]}
TRACKS = ("drums", "bass", "harmony", "lead", "fx")
VEL = {"X": 1.0, "x": 0.82, "o": 0.55, "g": 0.3, "-": 0.0, ".": 0.0}


def parse_key(s: str) -> tuple[int, str, str]:
    """'F# minor' / 'Bb major' / 'E phrygian' / 'C' / 'Am' -> (pitch class, mode, canonical name)."""
    m = re.match(r"^\s*([A-Ga-g][#b]?)\s*(.*)$", s or "")
    if not m:
        raise ValueError(f"cannot read key {s!r} (try 'F# minor')")
    note = m.group(1).upper() if len(m.group(1)) == 1 else m.group(1)[0].upper() + m.group(1)[1]
    pc = NOTE_PC[note.upper().replace("♭", "B")]
    rest = m.group(2).strip().lower()
    if rest in ("", "maj", "major", "ionian"):
        mode = "major"
    elif rest in ("m", "min", "minor", "aeolian"):
        mode = "minor"
    elif rest in MODES:
        mode = rest
    elif rest in ("harmonic", "harmonic-minor"):
        mode = "harmonic minor"
    else:
        raise ValueError(f"unknown mode {rest!r}; use one of {sorted(MODES)}")
    return pc, mode, f"{note} {mode}"


def degree_note(root_midi: int, mode: str, step: int) -> int:
    """MIDI note `step` scale steps above the tonic (negative allowed)."""
    sc = MODES[mode]
    o, i = divmod(step, 7)
    return root_midi + sc[i] + 12 * o


def chord_midi(root_midi: int, mode: str, degree: int, kind: str = "triad", major3: bool = False) -> list[int]:
    steps = CHORD_STEPS[kind]
    notes = [degree_note(root_midi, mode, degree + s) for s in steps]
    if kind == "power":
        notes[2] = notes[0] + 12
    if major3 and len(notes) > 1 and notes[1] - notes[0] == 3:
        notes[1] += 1
    return notes


def voice_chords(chords: list[list[int]], lo: int = 52, hi: int = 74) -> list[list[int]]:
    """Choose octaves so each chord sits near the previous one (small movements) inside [lo, hi]."""
    out = []
    centre = (lo + hi) / 2
    for ch in chords:
        pcs = sorted(set(n % 12 for n in ch))
        target = centre if not out else float(np.mean(out[-1]))
        notes = []
        for pc in pcs:
            cands = [pc + 12 * o for o in range(3, 8)]
            notes.append(min(cands, key=lambda n: abs(n - target)))
        notes = sorted(notes)
        while notes[-1] > hi:
            notes[-1] -= 12
            notes.sort()
        while notes[0] < lo:
            notes[0] += 12
            notes.sort()
        out.append(notes)
    return out


# ------------------------------------------------------------------ motifs
RHYTHMS = {
    "sparse": [[0, 6, 8], [0, 8, 11], [2, 8, 12], [0, 4, 10], [0, 7, 12]],
    "mid": [[0, 3, 6, 8, 11], [0, 2, 4, 8, 10, 12], [0, 3, 8, 10, 12], [0, 4, 6, 8, 12, 14], [0, 3, 6, 10, 12]],
    "busy": [[0, 2, 3, 6, 8, 10, 11, 14], [0, 2, 4, 6, 8, 10, 12, 14], [0, 3, 4, 6, 8, 11, 12, 14], [0, 1, 3, 4, 6, 8, 10, 12]],
}
CHORD_TONES = (0, 2, 4, 7, 9, 11)


class Motif:
    """A two-cell hook in scale steps relative to the current chord root: A (statement), A2 (answer: same rhythm, new ending),
    B (contrast: higher, new rhythm, long last note). phrase(i) gives the cell for bar i of a 4-bar phrase: A A2 A B."""

    def __init__(self, rng: np.random.Generator, density: str = "mid", lo: int = -2, hi: int = 9):
        self.lo, self.hi = lo, hi
        rh = RHYTHMS[density]
        a_r = rh[rng.integers(len(rh))]
        b_r = rh[rng.integers(len(rh))]
        while b_r == a_r and len(rh) > 1:
            b_r = rh[rng.integers(len(rh))]
        self.A = self._cell(rng, a_r, start=int(rng.choice([4, 7, 2])), end=int(rng.choice([2, 4])))
        self.A2 = self._answer(rng, self.A)
        self.B = self._cell(rng, b_r, start=int(rng.choice([7, 9, 4])), end=int(rng.choice([0, 4, 7])), long_end=True)
        self.B2 = self._answer(rng, self.B)

    def _cell(self, rng, steps, start, end, long_end=False):
        cur = start
        out = []
        for k, s in enumerate(steps):
            last = k == len(steps) - 1
            if k == 0:
                off = start
            elif last:
                off = end
            elif s % 8 == 0:
                off = min((c for c in CHORD_TONES), key=lambda c: abs(c - cur) + rng.uniform(0, 1.5))
            else:
                off = cur + int(rng.choice([-2, -1, -1, 1, 1, 2]))
            off = int(np.clip(off, self.lo, self.hi))
            nxt = steps[k + 1] if not last else 16
            ln = (4 if long_end else 2) if last else max(1, min(nxt - s, 4))
            out.append((s, ln, off))
            cur = off
        return out

    def _answer(self, rng, cell):
        out = list(cell)
        k = min(2, len(out) - 1)
        ends = [0, 4, 7, 2]
        for j in range(len(out) - k, len(out)):
            s, ln, off = out[j]
            off = off + int(rng.choice([-2, -1, 1, 2])) if j < len(out) - 1 else int(rng.choice(ends))
            out[j] = (s, ln, int(np.clip(off, self.lo, self.hi)))
        return out

    def phrase(self, i: int, second: bool = False) -> list[tuple[int, int, int]]:
        order = ("A", "A2", "B", "B2") if second else ("A", "A2", "A", "B")
        return getattr(self, order[i % 4])


ARPS = {"up": [0, 1, 2, 3], "updown": [0, 1, 2, 3, 2, 1], "skip": [0, 2, 1, 3, 2, 1], "trance": [0, 1, 2, 1, 3, 2, 1, 0], "broken": [0, 2, 1, 2, 0, 3, 2, 1],
        "alberti": [0, 2, 1, 2], "fold": [0, 3, 1, 2]}


def arp_pitches(notes: list[int], count: int, pattern: str = "up", octaves: int = 2) -> list[int]:
    ext = [n + 12 * o for o in range(octaves) for n in notes]
    seq = ARPS[pattern]
    return [ext[seq[i % len(seq)] % len(ext)] for i in range(count)]


# ------------------------------------------------------------------ sections
def plan_sections(N: int, drop_bar: int | None = None, explicit: list | None = None, breakdown="auto", bar: float | None = None) -> list[dict]:
    """Section list [{name, kind, bar0, bars}] that covers exactly N bars: intro / build / drop / (breakdown / drop2) / outro."""
    def kind_of(name: str) -> str:
        n = name.lower()
        for k, keys in (("breakdown", ("break", "interlude", "bridge")), ("build", ("build", "rise", "pre")), ("outro", ("outro", "end", "coda")),
                        ("intro", ("intro", "start", "open")), ("drop2", ("drop2", "drop 2", "final", "last")), ("drop", ("drop", "main", "chorus", "verse", "groove"))):
            if any(w in n for w in keys):
                return k
        return "drop"

    secs: list[dict] = []
    if explicit:
        b = 0
        for s in explicit:
            bars = min(int(s["bars"]), N - b)
            if bars <= 0:
                break
            secs.append(dict(name=s["name"], kind=s.get("kind") or kind_of(s["name"]), bar0=b, bars=bars))
            b += bars
        if b < N:
            if secs and secs[-1]["kind"] == "outro":
                secs[-1]["bars"] += N - b
            else:
                secs.append(dict(name="outro", kind="outro", bar0=b, bars=N - b))
        return secs
    if drop_bar is None:  # about 30% in, but no earlier than 8 s and no later than 24 s: the hook is spoken over a sparse intro
        D = int(round(float(np.clip(0.30 * N * (bar or 2.2), 8.0, 24.0)) / (bar or 2.2)))
        D = D // 2 * 2 if D >= 6 else max(2, D)
    else:
        D = drop_bar
    D = int(np.clip(D, 2, max(2, N - 2)))
    build = 1 if D < 3 else (2 if D <= 8 else 4)
    intro = D - build
    R = N - D
    outro = 2 if R < 14 else 4
    outro = min(outro, max(1, R - 1))
    M = R - outro
    use_break = (M >= 14) if breakdown == "auto" else bool(breakdown)
    parts = [("intro", intro), ("build", build)]
    if use_break and M >= 8:
        br = 4 if M >= 20 else 2
        d1 = max(2, ((M - br) // 2) // 2 * 2)
        parts += [("drop", d1), ("breakdown", br), ("drop2", M - br - d1)]
    else:
        parts += [("drop", M)]
    parts += [("outro", outro)]
    b = 0
    for name, bars in parts:
        if bars > 0:
            secs.append(dict(name=name, kind=name, bar0=b, bars=bars))
            b += bars
    return secs


# ------------------------------------------------------------------ the canvas
class Piece:
    def __init__(self, T: float, bpm: float, key: str, mood: str, seed: int, d0: float, tail: float = 1.2, swing: float = 0.0, swing_level: str = "16",
                 drop_bar: int | None = None, sections: list | None = None, breakdown="auto", form: list | None = None):
        self.T, self.bpm, self.mood, self.seed, self.d0 = T, float(bpm), mood, int(seed), float(d0)
        self.root_pc, self.mode, self.key_name = parse_key(key)
        self.rng = np.random.default_rng(self.seed)
        self.beat = 60.0 / self.bpm
        self.bar = 4 * self.beat
        self.tail = tail
        self.N = max(4, int(np.floor((T - d0 - tail) / self.bar + 1e-9)))
        self.swing, self.swing_level = swing, swing_level
        self.n = int(round(T * SR))
        self.secs = plan_form(self.N, form, drop_bar, sections, breakdown, self.bar)
        self.kind_at = []
        self.sec_of = []
        for j, s in enumerate(self.secs):
            for i in range(s["bars"]):
                self.kind_at.append((s["kind"], i, s["bars"], s["name"]))
                self.sec_of.append(j)
        self.kind_at = (self.kind_at + [self.kind_at[-1]] * self.N)[: self.N]
        self.sec_of = (self.sec_of + [self.sec_of[-1]] * self.N)[: self.N]
        self.tracks = {k: np.zeros((2, self.n), np.float32) for k in TRACKS}
        self.kicks: list[float] = []
        self.snares: list[float] = []
        self.hits: list[tuple[str, float]] = []
        self.events: list[dict] = []  # boundary events (risers, impacts, fills ...) with their exact times, for the metadata and the tests
        self.stops: list[float] = []  # times (a bar line) that get a short breath of silence just before them
        self.lead_notes: list[tuple[float, int, float]] = []  # (time, midi, length) of the melody, for visuals that follow it
        self.chords: list[list[int]] = []
        self.bpc = 1

    # ---- form: intensity and element switches
    def sec(self, bar: int) -> dict:
        return self.secs[self.sec_of[min(max(bar, 0), self.N - 1)]]

    def lv(self, bar: int) -> float:
        """The intensity (0..1) at a bar: the section's start value ramped to its end value over its bars."""
        s = self.sec(bar)
        i = min(max(bar - s["bar0"], 0), s["bars"] - 1)
        return s["lv0"] + (s["lv1"] - s["lv0"]) * ((i + 0.5) / s["bars"])

    def on(self, layer: str, bar: int, thr: float | None = None) -> bool:
        """Does `layer` (pad arp stab texture kick snare hat perc fill bass lead counter fx) play in this bar? Yes when the form does not switch it (or its
        stem) off and the bar's intensity reaches the layer's threshold; the form can also force a layer on (true) at any intensity."""
        e = self.sec(bar)["elements"]
        if e.get(layer) is False or e.get(LAYER_STEM.get(layer, layer)) is False:
            return False
        if e.get(layer) is True:
            return True
        return self.lv(bar) >= (LAYER_MIN.get(layer, 0.5) if thr is None else thr)

    def log(self, kind: str, t: float, **kw) -> None:
        self.events.append(dict(type=kind, t=round(float(t), 6), **kw))

    def _bar_at(self, t: float) -> int:
        return int(min(max(np.floor((t - self.d0) / self.bar + 1e-9), 0), self.N - 1))

    # ---- time
    def tb(self, bar: int, beat: float = 0.0) -> float:
        """Seconds of beat `beat` (0-based, may be fractional) in bar `bar` (no swing)."""
        return self.d0 + (bar * 4 + beat) * self.beat

    def ts(self, bar: int, step: int) -> float:
        """Seconds of 16th step 0..15 in bar `bar`, with the piece's swing."""
        beat, sub = divmod(step, 4)
        off = 0.0
        if self.swing:
            if self.swing_level == "8":
                off = (1.0 / 6.0) * self.swing if sub >= 2 else 0.0
            else:
                off = (1.0 / 12.0) * self.swing if sub % 2 else 0.0
        return self.d0 + (bar * 4 + beat + sub / 4.0 + off) * self.beat

    def info(self, bar: int) -> tuple[str, int, int, str]:
        return self.kind_at[min(max(bar, 0), self.N - 1)]

    def start_of(self, kind: str) -> list[int]:
        return [s["bar0"] for s in self.secs if s["kind"] == kind]

    # ---- harmony
    def key_midi(self, octave: int = 3) -> int:
        return 12 * (octave + 1) + self.root_pc

    def set_progression(self, degrees: list, kinds, bpc: int = 1, octave: int = 3, lo: int = 52, hi: int = 74, major3=()):
        """degrees: scale degree per chord; kinds: chord kind (str or list); bpc: bars per chord."""
        ks = kinds if isinstance(kinds, (list, tuple)) else [kinds] * len(degrees)
        raw = [chord_midi(self.key_midi(octave), self.mode, d, k, major3=(i in major3)) for i, (d, k) in enumerate(zip(degrees, ks))]
        self.prog = [dict(deg=d, kind=k, raw=r, root_pc=r[0] % 12) for d, k, r in zip(degrees, ks, raw)]
        for c, v in zip(self.prog, voice_chords(raw, lo, hi)):
            c["voiced"] = v
        self.bpc = bpc

    def chord(self, bar: int) -> dict:
        return self.prog[(bar // self.bpc) % len(self.prog)]

    def bass_root(self, bar: int, octave: int = 1) -> int:
        """MIDI of the chord root in the given octave (C1 = 24)."""
        pc = self.chord(bar)["root_pc"]
        return 12 * (octave + 1) + pc

    def scale_pitch(self, bar: int, offset: int, octave: int = 4) -> int:
        """MIDI for a chord-relative scale step (0 = chord root) around the given octave."""
        c = self.chord(bar)
        return degree_note(self.key_midi(octave), self.mode, c["deg"] + offset)

    # ---- placement
    def _muted(self, track: str, t: float) -> bool:
        return self.sec(self._bar_at(t))["elements"].get(track) is False

    def put(self, track: str, x: np.ndarray, t: float, gain: float = 1.0, pan: float = 0.0, norm: bool = True) -> None:
        if self._muted(track, t):  # the form switched this stem off in the section the note starts in
            return
        if norm:
            pk = np.abs(x).max()
            x = x / pk if pk > 0 else x
        mix_into(self.tracks[track], x, int(round(t * SR)), gain, pan)

    def put_end(self, track: str, x: np.ndarray, t_end: float, gain: float = 1.0, pan: float = 0.0, norm: bool = True) -> None:
        """Place x so that its last sample falls exactly on time t_end (risers that end on the drop)."""
        if self._muted(track, t_end - 0.001):
            return
        if norm:
            pk = np.abs(x).max()
            x = x / pk if pk > 0 else x
        mix_into(self.tracks[track], x, int(round(t_end * SR)) - x.shape[-1], gain, pan)

    def hit(self, track: str, x: np.ndarray, t: float, gain: float = 1.0, pan: float = 0.0, kick: bool = False, norm: bool = False, snare: bool = False) -> None:
        if self._muted(track, t):
            return
        self.put(track, x, t, gain, pan, norm)
        if kick and gain >= 0.4:  # ghost notes neither pump the side-chain nor count as grid hits
            self.kicks.append(t)
        if snare and gain >= 0.3:
            self.snares.append(t)
        self.hits.append((track, t))

    def pattern(self, track: str, x: np.ndarray, pat: str, bar: int, gain: float = 1.0, pan: float = 0.0, kick: bool = False, jitter: float = 0.06, only_steps=None,
                snare: bool = False) -> None:
        """Place `x` on the 16th steps of `pat` ('X' loud, 'x', 'o' soft, 'g' ghost, '.' rest) in a bar."""
        for s, ch in enumerate(pat[:16]):
            v = VEL.get(ch, 0.0)
            if v <= 0 or (only_steps is not None and s not in only_steps):
                continue
            v *= 1.0 + jitter * (self.rng.uniform() * 2 - 1)
            self.hit(track, x, self.ts(bar, s), gain * v, pan, kick, False, snare)

    def roll(self, track: str, x: np.ndarray, bar: int, s0: float, s1: float, count: int, g0: float = 0.4, g1: float = 1.0, pan: float = 0.0) -> None:
        """Roll of up to `count` hits between 16th steps s0 and s1 of a bar, snapped to the (swung) 16th grid, velocity ramping g0 -> g1."""
        steps = sorted({int(round(s0 + (s1 - s0) * k / max(1, count - 1))) for k in range(count)})
        for j, s in enumerate(steps):
            u = j / max(1, len(steps) - 1)
            self.hit(track, x, self.ts(bar, min(15, s)), g0 + (g1 - g0) * u, pan)

    def end_t(self) -> float:
        """The last bar line (where the button lands)."""
        return self.d0 + self.N * self.bar
