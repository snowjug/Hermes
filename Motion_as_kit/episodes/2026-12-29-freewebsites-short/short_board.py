"""short_board.py: the shot list of the cut Short (Photopea healing), for longform/vertical.py.  Word times from data/lyrics.json,
estimated before the voice exists.  Writes <run>/work/short_shots.json."""
import json
import pathlib
import sys

EP = pathlib.Path(__file__).resolve().parent
LONG = EP.parent / "2026-12-29-freewebsites"
sys.path.insert(0, str(LONG))
sys.path.insert(0, str(EP.parents[1] / "longform"))
import compose as c  # noqa: E402
import storyboard as sb  # noqa: E402  (captures, derived photos)

WORK = sb.WORK
script = json.loads((EP / "script.json").read_text())
voice = json.loads((EP / "episode.json").read_text())["voice"]


def times():
    f = EP / "data/lyrics.json"
    if f.exists():
        lyr = json.loads(f.read_text())["lines"]
        dur = json.loads((EP / "data/audio.json").read_text())["duration"]
        return [(l["start"], l["end"], [(w["w"], w["start"], w["end"]) for w in l["words"]]) for l in lyr], dur, False
    t, out = voice["lead"], []
    for line in script["lines"]:
        words = line["text"].split()
        d = sum(0.59 + 0.188 * len(s.split()) for s in line["say"]) + voice["sentence_gap"] * (len(line["say"]) - 1)  # measured pace
        out.append((t, t + d, [(w, t + d * k / len(words), t + d * (k + 1) / len(words)) for k, w in enumerate(words)]))
        t += d + voice["line_gap"]
    return out, t + voice["tail"], True


TIMES, DURATION, ESTIMATE = times()


def L(n):
    return 0.0 if n == 1 else TIMES[n - 1][0] - 0.12


def W(n, word):
    return [s for w, s, e in TIMES[n - 1][2] if c.fold_word(w) == c.fold_word(word)][0] - 0.08


KEYS = {"disappear", "gone", "healing", "bigger", "let", "swipe", "clears", "photoshop", "pay", "photopea", "free", "account", "install",
        "never", "computer", "six", "list", "channel", "brush", "person", "miss", "paint", "laptop"}


def captions():
    """2-3 words a chunk, one keyword pill; each chunk stays until the next one starts"""
    chunks = []
    for start, end, words in TIMES:
        group = []
        for w, s, e in words:
            group.append((w, s, e))
            if len(group) == 3 or w.endswith((",", ".", ":", "?")):
                chunks.append(group)
                group = []
        if group:
            chunks.append(group)
    out = []
    for k, g in enumerate(chunks):
        t0 = g[0][1] - 0.05 if k else 0.0
        t1 = chunks[k + 1][0][1] - 0.05 if k + 1 < len(chunks) else DURATION
        key = next((w for w, _, _ in g if c.fold_word(w) in KEYS), g[-1][0])
        out.append({"text": " ".join(w.rstrip(",.:") for w, _, _ in g), "t0": round(max(0.0, t0), 3), "t1": round(t1, 3), "key": key})
    return out


