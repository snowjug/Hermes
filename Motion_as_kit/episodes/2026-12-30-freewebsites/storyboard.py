"""storyboard.py: the shot list of the 30 Dec rework of "7 Free Websites That Replace Apps You Pay For".

One loop per tool (REWORK-30DEC, Storytelling), a visible change at least every 2 s, word-highlight captions, "N of 7"
in the header.  Line and word times come from data/lyrics.json (voice); before the voice exists they are estimated from
the script.  Recordings: the 29 Dec run's (r20261229-2150-1) plus this run's man-vanishing and page recordings.
Writes <run>/work/shots.json for longform/compose.py.
"""
import json
import pathlib
import sys

from PIL import Image, ImageEnhance

EP = pathlib.Path(__file__).resolve().parent
KIT = EP.parents[1]
sys.path.insert(0, str(KIT / "longform"))
sys.path.insert(0, str(EP))
import compose  # noqa: E402
import line_ids  # noqa: E402

HOME = pathlib.Path.home()
RUN = HOME / "hermes-run/daily/runs/r20261230-1107-1"
OLD = HOME / "hermes-run/daily/runs/r20261229-2150-1"
WORK = RUN / "work"
DERIVED = WORK / "derived"
CAP, OCAP, OASSETS, ODL = WORK / "cap", OLD / "work/cap", OLD / "assets", OLD / "work/downloads"

script = json.loads((EP / "script.json").read_text())
voice = json.loads((EP / "episode.json").read_text())["voice"]


# ------------------------------------------------------------------ timing
def fold(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def estimated():
    """(start, end, [(word, start, end)]) per line at the pace measured on the 29 Dec takes (0.59 s + 0.188 s a word per
    sentence) plus the script's pauses"""
    t, out = voice["lead"], []
    for line in script["lines"]:
        dur = sum(0.5 + 0.185 * len(s.split()) for s in line["say"]) + voice["sentence_gap"] * (len(line["say"]) - 1)
        words = line["text"].split()
        step = dur / len(words)
        out.append((t, t + dur, [(w, t + step * k, t + step * (k + 0.9)) for k, w in enumerate(words)]))
        t += dur + line.get("pause_after", voice["line_gap"])
    return out, t + voice["tail"]


def measured():
    lyr = json.loads((EP / "data/lyrics.json").read_text())["lines"]
    dur = json.loads((EP / "data/audio.json").read_text())["duration"]
    if len(lyr) != len(script["lines"]):
        raise SystemExit(f"lyrics.json has {len(lyr)} lines, script.json {len(script['lines'])}: align again")
    return [(l["start"], l["end"], [(w["w"], w["start"], w["end"]) for w in l["words"]]) for l in lyr], dur


if (EP / "data/lyrics.json").exists():
    TIMES, DURATION = measured()
    ESTIMATE = False
else:
    TIMES, DURATION = estimated()
    ESTIMATE = True

POS = line_ids.positions(script)  # every line of this script has a name
IDS = sorted(POS, key=POS.get)


def L(n):
    """start of line n, a touch before its first word; the first line starts the video"""
    i = POS[n]
    return 0.0 if i == 0 else max(0.0, TIMES[i][0] - 0.15)


def END(n):
    i = POS[n]
    return L(IDS[i + 1]) if i + 1 < len(IDS) else DURATION


MISSING = []


def W(n, word, nth=0, lead=0.08):
    """start of the nth occurrence of a word in line n (folded), a touch early; unknown words are all reported at the end"""
    found = [s for w, s, _ in TIMES[POS[n]][2] if fold(w) == fold(word)]
    if len(found) <= nth:
        MISSING.append(f"{n}: {word!r} (#{nth}) in {script['lines'][POS[n]]['text']!r}")
        return L(n)
    return max(0.0, found[nth] - lead)


def SPOKEN_END(n):
    return TIMES[POS[n]][1]


def frac(t, a, b):
    return min(1.0, max(0.0, (t - a) / max(1e-6, b - a)))


# ------------------------------------------------------------------ sources
OLD_CAPS = ("photopea", "openresume", "wormhole", "squoosh", "videocutter", "pdf24_merge", "pdf24_sign", "pdf24_compress", "proofs",
            "proofs2", "parser", "about", "qr", "audiomass")
SOURCES = {n: str(OCAP / f"{n}.json") for n in OLD_CAPS}
SOURCES.update({"vanish": str(CAP / "vanish.json"), "pages": str(CAP / "pages.json"), "juniper": str(OASSETS / "juniper.jpg"),
                "husky": str(OASSETS / "husky.mp4"), "huskycut": str(ODL / "husky-cut.mp4"),
                "man_before": str(DERIVED / "man-before.jpg"), "man_selected": str(DERIVED / "man-selected.jpg"),
                "man_after": str(DERIVED / "man-after.jpg"), "man_first": str(DERIVED / "man-first.jpg"),
                "man_export": str(DERIVED / "man-export.jpg"), "resume_pdf": str(DERIVED / "resume-pdf.jpg"),
                "signed_pdf": str(DERIVED / "signed-pdf.jpg"), "merged_pdf": str(DERIVED / "merged-pages.jpg")})
CAPS = {k: compose.Capture(v) for k, v in SOURCES.items() if v.endswith(".json")}


def pop(im):
    """the thumbnail's lift (thumbs_30dec.py): the same on every derived still, so the hook matches what was clicked"""
    im = im.point([int(round(255 * (v / 255) ** 0.68)) for v in range(256)] * 3)
    return ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.08)).enhance(1.45)


def pdf_pages(path, size):
    """every page of a downloaded PDF as an image, its longer side `size` px (pypdfium2 from the run's scratch/pylib)"""
    sys.path.insert(0, str(RUN / "scratch/pylib"))
    import pypdfium2 as pdfium
    doc = pdfium.PdfDocument(str(path))
    return [doc[i].render(scale=size / max(doc[i].get_size())).to_pil().convert("RGB") for i in range(len(doc))]


