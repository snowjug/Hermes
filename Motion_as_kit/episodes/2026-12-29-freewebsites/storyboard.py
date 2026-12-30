"""storyboard.py [--sheet out.jpg --stills t,..]: the shot list of "7 Free Websites That Replace Apps You Pay For".

Line and word times come from data/lyrics.json (voice); before the voice exists they are estimated from the script, so
the pictures can be checked early.  Writes <run>/work/shots.json for longform/compose.py.
"""
import json
import pathlib
import sys

EP = pathlib.Path(__file__).resolve().parent
KIT = EP.parents[1]
sys.path.insert(0, str(KIT / "longform"))
sys.path.insert(0, str(EP))
import compose  # noqa: E402
import line_ids  # noqa: E402

RUN = pathlib.Path.home() / "hermes-run/daily/runs/r20261229-2150-1"
WORK = RUN / "work"
CAP = WORK / "cap"
DERIVED = WORK / "derived"
ASSETS = RUN / "assets"

script = json.loads((EP / "script.json").read_text())


# ------------------------------------------------------------------ timing
def fold(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def estimated():
    """(start, end, [(word, start)]) per line at the pace measured on this voice's takes (0.59 s + 0.188 s a word per
    sentence) plus the script's pauses"""
    voice = json.loads((EP / "episode.json").read_text())["voice"]
    t, out = voice["lead"], []
    for line in script["lines"]:
        dur = sum(0.59 + 0.188 * len(s.split()) for s in line["say"]) + voice["sentence_gap"] * (len(line["say"]) - 1)
        words = line["text"].split()
        out.append((t, t + dur, [(w, t + dur * k / len(words)) for k, w in enumerate(words)]))
        t += dur + line.get("pause_after", voice["line_gap"])
    return out, t + voice["tail"]


def measured():
    lyr = json.loads((EP / "data/lyrics.json").read_text())["lines"]
    dur = json.loads((EP / "data/audio.json").read_text())["duration"]
    if len(lyr) != len(script["lines"]):
        raise SystemExit(f"lyrics.json has {len(lyr)} lines, script.json {len(script['lines'])}: align again")
    return [(l["start"], l["end"], [(w["w"], w["start"]) for w in l["words"]]) for l in lyr], dur


if (EP / "data/lyrics.json").exists():
    TIMES, DURATION = measured()
    ESTIMATE = False
else:
    TIMES, DURATION = estimated()
    ESTIMATE = True

# shots address lines by id (line_ids.py): first-draft numbers, or the "id" of a line added later
POS = line_ids.positions(script)
IDS = sorted(POS, key=POS.get)


def L(n):
    """start of line n, a touch before its first word; the first line starts the video"""
    i = POS[n]
    return 0.0 if i == 0 else max(0.0, TIMES[i][0] - 0.18)


def END(n):
    i = POS[n]
    return L(IDS[i + 1]) if i + 1 < len(IDS) else DURATION


def W(n, word, nth=0, lead=0.08):
    """start of the nth occurrence of a word in line n (folded), a touch early"""
    found = [t for w, t in TIMES[POS[n]][2] if fold(w) == fold(word)]
    if len(found) <= nth:
        raise SystemExit(f"line {n} has no word {word!r} (#{nth}): {script['lines'][POS[n]]['text']}")
    return max(0.0, found[nth] - lead)


def F(n, frac):
    a, b = TIMES[POS[n]][0], TIMES[POS[n]][1]
    return a + (b - a) * frac


# ------------------------------------------------------------------ sources
def capture(name):
    return str(CAP / f"{name}.json")


SOURCES = {n: capture(n) for n in ("photopea", "openresume", "wormhole", "squoosh", "videocutter", "pdf24_merge", "pdf24_sign",
                                   "pdf24_compress", "proofs", "proofs2", "parser", "about", "qr")}
SOURCES.update({"juniper": str(ASSETS / "juniper.jpg"), "husky": str(ASSETS / "husky.mp4"), "huskycut": str(WORK / "downloads/husky-cut.mp4"),
                "beach_before": str(DERIVED / "beach-before.jpg"), "beach_after": str(DERIVED / "beach-after.jpg")})
if (CAP / "audiomass.json").exists():
    SOURCES["audiomass"] = capture("audiomass")

CAPS = {k: compose.Capture(v) for k, v in SOURCES.items() if v.endswith(".json") and pathlib.Path(v).exists()}


def derive():
    """the photo before and after the healing, cropped from the recording itself (same crop, so the wipe lines up)"""
    DERIVED.mkdir(parents=True, exist_ok=True)
    pp = CAPS["photopea"]
    box = pp.marks["image-box"]
    crop = tuple(int(round(v * pp.dsf)) for v in box)
    before, after = DERIVED / "beach-before.jpg", DERIVED / "beach-after.jpg"
    if before.exists() and after.exists():
        return
    a = pp.frame(pp.index("opened")).crop(crop)
    b = pp.frame(pp.index("clean")).crop(crop)
    # the brush outline sits 60 CSS px into the photo in the last frame: patch that sky square from the first frame
    patch = (int(10 * pp.dsf), int(10 * pp.dsf), int(120 * pp.dsf), int(120 * pp.dsf))
    b.paste(a.crop(patch), patch[:2])
    a.save(before, quality=95)
    b.save(after, quality=95)


def fr(cap, *tags, upto=None, u0=0.0, u1=1.0):
    """frame keys: every recorded shot with one of these tags, in order, spread over u0..u1"""
    c = CAPS[cap]
    idx = [e["i"] for e in c.events if e["tag"] in tags]
    if upto:
        idx = idx[:upto]
    if not idx:
        raise SystemExit(f"{cap}: no frames tagged {tags}")
    return compose.spread(idx, u0, u1)


def seq(cap, a, b, u0=0.0, u1=1.0):
    """frame keys for the recorded shots a..b (indices)"""
    return compose.spread(list(range(a, b + 1)), u0, u1)


# ------------------------------------------------------------------ shots
SHOTS = []


def add(t0, **spec):
    SHOTS.append({"t0": round(max(0.0, t0), 3), **spec})


def cam(*keys):
    """camera keys: cam(c) holds (with a slow 4 % push-in); cam(a, b) moves from a to b; keys may be (u, c)"""
    if len(keys) == 1:
        c = keys[0]
        return [[0.0, c], [1.0, [c[0], c[1], c[2] * 0.95]]]
    if isinstance(keys[0][0], float) and isinstance(keys[0][1], list):
        return [list(k) for k in keys]
    return [[k / (len(keys) - 1), c] for k, c in enumerate(keys)]


def screen(t0, src, frames, camera, item=0, title="", site=None, caption=None, cursor=True, highlights=(), tags=(), **extra):
    add(t0, kind="screen", source=src, frames=frames, camera=camera, item=item, title=title, site=site, caption=caption,
        cursor=cursor, highlights=list(highlights), tags=list(tags), **extra)


def hl(box, a=0.0, b=1.0, style="ring"):
    return {"box": [float(v) for v in box], "in": a, "out": b, "style": style}


def tag(text, x, y, a=0.0, b=1.0, style="yellow", size=40):
    return {"text": text, "pos": [x, y], "in": a, "out": b, "style": style, "size": size}


def frac(t, a, b):
    return min(1.0, max(0.0, (t - a) / (b - a)))


# CSS coordinates of the recordings (from the gridded frames)
PP = {"full": [720, 405, 1440], "app": [640, 405, 1280], "surf": [400, 440, 600], "tool": [215, 260, 430], "s4": [435, 420, 320],
      "ads": [1090, 320, 700], "menus": [330, 248, 660], "jpg": [760, 300, 720], "text": [430, 560, 640], "vib": [430, 320, 860]}
OR = {"home": [360, 330, 720], "import": [720, 390, 980], "form": [520, 330, 1040], "split": [720, 380, 1400],
      "preview": [1046, 260, 640], "bullets": [960, 200, 420], "settings": [720, 430, 1440], "download": [880, 446, 1290]}
WH = {"home": [720, 420, 1200], "card": [720, 390, 1040], "link": [690, 340, 780], "enc": [720, 560, 700], "friend": [720, 400, 1180],
      "dl": [645, 330, 920]}
SQ = {"full": [640, 360, 1280], "mid": [640, 340, 940], "new": [1000, 540, 640], "quality": [1030, 500, 640], "resize": [1020, 420, 560]}
VC = {"home": [640, 380, 1200], "editor": [640, 420, 1280], "video": [640, 345, 760], "timeline": [640, 560, 1280], "tools": [330, 180, 640],
      "result": [640, 290, 860]}
PDF = {"home": [720, 500, 1440], "merge_tile": [420, 380, 820], "files": [720, 480, 1000], "result": [720, 400, 1300], "pad": [720, 405, 760],
       "editor": [720, 405, 1440], "page": [894, 480, 700], "sigline": [860, 590, 520], "cfiles": [720, 520, 940], "cresult": [720, 370, 900]}


# ------------------------------------------------------------------ the video
def build():
    derive()
    pp = CAPS["photopea"]
    # ---- hook: the surfers vanish, full screen
    strokes = fr("photopea", *[f"s{k}-{p}" for k in range(1, 8) for p in ("aim", "paint", "done")])
    screen(0.0, "photopea", [[0.0, pp.index("opened")]] + [[0.12 + 0.88 * u, i] for u, i in strokes], cam([410, 428, 430], [414, 438, 660]),
           layout="full", cursor=True, caption="Watch these surfers disappear")
    add(L(2), kind="wipe", a="beach_before", b="beach_after", camera=cam([800, 534, 1600], [760, 560, 1420]), layout="full",
        divider=[[0.0, [0.0]], [0.55, [1.0]], [1.0, [0.62]]], caption="A few swipes and the sea is empty")
    a = L(3)
    add(a, kind="card", card="price", paid_name="Photoshop", paid_price="$19.99", paid_note="a month, on a computer", free_name="Photopea",
        strike_at=W(3, "takes", 1) - a, free_at=W(3, "free") - a,
        source="Cheapest Adobe plan with Photoshop for computers (Photography), US, billed monthly on a yearly plan (adobe.com, Dec 2026)",
        item=0, caption="Photoshop on a computer: about $20 a month")
    grid = [{"title": t, "icon": i} for t, i in (("Edit photos", "1"), ("Make a résumé", "2"), ("Send big files", "3"),
                                                 ("Shrink photos", "4"), ("Cut videos", "5"), ("Fix sound", "6"), ("Sign PDFs", "7"))]
    a = L(4)
    add(a, kind="card", card="grid", heading="7 free websites", tiles=[dict(g, at=0.3 + 0.22 * k) for k, g in enumerate(grid)],
        caption="Instead of apps people pay for")
    b, c_ = W(4, "Nothing"), W(4, "account") - 0.25
    screen(b, "videocutter", [[0.0, CAPS["videocutter"].index("end-done")]], cam(VC["editor"], [640, 420, 1150]), cursor=False,
           caption="Nothing to install")
    screen(c_, "wormhole", [[0.0, CAPS["wormhole"].index("ready")]], cam(WH["card"], [720, 390, 920]), cursor=False,
           caption="No account to start")
    screen(L(5), "pdf24_sign", fr("pdf24_sign", "signing", "signed"), cam(PDF["pad"], [720, 405, 700]),
           caption="Need to sign a PDF? See number 7", tags=[tag("Number 7", 1560, 170, 0.1, 1.0, "green", 46)])

    # ---- 1 Photopea
    I = dict(item=1, title="Edit photos", site="photopea.com")
    add(L(6), kind="card", card="chapter", number=1, heading="Edit photos", instead="Instead of Photoshop", item=0, accent=1,
        thumb={"source": "beach_after"}, transition="push")
    screen(L(7), "photopea", [[0.0, pp.index("landing")], [0.55, pp.index("editor-home")]], cam([720, 330, 1250], [720, 405, 1440]), **I,
           caption="Photopea: like Photoshop, in your browser")
    screen(L("1os"), "photopea", [[0.0, pp.index("fully-local")]], cam([720, 405, 1300], [900, 640, 760]), **I, cursor=False,
           highlights=[hl([712, 684, 1272, 766], 0.35)], caption="Runs on Windows, Mac or Chromebook")
    a9 = L(9)
    k = lambda w: frac(W(9, w), a9, END(9))
    screen(a9, "photopea", [[0.0, pp.index("landing")], [k("press") - 0.04, pp.index("start-target")], [k("press") + 0.08, pp.index("editor-home")],
                            [k("Open") - 0.02, pp.index("open-target")], [k("choose"), pp.index("opened")]],
           cam([720, 330, 1100], [640, 330, 1100], [640, 405, 1280]), **I, caption="Start using Photopea, then Open From Computer")
    screen(L(10), "photopea", [[0.0, pp.index("fully-local")]], cam([940, 462, 780], [965, 462, 715]), **I, cursor=False,
           highlights=[hl(pp.marks["fully-local-box"], 0.18)], caption="The site says: your photo stays on your device")
    screen(L(11), "photopea", [[0.0, pp.index("opened")], [0.3, pp.index("tool-target")], [0.55, pp.index("tool")]],
           cam([640, 405, 1280], PP["tool"], PP["tool"]), **I, caption="Pick the healing brush (the bandage)",
           highlights=[hl([4, 251, 36, 284], 0.35)])
    a12 = L(12)
    k = lambda w: frac(W(12, w), a12, END(12))
    grow = [e["i"] for e in pp.events if e["tag"] == "brush-grow"]
    g0 = min(0.3, k("bigger"))  # the brush grows on screen while the voice says so, then paints
    screen(a12, "photopea", [[0.0, pp.index("tool")]] + [[g0 + 0.05 * j, i] for j, i in enumerate(grow)]
           + [[0.57, pp.index("s4-aim")]] + fr("photopea", "s4-paint", u0=0.64, u1=0.97),
           cam((0.0, [220, 160, 460]), (0.47, [220, 160, 460]), (0.6, PP["s4"]), (1.0, PP["s4"])), **I,
           caption="Press ] to make the brush bigger", highlights=[hl([42, 36, 80, 62], 0.06, 0.52)],
           tags=[tag("Press  ]", 760, 300, g0, 0.55, "yellow", 64)])
    screen(L(13), "photopea", [[0.0, pp.index("s4-paint", -1)], [0.35, pp.index("s4-done")]], cam(PP["s4"], [440, 415, 280]), **I,
           caption="It fills the gap", cursor=False)
    add(W(13, "Open"), kind="wipe", a="beach_before", b="beach_after", camera=cam([666, 436, 560], [666, 436, 470]), item=1,
        title="Edit photos", site="photopea.com", divider=[[0.0, [0.0]], [0.2, [0.0]], [0.7, [1.0]], [1.0, [1.0]]],
        caption="Open water is the easy case")
    a14 = L(14)
    screen(a14, "photopea", fr("photopea", *[f"s{k}-{p}" for k in (1, 2, 3, 5, 6, 7) for p in ("aim", "paint", "done")], u0=0.05, u1=0.9)
           + [[0.93, pp.index("clean")]], cam(PP["surf"], [380, 440, 640]), **I, caption="Paint over each one")
    screen(L(16), "photopea", [[0.0, pp.index("s2-aim")]] + fr("photopea", "s2-paint", u0=0.05, u1=0.6) + [[0.66, pp.index("s2-done")]],
           cam([240, 430, 360], [260, 440, 420]), **I, caption="Still a bit left? Paint it again", out_of=0)
    a17 = L(17)
    screen(a17, "photopea", [[0.0, pp.index("clean")], [frac(W(17, "Control"), a17, END(17)), pp.index("undo")],
                             [0.82, pp.index("redo")]], cam(PP["app"], [640, 440, 1150]), **I, cursor=False,
           caption="Undo: Ctrl + Z", tags=[tag("Ctrl + Z  (Mac: Cmd + Z)", 960, 240, frac(W(17, "Control"), a17, END(17)), 1.0, "yellow", 56)])
    a18 = L(18)
    screen(a18, "photopea", fr("photopea", "vibrance-dialog", "vibrance-slide", "vibrance-ok", "vibrance-done"), cam(PP["vib"]), **I,
           caption="Fix colours", tags=[tag("Colours", 1560, 170, 0.0, 1.0, "green")])
    screen(W(18, "add"), "photopea", fr("photopea", "type-cursor", "typing", "text-done"), cam(PP["text"], [430, 560, 600]), **I,
           caption="Add text", tags=[tag("Text", 1560, 170, 0.0, 1.0, "green")])
    screen(W(18, "open"), "photopea", [[0.0, pp.index("file-menu")]], cam([306, 172, 612], [300, 170, 600]), **I,
           caption="Opens Photoshop files", tags=[tag(".PSD files", 1560, 170, 0.0, 1.0, "green")], highlights=[hl([24, 62, 196, 90], 0.25)])
    screen(L(19), "photopea", fr("photopea", "file-target", "file-menu", "export-as", "jpg-target", u0=0.0, u1=0.55)
           + fr("photopea", "jpg-dialog", "save-target", u0=0.56, u1=1.0),
           cam((0.0, PP["menus"]), (0.55, PP["menus"]), (0.66, PP["jpg"]), (1.0, PP["jpg"])), **I, caption="Export it as a JPG")
    add(L("1copy"), kind="wipe", a="beach_before", b="beach_after", camera=cam([800, 534, 1600], [790, 545, 1450]), layout="full",
        divider=[[0.0, [0.0]], [0.35, [0.5]], [1.0, [0.5]]], labels=["New copy", "Your original"], caption="Your original stays untouched")
    a20 = L(20)
    screen(a20, "photopea", [[0.0, pp.index("opened")]], cam(PP["full"], PP["ads"]), **I, cursor=False,
           highlights=[hl([1280, 30, 1438, 620], 0.25)], caption="The catch: an ad bar (paying hides it)",
           tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 48)])
    screen(W(20, "With"), "photopea", [[0.0, pp.index("tool")]], cam(PP["app"], PP["full"]), **I, cursor=False,
           caption="Easier on a laptop than on a phone", tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 48)])

    # ---- 2 OpenResume
    orc = CAPS["openresume"]
    I = dict(item=2, title="Make a résumé", site="open-resume.com")
    add(L(21), kind="card", card="chapter", number=2, heading="Your résumé", instead="Without paying to download it", item=0, accent=2,
        thumb={"source": "openresume", "frame": orc.index("colour", 2), "crop": [720, 60, 1400, 443]}, transition="push")
    a22 = L(22)
    add(a22, kind="card", card="rows", item=2, title="Make a résumé", accent=2, caption="Some sites make you pay at the end",
        rows=[{"text": "Type your résumé", "badge": "FREE", "colour": "green", "at": 0.2},
              {"text": "Download the PDF", "badge": "PAY FIRST", "colour": "red", "at": W(22, "pay") - a22}],
        source="Seen on the pricing pages of popular résumé builders, Dec 2026")
    screen(L(23), "openresume", [[0.0, orc.index("home")]], cam([520, 360, 1040], OR["home"]), **I, cursor=False,
           highlights=[hl([134, 444, 268, 464], frac(W(23, "sign"), L(23), END(23)))],
           caption="OpenResume: free, no sign up", tags=[tag("Free forever (their words)", 1350, 180, 0.2, 1.0, "green")])
    a24 = L(24)
    k = lambda w, nth=0: frac(W(24, w, nth), a24, END(24))
    screen(a24, "openresume", [[0.0, orc.index("create-target")], [k("choose"), orc.index("import-page")],
                               [k("scratch") - 0.02, orc.index("scratch-target")], [k("type") - 0.04, orc.index("builder")]]
           + [[k("name") + 0.03 * j, i] for j, i in enumerate([e["i"] for e in orc.events if e["tag"] == "name"])]
           + [[k("job"), orc.index("company", 1)], [k("job") + 0.05, orc.index("title")]]
           + [[k("school"), orc.index("school")], [k("school") + 0.04, orc.index("school", 1)], [k("skills"), orc.index("filled")]],
           cam((0.0, [520, 330, 1040]), (k("choose"), [720, 400, 1100]), (k("type"), OR["split"]), (1.0, [760, 360, 1300])), **I,
           caption="Create resume, then: create from scratch")
    a25 = L(25)
    u_note = frac(W(25, "Simple"), a25, END(25))
    u_go = min(0.82, frac(W(25, "check"), a25, END(25)) + 0.04)
    screen(a25, "openresume", [[0.0, orc.index("import-again")], [0.12, orc.index("browse-target")], [0.22, orc.index("import-file")],
                               [u_go, orc.index("import-target")], [u_go + 0.08, orc.index("imported")]],
           cam(OR["import"], [720, 390, 1100]), **I, cursor=False, caption="Simple one-column résumés import best",
           highlights=[hl([538, 452, 902, 480], u_note, u_go)], tags=[tag("Then check every field", 420, 240, u_go + 0.08, 1.0, "yellow")])
    pa = CAPS["parser"]
    screen(L(26), "openresume", fr("openresume", "description", u0=0.0, u1=0.85), cam(OR["split"], OR["split"], OR["preview"]), **I,
           caption="The page builds itself as you type", highlights=[hl([794, 84, 1300, 360], 0.55)])
    a27 = L(27)
    k = lambda w: frac(W(27, w), a27, END(27))
    screen(a27, "openresume", [[0.0, orc.index("filled")]], cam([960, 220, 560], [960, 222, 500]), **I, cursor=False,
           caption="Start lines with words like these",
           highlights=[hl([853, 207, 888, 221], k("served"), 1.0), hl([853, 220, 888, 233], k("trained"), 1.0),
                       hl([853, 232, 888, 245], k("solved"), 1.0)])
    screen(L(29), "openresume", fr("openresume", "hide-target", "hidden", "settings", "colour"),
           cam([500, 420, 1000], OR["settings"], OR["settings"]), **I, caption="Change colours and fonts, hide sections")
    screen(L(30), "openresume", [[0.0, orc.index("top")]], cam([1046, 330, 820], [1046, 236, 660]), **I, cursor=False,
           caption="One page, newest job first", tags=[tag("Aim for one page", 960, 880, 0.2, 1.0, "yellow")])
    screen(L(31), "openresume", [[0.0, orc.index("top")], [0.35, orc.index("download-target")], [0.62, orc.index("downloaded")]],
           cam(OR["split"], OR["download"], OR["download"]), **I, caption="Download a clean PDF")
    a = L("2check")
    k = lambda w: frac(W("2check", w), a, END("2check"))
    screen(a, "parser", [[0.0, pa.index("parser-home")], [k("Drop") + 0.08, pa.index("parser-loaded")], [k("shows"), pa.index("parser-result")]],
           cam((0.0, [720, 405, 1440]), (k("Drop"), [1090, 460, 760]), (k("shows") - 0.02, [1090, 460, 760]), (k("shows"), [1090, 260, 720]),
               (1.0, [1090, 320, 680])), **I, cursor=False, highlights=[hl([788, 494, 1388, 628], k("Drop"), k("shows") - 0.02)],
           caption="Check it on the site's Parser page")
    a = L("2title")
    k = lambda w: frac(W("2title", w), a, END("2title"))
    screen(a, "parser", [[0.0, pa.index("parser-result")]],
           cam((0.0, [1090, 250, 720]), (k("missed") - 0.04, [1090, 250, 720]), (k("missed") + 0.08, [1090, 610, 640]), (1.0, [1090, 610, 640])), **I,
           cursor=False, caption="Read right, except the job title",
           highlights=[hl([789, 93, 1389, 167], k("name"), 1.0), hl([789, 352, 1389, 389], k("school"), 1.0),
                       hl([789, 611, 1389, 648], k("missed"))])
    screen(L(32), "proofs", [[0.0, CAPS["proofs"].index("resume-local")]], cam([640, 390, 920], [560, 377, 820]), **I, cursor=False,
           highlights=[hl(CAPS["proofs"].marks["resume-local-box"], 0.15)], caption="The site says: it stays in your browser")
    screen(L(33), "openresume", [[0.0, orc.index("top")]], cam(OR["split"], OR["preview"]), **I, cursor=False,
           caption="The catch: one simple US-style layout, no photo", tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 48)])

    # ---- 3 Wormhole
    wh = CAPS["wormhole"]
    I = dict(item=3, title="Send a huge file", site="wormhole.app")
    add(L(34), kind="card", card="chapter", number=3, heading="Send a huge file", instead="Without paying for more space", item=0, accent=3,
        thumb={"source": "wormhole", "frame": wh.index("ready"), "crop": [384, 150, 1056, 528]}, transition="push")
    a35 = L(35)
    add(a35, kind="card", card="bars", item=3, title="Send a huge file", accent=3, caption="Too big to email",
        heading="Your holiday video is too big", source="Gmail Help: attach up to 25 MB; bigger files are sent as Google Drive links",
        rows=[{"label": "Your video", "value": 53.7, "shown": "53.7 MB", "colour": "accent", "at": 0.2},
              {"label": "Gmail attachment limit", "value": 25, "shown": "25 MB", "colour": "red", "at": W(35, "Gmail") - a35}],
        note="Over 25 MB? It goes through your Google Drive", note_at=W(35, "Bigger") - a35)
    a36 = L(36)
    add(a36, kind="card", card="bars", item=3, title="Send a huge file", accent=3, caption="WeTransfer free: 3 GB. Wormhole: 10 GB",
        heading="Free limits", source="wetransfer.com help (3 GB in any 30 days); wormhole.app",
        rows=[{"label": "WeTransfer free plan, per month", "value": 3, "shown": "3 GB", "colour": "grey", "at": 0.1},
              {"label": "Wormhole, one send", "value": 10, "shown": "up to 10 GB", "colour": "accent", "at": W(37, "ten") - a36}])
    a38 = L(38)
    screen(a38, "wormhole", [[0.0, wh.index("home")], [frac(W(38, "drop"), a38, END(38)), wh.index("select-target")]]
           + fr("wormhole", "uploading", upto=6, u0=frac(W(38, "drop"), a38, END(38)) + 0.15, u1=1.0),
           cam(WH["home"], WH["card"]), **I, caption="Drop your file on the page")
    a39 = L(39)
    u_copy = frac(W(39, "Copy"), a39, END(39))
    uploading = [e["i"] for e in wh.events if e["tag"] == "uploading"][6:]
    screen(a39, "wormhole", compose.spread(uploading, 0.0, max(0.1, u_copy - 0.14))
           + [[max(0.12, u_copy - 0.1), wh.index("ready")], [u_copy, wh.index("copy-target")], [u_copy + 0.08, wh.index("copied")]],
           cam(WH["card"], WH["link"], WH["link"]), **I, caption="Copy the link and send it")
    a40 = L(40)
    screen(a40, "wormhole", [[0.0, wh.index("friend")], [0.25, wh.index("friend-download-target")],
                             [frac(W(40, "download"), a40, END(40)), wh.index("friend-downloading")], [0.7, wh.index("friend-done")]],
           cam(WH["friend"], WH["dl"], WH["friend"]), **I, caption="They press download. No account",
           tags=[tag("What your friend sees", 420, 170, 0.0, 1.0, "white")])
    qr = CAPS["qr"]
    a = L("3qr")
    k = lambda w: frac(W("3qr", w), a, END("3qr"))
    u_press = min(0.6, k("Press") + 0.12)
    screen(a, "qr", [[0.0, qr.index("qr-target")], [u_press, qr.index("qr")]],
           cam((0.0, [720, 390, 940]), (u_press, [720, 390, 940]), (u_press + 0.12, [720, 420, 700]), (1.0, [720, 420, 640])), **I,
           highlights=[hl(qr.marks["qr-box"], max(u_press + 0.12, k("point")), 1.0)], caption="Show QR code, then scan it with your phone")
    screen(L(41), "wormhole", [[0.0, wh.index("ready")]], cam(WH["card"], WH["enc"]), **I, cursor=False,
           highlights=[hl([438, 556, 682, 626], 0.3)], caption="The site says: locked before it is sent")
    screen(L(42), "wormhole", [[0.0, wh.index("friend")]], cam([900, 400, 900], [960, 390, 760]), **I, cursor=False,
           highlights=[hl([736, 424, 1236, 470], 0.2)], caption="Share the link only with people you trust")
    a44 = L(44)
    screen(a44, "wormhole", [[0.0, wh.index("ready")]], cam(WH["card"], [720, 470, 860]), **I, cursor=False,
           highlights=[hl([442, 466, 988, 498], 0.1, 1.0)], caption="The catch: deleted after 24 hours",
           tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 48)])
    screen(W(44, "anything"), "wormhole", fr("wormhole", "uploading", u0=0.0, u1=0.9), cam([720, 520, 900], [720, 560, 760]), **I, cursor=False,
           caption="Over 5 GB: keep the page open", tags=[tag("THE CATCH", 320, 900, 0.0, 1.0, "red", 48)])

    # ---- 4 Squoosh
    sq = CAPS["squoosh"]
    I = dict(item=4, title="Shrink a photo", site="squoosh.app")
    add(L(45), kind="card", card="chapter", number=4, heading="Shrink a photo", instead="Under the upload limit, in seconds", item=0,
        accent=4, thumb={"source": "juniper"}, transition="push")
    a46 = L(46)
    add(a46, kind="card", card="bars", item=4, title="Shrink a photo", accent=4, caption="Your photo is too big",
        heading="The form wants less than 1 MB", rows=[{"label": "Your photo", "value": 7.55, "shown": "7.55 MB", "colour": "accent",
                                                        "at": W(46, "yours") - a46},
                                                       {"label": "The form's limit (example)", "value": 1, "shown": "1 MB", "colour": "red",
                                                        "at": W(46, "under") - a46}])
    a48 = L(48)
    screen(a48, "squoosh", [[0.0, sq.index("home")], [frac(W(48, "drop"), a48, END(48)), sq.index("loaded")]], cam(SQ["full"]), **I,
           caption="Open Squoosh and drop the photo in")
    screen(L(49), "squoosh", [[0.0, sq.index("loaded")]], cam(SQ["full"], [640, 360, 1180]), **I, cursor=False,
           caption="Left: original. Right: smaller",
           tags=[tag("Original: 7.55 MB", 470, 170, 0.15, 1.0, "dark"), tag("Smaller: 1.31 MB", 1450, 170, 0.5, 1.0, "green")])
    screen(L(50), "squoosh", fr("squoosh", "slider", "drag", "slider-end"), cam(SQ["mid"], [640, 340, 860]), **I,
           caption="Drag the line and look closely")
    a51 = L(51)
    screen(a51, "squoosh", fr("squoosh", "zoomout", "whole", u0=0.0, u1=0.35) + fr("squoosh", "zoomin", "detail", u0=0.45, u1=0.75),
           cam(SQ["full"], SQ["full"], SQ["new"]), **I, caption="About 1.3 MB, still sharp",
           highlights=[hl([1062, 640, 1272, 700], 0.78)], tags=[tag("7.55 MB → 1.31 MB", 960, 170, 0.3, 1.0, "green", 52)])
    a52 = L(52)
    screen(a52, "squoosh", [[0.0, sq.index("q50-target")], [frac(W(52, "fifty"), a52, END(52)), sq.index("q50")]],
           cam(SQ["quality"], SQ["new"]), **I,
           caption="Quality 50: under 1 MB", highlights=[hl([984, 560, 1276, 594], 0.2, frac(W(52, "now"), a52, END(52))),
                                                         hl([1062, 640, 1272, 700], frac(W(52, "under"), a52, END(52)))],
           tags=[tag("812 kB", 520, 170, frac(W(52, "under"), a52, END(52)), 1.0, "green", 60)])
    a = L("4jpg")
    screen(a, "squoosh", [[0.0, sq.index("q50")]], cam([1010, 500, 700], [1060, 505, 560]), **I, cursor=False,
           highlights=[hl([992, 488, 1266, 530], 0.1)], caption="Form wants a JPG? Leave this as it is",
           tags=[tag("Saves: juniper-squoosh.jpg", 480, 900, frac(W("4jpg", "usual"), a, END("4jpg")), 1.0, "green", 46)])
    screen(L(53), "squoosh", [[0.0, sq.index("resize-target")], [0.4, sq.index("resize-open")]], cam(SQ["resize"]), **I,
           caption="Or change its size")
    screen(L(54), "squoosh", [[0.0, sq.index("q50")], [0.3, sq.index("download-target")], [0.65, sq.index("downloaded")]],
           cam(SQ["new"], SQ["new"]), **I, caption="Press download")
    screen(L(55), "proofs", [[0.0, CAPS["proofs"].index("squoosh-secure")]], cam([600, 480, 1000], [430, 480, 700]), **I, cursor=False,
           highlights=[hl(CAPS["proofs"].marks["squoosh-secure-box"], 0.2)], caption="The site says: images never leave your device")
    screen(L(56), "squoosh", [[0.0, sq.index("whole")]], cam(SQ["full"]), **I, cursor=False,
           caption="The catch: one photo at a time", tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 48)])

    # ---- 5 Video cutter
    vc = CAPS["videocutter"]
    I = dict(item=5, title="Cut a video", site="online-video-cutter.com")
    add(L(57), kind="card", card="chapter", number=5, heading="Cut a video", instead="No watermark on our test", item=0, accent=5,
        thumb={"source": "videocutter", "frame": vc.index("end-done"), "crop": [320, 163, 960, 522]}, transition="push")
    a58 = L(58)
    howl = TIMES[POS[58]][1] + 0.15  # the husky's own sound is mixed in here (demo_audio.py)
    add(a58, kind="video", source="husky", item=5, title="Cut a video", accent=5, caption="The moment this dog starts to sing",
        **{"in": max(0.0, 27.0 - (howl - a58))}, camera=cam([640, 360, 1280], [700, 320, 1000]))
    a59 = L(59)
    screen(a59, "videocutter", [[0.0, vc.index("home")], [0.2, vc.index("choose-target")], [frac(W(59, "choose"), a59, END(59)) + 0.12,
                                                                                            vc.index("editor")]],
           cam(VC["home"], VC["editor"]), **I, caption="Choose your video")
    screen(L(60), "videocutter", [[0.0, vc.index("editor")]], cam(VC["editor"], VC["video"]), **I, cursor=False,
           caption="Almost any video, even from your phone")
    a61 = L(61)
    u_end = frac(W(61, "other"), a61, END(61))
    screen(a61, "videocutter", [[0.0, vc.index("editor")]] + fr("videocutter", "start-grab", "start", "start-done", u0=frac(W(61, "Drag"), a61, END(61)), u1=u_end - 0.04)
           + fr("videocutter", "end-grab", "end", "end-done", u0=u_end, u1=0.95), cam(VC["timeline"], VC["timeline"]), **I,
           caption="Drag the start and the end")
    a62 = L(62)
    screen(a62, "videocutter", fr("videocutter", "playing", upto=8, u0=0.0, u1=0.16)
           + [[0.18, vc.index("save-target")], [0.28, vc.index("saving")], [0.4, vc.index("result")],
              [0.66, vc.index("download-target")], [0.82, vc.index("downloaded")]],
           cam((0.0, VC["timeline"]), (0.18, VC["timeline"]), (0.4, VC["result"]), (1.0, VC["result"])), **I,
           caption="Save, then download", tags=[tag("No sign-in", 1500, 170, 0.45, 1.0, "green")])
    a63 = L(63)
    screen(a63, "videocutter", [[0.0, vc.index("end-done")]], cam((0.0, VC["editor"]), (0.22, VC["tools"]), (1.0, VC["tools"])), **I, cursor=False,
           highlights=[hl([134, 84, 176, 118], 0.2, frac(W(63, "turn"), a63, END(63))), hl([184, 84, 228, 118], frac(W(63, "turn"), a63, END(63)))],
           caption="Crop for phones, or rotate",
           tags=[tag("Crop", 505, 430, 0.22, 1.0, "yellow"), tag("Rotate", 720, 430, frac(W(63, "turn"), a63, END(63)), 1.0, "yellow")])
    add(L(65), kind="video", source="huskycut", item=5, title="Cut a video", accent=5, caption="No logo, no watermark (our test)",
        **{"in": 0.5}, camera=cam([640, 360, 1280], [640, 360, 1180]), tags=[tag("The clip we downloaded", 420, 170, 0.0, 1.0, "white")])
    screen(L(66), "proofs", [[0.0, CAPS["proofs"].index("cutter-deleted")]], cam([960, 405, 960], [1040, 405, 620]), **I, cursor=False,
           highlights=[hl(CAPS["proofs"].marks["cutter-deleted-box"], 0.15)], caption="The site says: files are deleted after a few hours")
    screen(L(67), "videocutter", [[0.0, vc.index("editor")]], cam(VC["editor"], [640, 400, 1150]), **I, cursor=False,
           caption="The catch: the free version shows ads", tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 48)])
    merge_page = CAPS["proofs2"]
    screen(W(67, "To"), "proofs2", [[0.0, merge_page.index("merge-videos")]], cam([720, 405, 1200], [720, 405, 900]), **I, cursor=False,
           highlights=[hl([540, 140, 900, 232], 0.2)], caption="To join clips: the site's Merge Videos tool")

    audio_shots()
    pdf_shots()
    outro_shots()