def shots():
    sb.derive()
    pp = sb.CAPS["photopea"]
    idx = pp.index
    seq = lambda *tags, u0=0.0, u1=1.0: sb.fr("photopea", *tags, u0=u0, u1=u1)
    surf = [410, 428, 430]
    S = []

    def add(t0, **kw):
        S.append({"t0": round(t0, 3), "kind": "screen", "source": "photopea", **kw})

    add(0.0, frames=[[0.0, idx("opened")]] + seq("s4-done", "s5-done", "s6-done", "s1-done", "s2-done", "s3-done", "s7-done", u0=0.12, u1=0.98),
        camera=[[0.0, surf], [1.0, [390, 438, 470]]])
    editor = [640, 420, 960]
    # zoom in from the whole editor: the dark surround makes the cut read as a new picture
    add(L(2), frames=[[0.0, idx("s4-aim")]] + seq("s4-paint", u0=0.2, u1=0.65) + [[0.7, idx("s4-done")]],
        camera=[[0.0, editor], [0.1, editor], [0.38, [430, 415, 300]], [1.0, [440, 415, 270]]])
    add(L(3), frames=[[0.0, idx("s4-done")]], camera=[[0.0, [260, 330, 520]], [1.0, [200, 320, 440]]],
        highlights=[sb.hl([4, 251, 36, 284], 0.2)])
    add(W(3, "bigger"), frames=[[0.0, idx("s5-aim")]] + seq("s5-paint", u0=0.1, u1=0.55) + [[0.6, idx("s5-done")]],
        camera=[[0.0, [400, 430, 300]], [0.6, [405, 430, 300]], [1.0, [420, 440, 520]]])
    add(L(4), frames=seq("s6-aim", "s6-paint", "s6-done", "s1-aim", "s1-paint", "s1-done", "s2-aim", "s2-paint", "s2-done", u0=0.0, u1=0.85),
        camera=[[0.0, editor], [1.0, [600, 420, 860]]])
    add(W(4, "the"), kind="wipe", a="beach_before", b="beach_after", camera=[[0.0, [540, 520, 1060]], [1.0, [520, 520, 960]]],
        divider=[[0.0, [0.0]], [0.75, [1.0]], [1.0, [1.0]]], labels=["AFTER", "BEFORE"])
    add(W(4, "Miss"), frames=[[0.0, idx("s7-aim")]] + seq("s7-paint", u0=0.15, u1=0.6) + [[0.66, idx("s7-done")]],
        camera=[[0.0, [540, 440, 360]], [1.0, [550, 445, 320]]])
    add(L(5), kind="price", new_at=round(W(5, "pay") - L(5) - 0.35, 3),
        old={"name": "Photoshop", "price": "US$19.99", "note": "a month, on a computer"},
        new={"name": "This website", "price": "US$0", "note": "free in your browser"})
    add(L(6), frames=[[0.0, idx("editor-home")]], camera=[[0.0, [720, 330, 720]], [1.0, [720, 330, 640]]])
    n0 = W(6, "nothing")
    add(n0, source="beach_after", camera=[[0.0, [560, 520, 1060]], [1.0, [520, 520, 960]]],
        tags=[{"text": "Nothing to install", "pos": [330, 1190], "in": 0.05, "style": "white"},
              {"text": "No account", "pos": [760, 1190], "in": 0.5, "style": "white"}])
    add(W(6, "easiest") - 0.3, frames=[[0.0, idx("clean")]], camera=[[0.0, editor], [1.0, [600, 420, 860]]],
        tags=[{"text": "Easiest on a laptop", "pos": [540, 520], "in": 0.1, "style": "yellow", "size": 54}])
    add(L(7), frames=[[0.0, idx("fully-local")]], camera=[[0.0, [1000, 610, 604]], [1.0, [1000, 610, 600]]],
        highlights=[sb.hl(pp.marks["fully-local-box"], 0.2)])
    wh, sq, vc, merge, orc = (sb.CAPS[n] for n in ("wormhole", "squoosh", "videocutter", "pdf24_merge", "openresume"))
    am = sb.CAPS.get("audiomass")
    tiles = [
        {"title": "Résumés", "thumb": {"source": "openresume", "frame": orc.index("top"), "crop": [720, 60, 1360, 420]}},
        {"title": "Big files", "thumb": {"source": "wormhole", "frame": wh.index("ready"), "crop": [352, 104, 1088, 520]}},
        {"title": "Shrink photos", "thumb": {"source": "squoosh", "frame": sq.index("whole"), "crop": [300, 80, 980, 462]}},
        {"title": "Cut videos", "thumb": {"source": "videocutter", "frame": vc.index("end-done"), "crop": [320, 163, 960, 522]}},
        {"title": "Fix sound", "thumb": ({"source": "audiomass", "frame": am.index("normalized-clear"), "crop": [0, 100, 1440, 730]} if am else
                                          {"source": "photopea", "frame": idx("tool")})},
        {"title": "Sign PDFs", "thumb": {"source": "pdf24_merge", "frame": merge.index("home"), "crop": [60, 250, 1380, 790]}},
    ]
    a8 = L(8)
    add(a8, kind="grid", tiles=[dict(t, at=0.12 * k) for k, t in enumerate(tiles)])
    add(W(8, "full"), frames=[[0.0, idx("clean")]], camera=[[0.0, editor], [1.0, [600, 420, 860]]],
        tags=[{"text": "Full list on the channel", "pos": [540, 520], "in": 0.05, "style": "yellow", "size": 54}])
    # the loop: back to the first frame's picture for the last moment
    add(DURATION - 0.55, frames=[[0.0, idx("opened")]], camera=[[0.0, surf], [1.0, surf]])
    for a, b in zip(S, S[1:]):
        a["t1"] = b["t0"]
    S[-1]["t1"] = round(DURATION, 3)
    return S


def main():
    S = shots()
    used = {s.get("source") for s in S} | {s.get("a") for s in S} | {s.get("b") for s in S}
    used |= {t["thumb"]["source"] for s in S for t in s.get("tiles", [])}
    spec = {"fps": 30, "duration": round(DURATION, 3), "sources": {k: v for k, v in sb.SOURCES.items() if k in used}, "shots": S,
            "headline": [{"word": w, "t": t} for w, t in (("REMOVE", 0.0), ("PEOPLE", 0.0), ("FOR", 0.12), ("FREE", 0.3))],
            "badge": {"text": "Photopea · free website", "t": 0.6}, "captions": captions(), "estimate": ESTIMATE}
    c.check_shots(S, spec["duration"], tol=0.001)
    (WORK / "short_shots.json").write_text(json.dumps(spec, ensure_ascii=False, indent=1))
    print(f"{len(S)} shots, {DURATION:.1f} s ({'estimate' if ESTIMATE else 'voice'}), gaps between visuals:",
          [round(s["t1"] - s["t0"], 1) for s in S])


if __name__ == "__main__":
    main()