def derive():
    """the photo cropped from the real recording: before, with Photopea's selection around him, after the first fill and
    after the clean-up; the downloaded photo; and the downloaded PDFs as pictures"""
    DERIVED.mkdir(parents=True, exist_ok=True)
    v = CAPS["vanish"]
    box = tuple(int(round(x * v.dsf)) for x in v.marks["image-box"])
    for name, i in (("man-before", v.index("opened")), ("man-selected", v.index("selected", -1)), ("man-first", v.index("clean")),
                    ("man-after", v.index("fixed"))):
        out = DERIVED / f"{name}.jpg"
        if not out.exists():
            pop(v.frame(i).crop(box)).save(out, quality=95)
    if not (DERIVED / "man-export.jpg").exists():
        pop(Image.open(WORK / "downloads/man-gone.jpg").convert("RGB")).save(DERIVED / "man-export.jpg", quality=95)
    for name, pdf in (("resume-pdf", "sam-taylor-resume.pdf"), ("signed-pdf", "trip-form-signed.pdf")):
        if not (DERIVED / f"{name}.jpg").exists():
            pdf_pages(ODL / pdf, 2400)[0].save(DERIVED / f"{name}.jpg", quality=93)
    if not (DERIVED / "merged-pages.jpg").exists():
        ims = pdf_pages(ODL / "merged.pdf", 900)
        wide = sum(i.width for i in ims) + 40 * (len(ims) + 1)
        sheet = Image.new("RGB", (wide, round(wide * 9 / 16)), (30, 34, 48))
        x = 40
        for im in ims:
            sheet.paste(im, (x, (sheet.height - im.height) // 2))
            x += im.width + 40
        sheet.save(DERIVED / "merged-pages.jpg", quality=93)


def fr(cap, *tags, upto=None, u0=0.0, u1=1.0):
    """frame keys: every recorded shot with one of these tags, in order, spread over u0..u1"""
    idx = [e["i"] for e in CAPS[cap].events if e["tag"] in tags]
    if upto:
        idx = idx[:upto]
    if not idx:
        raise SystemExit(f"{cap}: no frames tagged {tags}")
    return compose.spread(idx, u0, u1)


def ix(cap, tag, nth=0):
    return CAPS[cap].index(tag, nth)


def still(cap, tag, nth=0):
    return [[0.0, ix(cap, tag, nth)]]


def steps(cap, *pairs):
    """[(u, tag[, nth])] -> frame keys, never running backwards"""
    keys, last = [], -1.0
    for p in pairs:
        u, tag, nth = p[0], p[1], p[2] if len(p) > 2 else 0
        u = max(u, last + 0.005) if keys else 0.0
        keys.append([min(1.0, u), ix(cap, tag, nth)])
        last = keys[-1][0]
    return keys


# ------------------------------------------------------------------ shots
SHOTS, OVERLAYS = [], []


def add(t0, **spec):
    SHOTS.append({"t0": round(max(0.0, t0), 3), **spec})


def cam(*keys):
    """camera keys: cam(c) holds, cam(a, b, ...) moves evenly; a key may be (u, c)"""
    if len(keys) == 1:
        return [[0.0, keys[0]], [1.0, keys[0]]]
    if isinstance(keys[0], tuple):
        return [[u, c] for u, c in keys]
    return [[k / (len(keys) - 1), c] for k, c in enumerate(keys)]


def screen(t0, src, frames, camera, item=0, cursor=True, highlights=(), tags=(), **extra):
    add(t0, kind="screen", source=src, frames=frames, camera=camera, item=item, cursor=cursor, highlights=list(highlights),
        tags=list(tags), **extra)


def still_shot(t0, src, camera, **extra):
    add(t0, kind="screen", source=src, frames=[[0.0, 0]], camera=camera, cursor=False, **extra)


def hl(box, a=0.0, b=1.0, style="ring"):
    return {"box": [float(v) for v in box], "in": a, "out": b, "style": style}


def tag(text, x, y, a=0.0, b=1.0, style="yellow", size=44, strike=None):
    t = {"text": text, "pos": [x, y], "in": a, "out": b, "style": style, "size": size}
    if strike is not None:
        t["strike_at"] = strike
    return t


def chapter(n, line, heading, instead, thumb, until=None, more=(), **extra):
    a, b = L(line), END(until or line)
    add(a, kind="card", card="chapter", number=n, heading=heading, instead=instead, item=0, accent=n, thumb=thumb,
        transition="push", tags=[tag(f"{n} of 7", 1700, 120, frac(a + 0.7, a, b), 1.0, "dark", 52), *more], **extra)


def quote(t0, words, sub, sub_at, item=0, accent=0, **extra):
    add(t0, kind="card", card="quote", words=words, sub=sub, sub_at=sub_at, item=item, accent=accent, **extra)


def flash(t):
    OVERLAYS.append({"kind": "flash", "t0": round(t, 3)})


# CSS boxes and camera centres of the recordings (from gridded frames)
MAN = [475, 446, 520]
PHOTO = [493, 453, 900]
SKY = [502, 368, 230]
TWOSHIPS = [501, 446, 200]
SHIP = [547, 449, 220]
TOOLBAR = [220, 192, 520]
OPR = {"home": [360, 330, 720], "import": [720, 390, 980], "form": [520, 330, 1040], "split": [720, 380, 1400],
       "preview": [1046, 260, 640], "settings": [720, 430, 1440], "download": [880, 446, 1290]}
WH = {"home": [720, 420, 1200], "card": [720, 390, 1040], "link": [690, 340, 780], "enc": [720, 560, 700], "friend": [720, 400, 1180],
      "dl": [700, 340, 1060]}
SQ = {"full": [640, 360, 1280], "mid": [640, 340, 940], "new": [1000, 540, 640], "quality": [1030, 500, 640], "quiz": [615, 300, 620]}
VC = {"home": [640, 380, 1200], "editor": [640, 420, 1280], "video": [640, 345, 760], "timeline": [640, 560, 1280], "tools": [330, 180, 640],
      "result": [640, 290, 860]}
PDF = {"home": [720, 500, 1440], "merge_tile": [420, 380, 820], "files": [720, 480, 1000], "result": [720, 400, 1300], "pad": [720, 405, 760],
       "editor": [720, 405, 1440], "page": [894, 480, 700], "sigline": [860, 590, 520], "cfiles": [720, 520, 940], "cresult": [720, 370, 900]}
AM = {"full": [720, 405, 1440], "mid": [720, 420, 1280], "menu": [330, 186, 660], "dialog": [720, 430, 760]}
TOOLS = [720, 405, 1440]


def tile(name):
    """the whole tile of a PDF24 tool (the mark is its label; the icon sits above it)"""
    x0, y0, x1, y1 = CAPS["pages"].marks[f"pdf24tools:{name}"]
    return [x0, y0 - 62, x1, y1 + 4]


def tiles():
    """the seven tools as grid tiles (hook and recap)"""
    orc, wh, sq, vc, merge, am = (CAPS[n] for n in ("openresume", "wormhole", "squoosh", "videocutter", "pdf24_merge", "audiomass"))
    return [
        {"title": "Photopea", "sub": "Erase people", "thumb": {"source": "man_after"}},
        {"title": "OpenResume", "sub": "Résumés", "thumb": {"source": "openresume", "frame": orc.index("top"), "crop": [720, 60, 1360, 420]}},
        {"title": "Wormhole", "sub": "Big files", "thumb": {"source": "wormhole", "frame": wh.index("ready"), "crop": [352, 104, 1088, 520]}},
        {"title": "Squoosh", "sub": "Tiny photos", "thumb": {"source": "squoosh", "frame": sq.index("whole"), "crop": [300, 80, 980, 462]}},
        {"title": "Video Cutter", "sub": "Video clips", "thumb": {"source": "videocutter", "frame": vc.index("end-done"), "crop": [320, 163, 960, 522]}},
        {"title": "AudioMass", "sub": "Recordings", "thumb": {"source": "audiomass", "frame": am.index("normalized-clear"), "crop": [0, 100, 1440, 730]}},
        {"title": "PDF24", "sub": "PDFs", "thumb": {"source": "pdf24_merge", "frame": merge.index("home"), "crop": [60, 250, 1380, 790]}},
    ]


# ------------------------------------------------------------------ the video
def hook():
    outline = json.loads((EP / "publish/thumb_src/outline.json").read_text())["man"]
    iw = Image.open(DERIVED / "man-before.jpg").width
    s = iw / 2400
    cx, cy = sum(p[0] for p in outline) / len(outline), sum(p[1] for p in outline) / len(outline)
    poly = [[((x - cx) * 1.1 + cx) * s, ((y - cy) * 1.04 + cy) * s] for x, y in outline]
    wide, near = [760, 500, 1200], [757, 515, 1010]
    still_shot(0.0, "man_before", cam((0.0, wide), (1.0, [757, 505, 1120])), layout="full",
               highlights=[{"poly": poly, "in": 0.0, "out": 1.0}])
    still_shot(L("h2"), "man_selected", cam(near, [757, 515, 960]), layout="full")
    gone = min(W("h2", "disappear") + 0.55, END("h2") - 0.25)
    still_shot(gone, "man_after", cam((0.0, [757, 505, 1010]), (1.0, [800, 500, 1330])), layout="full")
    flash(gone)
    a, b = L("h3"), END("h3")
    k = lambda w: frac(W("h3", w), a, b)
    add(a, kind="wipe", a="man_before", b="man_after", layout="full", camera=cam([800, 500, 1280], [800, 500, 1180]),
        divider=[[0.0, [0.0]], [0.45, [1.0]], [1.0, [1.0]]],
        tags=[tag("Desktop Photoshop: $19.99/mo, yearly plan", 960, 90, k("Photoshop"), 1.0, "white", 52, strike=k("nothing")),
              tag("This: a free website", 960, 880, k("Just"), 1.0, "green", 56)])
    a, b = L("h4"), END("h4")
    add(a, kind="card", card="grid", heading="7 free websites", transition="push",
        tiles=[dict(t, at=0.15 + (b - a - 0.9) * j / 6) for j, t in enumerate(tiles())])
    a = L("h5")
    k = lambda w: frac(W("h5", w), a, END("h5"))
    screen(a, "pdf24_sign", fr("pdf24_sign", "applied", "moving", "placed", "on-the-line", u0=0.0, u1=0.75), cam(PDF["page"], PDF["sigline"]),
           cursor=False,
           tags=[tag("7", 180, 140, 0.0, 1.0, "green", 80), tag("No printer", 960, 900, k("printer"), 1.0, "white", 60)])


def photopea():
    v, pp = CAPS["vanish"], CAPS["photopea"]
    I = dict(item=1, title="1 of 7 · Erase people", site="photopea.com")
    a = L("p0")
    k = lambda w: frac(W("p0", w), a, END("p0"))
    drag = [e["i"] for e in v.events if e["tag"] == "crop-drag"]
    screen(a, "vanish", steps("vanish", (0, "opened"), (k("You"), "crop-tool-target"), (k("might"), "crop-tool"), (k("crop") - 0.02, "crop-handle"))
           + compose.spread(drag, k("crop") + 0.06, 0.92) + [[0.94, ix("vanish", "crop-preview")]],
           cam((0.0, PHOTO), (1.0, [500, 453, 860])), **I, tags=[tag("1 of 7", 180, 170, 0.0, k("You"), "yellow", 80)])
    screen(L("p2"), "vanish", still("vanish", "cropped"), cam([493, 453, 900], [493, 453, 700]), **I, cursor=False,
           tags=[tag("Half the beach: gone", 960, 160, 0.12, 1.0, "red", 60)])
    a = L("p3")
    k = lambda w: frac(W("p3", w), a, END("p3"))
    screen(a, "vanish", still("vanish", "cropped"), cam([493, 453, 700], [493, 453, 850]), **I, cursor=False,
           tags=[tag("Lose him...", 560, 170, k("lose"), 1.0, "yellow", 64)])
    still_shot(W("p3", "and"), "man_after", cam([800, 500, 1300], [800, 500, 1150]), item=1, title=I["title"], site=I["site"],
               tags=[tag("...and keep the sea?", 960, 180, 0.05, 1.0, "yellow", 64)])
    a = L("p4")
    k = lambda w: frac(W("p4", w), a, END("p4"))
    screen(a, "vanish", still("vanish", "opened"), cam((0.0, [520, 390, 1040]), (k("Photoshop"), [500, 390, 980]), (k("runs") + 0.05, [720, 405, 1440])),
           **I, cursor=False, tags=[tag("Photopea: free, in your browser", 960, 170, k("runs"), 1.0, "yellow", 52)])
    a = L("p5")
    k = lambda w, n=0: frac(W("p5", w, n), a, END("p5"))
    screen(a, "photopea", steps("photopea", (0, "landing"), (k("press") - 0.05, "start-target"), (k("press") + 0.08, "editor-home"),
                                (k("open") - 0.04, "open-target")), cam([720, 330, 1100], [640, 330, 1100], [640, 405, 1280]), **I)
    screen(W("p5", "your"), "vanish", still("vanish", "opened"), cam(PHOTO, [493, 453, 800]), **I, cursor=False)
    a = L("p6")
    k = lambda w: frac(W("p6", w), a, END("p6"))
    screen(a, "vanish", steps("vanish", (0, "lasso-target"), (k("lasso") - 0.02, "lasso-flyout"), (k("pick"), "lasso-poly-target"),
                              (k("Polygonal") + 0.12, "lasso")), cam(TOOLBAR, [220, 180, 480]), **I,
           highlights=[hl([4, 128, 34, 160], 0.0, k("lasso") - 0.04), hl([45, 163, 255, 190], k("pick"), k("Polygonal") + 0.1)])
    a = L("p7")
    draws = [e["i"] for e in v.events if e["tag"] == "draw"]
    screen(a, "vanish", [[0.0, ix("vanish", "draw-start")]] + compose.spread(draws, 0.08, 0.97),
           cam((0.0, [470, 446, 640]), (0.5, [470, 420, 480]), (1.0, [480, 500, 460])), **I,
           tags=[tag("Just outside his edge", 1450, 200, frac(W("p7", "outside"), a, END("p7")), 1.0, "yellow", 48)])
    screen(L("p8"), "vanish", [[0.0, ix("vanish", "selected")], [0.5, ix("vanish", "selected", -1)]], cam(MAN, [475, 446, 600]), **I,
           tags=[tag("Close the loop", 1480, 200, 0.1, 1.0, "yellow", 52)])
    a = L("p9")
    k = lambda w: frac(W("p9", w), a, END("p9"))
    screen(a, "vanish", steps("vanish", (0, "edit-target"), (k("Edit") + 0.03, "edit-menu"), (k("Fill") - 0.03, "fill-target"),
                              (k("switch") - 0.06, "fill-dialog"), (k("switch"), "aware-target"), (k("Content-Aware"), "aware")),
           cam((0.0, [300, 220, 780]), (k("switch") - 0.08, [300, 220, 780]), (k("switch"), [320, 265, 520]), (1.0, [320, 262, 480])), **I,
           highlights=[hl([50, 333, 255, 360], k("Fill") - 0.03, k("switch") - 0.08), hl([220, 200, 345, 228], k("Content-Aware"), 1.0)])
    a, b = L("p10"), END("p10")
    done = min(SPOKEN_END("p10") + 0.35, b - 0.4)
    screen(a, "vanish", steps("vanish", (0, "ok-target"), (frac(done, a, b), "clean")), cam((0.0, [320, 265, 520]), (frac(done, a, b) - 0.02, PHOTO),
                                                                                       (1.0, [493, 453, 760])), **I)
    flash(done)
    # what one fill really left: smudges in the sky and a copied ship
    a = L("p11")
    k = lambda w: frac(W("p11", w), a, END("p11"))
    screen(a, "vanish", still("vanish", "clean"), cam((0.0, [493, 453, 760]), (k("sky") - 0.04, [493, 453, 760]), (k("sky") + 0.04, SKY),
                                                      (k("two") - 0.03, SKY), (k("two") + 0.05, TWOSHIPS), (1.0, TWOSHIPS)), **I, cursor=False,
           highlights=[hl([478, 308, 530, 398], k("smudges"), k("two")), hl([441, 440, 469, 458], k("two"), 1.0),
                       hl([533, 438, 561, 456], k("two") + 0.04, 1.0)],
           tags=[tag("Smudges", 420, 200, k("smudges"), k("two"), "red", 56), tag("Two ships?!", 1450, 200, k("two"), 1.0, "red", 60)])
    a = L("p12")
    k = lambda w: frac(W("p12", w), a, END("p12"))
    t0 = k("then")
    step = (0.94 - t0) / 6
    screen(a, "vanish", steps("vanish", (0, "clean"), (t0, "fix-loop", 0), (t0 + step, "fix-dialog", 0), (t0 + 2 * step, "fix-filled", 0),
                              (t0 + 3 * step, "fix-loop", 1), (t0 + 4 * step, "fix-filled", 1), (t0 + 5 * step, "fix-loop", 2),
                              (0.94, "fixed")),
           cam((0.0, TWOSHIPS), (k("Control"), TWOSHIPS), (t0, SKY), (t0 + step, [360, 330, 620]), (t0 + 2 * step, SKY),
               (t0 + 3 * step, TWOSHIPS), (t0 + 5 * step, [483, 576, 260]), (0.94, PHOTO), (1.0, PHOTO)), **I,
           tags=[tag("Ctrl + D  (Mac: Cmd + D)", 960, 190, k("Control"), t0, "yellow", 56),
                 tag("Loop it, fill again", 420, 160, t0, 1.0, "yellow", 52)])
    a = L("p13")
    add(a, kind="wipe", a="man_before", b="man_after", camera=cam([770, 500, 1300], [800, 500, 1180]), item=1,
        title=I["title"], site=I["site"], divider=[[0.0, [0.0]], [frac(W("p13", "Clean"), a, END("p13")), [1.0]], [1.0, [1.0]]],
        tags=[tag("One ship. No stranger.", 960, 880, frac(W("p13", "ship"), a, END("p13")), 1.0, "green", 56)])
    flash(W("p13", "Clean"))
    a = L("p14")
    add(a, kind="card", card="price", paid_name="Photoshop", paid_price="$19.99", paid_note="a month, yearly plan", free_name="Photopea",
        strike_at=W("p14", "month") - a, free_at=W("p14", "This") - a, item=0, accent=1,
        source="US, Photography plan billed monthly on a yearly plan (adobe.com, Dec 2026). Adobe's web-and-mobile plan is $7.99.")
    a = L("p15")
    k = lambda w: frac(W("p15", w), a, END("p15"))
    still_shot(a, "man_after", cam([800, 470, 1250], [800, 560, 1050]), item=1, title=I["title"], site=I["site"],
               tags=[tag("Plain sea", 420, 660, k("sea"), 1.0, "green", 52), tag("Plain sky", 820, 250, k("sky"), 1.0, "green", 52),
                     tag("Plain sand", 1220, 860, k("sand"), 1.0, "green", 52), tag("May need a second go", 1450, 500, k("second"), 1.0, "yellow", 48),
                     tag("Busy street: harder", 1450, 220, k("busy"), 1.0, "red", 56)])
    a = L("p16")
    u_heal = frac(W("p16", "Healing"), a, END("p16"))
    screen(a, "photopea", steps("photopea", (0, "tool-target"), (u_heal, "tool")), cam((0.0, [640, 405, 1280]), (u_heal, [215, 260, 430])), **I,
           highlights=[hl([4, 251, 36, 284], u_heal, 1.0)],
           tags=[tag("Spot Healing Brush", 900, 420, u_heal, 1.0, "yellow", 60)])
    a = L("p17")
    k = lambda w: frac(W("p17", w), a, END("p17"))
    screen(a, "photopea", [[0.0, ix("photopea", "s4-aim")]] + fr("photopea", "s4-paint", u0=k("Paint"), u1=k("gone") - 0.04)
           + [[k("gone"), ix("photopea", "s4-done")]], cam([410, 428, 430], [435, 420, 320]), **I)
    a = L("p17b")
    screen(a, "photopea", fr("photopea", "s5-aim", "s5-paint", "s5-done", u0=0.0, u1=0.9), cam([400, 440, 600], [390, 440, 560]), **I,
           tags=[tag("Paint a bit wider", 420, 200, frac(W("p17b", "wider"), a, END("p17b")), 1.0, "yellow", 56)])
    screen(L("p18"), "photopea", fr("photopea", *[f"s{n}-{p}" for n in (6, 1, 2, 3, 7) for p in ("aim", "paint", "done")], u0=0.0, u1=0.7)
           + [[0.72, ix("photopea", "clean")]], cam((0.0, [400, 440, 600]), (0.72, [380, 440, 640]), (1.0, [400, 420, 780])), **I,
           tags=[tag("Clean water", 960, 200, 0.74, 1.0, "green", 60)])
    a = L("p21")
    k = lambda w: frac(W("p21", w), a, END("p21"))
    screen(a, "photopea", steps("photopea", (0, "file-target"), (0.1, "file-menu"), (k("export") - 0.04, "export-as"), (k("export") + 0.06, "jpg-target"),
                                (k("JPG") + 0.05, "jpg-dialog"), (k("original") - 0.05, "save-target")),
           cam((0.0, [330, 248, 660]), (k("JPG"), [330, 248, 660]), (k("JPG") + 0.08, [760, 300, 720]), (1.0, [760, 300, 720])), **I)
    screen(L("p22"), "photopea", still("photopea", "fully-local"), cam([940, 462, 780], [965, 462, 700]), **I, cursor=False,
           highlights=[hl(pp.marks["fully-local-box"], 0.2)])
    a = L("p23")
    k = lambda w: frac(W("p23", w), a, END("p23"))
    screen(a, "photopea", still("photopea", "clean"),
           cam((0.0, [720, 405, 1440]), (k("easier") - 0.02, [1090, 320, 700]), (k("easier") + 0.05, [720, 405, 1440])), **I, cursor=False,
           highlights=[hl([1280, 30, 1438, 620], k("ads"), k("easier") - 0.02)],
           tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 52), tag("Easier on a laptop", 1400, 170, k("easier"), 1.0, "yellow", 52)])


