"""Build an episode's sound cue sheet from its word timings and its beat grid, without index arithmetic.

analysis/sfx_mix.py runs episodes/<id>/sfx_cues.py with `cue`, `bed`, `typing`, `LY` (data/lyrics.json lines), `DUR`, `EP` and
`CONFIG` in scope, and collects every cue(t, name, db, pan, rate, take, length, fade, mode) call. `Sheet(globals())` binds to that
namespace: every builder below calls the sheet's own `cue` (looked up at call time, so a wrapper the sheet defines later, like a per-sound
trim, is honoured) and also keeps the cue in `.cues`. Without a namespace (tests, dry runs) `Sheet.load(<episode folder>)` only collects;
`.emit(cue)` plays the collection into any cue function. Pure python, no numpy. Times are seconds; every builder returns the time(s) it used.

    # episodes/<id>/sfx_cues.py
    from cues_lib import Sheet
    S = Sheet(globals())

    S.hit(S.cut_before("Hand it", snap=True), "whoosh_fast", -20)            # the cut before a line, put on the nearest beat (voice.snap: the line's own beat)
    S.at_cuts("whoosh_soft", -24, dt=0.04, snap=True, back=1)                 # or one whoosh at every cut between lines; back=1: the beat before, when the pause has one
    S.on_line("POV", "impact_small", -17, rate=0.85)                          # on a line's first word
    S.on_words("It profiles", ["run,", "then", ("the", 1)], "ui_blip", -23)    # ONE blip at "run," (a burst is one hit); each=True: a blip on each word; ("the", 1) is the second "the"
    t = S.t("You get", "diff")                                                # a word's start (end=True: its end)
    S.hit(S.beat_after(t), "ui_tick", -28)                                    # on the next beat; S.bar_after(t) for the next downbeat
    S.on_beats(S.t("Subscribe"), DUR - 1.0, "ui_tick", -30, every=2)          # ONE cue on the span's first beat; each=True: every second beat in the span
    S.ticks(S.t("On a copy", "237"), S.t("On a copy", "upstream"), 38, "ui_tick", -30, 0.9, 1.5)   # ONE tick at the start of the roll; each=True: n ticks, pitch rising

SPARSE SOUND (RUNBOOK section 18): effects are punctuation (a transition per cut, an impact on a reveal, a riser, the hook hit, the end-card sound, ONE signature sound), never one per word,
caption or counter step. So on_words, on_beats and ticks (and sfx_mix.typing / type_words) cue ONE hit per burst unless each=True; SFX_PROFILE=dense brings the old one-per-item behaviour back
(tests, diffs, never an upload). A sheet may declare SIGNATURE = "<sound>" (the one sound allowed more than 6 times a minute). sfx_mix.py then thins the sheet to the policy (analysis/sfx_sparse.py).

Queries are matched like sfx_mix.line()/W(): case and punctuation folded, `q` only has to appear in the line's text.
The beat grid is data/audio.json's (audio_vo.py: music_meta.json, else episode.json music.bpm); with a nominal grid `S.nominal` is True and
the beat helpers still work but mean nothing musical.
"""
import bisect, json, os, re
from pathlib import Path

fold = lambda s: s.lower().replace("’", "'").replace("“", '"').replace("”", '"')
norm = lambda s: re.sub(r"[^a-z0-9()]", "", fold(s))


def _each(each):
    """RUNBOOK section 18: a burst (a counter, typing, a list of words) is ONE hit. `each=None` means one cue per burst, unless SFX_PROFILE=dense brings the old one-per-item back."""
    return each if each is not None else os.environ.get("SFX_PROFILE", "sparse").strip().lower() == "dense"


