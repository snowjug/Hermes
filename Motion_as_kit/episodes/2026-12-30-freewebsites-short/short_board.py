"""short_board.py: the shot list of the cut Short (the man vanishing), for longform/vertical.py.  Word times from data/lyrics.json,
estimated before the voice exists.  Writes <run>/work/short_shots.json."""
import json
import pathlib
import sys

EP = pathlib.Path(__file__).resolve().parent
LONG = EP.parent / "2026-12-30-freewebsites"
sys.path.insert(0, str(LONG))
sys.path.insert(0, str(EP.parents[1] / "longform"))
import compose as c  # noqa: E402
import storyboard as sb  # noqa: E402  (captures, derived stills, punch-ins)
from PIL import Image  # noqa: E402

WORK = sb.WORK
script = json.loads((EP / "script.json").read_text())
voice = json.loads((EP / "episode.json").read_text())["voice"]
ASPECT = 1000 / 860  # the Short's panel


def times():
    f = EP / "data/lyrics.json"
    if f.exists():
        lyr = json.loads(f.read_text())["lines"]
        dur = json.loads((EP / "data/audio.json").read_text())["duration"]
        return [(l["start"], l["end"], [(w["w"], w["start"], w["end"]) for w in l["words"]]) for l in lyr], dur, False
    t, out = voice["lead"], []
    for line in script["lines"]:
        words = line["text"].split()
        d = sum(0.5 + 0.185 * len(s.split()) for s in line["say"]) + voice["sentence_gap"] * (len(line["say"]) - 1)
        out.append((t, t + d, [(w, t + d * k / len(words), t + d * (k + 0.9) / len(words)) for k, w in enumerate(words)]))
        t += d + line.get("pause_after", voice["line_gap"])
    return out, t + voice["tail"], True


TIMES, DURATION, ESTIMATE = times()


def L(n):
    return 0.0 if n == 1 else TIMES[n - 1][0] - 0.12


def END(n):
    return L(n + 1) if n < len(TIMES) else DURATION


def W(n, word, nth=0):
    found = [s for w, s, e in TIMES[n - 1][2] if c.fold_word(w) == c.fold_word(word)]
    if len(found) <= nth:
        raise SystemExit(f"line {n} has no word {word!r}: {script['lines'][n - 1]['text']}")
    return found[nth] - 0.08


KEYS = {"disappear", "nothing", "free", "photopea", "lasso", "contentaware", "ok", "smudges", "deselect", "again", "never", "gone", "laptop", "ads",
        "six", "list", "channel", "close", "photoshop"}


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


def end_card():
    """the long video as the viewer will see it: its thumbnail over its title (the panel's aspect, twice the size)"""
    card = Image.new("RGB", (2000, 1720), c.NAVY)
    thumb = Image.open(LONG / "publish/thumbnail.jpg").convert("RGB").resize((1840, 1035), Image.LANCZOS)
    card.paste(thumb, (80, 75), c.rr_mask(1840, 1035, 40))
    title = json.loads((LONG / "episode.json").read_text())["title"]
    for k, line in enumerate(c.wrap(title, lambda s: c.text_width(s, 112, 900, 875), 1800)):
        c.text(card, line, 1000, 1230 + 135 * k, 112, c.WHITE, 900, 875)
    c.paste_rr(card, (500, 1490), (1000, 120), (255, 210, 40), 60)
    c.text(card, "Full video on the channel", 1000, 1550, 68, c.NAVY, 800)
    out = sb.DERIVED / "short-endcard.jpg"
    card.save(out, quality=94)
    return str(out)