def openresume():
    orc, pa = CAPS["openresume"], CAPS["parser"]
    I = dict(item=2, title="2 of 7 · Your résumé", site="open-resume.com")
    R = dict(item=2, title="2 of 7 · Your résumé", accent=2)
    N = dict(item=2, title="Next: 2 of 7", accent=2)  # the problem on screen: typing it all, no card
    a = L("p24")  # the price card, not the free tool's screen: the free one must not look paid
    add(a, kind="card", card="rows", **N, y0=380, step=200,
        rows=[{"text": "Type your whole résumé", "badge": "FREE", "colour": "green", "at": 0.1},
              {"text": "Press download", "badge": "PAY?", "colour": "red", "at": W("p24", "money") - a}],
        tags=[tag("At the very last step", 960, 200, frac(W("p24", "last"), a, END("p24")), 1.0, "red", 56)])
    a = L("r0")
    screen(a, "openresume", still("openresume", "filled"), cam([330, 330, 700], OPR["split"]), **N, cursor=False,
           tags=[tag("2 of 7: your résumé", 960, 180, 0.15, 1.0, "green", 60)])
    a, b = L("r1"), END("r3")  # one card: the problem and the proof
    add(a, kind="card", card="rows", **R, y0=300, step=200,
        rows=[{"text": "Type your whole résumé", "badge": "FREE", "colour": "green", "at": 0.15},
              {"text": "Press download", "badge": "PAY?", "colour": "red", "at": W("r1", "download") - a},
              {"text": "Resume.io free plan", "badge": "TEXT ONLY", "colour": "red", "at": W("r3", "plain") - a}],
        source="resume.io/pricing, checked 30 December 2026",
        tags=[tag("Some sites want money", 960, 180, frac(W("r1", "money"), a, b), 1.0, "dark", 48)])
    a = L("r4")  # the question, over the answer's front page
    screen(a, "openresume", still("openresume", "home"), cam([520, 380, 1280], [520, 360, 1040]), **I, cursor=False,
           tags=[tag("A free one with a real PDF?", 960, 880, frac(W("r4", "free"), a, END("r4")), 1.0, "yellow", 60)])
    a = L("r5")
    screen(a, "openresume", still("openresume", "home"), cam([520, 360, 1040], OPR["home"]), **I, cursor=False,
           highlights=[hl([134, 444, 268, 464], frac(W("r5", "sign"), a, END("r5")))],
           tags=[tag("Free forever (their words)", 1350, 180, frac(W("r5", "free"), a, END("r5")), 1.0, "green")])
    a = L("r6")
    k = lambda w, n=0: frac(W("r6", w, n), a, END("r6"))
    screen(a, "openresume", steps("openresume", (0, "create-target"), (k("then"), "import-page"), (k("scratch") - 0.03, "scratch-target"),
                                  (k("start"), "builder")), cam((0.0, [520, 330, 1040]), (k("then"), [600, 390, 1100]), (k("start"), OPR["split"])), **I)
    a = L("r7")
    k = lambda w: frac(W("r7", w), a, END("r7"))
    screen(a, "openresume", steps("openresume", (0, "name-target"), (0.05, "name"), (0.1, "name", 1), (0.14, "name", 2), (k("job"), "company"),
                                  (k("job") + 0.06, "title"), (k("school"), "school"), (k("school") + 0.06, "school", 1), (k("most"), "filled")),
           cam((0.0, [520, 330, 1040]), (k("job"), [520, 420, 1100]), (k("most"), [560, 420, 1100])), **I)
    screen(L("r8"), "openresume", fr("openresume", "objective", "description", u0=0.0, u1=0.85), cam(OPR["split"], OPR["preview"]), **I,
           highlights=[hl([794, 84, 1300, 360], 0.55)])
    a = L("r11")
    k = lambda w: frac(W("r11", w), a, END("r11"))
    filled = k("check") + 0.1
    screen(a, "openresume", steps("openresume", (0, "import-again"), (0.12, "browse-target"), (k("Drop"), "import-file"), (k("check"), "import-target"),
                                  (filled, "imported")),
           cam((0.0, OPR["import"]), (filled - 0.05, [720, 390, 1100]), (filled + 0.02, [660, 390, 1320]), (1.0, [660, 390, 1300])), **I,
           cursor=False, steady=True, highlights=[hl([612, 386, 828, 434], k("Drop"), k("check"))],
           tags=[tag("Then check every box", 1350, 750, filled, 1.0, "yellow")])
    a = L("r12")  # the colour and the font first, then the eye button that hides a section
    k = lambda w: frac(W("r12", w), a, END("r12"))
    hide = k("hide") - 0.04
    screen(a, "openresume", still("openresume", "settings") + fr("openresume", "colour", u0=k("colour"), u1=hide - 0.06)
           + [[hide, ix("openresume", "hide-target")], [hide + 0.12, ix("openresume", "hidden")]],
           cam((0.0, [520, 500, 1040]), (hide - 0.02, [520, 520, 1040]), (hide, [520, 540, 1040]), (1.0, [520, 540, 1030])), **I)
    a, mid = W("r14", "clean"), L("r14b")  # the real download, from the word "clean"
    b = END("r14b")
    still_shot(a, "resume_pdf", cam([645, 460, 1250], [645, 460, 1220]), steady=True, **R,
               highlights=[hl([166, 298, 810, 602], frac(W("r14b", "job"), a, b), 1.0), hl([166, 636, 640, 800], frac(W("r14b", "school"), a, b), 1.0)],
               tags=[tag("No payment screen", 1500, 200, frac(W("r14", "payment"), a, b), frac(mid, a, b), "green", 56),
                     tag("sam-taylor-resume.pdf", 1500, 860, frac(mid, a, b), 1.0, "white", 46)])
    a = L("r14c")
    k = lambda w: frac(W("r14c", w), a, END("r14c"))
    still_shot(a, "resume_pdf", cam([660, 240, 1150], [660, 225, 1080]), **R, highlights=[hl([168, 150, 1150, 206], k("top"), 1.0)],
               tags=[tag("A copy for each job", 1450, 660, 0.1, 1.0, "yellow", 52), tag("Top line", 1450, 880, k("top"), 1.0, "green", 52)])
    a = L("r10")
    still_shot(a, "resume_pdf", cam([560, 470, 900], [500, 480, 720]), **R,
               highlights=[hl([190, 464, 740, 512], frac(W("r10", "hundred"), a, END("r10")), 1.0)],
               tags=[tag("Add numbers", 1450, 880, frac(W("r10", "number"), a, END("r10")), 1.0, "yellow", 56)])
    a = L("r14")
    k = lambda w: frac(W("r14", w), a, W("r14", "clean"))
    screen(a, "openresume", steps("openresume", (0, "top"), (k("press"), "download-target"), (0.8, "downloaded")),
           cam((0.0, OPR["split"]), (k("press"), [1150, 650, 620]), (1.0, [1150, 640, 540])), **I)
    flash(W("r14", "clean"))
    a = L("r15")
    screen(a, "parser", steps("parser", (0, "parser-home"), (frac(W("r15", "Hiring"), a, END("r15")), "parser-loaded")),
           cam((0.0, [720, 405, 1440]), (0.6, [1090, 460, 760]), (1.0, [1090, 460, 760])), **I, cursor=False,
           highlights=[hl([788, 494, 1388, 628], 0.6, 1.0)])
    a = L("r16")
    k = lambda w: frac(W("r16", w), a, END("r16"))
    screen(a, "parser", still("parser", "parser-result"),
           cam((0.0, [1090, 250, 720]), (k("missed") - 0.04, [1090, 250, 720]), (k("missed") + 0.06, [1090, 610, 640]), (1.0, [1090, 610, 640])), **I,
           cursor=False, highlights=[hl([789, 93, 1389, 167], k("shows"), k("missed") - 0.02), hl([789, 352, 1389, 389], k("pick"), k("missed") - 0.02),
                                     hl([789, 611, 1389, 648], k("missed"))],
           tags=[tag("Job title: missed", 500, 200, k("missed"), 1.0, "red", 56)])
    screen(L("r17"), "proofs", still("proofs", "resume-local"), cam([640, 390, 920], [560, 377, 780]), **I, cursor=False,
           highlights=[hl(CAPS["proofs"].marks["resume-local-box"], 0.15)])
    screen(L("r18"), "openresume", still("openresume", "top"), cam(OPR["split"], OPR["preview"]), **I, cursor=False,
           tags=[tag("ONE DOWNSIDE", 330, 170, 0.0, 1.0, "red", 52), tag("One US-style layout, no photo", 1300, 170, 0.35, 1.0, "yellow")])
    a = L("r19")
    add(a, kind="card", card="bars", title="Next: 3 of 7", item=3, accent=3, heading="Too big to email",
        rows=[{"label": "Your video", "value": 53.7, "shown": "53.7 MB", "colour": "accent", "at": 0.1},
              {"label": "Gmail limit", "value": 25, "shown": "25 MB", "colour": "red", "at": (END("r19") - a) * 0.45}])