def audio_shots():
    I = dict(item=6, title="Fix a recording", site="audiomass.co")
    am = CAPS.get("audiomass")
    add(L(68), kind="card", card="chapter", number=6, heading="Fix a recording", instead="Instead of a paid audio editor", item=0, accent=6,
        **({"thumb": {"source": "audiomass", "frame": am.index("normalized-clear"), "crop": [0, 0, 1440, 810]}} if am else {}), transition="push")
    if not am:  # placeholder until the sound editor is recorded
        add(L(69), kind="card", card="quote", words="AudioMass (recording to come)", item=6, title="Fix a recording", accent=6)
        return
    from audio_board import audio_shots as board
    board(globals(), I, am)


def pdf_shots():
    merge, sign, comp = CAPS["pdf24_merge"], CAPS["pdf24_sign"], CAPS["pdf24_compress"]
    proofs = CAPS["proofs"]
    I = dict(item=7, title="Sign and fix PDFs", site="tools.pdf24.org")
    add(L(82), kind="card", card="chapter", number=7, heading="PDFs", instead="Instead of Adobe Acrobat", item=0, accent=7,
        thumb={"source": "pdf24_merge", "frame": merge.index("home"), "crop": [0, 0, 1440, 810]}, transition="push")
    a83 = L(83)
    add(a83, kind="card", card="price", paid_name="Acrobat", paid_price="$14.99", paid_note="a month, on a computer", free_name="PDF24", accent=7,
        item=7, title="Sign and fix PDFs", strike_at=W(83, "costs") - a83 + 0.4, free_at=END(83) - a83 - 1.2,
        source="Adobe's US price for Acrobat Standard, billed monthly on a yearly plan (adobe.com, Dec 2026)",
        caption="On a computer: about $15 a month")
    a85 = L(85)
    k = lambda w: frac(W(85, w), a85, END(85))
    screen(a85, "pdf24_merge", [[0.0, merge.index("home")]], cam(PDF["home"], [700, 420, 1300]), **I, cursor=False,
           highlights=[hl([88, 291, 260, 401], k("join")), hl([452, 291, 622, 401], k("shrink")), hl([816, 291, 986, 401], k("sign")),
                       hl([634, 291, 804, 401], k("edit"))], caption="Join, shrink, sign and edit")
    a87 = L(87)
    k = lambda w, n=0: frac(W(87, w, n), a87, END(87))
    # each step at its word, but never before the step before it (the words can be close together)
    u_up = max(k("drop") + 0.04, k("download") - 0.12)
    u_tgt = max(u_up + 0.01, k("download") - 0.1)
    u_merge = max(u_tgt + 0.03, k("download") - 0.04)
    u_res = max(u_merge + 0.04, k("download") + 0.02)
    screen(a87, "pdf24_merge", [[0.0, merge.index("tile-target")], [k("Open"), merge.index("tile")], [k("Open") + 0.06, merge.index("choose-target")]]
           + fr("pdf24_merge", "uploading", "files", u0=k("drop"), u1=u_up)
           + [[u_tgt, merge.index("merge-target")], [u_merge, merge.index("merge")],
              [u_res, merge.index("result")], [max(u_res + 0.04, k("single") + 0.06), merge.index("merge-download-target")],
              [0.93, merge.index("merge-downloaded")]],
           cam((0.0, PDF["merge_tile"]), (k("Open") + 0.02, PDF["merge_tile"]), (k("Open") + 0.08, PDF["files"]), (u_res - 0.02, PDF["files"]),
               (u_res + 0.03, PDF["result"]), (1.0, PDF["result"])), **I, caption="Three pages into one file")
    a88 = L(88)
    k = lambda w, n=0: frac(W(88, w, n), a88, END(88))
    screen(a88, "pdf24_sign", [[0.0, sign.index("editor")], [k("Open"), sign.index("insert-target")], [k("Sign"), sign.index("sig-dialog")],
                               [k("draw") - 0.05, sign.index("draw-tab-target")], [k("draw"), sign.index("draw-pad")]]
           + fr("pdf24_sign", "signing", "signed", u0=k("draw") + 0.02, u1=k("place") - 0.03)
           + [[k("place"), sign.index("applied")]] + fr("pdf24_sign", "moving", "placed", "on-the-line", u0=k("place") + 0.03, u1=k("save") - 0.02)
           + [[k("save"), sign.index("save-target")], [k("save") + 0.06, sign.index("save-clicked")], [0.95, sign.index("saved")]],
           cam((0.0, PDF["editor"]), (k("draw") - 0.05, PDF["pad"]), (k("place"), PDF["pad"]), (k("place") + 0.04, PDF["page"]),
               (k("save") - 0.03, PDF["sigline"]), (k("save"), PDF["editor"]), (1.0, PDF["editor"])), **I,
           caption="Draw your name, place it, save")
    a89 = L(89)
    k = lambda w: frac(W(89, w), a89, END(89))
    screen(a89, "pdf24_compress", [[0.0, comp.index("files")], [k("Compress") - 0.04, comp.index("compress-target")],
                                   [k("Compress") + 0.05, comp.index("compress")], [k("smaller") - 0.06, comp.index("result")]],
           cam((0.0, PDF["cfiles"]), (k("smaller") - 0.06, PDF["cfiles"]), (k("smaller"), PDF["cresult"]), (1.0, [720, 360, 800])), **I,
           caption="Our photo PDF: 12.6 MB to 215 KB", tags=[tag("Our test", 1500, 170, k("smaller"), 1.0, "green", 56)])
    a90 = L(90)
    screen(a90, "pdf24_merge", [[0.0, merge.index("home")]], cam([800, 420, 1200], [820, 420, 1100]), **I, cursor=False,
           highlights=[hl([998, 291, 1170, 401], frac(W(90, "Word"), a90, END(90))), hl([452, 411, 622, 521], frac(W(90, "password"), a90, END(90)))],
           caption="PDF to Word, or add a password")
    screen(L("7split"), "pdf24_merge", [[0.0, merge.index("home")]], cam([560, 360, 900], [430, 350, 640]), **I, cursor=False,
           highlights=[hl([271, 291, 441, 403], 0.2)], caption="Split PDF: just the pages you need")
    screen(L("7img"), "pdf24_merge", [[0.0, merge.index("home")]], cam([1000, 380, 1000], [1180, 360, 680]), **I, cursor=False,
           highlights=[hl([1181, 291, 1351, 403], 0.2)], caption="Images to PDF: phone photos into one file")
    screen(L(91), "pdf24_merge", [[0.0, merge.index("home")]], cam([600, 560, 900], [540, 560, 720]), **I, cursor=False,
           highlights=[hl([452, 535, 622, 645], 0.25)], caption="PDF OCR reads the words in photos")
    screen(L(92), "proofs", [[0.0, proofs.index("pdf24-free")]], cam([560, 405, 900], [400, 405, 640]), **I, cursor=False,
           highlights=[hl(proofs.marks["pdf24-free-box"], 0.15)], caption="The site says: no limits, ads pay for it")
    a93 = L(93)
    screen(a93, "proofs", [[0.0, proofs.index("pdf24-deleted")]], cam([1000, 405, 900], [1100, 405, 620]), **I, cursor=False,
           highlights=[hl(proofs.marks["pdf24-deleted-box"], frac(W(93, "delete"), a93, END(93)))],
           caption="The catch: your files go to their servers", tags=[tag("THE CATCH", 300, 170, 0.0, 1.0, "red", 48)])
    screen(L(94), "pdf24_merge", [[0.0, merge.index("choose-target")]], cam([900, 420, 1100], [1040, 360, 700]), **I, cursor=False,
           highlights=[hl([1150, 290, 1338, 314], 0.2)], caption="Private papers? Their free Windows app")