def shots():
    sb.derive()
    sb.SOURCES["end_card"] = end_card()
    v, pp = sb.CAPS["vanish"], sb.CAPS["photopea"]
    ix, fr = sb.ix, sb.fr
    outline = json.loads((LONG / "publish/thumb_src/outline.json").read_text())["man"]
    s = c.Still(sb.SOURCES["man_before"]).w / 2400
    cx, cy = sum(p[0] for p in outline) / len(outline), sum(p[1] for p in outline) / len(outline)
    poly = [[((x - cx) * 1.1 + cx) * s, ((y - cy) * 1.04 + cy) * s] for x, y in outline]
    S, flashes = [], []

    def add(t0, src, frames=None, camera=None, **kw):
        S.append({"t0": round(t0, 3), "kind": "screen", "source": src, "frames": frames or [[0.0, 0]],
                  "camera": camera, **kw})

    def cam(*keys):
        if len(keys) == 1:
            return [[0.0, keys[0]], [1.0, keys[0]]]
        return [[k / (len(keys) - 1), c_] for k, c_ in enumerate(keys)]

    gone = 0.85
    add(0.0, "man_before", camera=cam([760, 520, 760], [760, 520, 690]), highlights=[{"poly": poly, "in": 0.0, "out": 1.0, "width": 12}])
    add(gone, "man_after", camera=cam([760, 520, 720], [800, 500, 1050]), cut=True)
    flashes.append(gone)
    a = L(2)
    S.append({"t0": round(a, 3), "kind": "price", "new_at": round(W(2, "Just") - a - 0.25, 3),
              "old": {"name": "Photoshop", "price": "US$19.99", "note": "a month, yearly plan, desktop app"},
              "new": {"name": "This website", "price": "US$0", "note": "free in your browser"}})
    add(L(3), "photopea", frames=[[0.0, ix("photopea", "editor-home")]], camera=cam([720, 330, 760], [720, 330, 620]))
    add(W(3, "Pick"), "vanish", frames=sb.steps("vanish", (0, "lasso-target"), (0.25, "lasso-flyout"), (0.55, "lasso-poly-target"), (0.8, "lasso")),
        camera=cam([170, 190, 420], [160, 185, 370]), cursor=True)
    draws = [e["i"] for e in v.events if e["tag"] == "draw"]
    add(W(3, "click"), "vanish", frames=[[0.0, ix("vanish", "draw-start")]] + c.spread(draws, 0.04, 0.98),
        camera=cam([475, 446, 420], [480, 430, 360]), cursor=True)
    add(L(4), "vanish", frames=[[0.0, ix("vanish", "selected")], [0.5, ix("vanish", "selected", -1)]], camera=cam([475, 446, 440], [475, 446, 380]))
    add(W(4, "open"), "vanish", frames=sb.steps("vanish", (0, "edit-target"), (0.2, "edit-menu"), (0.65, "fill-target")),
        camera=cam([230, 260, 470], [200, 300, 420]), cursor=True)
    add(W(4, "pick"), "vanish", frames=sb.steps("vanish", (0, "fill-dialog"), (0.3, "aware-target"), (0.55, "aware")),
        camera=cam([320, 262, 440], [315, 250, 380]), cursor=True, highlights=[sb.hl([220, 200, 345, 228], 0.55, 1.0)])
    done = min(W(5, "sea") + 0.1, END(5) - 0.6)
    add(L(5), "vanish", frames=[[0.0, ix("vanish", "ok-target")]], camera=cam([320, 270, 420], [315, 300, 360]), cursor=True)
    add(done, "vanish", frames=[[0.0, ix("vanish", "clean")]], camera=cam([500, 453, 540], [500, 453, 620]), cut=True)
    flashes.append(done)
    a, b = L(6), END(6)
    smudges = [[478, 308, 530, 398], [441, 440, 469, 458], [533, 438, 561, 456]]
    near = W(6, "Deselect") - 0.1  # first the whole photo with its smudges ringed, then a hard zoom in to fix them
    add(a, "vanish", frames=[[0.0, ix("vanish", "clean")]], camera=cam([500, 453, 615], [500, 453, 570]),
        highlights=[sb.hl(box, 0.05, 1.0) for box in smudges])
    k = lambda w: sb.frac(W(6, w), near, b)
    add(near, "vanish", frames=sb.steps("vanish", (0, "clean"), (k("loop") - 0.05, "fix-loop"), (k("fill"), "fix-filled"), (0.85, "fixed")),
        camera=cam([500, 390, 270], [501, 420, 230]), cut=True)
    add(L(7), "photopea", frames=[[0.0, ix("photopea", "fully-local")]], camera=cam([1000, 610, 640], [1000, 700, 580]),
        highlights=[sb.hl(pp.marks["fully-local-box"], 0.15)])
    a, b = L(8), END(8)
    laptop = W(8, "It's") - 0.1  # the catch on the real editor: its own ad column, ringed on "ads"
    add(a, "man_after", camera=cam([760, 520, 900], [800, 500, 1000]),
        tags=[{"text": "Free", "pos": [260, 560], "in": sb.frac(W(8, "free"), a, laptop), "style": "green", "size": 72}])
    k = lambda w: sb.frac(W(8, w), laptop, b)
    add(laptop, "photopea", frames=[[0.0, ix("photopea", "editor-home")]], camera=cam([1000, 400, 840], [1060, 385, 780]),
        tags=[{"text": "Easier on a laptop", "pos": [430, 1090], "in": k("laptop"), "style": "yellow", "size": 56},
              {"text": "Free version: a few ads", "pos": [430, 1210], "in": k("ads"), "style": "white", "size": 48}],
        highlights=[sb.hl([1282, 52, 1436, 622], k("ads"), 1.0)])
    wh, sq, vc, merge, orc, am = (sb.CAPS[n] for n in ("wormhole", "squoosh", "videocutter", "pdf24_merge", "openresume", "audiomass"))
    tiles = [
        {"title": "Résumés", "thumb": {"source": "openresume", "frame": orc.index("top"), "crop": [720, 60, 1360, 420]}},
        {"title": "Big files", "thumb": {"source": "wormhole", "frame": wh.index("ready"), "crop": [352, 104, 1088, 520]}},
        {"title": "Shrink photos", "thumb": {"source": "squoosh", "frame": sq.index("whole"), "crop": [300, 80, 980, 462]}},
        {"title": "Cut videos", "thumb": {"source": "videocutter", "frame": vc.index("end-done"), "crop": [320, 163, 960, 522]}},
        {"title": "Fix sound", "thumb": {"source": "audiomass", "frame": am.index("normalized-clear"), "crop": [0, 100, 1440, 730]}},
        {"title": "Sign PDFs", "thumb": {"source": "pdf24_merge", "frame": merge.index("home"), "crop": [60, 250, 1380, 790]}},
    ]
    a = L(9)
    S.append({"t0": round(a, 3), "kind": "grid", "tiles": [dict(t, at=0.14 * j) for j, t in enumerate(tiles)]})
    add(W(9, "full"), "man_after", camera=cam([800, 500, 1150], [760, 520, 900]),
        tags=[{"text": "The full list is on the channel", "pos": [470, 560], "in": 0.05, "style": "yellow", "size": 52}])
    add(max(TIMES[8][1] + 0.2, W(9, "full") + 1.2), "end_card", camera=cam([1000, 860, 2000], [1000, 860, 1960]),
        highlights=[sb.hl([490, 1480, 1510, 1620], 0.4, 1.0)])
    # the loop: the first frame's picture for the last moment
    add(DURATION - 0.5, "man_before", camera=cam([760, 520, 760]), highlights=[{"poly": poly, "in": 0.0, "out": 1.0, "width": 12}], cut=True)
    for a, b in zip(S, S[1:]):
        a["t1"] = b["t0"]
    S[-1]["t1"] = round(DURATION, 3)
    for shot in S:
        if shot["kind"] == "screen" and shot["source"] != "end_card":  # a punch-in would crop the card's words
            sb.hold(shot, 0.7)
            sb.punch(shot, every=1.4, gap=1.7, aspect=ASPECT)
    return S, flashes


def main():
    S, flashes = shots()
    used = {s.get("source") for s in S} | {s.get("a") for s in S} | {s.get("b") for s in S}
    used |= {t["thumb"]["source"] for s in S for t in s.get("tiles", [])}
    headline = [{"word": w, "t": t} for w, t in (("ERASE", 0.0), ("HIM", 0.0), ("FOR", 0.15), ("FREE", 0.3))]
    spec = {"fps": 30, "duration": round(DURATION, 3), "sources": {k: v for k, v in sb.SOURCES.items() if k in used}, "shots": S,
            "headline": headline, "badge": {"text": "Photopea · free website", "t": 0.6}, "captions": captions(), "flashes": flashes,
            "estimate": ESTIMATE}
    c.check_shots(S, spec["duration"], tol=0.001)
    (WORK / "short_shots.json").write_text(json.dumps(spec, ensure_ascii=False, indent=1))
    print(f"{len(S)} shots, {DURATION:.1f} s ({'estimate' if ESTIMATE else 'voice'}), gaps between visuals:",
          [round(s["t1"] - s["t0"], 1) for s in S])


if __name__ == "__main__":
    main()