def wormhole():
    wh, qr = CAPS["wormhole"], CAPS["qr"]
    I = dict(item=3, title="3 of 7 · Send a huge file", site="wormhole.app")
    pg = CAPS["pages"]
    chapter(3, "w0", "Send a huge file", "Without paying for more space", {"source": "wormhole", "frame": wh.index("home"),
                                                                        "crop": [180, 170, 1260, 780]})
    a = L("w1")
    k = lambda w: frac(W("w1", w), a, END("w1"))
    x0, y0, x1, y1 = pg.marks["gmail-box"]
    drive = [x0 - 7, y0 - 4, x1 + 7, y1 + 4]  # the marked text's own box would ring through its first letter
    screen(a, "pages", still("pages", "gmail"), cam([540, 420, 820], [540, 424, 800]), item=3, title=I["title"],
           site="support.google.com", cursor=False, highlights=[hl(drive, 0.0)],
           tags=[tag("Your video: 53.7 MB", 960, 180, k("family"), 1.0, "yellow", 60), tag("Email it?", 960, 900, k("email"), 1.0, "white", 56)])
    a = L("w2")
    k = lambda w: frac(W("w2", w), a, END("w2"))
    screen(a, "pages", still("pages", "gmail"), cam((0.0, [540, 424, 800]), (k("Gmail"), [540, 424, 790]), (1.0, [540, 428, 780])),
           item=3, title=I["title"], site="support.google.com", cursor=False, highlights=[hl(drive, 0.0)],
           tags=[tag("Over 25 MB: into Google Drive", 960, 900, k("into"), 1.0, "red", 52)])
    a = L("w4")  # the question over the tool that may answer it
    screen(a, "wormhole", still("wormhole", "home"), cam(WH["home"], [720, 420, 1000]), **I, cursor=False,
           tags=[tag("Huge, free, no account?", 960, 180, frac(W("w4", "huge"), a, END("w4")), 1.0, "yellow", 64)])
    a, b = L("w5"), W("w5", "WeTransfer's")
    screen(a, "wormhole", still("wormhole", "home"), cam(WH["home"], [520, 450, 700]), **I, cursor=False,
           highlights=[hl([380, 556, 524, 590], frac(W("w5", "ten"), a, b))],
           tags=[tag("Up to 10 GB", 1300, 200, frac(W("w5", "ten"), a, b), 1.0, "green", 72)])
    flash(W("w5", "ten"))
    screen(b, "pages", still("pages", "wetransfer"), cam([720, 405, 900], [720, 405, 760]), item=3, title=I["title"], site="wetransfer.com",
           cursor=False, highlights=[hl(pg.marks["wetransfer-box"], 0.1)],
           tags=[tag("WeTransfer free: 3 GB in 30 days", 960, 180, 0.15, 1.0, "red", 52)])
    a = L("w6")
    screen(a, "wormhole", steps("wormhole", (0, "home"), (0.2, "select-target")) + fr("wormhole", "uploading", upto=8, u0=0.45, u1=1.0),
           cam(WH["home"], WH["card"]), **I)
    uploading = [e["i"] for e in wh.events if e["tag"] == "uploading"][8:]
    a = L("w7")
    k = lambda w: frac(W("w7", w), a, END("w7"))
    screen(a, "wormhole", compose.spread(uploading, 0.0, 1.0), cam(WH["card"], [720, 400, 900]), **I, cursor=False,
           tags=[tag("Holiday clips", 380, 900, k("Holiday"), 1.0, "yellow", 48), tag("School project", 960, 900, k("school"), 1.0, "yellow", 48),
                 tag("Wedding photos", 1540, 900, k("wedding"), 1.0, "yellow", 48), tag("One link", 960, 180, k("one"), 1.0, "green", 60)])
    a = L("w8")
    k = lambda w: frac(W("w8", w), a, END("w8"))
    screen(a, "wormhole", steps("wormhole", (0, "ready"), (k("copy"), "copy-target"), (k("copy") + 0.1, "copied")),
           cam(WH["card"], WH["link"], WH["link"]), **I)
    a = L("w8b")
    screen(a, "wormhole", still("wormhole", "copied"), cam([720, 470, 900], [860, 590, 520]), **I, cursor=False,
           highlights=[hl([715, 560, 1000, 616], frac(W("w8b", "uploaded"), a, END("w8b")))])
    a = L("w9")
    k = lambda w: frac(W("w9", w), a, END("w9"))
    screen(a, "wormhole", steps("wormhole", (0, "friend"), (k("see"), "friend"), (k("press") - 0.04, "friend-download-target"),
                                (k("download"), "friend-downloading"), (0.86, "friend-done")),
           cam((0.0, WH["friend"]), (k("name"), [520, 400, 700]), (k("press"), WH["dl"]), (1.0, WH["friend"])), **I,
           tags=[tag("What your friend sees", 420, 170, 0.0, 1.0, "white")])
    screen(L("w10"), "wormhole", still("wormhole", "friend-done"), cam(WH["friend"], [720, 400, 960]), **I, cursor=False,
           tags=[tag("No account, either side", 960, 180, 0.15, 1.0, "green", 60)])
    a = L("w11")
    k = lambda w: frac(W("w11", w), a, END("w11"))
    u_press = min(0.6, k("Press") + 0.12)
    screen(a, "qr", [[0.0, qr.index("qr-target")], [u_press, qr.index("qr")]],
           cam((0.0, [720, 390, 940]), (u_press, [720, 390, 940]), (u_press + 0.12, [720, 420, 700]), (1.0, [720, 420, 640])), **I,
           highlights=[hl(qr.marks["qr-box"], max(u_press + 0.12, k("point")), 1.0)])
    screen(L("w12"), "wormhole", still("wormhole", "ready"), cam(WH["card"], WH["enc"]), **I, cursor=False,
           highlights=[hl([436, 556, 692, 634], 0.3)])
    screen(L("w13"), "wormhole", still("wormhole", "friend"), cam([900, 400, 900], [960, 390, 700]), **I, cursor=False,
           highlights=[hl([736, 424, 1236, 470], 0.2)], tags=[tag("Only people you trust", 960, 180, 0.45, 1.0, "yellow", 56)])
    a = L("w14")
    k = lambda w: frac(W("w14", w), a, END("w14"))
    screen(a, "wormhole", steps("wormhole", (0, "ready"), (k("Over"), "uploading", 3), (k("Over") + 0.12, "uploading", 12),
                                (k("Over") + 0.24, "uploading", 20)),
           cam((0.0, WH["card"]), (0.2, [720, 482, 760]), (k("Over") - 0.02, [720, 482, 760]), (k("Over"), [720, 540, 860])), **I, cursor=False,
           highlights=[hl([450, 466, 990, 500], 0.1, k("Over") - 0.02)],
           tags=[tag("THE CATCH", 300, 900, 0.0, 1.0, "red", 52), tag("Gone after 24 h or 100 downloads", 1350, 900, k("deleted"), k("Over"), "yellow"),
                 tag("Over 5 GB: keep the page open", 1300, 900, k("Over"), 1.0, "yellow")])
    a = L("w15")
    screen(a, "squoosh", still("squoosh", "loaded"), cam([615, 300, 620], [615, 300, 560]), item=4, title="Next: 4 of 7", cursor=False,
           tags=[tag("A", 480, 540, 0.1, 1.0, "white", 90), tag("B", 1440, 540, 0.25, 1.0, "white", 90),
                 tag("Which one is tiny?", 960, 180, 0.45, 1.0, "yellow", 60)])