def outro_shots():
    am = CAPS.get("audiomass")
    orc, wh, sq, vc, merge = (CAPS[n] for n in ("openresume", "wormhole", "squoosh", "videocutter", "pdf24_merge"))
    tiles = [
        {"title": "Photopea", "sub": "Edit photos", "thumb": {"source": "beach_after"}},
        {"title": "OpenResume", "sub": "Résumés", "thumb": {"source": "openresume", "frame": orc.index("top"), "crop": [720, 60, 1360, 420]}},
        {"title": "Wormhole", "sub": "Big files", "thumb": {"source": "wormhole", "frame": wh.index("ready"), "crop": [352, 104, 1088, 520]}},
        {"title": "Squoosh", "sub": "Shrink photos", "thumb": {"source": "squoosh", "frame": sq.index("whole"), "crop": [300, 80, 980, 462]}},
        {"title": "Video Cutter", "sub": "Cut videos", "thumb": {"source": "videocutter", "frame": vc.index("end-done"), "crop": [320, 163, 960, 522]}},
        {"title": "AudioMass", "sub": "Fix sound", **({"thumb": {"source": "audiomass", "frame": am.index("normalized-clear"), "crop": [0, 100, 1440, 730]}}
                                                       if am else {"icon": "6"})},
        {"title": "PDF24", "sub": "PDFs", "thumb": {"source": "pdf24_merge", "frame": merge.index("home"), "crop": [60, 250, 1380, 790]}},
    ]
    a95 = L(95)
    ats = [W(95, w) - a95 for w in ("Photo", "résumés", "big", "shrinking", "video", "sound", "PDFs")]
    add(a95, kind="card", card="grid", heading="Still paying for any of these jobs?", heading_size=68, transition="fade",
        tiles=[dict(t, at=max(0.0, a)) for t, a in zip(tiles, ats)], caption="A free website can do the basics")
    add(L(96), kind="wipe", a="beach_before", b="beach_after", camera=cam([800, 534, 1600], [780, 545, 1450]), layout="full",
        divider=[[0.0, [0.0]], [0.6, [1.0]], [1.0, [1.0]]], caption="For the odd job, try these first")
    a97 = L(97)
    add(a97, kind="card", card="grid", heading="All 7 links are in the description", heading_size=68,
        tiles=[dict(t, at=0.0) for t in tiles], caption="Links below")
    add(W(97, "Tell"), kind="card", card="quote", words="Which paid app would you drop next?", sub="Tell us in the comments",
        sub_at=0.6, accent=0, transition="fade")
    add(L(98), kind="card", card="quote", words="More free tools like these", accent=0, transition="fade")