class Sheet:
    def __init__(self, ns=None, lines=None, audio=None, dur=None):
        """ns: the namespace sfx_mix.py runs the sheet in (pass globals()). Or give lines (lyrics.json's "lines"), audio (audio.json) and dur."""
        self.ns = ns
        self.cues = []
        if lines is None:
            lines = ns["LY"]
        self.lines = lines
        if audio is None and ns is not None and "EP" in ns:
            f = Path(ns["EP"]) / "data" / "audio.json"
            audio = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
        audio = audio or {}
        self.dur = float(dur if dur is not None else (ns or {}).get("DUR") or audio.get("duration") or (lines[-1]["end"] + 1.0 if lines else 0.0))
        self.beats = [float(b) for b in audio.get("beats", [])]
        self.downbeats = [float(b) for b in audio.get("downbeats", [])]
        self.bpm = float(audio.get("bpm", 0.0))
        self.nominal = audio.get("grid_source", "nominal") == "nominal"

    @classmethod
    def load(cls, episode_dir):
        """A sheet for an episode folder without sfx_mix.py (it only collects cues)."""
        d = Path(episode_dir)
        lines = json.loads((d / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
        f = d / "data" / "audio.json"
        return cls(lines=lines, audio=json.loads(f.read_text(encoding="utf-8")) if f.exists() else {})

    # ------------------------------------------------------------ the script
    def line(self, q, nth=0):
        """The lyrics line whose text contains q (the nth such line)."""
        hits = [l for l in self.lines if fold(q) in fold(l["text"])]
        if nth >= len(hits):
            raise LookupError(f"no line {nth} containing {q!r}; the lines start: " + " | ".join(l["text"][:24] for l in self.lines))
        return hits[nth]

    def word(self, line_q, word_q, nth=0):
        """The word {w, start, end, [syl]} of a line; word_q matches the word's letters ('slow.' = 'slow'), nth picks a repeat."""
        l = self.line(line_q)
        hits = [w for w in l["words"] if norm(w["w"]) == norm(word_q)]
        if nth >= len(hits):
            raise LookupError(f"no word {nth} {word_q!r} in {l['text']!r}")
        return hits[nth]

    def t(self, line_q, word_q=None, nth=0, end=False):
        """Start (or end) of a word; without word_q, of the line."""
        o = self.line(line_q) if word_q is None else self.word(line_q, word_q, nth)
        return o["end" if end else "start"]

    def syllables(self, line_q, word_q, nth=0):
        """[[start, end], ...] of a display word spoken as several words ('POV:' -> P, O, V)."""
        w = self.word(line_q, word_q, nth)
        return w.get("syl") or [[w["start"], w["end"]]]

    # ------------------------------------------------------------ the grid
    def _after(self, seq, t, n):
        if not seq:
            raise LookupError("no beat grid in data/audio.json (run audio_vo.py)")
        i = bisect.bisect_right(seq, t + 1e-6) + n - 1
        if i < len(seq):
            return seq[i]
        step = (seq[-1] - seq[0]) / (len(seq) - 1) if len(seq) > 1 else 0.5
        return seq[-1] + (i - len(seq) + 1) * step

    def beat_after(self, t, n=1):
        """The first beat after t (n=2: the one after that)."""
        return self._after(self.beats, t, n)

    def bar_after(self, t, n=1):
        """The first downbeat after t."""
        return self._after(self.downbeats, t, n)

    def beat_near(self, t):
        """The beat closest to t."""
        if not self.beats:
            raise LookupError("no beat grid in data/audio.json (run audio_vo.py)")
        i = bisect.bisect_left(self.beats, t)
        return min(self.beats[max(0, i - 1): i + 1], key=lambda b: abs(b - t))

    def beats_between(self, t0, t1, every=1, offset=0):
        """Beats in [t0, t1), every `every`-th one counted from the first beat in the span (offset skips some)."""
        inside = [b for b in self.beats if t0 - 1e-6 <= b < t1]
        return inside[offset::every]

    # ------------------------------------------------------------ cuts
    def _cut(self, i, snap, frac, lo, hi, back=0):
        l = self.lines[i]
        prev_end = self.lines[i - 1]["end"] if i else 0.0
        gap = l["start"] - prev_end if i else 1.0
        t = l["start"] - min(hi, max(lo, gap * frac))  # as sfx_mix.cut(): a share of the pause, 40-180 ms before the line
        if snap and self.beats and i:
            room = [b for b in self.beats if prev_end + 0.02 <= b <= l["start"] + 0.04]  # between the lines; the first word's own beat counts (voice.snap puts it within ~30 ms)
            if room:
                k = room.index(min(room, key=lambda b: abs(b - t)))  # the beat in the pause nearest the plain cut
                t = room[max(0, k - back)]
        return t

    def cut_before(self, line_q, snap=False, frac=0.45, lo=0.04, hi=0.18, back=0):
        """Where the picture cuts just before a line: 45% of the way back into the pause, 40-180 ms ahead of the first word.
        snap=True moves it to the nearest beat between the previous line's end and the line's first word (that word's own beat included,
        which is where voice.snap puts it; back=1 takes the beat before that when the pause holds one); left alone when no beat lies there."""
        return self._cut(self.lines.index(self.line(line_q)), snap, frac, lo, hi, back)

    def cuts(self, snap=False, frac=0.45, lo=0.04, hi=0.18, back=0):
        """The cut before every line but the first."""
        return [self._cut(i, snap, frac, lo, hi, back) for i in range(1, len(self.lines))]

    # ------------------------------------------------------------ cues
    def hit(self, t, name, db, **kw):
        """One cue (kw: pan, rate, take, length, fade, mode as in sfx_mix.cue). Returns t."""
        self.cues.append({"t": float(t), "name": name, "db": float(db), **kw})
        if self.ns is not None:
            self.ns["cue"](t, name, db, **kw)
        return t

    def on_words(self, line_q, words, name, db, dt=0.0, at="start", each=None, **kw):
        """A cue at each word of a line. words: queries, or (query, nth) for a repeated word. at: "start", "mid" or "end" of the word;
        dt shifts it (negative: ahead of the word). A burst is ONE hit (RUNBOOK section 18): by default only the FIRST word gets its cue;
        each=True (or SFX_PROFILE=dense) cues every word as before."""
        out = []
        for w in words:
            q, nth = w if isinstance(w, tuple) else (w, 0)
            o = self.word(line_q, q, nth)
            t = {"start": o["start"], "end": o["end"], "mid": (o["start"] + o["end"]) / 2}[at]
            out.append(self.hit(t + dt, name, db, **kw))
            if not _each(each):
                break
        return out

    def on_line(self, line_q, name, db, dt=0.0, nth=0, **kw):
        """A cue at a line's first word."""
        return self.hit(self.line(line_q, nth)["start"] + dt, name, db, **kw)

    def at_cuts(self, name, db, dt=0.0, snap=False, back=0, skip=0, **kw):
        """A cue at every cut between lines (skip: leave out the first `skip` cuts). Returns the times."""
        return [self.hit(t + dt, name, db, **kw) for t in self.cuts(snap, back=back)[skip:]]

    def on_beats(self, t0, t1, name, db, every=1, offset=0, dt=0.0, each=None, **kw):
        """A cue on the beats in [t0, t1) (every=4 with the first beat a downbeat: once a bar). A burst is ONE hit (RUNBOOK section 18): by default only the
        first beat of the span gets its cue; each=True (or SFX_PROFILE=dense) cues every beat as before."""
        bs = self.beats_between(t0, t1, every, offset)
        return [self.hit(b + dt, name, db, **kw) for b in (bs if _each(each) else bs[:1])]

    def ticks(self, t0, t1, n, name, db, r0=1.0, r1=1.0, shape=None, each=None, **kw):
        """n cues from t0 to t1, their pitch (rate) going from r0 to r1; shape bends the spacing (u in 0..1 -> 0..1). A burst is ONE hit (RUNBOOK section 18):
        by default only the first tick is cued; each=True (or SFX_PROFILE=dense) cues all n as before."""
        shape = shape or (lambda u: u)
        count = n if _each(each) else min(n, 1)
        return [self.hit(t0 + (t1 - t0) * shape((i + 0.5) / n), name, db, rate=r0 + (r1 - r0) * (i + 0.5) / n, **kw) for i in range(count)]

    # ------------------------------------------------------------ checks
    def emit(self, cue):
        """Play the collected cues into a cue(t, name, db, **kw) function."""
        for c in self.cues:
            cue(c["t"], c["name"], c["db"], **{k: v for k, v in c.items() if k not in ("t", "name", "db")})

    def problems(self):
        """Cues that fall outside the programme."""
        return [f"{c['name']} at {c['t']:.2f}s is outside 0..{self.dur:.2f}s" for c in self.cues if not -0.05 <= c["t"] <= self.dur + 0.05]