def squoosh():
    sq = CAPS["squoosh"]
    I = dict(item=4, title="4 of 7 · Shrink a photo", site="squoosh.app")
    chapter(4, "s0", "Shrink a photo", "Under the upload limit", {"source": "juniper"})
    a = L("s1")
    add(a, kind="card", card="bars", item=4, title=I["title"], accent=4, heading="The form wants less than 1 MB",
        rows=[{"label": "Your photo", "value": 7.55, "shown": "7.55 MB", "colour": "accent", "at": W("s1", "Yours") - a},
              {"label": "The form's limit (example)", "value": 1, "shown": "1 MB", "colour": "red", "at": W("s1", "under") - a}])
    a = L("s2")
    jw, jh = Image.open(SOURCES["juniper"]).size
    still_shot(a, "juniper", cam([jw / 2, jh / 2, jw], [jw * 0.45, jh * 0.45, jw * 0.3]), item=4, title=I["title"],
               tags=[tag("Mush?", 960, 180, frac(W("s2", "mush"), a, END("s2")), 1.0, "red", 80)])
    a = L("s3")
    screen(a, "squoosh", steps("squoosh", (0, "home"), (frac(W("s3", "drop"), a, END("s3")), "loaded")), cam(SQ["full"], [640, 360, 1180]), **I)
    screen(L("s4"), "squoosh", still("squoosh", "loaded"), cam([615, 300, 640], [615, 300, 580]), **I, cursor=False,
           tags=[tag("A", 300, 500, 0.1, 1.0, "white", 90), tag("B", 1620, 500, 0.4, 1.0, "white", 90)])
    a = L("s5")
    screen(a, "squoosh", still("squoosh", "loaded"), cam((0.0, SQ["quiz"]), (0.45, [640, 300, 460]), (0.75, [600, 250, 360]), (1.0, SQ["quiz"])),
           **I, cursor=False, tags=[tag("A", 300, 500, 0.0, 1.0, "white", 90), tag("B", 1620, 500, 0.0, 1.0, "white", 90),
                                   tag("Which side?", 960, 180, 0.3, 1.0, "yellow", 64)])
    a = L("s6")
    screen(a, "squoosh", still("squoosh", "loaded"), cam(SQ["full"], SQ["new"]), **I, cursor=False,
           highlights=[hl([1000, 634, 1280, 706], 0.45)], tags=[tag("Right side: 1.31 MB, not 7.55", 960, 180, 0.3, 1.0, "green", 56)])
    flash(W("s6", "right"))
    a = L("s7")
    screen(a, "squoosh", fr("squoosh", "slider", "drag", "slider-end"), cam(SQ["mid"], [640, 340, 820]), **I,
           tags=[tag("Detail you barely notice", 960, 180, frac(W("s7", "drops"), a, END("s7")), 1.0, "yellow", 56)])
    a = L("s8")
    k = lambda w: frac(W("s8", w), a, END("s8"))
    screen(a, "squoosh", steps("squoosh", (0, "q50-target"), (k("fifty"), "q50")), cam(SQ["quality"], SQ["new"]), **I,
           highlights=[hl([984, 560, 1276, 594], 0.15, k("now")), hl([1000, 634, 1280, 706], k("under"))],
           tags=[tag("812 kB", 520, 170, k("under"), 1.0, "green", 72)])
    a = L("s8q")  # the honest close-up: left original, right quality 50
    k = lambda w: frac(W("s8q", w), a, END("s8q"))
    screen(a, "squoosh", still("squoosh", "q50"), cam((0.0, [640, 355, 640]), (k("softer"), [640, 355, 380]), (k("normal") - 0.02, [640, 355, 380]),
                                                      (k("normal") + 0.06, SQ["full"])), **I, cursor=False,
           tags=[tag("Original", 300, 200, 0.05, k("normal"), "white", 52), tag("Quality 50", 1620, 200, 0.05, k("normal"), "white", 52),
                 tag("At normal size: hard to tell", 960, 180, k("normal") + 0.04, 1.0, "green", 56)])
    a = L("s9")
    k = lambda w: frac(W("s9", w), a, END("s9"))
    screen(a, "squoosh", steps("squoosh", (0, "zoomin"), (k("small"), "detail"), (k("keep"), "q50"), (k("press"), "download-target"),
                                (k("download") + 0.06, "downloaded")),
           cam((0.0, [640, 340, 940]), (k("keep") - 0.02, [640, 340, 940]), (k("keep") + 0.05, [1060, 505, 640]), (1.0, SQ["new"])), **I)
    a = L("s12b")
    k = lambda w: frac(W("s12b", w), a, END("s12b"))
    screen(a, "squoosh", still("squoosh", "q50"), cam(SQ["new"], [1120, 650, 460]), **I, cursor=False,
           highlights=[hl([1000, 634, 1280, 706], 0.1)],
           tags=[tag("89% smaller", 420, 200, k("percent"), 1.0, "green", 64), tag("Job portals", 420, 420, k("job"), 1.0, "yellow", 52),
                 tag("Exam forms", 420, 620, k("exam"), 1.0, "yellow", 52), tag("Check your form's limit", 420, 820, k("job"), 1.0, "white", 44)])
    a = L("s12c")
    screen(a, "squoosh", steps("squoosh", (0, "resize-target"), (0.25, "resize-open")), cam([1020, 420, 620], [1040, 400, 480]), **I,
           tags=[tag("Resize for a profile picture", 480, 900, frac(W("s12c", "width"), a, END("s12c")), 1.0, "green", 52)])
    screen(L("s13"), "proofs", still("proofs", "squoosh-secure"), cam([600, 480, 1000], [430, 480, 700]), **I, cursor=False,
           highlights=[hl(CAPS["proofs"].marks["squoosh-secure-box"], 0.2)])
    screen(L("s14"), "squoosh", still("squoosh", "whole"), cam(SQ["full"], [640, 360, 1100]), **I, cursor=False,
           tags=[tag("ONE LIMIT", 300, 170, 0.0, 1.0, "red", 52), tag("One photo at a time", 1400, 170, 0.3, 1.0, "yellow", 52)])
    a = L("s15")
    add(a, kind="video", source="husky", item=5, title="Next: 5 of 7", accent=5, camera=cam([640, 360, 1280], [680, 340, 1000]), **{"in": 3.0},
        tags=[tag("Only the good bit", 960, 180, 0.3, 1.0, "yellow", 64)])