def overlays():
    out = [{"kind": "subscribe", "t0": L(57) + 0.4, "t1": L(57) + 3.2, "xy": [620, 910], "scale": 0.62},
           {"kind": "subscribe", "t0": L(98) + 0.2, "t1": DURATION - 0.45, "xy": [960, 760], "scale": 1.0}]
    return out


def main():
    build()
    SHOTS.sort(key=lambda s: s["t0"])
    for a, b in zip(SHOTS, SHOTS[1:]):
        a["t1"] = b["t0"]
    SHOTS[-1]["t1"] = round(DURATION, 3)
    used = {s.get("source") for s in SHOTS} | {s.get("a") for s in SHOTS} | {s.get("b") for s in SHOTS}
    for s in SHOTS:
        for t in [s.get("thumb")] + [x.get("thumb") for x in s.get("tiles", [])]:
            if t:
                used.add(t["source"])
    spec = {"fps": 30, "duration": round(DURATION, 3), "sources": {k: v for k, v in SOURCES.items() if k in used},
            "shots": SHOTS, "overlays": overlays(), "estimate": ESTIMATE}
    compose.check_shots(SHOTS, spec["duration"], tol=0.001)
    for problem in compose.timing_problems(SHOTS):
        print("TIMING:", problem)
    out = WORK / "shots.json"
    out.write_text(json.dumps(spec, ensure_ascii=False, indent=1))
    short = [(round(s["t0"], 2), round(s["t1"] - s["t0"], 2), s.get("caption") or s.get("card")) for s in SHOTS if s["t1"] - s["t0"] < 0.8]
    longest = max(SHOTS, key=lambda s: s["t1"] - s["t0"])
    print(f"{len(SHOTS)} shots, {DURATION:.1f} s ({'estimate' if ESTIMATE else 'voice'}); shots under 0.8 s: {short}; "
          f"longest {longest['t1'] - longest['t0']:.1f} s at {longest['t0']:.1f}")


if __name__ == "__main__":
    main()