def videocutter():
    vc = CAPS["videocutter"]
    I = dict(item=5, title="5 of 7 · Cut a video", site="online-video-cutter.com")
    chapter(5, "v0", "Cut a video", "No editing app", {"source": "videocutter", "frame": vc.index("end-done"), "crop": [320, 163, 960, 522]})
    a = L("v1")
    k = lambda w: frac(W("v1", w), a, END("v1"))
    add(a, kind="video", source="husky", item=5, title=I["title"], accent=5, camera=cam([640, 360, 1280], [660, 340, 1050]), **{"in": 8.0},
        tags=[tag("A goal", 380, 220, k("goal"), 1.0, "yellow", 56), tag("A birthday cake", 960, 220, k("birthday"), 1.0, "yellow", 56),
              tag("A dog that sings", 1500, 220, k("dog"), 1.0, "yellow", 56)])
    a = L("v2")
    add(a, kind="video", source="husky", item=5, title=I["title"], accent=5, camera=cam([660, 340, 1050], [700, 330, 900]), **{"in": 16.5},
        tags=[tag("Without installing an app?", 960, 180, frac(W("v2", "installing"), a, END("v2")), 1.0, "yellow", 64)])
    a = L("v3")
    k = lambda w: frac(W("v3", w), a, END("v3"))
    screen(a, "videocutter", steps("videocutter", (0, "home"), (k("choose") - 0.02, "choose-target"), (k("choose") + 0.14, "editor")),
           cam(VC["home"], VC["editor"]), **I)
    a = L("v4")
    k = lambda w: frac(W("v4", w), a, END("v4"))
    u_end = max(k("ends") - 0.12, 0.45)
    screen(a, "videocutter", still("videocutter", "editor")
           + fr("videocutter", "start-grab", "start", "start-done", u0=k("Drag") + 0.02, u1=u_end - 0.03)
           + fr("videocutter", "end-grab", "end", "end-done", u0=u_end, u1=0.95), cam(VC["timeline"], [640, 560, 1100]), **I)
    a = L("v4b")
    screen(a, "videocutter", still("videocutter", "end-done"), cam([330, 660, 560], [270, 690, 420]), **I, cursor=False,
           highlights=[hl([158, 678, 372, 732], 0.1)], tags=[tag("Nudge the times", 1350, 200, frac(W("v4b", "Nudge"), a, END("v4b")), 1.0, "yellow", 56)])
    a = L("v5b")
    screen(a, "videocutter", fr("videocutter", "play-target", "playing", u0=0.0, u1=0.95), cam(VC["video"], VC["editor"]), **I)
    a = L("v6")
    k = lambda w: frac(W("v6", w), a, END("v6"))
    screen(a, "videocutter", steps("videocutter", (0, "save-target"), (k("save") + 0.05, "saving"), (k("save") + 0.12, "saving", 2),
                                   (k("waiting"), "result")),
           cam((0.0, VC["timeline"]), (k("waiting") - 0.02, VC["timeline"]), (k("waiting"), VC["result"]), (1.0, VC["result"])), **I,
           tags=[tag("Expecting: a sign-up box", 960, 780, k("box"), 1.0, "yellow", 56)])
    a = L("v7")
    screen(a, "videocutter", steps("videocutter", (0, "download-target"), (frac(W("v7", "never"), a, END("v7")), "downloaded")),
           cam(VC["result"], [640, 260, 640]), **I, tags=[tag("No sign-up box (our short clip)", 960, 780, 0.15, 1.0, "green", 60)])
    flash(W("v7", "never"))
    howl = SPOKEN_END("v8") + 0.15  # the husky's own sound is mixed in here (demo_audio.py)
    a = L("v8")
    add(a, kind="video", source="husky", item=5, title=I["title"], accent=5, **{"in": max(0.0, 27.0 - (howl - a))},
        camera=cam((0.0, [640, 360, 1280]), (frac(howl, a, END("v9")), [640, 330, 1100]), (1.0, [640, 340, 1150])))
    a = L("v10")
    add(a, kind="video", source="huskycut", item=5, title=I["title"], accent=5, camera=cam([640, 360, 1280], [640, 360, 1180]), **{"in": 3.9},
        tags=[tag("The clip we downloaded", 420, 170, 0.0, 1.0, "white"), tag("No logo, no watermark", 1400, 170, frac(W("v10", "logo"), a, END("v10")), 1.0, "green", 52)])
    a = L("v11")
    k = lambda w: frac(W("v11", w), a, END("v11"))
    screen(a, "videocutter", still("videocutter", "end-done"), cam((0.0, VC["editor"]), (0.3, VC["tools"]), (1.0, VC["tools"])), **I, cursor=False,
           highlights=[hl([134, 84, 176, 118], k("crop"), k("turn")), hl([184, 84, 228, 118], k("turn"), 1.0)],
           tags=[tag("Crop", 505, 430, k("crop"), 1.0, "yellow", 56), tag("Rotate", 720, 430, k("turn"), 1.0, "yellow", 56)])
    screen(L("v12"), "proofs", still("proofs", "cutter-deleted"), cam([960, 405, 960], [1040, 405, 620]), **I, cursor=False,
           highlights=[hl(CAPS["proofs"].marks["cutter-deleted-box"], 0.15)])
    a = L("v13")
    k = lambda w: frac(W("v13", w), a, END("v13"))
    screen(a, "videocutter", still("videocutter", "editor"), cam((0.0, VC["editor"]), (k("720p"), [640, 400, 1150]), (1.0, [640, 420, 1060])), **I,
           cursor=False, tags=[tag("KNOW THIS FIRST", 330, 170, 0.0, 1.0, "red", 48), tag("Ads", 1500, 170, k("ads"), 1.0, "yellow", 52),
                               tag("Max 720p", 420, 520, k("720p"), 1.0, "yellow", 52), tag("Max 30 minutes", 1500, 520, k("thirty"), 1.0, "yellow", 52),
                               tag("5 saves a day", 960, 880, k("five"), 1.0, "yellow", 52), tag("Files up to 500 MB", 960, 520, k("thirty"), 1.0, "yellow", 52)])
    a = L("v14")
    am = CAPS["audiomass"]
    screen(a, "audiomass", still("audiomass", "loaded"), cam([720, 420, 1440], [720, 420, 1100]), item=6, title="Next: 6 of 7", cursor=False,
           highlights=[hl(am.marks["quiet-box"], 0.3)], tags=[tag("So quiet", 1450, 200, frac(W("v14", "hear"), a, END("v14")), 1.0, "yellow", 64),
                                                              tag("Now playing: the original", 960, 900, frac(SPOKEN_END("v14") + 0.15, a, END("v14")), 1.0, "white", 52)])


def audiomass():
    am, about = CAPS["audiomass"], CAPS["about"]
    I = dict(item=6, title="6 of 7 · Fix a recording", site="audiomass.co")
    wave, quiet, rec = am.marks["wave-box"], am.marks["quiet-box"], am.marks["record-box"]
    a = L("a0")  # no card: the empty editor, ready to load
    screen(a, "audiomass", still("audiomass", "file-menu-target"), cam([720, 405, 1440], [560, 330, 1100]), **I,
           tags=[tag("6 of 7: fix a recording", 960, 200, 0.1, 1.0, "green", 60)])
    a = L("a1")
    k = lambda w: frac(W("a1", w), a, END("a1"))
    screen(a, "audiomass", still("audiomass", "loaded"), cam(AM["mid"], [720, 420, 1150]), **I,
           highlights=[hl(quiet, k("gap"), 1.0)], tags=[tag("Long gap", 960, 200, k("gap"), 1.0, "red", 56), tag("So quiet", 1450, 200, k("quiet"), 1.0, "yellow", 56)])
    a = L("a2")
    k = lambda w: frac(W("a2", w), a, END("a2"))
    screen(a, "audiomass", still("audiomass", "loaded"), cam([720, 420, 1150], [720, 420, 900]), **I, cursor=False,
           tags=[tag("Record it all again?", 560, 200, k("record"), 1.0, "white", 56), tag("Or rescue it, free?", 1380, 200, k("rescue"), 1.0, "yellow", 56)])
    a = L("a4")
    screen(a, "audiomass", still("audiomass", "loaded"), cam([720, 420, 880], [720, 405, 1440]), **I, cursor=False,
           tags=[tag("AudioMass: free, open code", 1350, 200, frac(W("a4", "free"), a, END("a4")), 1.0, "green", 52)])
    a = L("a5")  # File > Load on the empty editor, then where recording lives, then the waveform
    k = lambda w: frac(W("a5", w), a, END("a5"))
    rx, ry = (rec[0] + rec[2]) / 2, (rec[1] + rec[3]) / 2
    screen(a, "audiomass", steps("audiomass", (0, "load-target"), (min(0.25, k("press") - 0.04), "loaded")),
           cam((0.0, [230, 140, 460]), (k("press") - 0.05, [230, 140, 460]), (k("press") + 0.02, [rx, ry + 60, 600]), (k("see"), [rx, ry + 60, 600]),
               (k("see") + 0.07, AM["mid"]), (1.0, AM["mid"])), **I, cursor=False,
           highlights=[hl(rec, k("press"), k("see"))])
    a = L("a6")  # zoom to the speech, then to the silence (rings on a quiet memo read wrong)
    k = lambda w: frac(W("a6", w), a, END("a6"))
    screen(a, "audiomass", still("audiomass", "loaded"),
           cam((0.0, AM["mid"]), (k("Tall") - 0.02, [330, 416, 480]), (k("Flat") - 0.02, [330, 416, 460]), (k("Flat") + 0.04, [790, 416, 700]),
               (1.0, [790, 416, 680])), **I, cursor=False, steady=True,
           tags=[tag("Waves: sound", 420, 200, k("Tall"), k("Flat"), "dark", 56), tag("Flat: silence", 960, 200, k("Flat"), 1.0, "yellow", 56)])
    a = L("a7")
    k = lambda w: frac(W("a7", w), a, END("a7"))
    screen(a, "audiomass", still("audiomass", "select-start") + fr("audiomass", "selecting", "selected", u0=0.08, u1=k("delete") - 0.04)
           + [[k("delete"), am.index("deleted")]], cam(AM["mid"], [720, 420, 1100]), **I, tags=[tag("Delete", 960, 200, k("delete"), 1.0, "red", 64)])
    a = L("a7b")
    k = lambda w: frac(W("a7b", w), a, END("a7b"))
    screen(a, "audiomass", steps("audiomass", (0, "deleted"), (k("Control"), "select-start")), cam([720, 420, 1150], [720, 420, 1000]), **I,
           cursor=False, tags=[tag("Ctrl + Z  (Mac: Cmd + Z)", 1400, 200, k("Control"), 1.0, "yellow", 60)])
    a = L("a7c")
    k = lambda w: frac(W("a7c", w), a, END("a7c"))
    screen(a, "audiomass", still("audiomass", "select-start") + fr("audiomass", "selecting", "selected", u0=0.15, u1=0.9),
           cam([720, 420, 1000], [720, 420, 1200]), **I,
           tags=[tag("A cough", 380, 200, k("cough"), 1.0, "yellow", 56), tag("A long um", 960, 200, k("um"), 1.0, "yellow", 56),
                 tag("A phone going off", 1540, 200, k("phone"), 1.0, "yellow", 56)])
    a = L("a8")
    k = lambda w: frac(W("a8", w), a, END("a8"))
    u_fx, u_norm, u_apply = k("Effects"), k("Normalize"), k("Apply")
    screen(a, "audiomass", steps("audiomass", (0, "effects-target"), (u_fx, "effects"), (u_norm, "normalize-item-target"),
                                 (u_norm + 0.05, "normalize-item"), (u_apply, "apply-target"), (k("quiet"), "normalized"), (k("up"), "normalized-clear")),
           cam((0.0, AM["menu"]), (u_norm + 0.02, AM["menu"]), (u_norm + 0.08, AM["dialog"]), (k("quiet") - 0.02, AM["dialog"]),
               (k("quiet") + 0.04, AM["mid"]), (1.0, AM["mid"])), **I)
    a = L("a9")
    after_at = SPOKEN_END("a9") + 0.15 + 2.25  # demo_audio.py: the fixed memo starts here
    u_after = frac(after_at, a, END("a9"))
    screen(a, "audiomass", [[0.0, am.index("loaded")], [u_after, am.index("normalized-clear")]]
           + fr("audiomass", "playing", u0=u_after + 0.02, u1=0.98), cam(AM["mid"], [720, 420, 1100]), **I, cursor=False,
           highlights=[hl(quiet, 0.05, u_after)],
           tags=[tag("BEFORE", 420, 200, frac(SPOKEN_END("a9"), a, END("a9")), u_after, "dark", 72), tag("AFTER", 420, 200, u_after, 1.0, "green", 72)])
    screen(L("a10"), "audiomass", fr("audiomass", "playing", u0=0.0, u1=0.95), cam([720, 420, 1150], [720, 420, 950]), **I, cursor=False,
           tags=[tag("Same recording", 960, 200, 0.2, 1.0, "green", 60)])
    a = L("a11")
    k = lambda w: frac(W("a11", w), a, END("a11"))
    screen(a, "audiomass", steps("audiomass", (0, "effects2-target"), (0.12, "effects2"), (k("noise"), "noise-item")),
           cam(AM["menu"], [360, 150, 520]), **I, highlights=[hl([170, 119, 370, 142], k("noise"), k("fades")), hl([170, 59, 370, 110], k("fades"), 1.0)],
           tags=[tag("Noise reduction", 1400, 300, k("noise"), 1.0, "yellow", 56), tag("Fade in, fade out", 1400, 520, k("fades"), 1.0, "yellow", 56)])
    a = L("a12")
    k = lambda w: frac(W("a12", w), a, END("a12"))
    screen(a, "audiomass", steps("audiomass", (0, "file2-target"), (0.12, "file2"), (0.3, "export-dialog"), (k("almost"), "export-target"),
                                 (0.85, "exported")), cam((0.0, AM["menu"]), (0.25, AM["menu"]), (0.35, AM["dialog"]), (1.0, AM["dialog"])), **I,
           tags=[tag("MP3", 1500, 250, 0.4, 1.0, "green", 72)])
    local = about.marks["am-local-box"]
    a = L("a13")
    screen(a, "about", still("about", "am-local"), cam([320, 185, 640], [320, 185, 632]), **I, cursor=False, steady=True,
           highlights=[hl(local, 0.15)], tags=[tag("The maker says", 960, 170, 0.0, 1.0, "dark", 52),
                                               tag("Stays on your device", 960, 900, frac(W("a13", "stays"), a, END("a13")), 1.0, "green", 52)])
    screen(L("a14"), "audiomass", still("audiomass", "loaded"), cam([720, 420, 1440], [720, 420, 1200]), **I, cursor=False,
           tags=[tag("ONE LIMIT", 1620, 170, 0.0, 1.0, "red", 52), tag("Not tuned for phones yet (the maker)", 960, 880, 0.2, 1.0, "white", 52),
                 tag("Use a computer", 320, 170, 0.55, 1.0, "yellow", 52)])
    a = L("a15")
    screen(a, "pdf24_sign", still("pdf24_sign", "insert-target"), cam([894, 430, 1200], [894, 330, 900]), item=7, title="Next: 7 of 7", cursor=False,
           tags=[tag("A form in your inbox", 250, 220, 0.1, 1.0, "yellow", 44), tag("No printer", 1600, 860, frac(W("a15", "no"), a, END("a15")), 1.0, "green", 60)])


def pdf24():
    merge, sign, comp, proofs = CAPS["pdf24_merge"], CAPS["pdf24_sign"], CAPS["pdf24_compress"], CAPS["proofs"]
    I = dict(item=7, title="7 of 7 · Sign and fix PDFs", site="tools.pdf24.org")
    chapter(7, "f0", "PDF jobs", "Sign, merge and shrink", {"source": "pdf24_merge", "frame": merge.index("home"), "crop": [0, 0, 1440, 810]})
    a = L("f1")
    k = lambda w: frac(W("f1", w), a, END("f1"))
    screen(a, "pdf24_sign", still("pdf24_sign", "insert-target"), cam([720, 405, 1440], [894, 330, 900]), item=7, title=I["title"], cursor=False,
           tags=[tag("A printer?", 260, 300, k("printer"), 1.0, "white", 64), tag("An app?", 260, 560, k("app"), 1.0, "white", 64)])
    a = L("f3")
    screen(a, "pages", still("pages", "pdf24tools"), cam(TOOLS, [720, 360, 1100]), **I, cursor=False,
           highlights=[hl(tile("Sign PDF"), frac(W("f3", "PDF24"), a, END("f3")))],
           tags=[tag("Neither", 960, 900, 0.1, frac(W("f3", "PDF24"), a, END("f3")), "green", 72)])
    a = L("f4")
    k = lambda w, n=0: frac(W("f4", w, n), a, END("f4"))
    screen(a, "pdf24_sign", steps("pdf24_sign", (0, "choose-target"), (k("add") + 0.05, "insert-target"), (k("draw") - 0.06, "sig-dialog"),
                                  (k("draw") - 0.03, "draw-tab-target"), (k("draw"), "draw-pad"))
           + fr("pdf24_sign", "signing", "signed", u0=k("draw") + 0.02, u1=k("drag") - 0.03)
           + [[k("drag"), sign.index("applied")]] + fr("pdf24_sign", "moving", "placed", "on-the-line", u0=k("drag") + 0.03, u1=k("save") - 0.02)
           + [[k("save"), sign.index("save-target")], [k("save") + 0.06, sign.index("save-clicked")], [0.93, sign.index("saved")]],
           cam((0.0, PDF["editor"]), (k("draw") - 0.05, PDF["pad"]), (k("drag"), PDF["pad"]), (k("drag") + 0.04, PDF["page"]),
               (k("save") - 0.03, PDF["sigline"]), (k("save"), PDF["editor"]), (1.0, PDF["editor"])), **I)
    a = L("f5")
    k = lambda w: frac(W("f5", w), a, END("f5"))
    still_shot(a, "signed_pdf", cam((0.0, [848, 1480, 1697]), (k("Done"), [620, 1800, 1100]), (1.0, [620, 1830, 1000])), steady=True, item=7, title=I["title"],
               highlights=[hl([262, 1748, 955, 1915], k("Done"), 1.0)],
               tags=[tag("No printer", 420, 200, 0.0, 1.0, "green", 72), tag("No scanner", 1500, 200, k("scanner"), 1.0, "green", 72),
                     tag("If they accept a drawn one", 1400, 880, k("accept"), 1.0, "yellow", 48)])
    flash(W("f5", "Done"))
    a = L("f6")
    k = lambda w, n=0: frac(W("f6", w, n), a, END("f6"))
    screen(a, "pdf24_merge", steps("pdf24_merge", (0, "tile-target"), (k("file"), "tile"), (k("Adobe's"), "choose-target"))
           + fr("pdf24_merge", "uploading", "files", u0=k("Here"), u1=k("Merge", 1) + 0.04)
           + [[k("Merge", 1) + 0.07, merge.index("merge-target")], [k("Merge", 1) + 0.11, merge.index("merge")], [k("Merge", 1) + 0.15, merge.index("result")],
              [min(0.99, k("Merge", 1) + 0.19), merge.index("merge-downloaded")]],
           cam((0.0, PDF["merge_tile"]), (k("Adobe's") - 0.02, PDF["merge_tile"]), (k("Adobe's") + 0.04, [720, 380, 1000]),
               (k("Here") - 0.02, [720, 380, 1000]), (k("Here") + 0.03, PDF["files"]), (k("Merge", 1) + 0.11, PDF["files"]),
               (k("Merge", 1) + 0.15, PDF["result"]), (1.0, PDF["result"])), **I,
           tags=[tag("Acrobat app: $14.99/mo, yearly plan", 960, 900, k("Adobe's"), k("Here"), "red", 56), tag("3 files, 1 PDF", 960, 180, k("Merge", 1) + 0.12, 1.0, "green", 60)])
    a = L("f6b")
    k = lambda w: frac(W("f6b", w), a, END("f6b"))
    still_shot(a, "merged_pdf", cam((0.0, [1035, 582, 2071]), (k("form") - 0.08, [1035, 582, 2071]), (k("form") - 0.01, [358, 430, 900]),
                                    (k("packing") - 0.08, [358, 430, 900]), (k("packing") - 0.01, [1035, 430, 900]),
                                    (k("bus") - 0.08, [1035, 430, 900]), (k("bus") - 0.01, [1712, 430, 900]), (k("all") - 0.02, [1712, 430, 900]),
                                    (min(1.0, k("all") + 0.05), [1035, 582, 2071])), item=7, title=I["title"],
               tags=[tag("One PDF, 3 pages", 960, 180, k("all"), 1.0, "green", 60)])
    a = L("f7")
    k = lambda w: frac(W("f7", w), a, END("f7"))
    screen(a, "pdf24_compress", steps("pdf24_compress", (0, "files"), (k("Compress") - 0.04, "compress-target"),
                                      (max(k("Compress") + 0.05, k("twelve") - 0.08), "compress"), (k("twelve"), "result")),
           cam((0.0, PDF["cfiles"]), (k("twelve") - 0.02, PDF["cfiles"]), (k("twelve") + 0.03, PDF["cresult"]), (1.0, [720, 360, 800])), **I,
           tags=[tag("12.6 MB  →  215 KB (our test)", 960, 180, k("kilobytes"), 1.0, "green", 60)])
    a = L("f8")
    k = lambda w: frac(W("f8", w), a, END("f8"))
    words = ["splits", "photos", "Word", "scans", "rotates", "locks"]
    at = [k(w) for w in words] + [1.0]
    boxes = [tile("Split PDF"), tile("Images to PDF"), [998, 73, 1170, 191], tile("PDF OCR"), tile("Rotate PDF pages"), tile("Protect PDF")]
    names = ["Split", "Photos to PDF", "PDF to Word", "Scans to text", "Rotate pages", "Lock with a password"]
    screen(a, "pages", still("pages", "pdf24tools"), cam([720, 380, 1300], [720, 390, 1240]), **I, cursor=False,
           highlights=[hl(box, at[j], at[j + 1]) for j, box in enumerate(boxes)],
           tags=[tag(name, 960, 900, at[j], at[j + 1], "yellow", 60) for j, name in enumerate(names)])
    a = L("f13")
    screen(a, "proofs", still("proofs", "pdf24-deleted"), cam([1000, 405, 900], [1100, 405, 620]), **I, cursor=False,
           highlights=[hl(proofs.marks["pdf24-deleted-box"], frac(W("f13", "delete"), a, END("f13")))],
           tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 52), tag("Their servers, in Europe", 1350, 170, 0.3, 1.0, "yellow", 52)])
    a = L("f14")
    screen(a, "pdf24_merge", still("pdf24_merge", "choose-target"), cam([900, 420, 1100], [1040, 360, 700]), **I, cursor=False,
           highlights=[hl([1150, 290, 1338, 314], 0.3)], tags=[tag("Free Windows app: files stay on your PC", 960, 900, 0.35, 1.0, "green", 48)])


def recap():
    a = L("c0")  # all seven on screen from the start (to screenshot), each ringed as it is named
    ats = [W("c1", n) for n in ("Photopea", "OpenResume", "Wormhole", "Squoosh", "Online", "AudioMass", "PDF24")]
    ends = ats[1:] + [END("c1")]
    add(a, kind="card", card="grid", heading="Screenshot this: all 7", heading_size=68, transition="fade",
        tiles=[dict(t, at=0.0, ring=[max(0.0, s - a), e - a]) for t, s, e in zip(tiles(), ats, ends)],
        tags=[tag("Pause here", 1680, 110, frac(W("c0", "all"), a, END("c1")), frac(W("c0", "all"), a, END("c1")) + 0.2, "yellow", 40)])
    a = L("c3b")
    add(a, kind="card", card="grid", heading="Screenshot this: all 7", heading_size=68, tiles=[dict(t, at=0.0) for t in tiles()],
        tags=[tag("No account", 660, 188, frac(W("c3b", "account"), a, END("c3b")), 1.0, "green", 40),
              tag("Nothing to install", 1260, 188, frac(W("c3b", "install"), a, END("c3b")), 1.0, "green", 40)])
    a = L("c4")
    add(a, kind="card", card="grid", heading="All 7 links are in the description", heading_size=64,
        tiles=[dict(t, at=0.0) for t in tiles()], tags=[tag("No copycat sites", 960, 188, frac(W("c4", "copycat"), a, END("c4")), 1.0, "red", 40)])
    a = L("c4b")
    still_shot(a, "man_after", cam([800, 500, 1150], [800, 500, 1400]), layout="full",
               tags=[tag("Save this for next time", 960, 200, frac(W("c4b", "Save"), a, END("c4b")), 1.0, "yellow", 64)])
    a = L("c5")
    quote(a, "Which one are you trying first?", "Tell us in the comments", W("c5", "Tell") - a, accent=0, transition="fade")
    still_shot(L("c6"), "man_after", cam([800, 500, 1400], [800, 500, 1150]), layout="full")


# ------------------------------------------------------------------ a change at least every 2 s
def punch(shot, every=1.6, gap=1.85, aspect=16 / 9):
    """extra camera moves where a screen shot would show the same picture for longer than `gap` s: quick zoom in and back
    (never cropping a ringed thing)"""
    dur = shot["t1"] - shot["t0"]
    if shot["kind"] in ("card", "video") or shot.get("steady") or dur <= gap:  # a video moves by itself; a zoom would crop it
        return
    changes = [0.0] + [k[0] * dur for k in shot.get("frames", [])[1:]] + [x["in"] * dur for x in shot.get("highlights", [])]
    changes += [x["in"] * dur for x in shot.get("tags", [])] + [dur]
    cams = shot.get("camera") or []  # a deliberate move inside the shot is a change too: no punch on top of it
    changes += [k1[0] * dur for k0, k1 in zip(cams, cams[1:]) if list(k1[1]) != list(k0[1]) and k1[0] < 1.0]
    changes = sorted(set(round(c, 2) for c in changes))
    times = []
    for a, b in zip(changes, changes[1:]):
        t = a + every
        while b - a > gap and t < b - 0.45:
            times.append(t)
            t += every
    if not times:
        return
    base = shot.get("camera") or [[0.0, [0, 0, 1]], [1.0, [0, 0, 1]]]
    src = CAPS.get(shot.get("source") or shot.get("a"))
    levels = [0.84, 1.0, 0.88, 1.0, 0.82, 1.0]

    def fits(c, u, until):
        """every ringed thing shown between u and the next move stays in the frame"""
        if src is None:
            return True
        x0, y0, x1, y1 = compose.view_rect(c, aspect, (src.w, src.h))
        for h in shot.get("highlights", []):
            if h.get("in", 0) < until and h.get("out", 1) > u and "box" in h:
                bx0, by0, bx1, by1 = h["box"]
                if bx0 < x0 or by0 < y0 or bx1 > x1 or by1 > y1:
                    return False
        return True

    keys, level = [], 1.0
    marks = sorted([(t / dur, "punch") for t in times] + [(k[0], "base") for k in base])
    punches = [u for u, what in marks if what == "punch"] + [1.0]
    n = 0
    for u, what in marks:
        c = compose.interp(base, u)
        if what == "base":
            keys.append([u, [c[0], c[1], c[2] * level]])
            continue
        new = levels[n % len(levels)]
        n += 1
        if new < 1.0 and not fits([c[0], c[1], c[2] * new], u, punches[n]):
            new = 1.0 if level < 1.0 else 1.08
        u1 = min(1.0, u + 0.2 / dur)
        c1 = compose.interp(base, u1)
        keys.append([u, [c[0], c[1], c[2] * level]])
        keys.append([u1, [c1[0], c1[1], c1[2] * new]])
        level = new
    keys.sort(key=lambda k: k[0])
    shot["camera"] = keys


def hold(shot, least=0.95):
    """every ring and tag is up for at least `least` s: start it earlier, then end it later"""
    dur = shot["t1"] - shot["t0"]
    for item in shot.get("highlights", []) + shot.get("tags", []):
        a, b = max(0.0, item.get("in", 0.0)), min(1.0, item.get("out", 1.0))
        need = min(1.0, least / dur)
        if b - a < need:
            a = max(0.0, b - need)
            b = min(1.0, a + need)
        item["in"], item["out"] = round(a, 4), round(b, 4)


def build():
    derive()
    hook()
    photopea()
    openresume()
    wormhole()
    squoosh()
    videocutter()
    audiomass()
    pdf24()
    recap()


def captions():
    words = [(w, s, e) for _, _, ws in TIMES for w, s, e in ws]
    return {"kind": "words", "chunks": compose.chunk_words(words)}


def main():
    build()
    if MISSING:
        raise SystemExit("words not in their line:\n  " + "\n  ".join(MISSING))
    SHOTS.sort(key=lambda s: s["t0"])
    for a, b in zip(SHOTS, SHOTS[1:]):
        a["t1"] = b["t0"]
    SHOTS[-1]["t1"] = round(DURATION, 3)
    for shot in SHOTS:
        hold(shot)
        punch(shot)
    used = {s.get("source") for s in SHOTS} | {s.get("a") for s in SHOTS} | {s.get("b") for s in SHOTS}
    for s in SHOTS:
        for t in [s.get("thumb")] + [x.get("thumb") for x in s.get("tiles", [])]:
            if t:
                used.add(t["source"])
    overlays = [captions(), {"kind": "subscribe", "t0": L("v0") + 0.2, "t1": L("v0") + 3.8, "xy": [960, 900], "scale": 0.55},
                {"kind": "subscribe", "t0": L("c6") + 0.1, "t1": DURATION - 0.45, "xy": [960, 760], "scale": 1.0}] + OVERLAYS
    spec = {"fps": 30, "duration": round(DURATION, 3), "sources": {k: v for k, v in SOURCES.items() if k in used},
            "shots": SHOTS, "overlays": overlays, "estimate": ESTIMATE}
    compose.check_shots(SHOTS, spec["duration"], tol=0.001)
    for problem in compose.timing_problems(SHOTS):
        print("TIMING:", problem)
    out = WORK / "shots.json"
    out.write_text(json.dumps(spec, ensure_ascii=False, indent=1))
    short = [(round(s["t0"], 2), round(s["t1"] - s["t0"], 2), s.get("source") or s.get("card")) for s in SHOTS if s["t1"] - s["t0"] < 0.8]
    longest = max(SHOTS, key=lambda s: s["t1"] - s["t0"])
    print(f"{len(SHOTS)} shots, {DURATION:.1f} s ({'estimate' if ESTIMATE else 'voice'}); shots under 0.8 s: {short}; "
          f"longest {longest['t1'] - longest['t0']:.1f} s at {longest['t0']:.1f}")


if __name__ == "__main__":
    main()
