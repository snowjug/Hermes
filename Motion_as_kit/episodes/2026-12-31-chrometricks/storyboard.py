"""storyboard.py: the shot list of "9 Chrome Features You'll Wish You Knew Sooner".

Every screen is a real capture of Google Chrome on this VM (captures/, longform/desktop.py).  Line and word times come
from data/lyrics.json (the voice); before the voice exists they are estimated from the script.  Writes
<run>/work/shots.json for longform/compose.py:

  ~/hermes-run/venv-media/bin/python storyboard.py
"""
import json
import pathlib
import sys

EP = pathlib.Path(__file__).resolve().parent
KIT = EP.parents[1]
sys.path.insert(0, str(KIT / "longform"))
import compose  # noqa: E402

RUN = pathlib.Path.home() / "hermes-run/daily/runs/r20261231-0250-1"
WORK = RUN / "work"
CAP = WORK / "cap"

script = json.loads((EP / "script.json").read_text())
voice = json.loads((EP / "episode.json").read_text())["voice"]


# ------------------------------------------------------------------ timing
def fold(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def estimated():
    """(start, end, [(word, start, end)]) per line at about 3.4 words a second plus the script's pauses"""
    t, out = voice["lead"], []
    for line in script["lines"]:
        dur = sum(0.3 + len(s.split()) / 3.4 for s in line["say"]) + voice["sentence_gap"] * (len(line["say"]) - 1)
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


ESTIMATE = not (EP / "data/lyrics.json").exists()
TIMES, DURATION = estimated() if ESTIMATE else measured()
POS = {line["id"]: k for k, line in enumerate(script["lines"])}
IDS = [line["id"] for line in script["lines"]]
MISSING = []


def L(n):
    """start of line n, a touch before its first word; the first line starts the video"""
    i = POS[n]
    return 0.0 if i == 0 else max(0.0, TIMES[i][0] - 0.15)


def END(n):
    i = POS[n]
    return L(IDS[i + 1]) if i + 1 < len(IDS) else DURATION


def W(n, word, nth=0, lead=0.08):
    """start of the nth occurrence of a word in line n (folded), a touch early"""
    found = [s for w, s, _ in TIMES[POS[n]][2] if fold(w) == fold(word)]
    if len(found) <= nth:
        MISSING.append(f"{n}: {word!r} (#{nth}) in {script['lines'][POS[n]]['text']!r}")
        return L(n)
    return max(0.0, found[nth] - lead)


def frac(t, a, b):
    return round(min(1.0, max(0.0, (t - a) / max(1e-6, b - a))), 4)


# ------------------------------------------------------------------ sources
NAMES = ("closed", "reading", "readsize", "alerts", "toast", "link", "paste", "math", "percent", "split", "windows", "formsplit",
         "search", "saver", "tasks", "endtask", "audio", "lens", "news")
SOURCES = {n: str(CAP / f"{n}.json") for n in NAMES}
CAPS = {k: compose.Capture(v) for k, v in SOURCES.items()}


def ix(cap, tag, nth=0):
    return CAPS[cap].index(tag, nth)


def still(cap, tag, nth=0):
    return [[0.0, ix(cap, tag, nth)]]


def run_of(cap, *tags, u0=0.0, u1=1.0):
    """every frame with one of these tags, in order, spread evenly over [u0, u1] of the shot"""
    idx = CAPS[cap].indices(*tags)
    if not idx:
        raise SystemExit(f"{cap}: no frames tagged {tags}")
    keys = compose.spread(idx, u0, u1)
    return keys if keys[0][0] == 0 else [[0.0, idx[0]]] + keys


def steps(cap, t0, t1, *pairs):
    """[(time, tag[, nth])] in seconds -> frame keys of a shot from t0 to t1, never running backwards"""
    keys, last = [], -1.0
    for p in pairs:
        u = 0.0 if not keys else max(frac(p[0], t0, t1), last + 0.004)
        keys.append([min(1.0, u), ix(cap, p[1], p[2] if len(p) > 2 else 0)])
        last = keys[-1][0]
    return keys


def from_popup(keys, cap="lens"):
    """start on copy:target's picture (box:popup also shows the page's own drag icon), the pointer still at the box end"""
    keys[0] = [keys[0][0], ix(cap, "copy:target"), CAPS[cap].events[ix(cap, "box:popup")]["cursor"]]
    return keys


def drag_keys(keys, cap="lens"):
    """Lens draws its drag box and icon one mouse step late in each captured move frame: put the pointer where the picture
    shows it and hold it there until the next frame"""
    ev = CAPS[cap].events
    out = []
    for k in keys:
        if ev[k[1]]["tag"] == "box:move":
            k = [k[0], k[1], ev[k[1] - 1]["cursor"]]
        if out and ev[out[-1][1]]["tag"].startswith("box:"):
            out.append([k[0] - 0.001] + out[-1][1:])
        out.append(k)
    return out


# ------------------------------------------------------------------ shots
SHOTS, OVERLAYS = [], []
ITEMS = {1: ("Reopen a closed tab", "Ctrl + Shift + T"), 2: ("Read without the clutter", "Right-click the page"),
         3: ("Stop website alerts", "Site settings, Notifications"), 4: ("Link to one sentence", "Right-click the text"),
         5: ("Answers as you type", "The address bar"), 6: ("Two pages side by side", "Right-click a tab"),
         7: ("Search your tabs", "Ctrl + Shift + A"), 8: ("Let idle tabs sleep", "Settings, Performance"),
         9: ("Copy text from a photo", "Right-click a picture")}


def add(t0, **spec):
    item = spec.get("item", 0)
    if item and spec.get("kind") == "screen":
        spec.setdefault("title", ITEMS[item][0])
        spec.setdefault("site", ITEMS[item][1])
    spec.setdefault("accent", item)
    SHOTS.append({"t0": round(max(0.0, t0), 3), **spec})


FULL = [960, 540, 1920]


def box(b, pad=1.3, least=560):
    """a camera [cx, cy, w] framing box b"""
    x0, y0, x1, y1 = b
    w = max((x1 - x0) * pad, (y1 - y0) * pad * 16 / 9, least)
    return [(x0 + x1) / 2, (y0 + y1) / 2, min(1920, w)]


def cam(*keys):
    """camera keys: cam(c) holds, cam(a, b, ...) moves evenly; a key may be (u, c) (kept in order)"""
    if len(keys) == 1:
        return [[0.0, keys[0]], [1.0, keys[0]]]
    if isinstance(keys[0], tuple):
        out, last = [], -1.0
        for u, c in keys:
            last = min(1.0, max(u, last + 0.01)) if out else u
            out.append([round(last, 4), c])
        return out
    return [[k / (len(keys) - 1), c] for k, c in enumerate(keys)]


def screen(t0, src, frames, camera, item=0, cursor=True, highlights=(), tags=(), keys=(), **extra):
    add(t0, kind="screen", source=src, frames=frames, camera=camera, item=item, cursor=cursor, highlights=list(highlights),
        tags=list(tags), keys=list(keys), **extra)


def hl(b, a=0.0, z=1.0, style="ring", exact=False):
    """exact: keep these times (hold() does not stretch it, so it leaves with the click)"""
    return {"box": [float(v) for v in b], "in": a, "out": z, "style": style, **({"exact": True} if exact else {})}


def tag(text, x, y, a=0.0, z=1.0, style="yellow", size=48):
    return {"text": text, "pos": [x, y], "in": a, "out": z, "style": style, "size": size}


def keys(labels, a=0.0, z=1.0, x=960, y=860, press=0.45, size=64):
    return {"labels": labels, "pos": [x, y], "in": a, "out": z, "press": press, "size": size}


def flash(t):
    OVERLAYS.append({"kind": "flash", "t0": round(t, 3)})


def chapter(n, line, heading, how, thumb, until=None):
    add(L(line), kind="card", card="chapter", number=n, heading=heading, instead=how, item=0, accent=n, thumb=thumb,
        transition="push", tags=[tag(f"{n} of 9", 1700, 130, 0.3, 1.0, "dark", 52)])


CARD_MIN = 2.2


def after_card(line, t):
    """when the first screen after a chapter card may start: the card stays CARD_MIN s, but the line's last 0.8 s
    always go to the screen"""
    return min(max(t, L(line) + CARD_MIN), max(t, END(line) - 0.8))


def quote(t0, words, item=0, accent=0, sub=None, sub_at=1.0, **extra):
    add(t0, kind="card", card="quote", words=words, sub=sub, sub_at=sub_at, item=item, accent=accent, title=ITEMS.get(item, ("",))[0],
        **extra)


def rows(t0, items, item, y0=330, step=220, **extra):
    add(t0, kind="card", card="rows", rows=items, item=item, title=ITEMS[item][0], site=ITEMS[item][1], y0=y0, step=step, **extra)


def thumb(cap, tag_, crop, nth=0):
    return {"source": cap, "frame": ix(cap, tag_, nth), "crop": crop}


THUMBS = {
    1: thumb("closed", "restore1:done", [430, 300, 1150, 705]),
    2: thumb("reading", "read:view", [420, 150, 1500, 758]),
    3: thumb("alerts", "notif:list", [600, 560, 1300, 954]),
    4: thumb("link", "highlight", [460, 480, 1430, 1026]),
    5: thumb("math", "cups:answer", [100, 0, 860, 428]),
    6: thumb("split", "side", [0, 0, 1920, 1080]),
    7: thumb("search", "search:open", [0, 0, 332, 187]),
    8: thumb("saver", "saver:balanced", [600, 540, 1320, 945]),
    9: thumb("lens", "copy:target", [860, 520, 1540, 902]),
}
SUBS = {1: "Ctrl/Cmd+Shift+T", 2: "Right-click page", 3: "Site settings", 4: "Right-click text", 5: "Address bar", 6: "Right-click tab",
        7: "Ctrl/Cmd+Shift+A", 8: "Settings", 9: "Right-click photo"}
TILE = {1: "Reopen tabs", 2: "Reading mode", 3: "Stop alerts", 4: "Link to a line", 5: "Instant answers",
        6: "Side by side", 7: "Tab search", 8: "Memory Saver", 9: "Photo to text"}


def tiles(reveal=None, subs=None):
    """nine tiles; reveal = {n: time offset} shows thumbnails, the rest stay numbered; subs overrides a tile's method line"""
    out = []
    for n in range(1, 10):
        t = {"title": TILE[n], "sub": (subs or {}).get(n, SUBS[n]), "thumb": THUMBS[n]}
        t["at"] = 0.0 if reveal is None else reveal.get(n, 9999.0)
        out.append(t)
    return out


# ------------------------------------------------------------------ boxes (screen px, read from the captured frames)
AREA_TYPED = [472, 517, 1102, 650]
AREA_BACK = [472, 356, 1102, 488]
AREA_EMPTY = [472, 516, 1100, 648]
BACK_BTN = [6, 44, 46, 80]
REOPEN = [1352, 134, 1712, 163]
PROMPT = [124, 88, 444, 236]
ALLOW = [356, 178, 428, 214]
BANNER = [0, 236, 1900, 298]
AD_TOP = [586, 308, 1318, 402]
AD_SIDE = [1150, 514, 1450, 768]
JUMP = [920, 560, 1062, 596]
ADS_JUMPED = ([588, 226, 1316, 316], [1150, 330, 1450, 546], [1150, 812, 1450, 1062])
CUPS_LINE = [452, 966, 736, 1004]
READ_MENU = [1556, 838, 1906, 872]
PLAY = [1646, 102, 1688, 140]
CHIP = [128, 46, 222, 80]
NAV_PRIVACY = [20, 232, 262, 270]
NAV_PERF = [20, 272, 262, 310]
SITE_ROW = [620, 838, 1292, 888]
NOTIF_ROW = [620, 618, 1292, 676]
ALLOWED_HEAD = [616, 776, 862, 808]
ALLOWED_ROW = [640, 818, 1274, 860]
MENU_BLOCK = [1142, 828, 1266, 868]
MENU_REMOVE = [1142, 902, 1266, 940]
BLOCKED_ROW = [640, 706, 1274, 748]
DONT_ALLOW = [620, 350, 924, 392]
ADD_ALLOWED = [1204, 576, 1274, 618]
QUIET = [622, 494, 950, 534]
COPY_LINK = [540, 553, 1094, 584]
SENTENCE = [476, 505, 1416, 555]
PASTED = [168, 46, 1860, 78]
MARKED = [458, 590, 1436, 662]
ANSWER = [142, 128, 620, 160]
TAB_1 = [10, 4, 270, 40]
MENU_SPLIT = [166, 54, 424, 86]
CHOOSER = [1238, 188, 1632, 262]
PANE_R = [966, 88, 1900, 1066]
ICON = [118, 46, 156, 80]
ICON_MENU = [12, 86, 352, 322]
STRIP = [0, 4, 1860, 40]
RECENT = [4, 916, 318, 1012]
PIN_ROW = [98, 228, 330, 258]
PINNED = [38, 2, 94, 40]
SEPARATE = [130, 84, 420, 116]
TOAST_BOX = [1550, 976, 1912, 1072]
DOTS = [1868, 40, 1916, 86]
TOGGLE = [1232, 634, 1286, 664]
PHOTO_HOURS = [780, 600, 1200, 925]
TAB_CLOSE = [240, 0, 620, 70]
LENS_MENU = [990, 672, 1256, 706]
CONSENT_SENT = [752, 326, 1166, 372]
HOURS_BOX = [1040, 594, 1372, 842]
COPY_TEXT = [1084, 858, 1200, 894]
TOAST = [492, 994, 790, 1040]
NOTE_LIST = [40, 182, 200, 520]
NOTE_WEEKDAYS, NOTE_WEEKEND = [48, 182, 180, 421], [48, 423, 180, 519]


# ------------------------------------------------------------------ hook
def hook():
    # frame 0 is the thumbnail's picture (the selected hours and Copy text) with the claim on the dark side
    a, b = L("h1"), L("h2")
    result = W("h1", "Chrome")
    screen(a, "lens", from_popup(steps("lens", a, result, (a, "box:popup"), (a + 0.9, "copy:target"))), cam([1440, 752, 900], [1420, 752, 860]),
           layout="full", tags=[tag("Don't type it.", 1440, 430, 0.0, 1.0, "yellow", 96), tag("Copy it.", 1440, 600, 0.0, 1.0, "green", 96)],
           steady=True)
    screen(result, "lens", still("lens", "note:pasted"), cam(box(NOTE_LIST, 1.55, 760), box(NOTE_LIST, 1.35, 700)), cursor=False,
           layout="full", tags=[tag("Copied, not typed", 1300, 300, 0.05, 1.0, "green", 72)])
    flash(result)
    a, b = L("h2"), L("h3")
    screen(a, "closed", still("closed", "form:typed"), cam(box(AREA_TYPED, 1.9), box(AREA_TYPED, 1.45)), cursor=False, layout="full",
           highlights=[hl(AREA_TYPED, frac(W("h2", "typing"), a, b), 1.0)])
    a, b = L("h3"), L("h4")
    closing = W("h3", "close")
    screen(a, "closed", steps("closed", a, b, (a, "form:typed"), (closing - 0.55, "form:close:target"), (closing + 0.1, "form:closed")),
           cam((0.0, box(AREA_TYPED, 1.45)), (frac(closing - 0.9, a, b), box(AREA_TYPED, 1.45)), (frac(closing - 0.45, a, b), box(TAB_CLOSE, 1.0, 380)),
               (frac(closing + 0.3, a, b), box(TAB_CLOSE, 1.0, 380)), (frac(closing + 0.55, a, b), FULL), (1.0, FULL)),
           cursor=True, layout="full", highlights=[hl([486, 8, 512, 34], frac(closing - 0.9, a, b), frac(closing + 0.08, a, b))],
           tags=[tag("Tab closed", 960, 800, frac(closing + 0.1, a, b), frac(closing + 0.5, a, b), "dark", 64),
                 tag("Gone?", 960, 560, frac(closing + 0.5, a, b), 1.0, "red", 130)])
    a, b = L("h4"), L("h5")
    back = W("h4", "bring")
    screen(a, "closed", still("closed", "restore1:done"), cam((0.0, box(AREA_BACK, 2.3)), (1.0, box(AREA_BACK, 1.7))), cursor=False,
           layout="full", highlights=[hl(AREA_BACK, frac(back + 0.35, a, b), 1.0)],
           keys=[keys(["?", "?", "?"], frac(W("h4", "Three"), a, b), 1.0, 960, 880, 0.5, 84)],
           tags=[tag("It's back!", 960, 180, frac(back, a, b), 1.0, "green", 80)])
    flash(back)
    a = L("h5")
    two = W("h5", "two")
    add(a, kind="card", card="grid", heading="That was 2. There are 9.", heading_size=72, item=0, transition="push",
        tiles=tiles({1: two - a, 9: two - a + 0.35}, subs={1: "Three keys"}))  # the keys are named in item 1


# ------------------------------------------------------------------ 1 closed tab
def item1():
    n = 1
    chapter(n, "a1", "Reopen a tab", "Three keys", THUMBS[n])
    a = after_card("a1", L("a1") + 0.1)
    screen(a, "closed", still("closed", "form:closed"), cam(FULL, box([0, 0, 1000, 500], 1.0)), item=n, cursor=False,
           tags=[tag("The form is gone", 960, 900, 0.05, 1.0, "red", 56)])
    a, b = max(L("a2"), a + 1.2), L("a3")  # a1 is short, so its chapter card leaves this shot too little time
    again = W("a2", "opening")
    screen(a, "closed", still("closed", "form:closed"), cam(box([0, 0, 900, 420], 1.0), box([0, 0, 760, 360], 1.0)), item=n, cursor=False,
           highlights=[hl(BACK_BTN, frac(W("a2", "Back"), a, again), 1.0)], tags=[tag("Back? No help.", 1300, 420, 0.3, 1.0, "red")])
    screen(again, "closed", still("closed", "fresh:empty"), cam(box(AREA_EMPTY, 2.2), box(AREA_EMPTY, 1.55)), item=n, cursor=False,
           highlights=[hl(AREA_EMPTY, 0.25, 1.0)], tags=[tag("Empty.", 960, 250, frac(W("a2", "empty"), again, b), 1.0, "red", 80)])
    a, b = L("a3"), L("a4")
    ctrl, press = W("a3", "Control"), W("a3", "T") + 0.1
    screen(a, "closed", steps("closed", a, b, (a, "form:closed"), (press, "restore1:done")), cam(FULL, box(AREA_BACK, 2.6)), item=n, cursor=False,
           keys=[keys(["Ctrl", "Shift", "T"], frac(ctrl, a, b), 1.0, 960, 880, press - ctrl, 80)])
    flash(press)
    a, b = L("a4"), L("a5")
    screen(a, "closed", still("closed", "restore1:done"), cam(box(AREA_BACK, 2.6), box(AREA_BACK, 2.2)), item=n, cursor=False,
           keys=[keys(["Cmd", "Shift", "T"], 0.0, 1.0, 960, 900, 0.55, 80)], tags=[tag("On a Mac", 960, 750, 0.05, 1.0, "dark")])
    a, b = L("a5"), L("a6")
    screen(a, "closed", still("closed", "restore1:done"), cam(box(AREA_BACK, 2.2), box(AREA_BACK, 1.7)), item=n,
           cursor=False, highlights=[hl(AREA_BACK, frac(a + 0.3, a, b), 1.0)])
    a, b = L("a6"), L("a7")
    screen(a, "closed", still("closed", "restore1:done"), cam(box(AREA_BACK, 1.6), box(AREA_BACK, 1.15)), item=n, cursor=False,
           highlights=[hl(AREA_BACK, 0.0, 1.0, "spot")], tags=[tag("Your words came back", 960, 900, frac(W("a6", "sentence"), a, b), 1.0, "green")])
    a, b = L("a7"), L("a8")
    screen(a, "closed", steps("closed", a, b, (a, "restore1:done"), (W("a7", "tab") + 0.1, "restore2:done")), cam(FULL, box([0, 0, 1100, 560], 1.0)),
           item=n, cursor=False, keys=[keys(["Ctrl", "Shift", "T"], frac(W("a7", "Press"), a, b), frac(W("a7", "tab") + 0.6, a, b), 960, 860, 0.3, 64)],
           highlights=[hl([286, 4, 500, 40], frac(W("a7", "tab") + 0.3, a, b), 1.0)])
    a, b = L("a8"), L("a9")
    gone, back = W("a8", "mistake"), W("a8", "bring")
    screen(a, "closed", steps("closed", a, b, (a, "window:open"), (gone, "window:closed"), (back + 0.15, "window:back")),
           cam(FULL, box([0, 0, 1300, 700], 1.0)), item=n, cursor=False,
           keys=[keys(["Ctrl", "Shift", "T"], frac(back - 0.5, a, b), frac(back + 1.6, a, b), 960, 860, 0.5, 64)],
           tags=[tag("Window closed!", 960, 420, frac(gone, a, b), frac(back, a, b), "red", 64), tag("All 3 tabs back", 1500, 130, frac(back + 0.4, a, b), 1.0, "green"),
                 tag("Private = Incognito", 420, 950, frac(W("a8", "private") - 0.2, a, b), 1.0, "dark", 48)])
    a, b = L("a9"), L("a10")
    menu = W("a9", "Right-click")
    screen(a, "closed", steps("closed", a, b, (a, "strip:target"), (menu + 0.35, "strip:menu")), cam(FULL, box(REOPEN, 3.2)), item=n,
           highlights=[hl(REOPEN, frac(W("a9", "Reopen"), a, b), 1.0)])
    a, b = L("a10"), L("a11")
    screen(a, "closed", still("closed", "restore1:done"), cam([960, 540, 1650], box(AREA_BACK, 1.9)), item=n, cursor=False,
           tags=[tag("Not every site keeps your text", 960, 200, frac(W("a10", "website"), a, b), 1.0, "red", 56)])
    a, b = L("a11"), L("b1")
    screen(a, "reading", still("reading", "page:prompt"), cam(FULL, [820, 400, 1350]), item=n, cursor=False,
           highlights=[hl(AD_TOP, frac(W("a11", "clutter") - 0.4, a, b), 1.0)], tags=[tag("Next: the clutter", 1450, 860, 0.15, 1.0, "dark")])


# ------------------------------------------------------------------ 2 reading mode
def item2():
    n = 2
    chapter(n, "b1", "Read without the clutter", "", THUMBS[n])
    a = after_card("b1", W("b1", "You"))
    screen(a, "reading", still("reading", "page:early"), cam(FULL, [960, 520, 1700]), item=n, cursor=False,
           tags=[tag("Just want the recipe", 960, 900, 0.1, 1.0)])
    a, b = L("b2"), L("b3")
    ban, ad, ask = W("b2", "banner"), W("b2", "advert"), W("b2", "box")
    screen(a, "reading", steps("reading", a, b, (a, "page:early"), (ask - 0.1, "page:prompt")),
           cam((0.0, FULL), (frac(ask, a, b), FULL), (1.0, [620, 330, 1100])), item=n, cursor=False,
           highlights=[hl(BANNER, frac(ban, a, b), frac(ad + 0.3, a, b)), hl(AD_TOP, frac(ad, a, b), frac(ask + 0.3, a, b)),
                       hl(PROMPT, frac(ask, a, b), 1.0)])
    a, b = L("b3"), L("b4")
    screen(a, "reading", steps("reading", a, b, (a, "jump:target"), (W("b3", "press") + 0.25, "jump:after")), cam(box(JUMP, 6), box(JUMP, 4.4)),
           item=n, highlights=[hl(JUMP, frac(W("b3", "Jump"), a, b), frac(W("b3", "press") + 0.2, a, b))])
    a, b = L("b4"), L("b5")
    screen(a, "reading", still("reading", "jump:settled"), cam([760, 640, 1500], FULL), item=n, cursor=False,
           highlights=[hl(x, frac(W("b4", "adverts") + 0.15 * k, a, b), 1.0) for k, x in enumerate(ADS_JUMPED)])
    a, b = L("b5"), L("b6")
    screen(a, "reading", still("reading", "jump:settled"), cam(FULL, [960, 560, 1760]), item=n, cursor=False,
           tags=[tag("Wipe it all away?", 960, 460, frac(W("b5", "wipe"), a, b), 1.0, "dark", 80)])
    a, b = L("b6"), L("b7")
    screen(a, "reading", steps("reading", a, b, (a, "read:menu:target"), (W("b6", "Right-click") + 0.35, "read:menu:after"),
                               (W("b6", "choose"), "read:pick:target")),
           cam(FULL, box(READ_MENU, 2.6)), item=n, highlights=[hl(READ_MENU, frac(W("b6", "reading") - 0.3, a, b), 1.0)])
    a, b = L("b7"), L("b8")
    add(a, kind="wipe", a="reading", b="reading", a_frame=ix("reading", "page:clean-top"), b_frame=ix("reading", "read:view"), item=n,
        title=ITEMS[n][0], site=ITEMS[n][1], camera=cam(FULL), divider=[[0.0, [0.02]], [min(0.9, 1.1 / (b - a)), [1.0]]],
        labels=["AFTER", "BEFORE"], source="reading")
    a, b = L("b8"), L("b9")
    screen(a, "reading", still("reading", "read:view"), cam([1080, 470, 1450], [1100, 480, 1500]), item=n, cursor=False, steady=True,
           tags=[tag("Just the words", 1620, 320, frac(W("b8", "words"), a, b), 1.0, "green"), tag("Big, clear text", 1620, 440, frac(W("b8", "big"), a, b), 1.0, "green")])
    a, b = L("b9"), L("b9b")
    screen(a, "reading", run_of("reading", "read:scroll", "read:recipe"), cam([960, 600, 1400]), item=n, cursor=False)
    a, b = L("b9b"), L("b9c")
    add(a, kind="wipe", a="news", b="news", a_frame=ix("news", "news:page-scrolled"), b_frame=ix("news", "news:reading"), item=n,
        title=ITEMS[n][0], site=ITEMS[n][1], camera=cam(FULL, [960, 560, 1760]), source="news",
        divider=[[0.0, [0.02]], [frac(a + 0.6, a, b), [0.02]], [frac(a + 1.7, a, b), [1.0]]], labels=["AFTER", "BEFORE"],
        tags=[tag("News stories too", 960, 950, 0.05, 1.0, "dark")])
    a, b = L("b9c"), L("b10")
    screen(a, "reading", steps("reading", a, b, (a, "read:settings:target"), (W("b9c", "settings") + 0.4, "read:settings:after")),
           cam((0.0, [1560, 260, 1000]), (frac(W("b9c", "pick"), a, b), box([1444, 96, 1916, 500], 1.3)), (1.0, box([1444, 96, 1916, 500], 1.15))), item=n,
           highlights=[hl([1526, 180, 1856, 210], frac(W("b9c", "font"), a, b), 1.0), hl([1526, 212, 1856, 244], frac(W("b9c", "lines"), a, b), 1.0)])
    a, b = L("b10"), L("b11")
    switch, dark = W("b10", "switch"), W("b10", "dark")
    screen(a, "readsize", steps("readsize", a, switch, (a, "size:open:after"), (W("b10", "bigger") - 0.3, "size:plus:after"),
                                (W("b10", "bigger") + 0.4, "size:plus2:after")),
           cam([960, 540, 1920], [960, 500, 1800]), item=n, tags=[tag("Bigger letters", 1560, 900, frac(W("b10", "bigger"), a, switch), 1.0, "green")])
    screen(switch, "reading", steps("reading", switch, b, (switch, "read:themes:after"), (dark - 0.2, "read:dark:target"), (dark + 0.1, "read:dark:after"),
                                    (dark + 0.7, "read:dark-view")),
           cam((0.0, [1450, 280, 900]), (frac(dark - 0.4, switch, b), [1450, 280, 900]), (frac(dark + 0.8, switch, b), FULL), (1.0, FULL)), item=n)
    a, b = L("b11"), L("b12")
    screen(a, "reading", still("reading", "read:play"), cam(FULL, box(PLAY, 12)), item=n,
           highlights=[hl(PLAY, frac(W("b11", "play"), a, b), 1.0)], tags=[tag("Listen while you cook", 960, 900, frac(W("b11", "aloud"), a, b), 1.0, "green")])
    a, b = L("b12"), L("b13")
    keys_b12 = steps("reading", a, b, (a, "read:close:target"), (W("b12", "cross") + 0.3, "read:close:after"))
    keys_b12[-1].append(None)  # the cross is gone once reading mode closes
    screen(a, "reading", keys_b12,
           cam((0.0, [1500, 320, 900]), (frac(W("b12", "cross") + 0.3, a, b), [1500, 320, 900]), (1.0, FULL)), item=n,
           highlights=[hl([1866, 102, 1904, 140], frac(W("b12", "cross") - 0.2, a, b), frac(W("b12", "cross") + 0.3, a, b))])
    a, b = L("b13"), L("b14")
    mac = W("b13", "Mac")
    screen(a, "reading", still("reading", "read:view"), cam([960, 500, 1600], [960, 480, 1450]), item=n, cursor=False,
           keys=[keys(["Alt", "Shift", "R"], 0.05, frac(mac - 0.2, a, b), 960, 860, 0.7, 76),
                 keys(["Cmd", "Option", "R"], frac(mac - 0.1, a, b), 1.0, 960, 860, 0.7, 76)])
    a, b = L("b14"), L("b15")
    rows(a, [{"text": "Articles and recipes", "badge": "Worked here", "colour": "green", "at": 0.1},
             {"text": "Forms and logins", "badge": "May not", "colour": "red", "at": max(0.3, W("b14", "Forms") - a)},
             {"text": "Payment pages", "badge": "May not", "colour": "red", "at": max(0.6, W("b14", "payment") - a)}], n)
    a, b = L("b15"), L("c1")
    screen(a, "reading", still("reading", "page:prompt"), cam([700, 360, 1200], box(PROMPT, 2.4)), item=n, cursor=False,
           highlights=[hl(PROMPT, 0.1, 1.0)], tags=[tag("Next: the alerts", 1500, 860, frac(W("b15", "annoying"), a, b), 1.0, "dark")])


# ------------------------------------------------------------------ 3 website alerts
def item3():
    n = 3
    chapter(n, "c1", "Stop website alerts", "", THUMBS[n])
    slide = W("c1", "slide")
    a, b = after_card("c1", slide - 0.4), L("c2")
    screen(a, "toast", steps("toast", a, b, (a, "before"), (max(a + 0.2, slide), "alert", 2), (max(a + 0.6, slide + 0.5), "alert:settled")),
           cam(FULL, box(TOAST_BOX, 2.0, 1100)), item=n, cursor=False, highlights=[hl(TOAST_BOX, frac(max(a + 0.5, slide + 0.4), a, b), 1.0)],
           tags=[tag("Test alert", 1560, 930, frac(slide + 0.6, a, b), 1.0, "dark", 44)])
    a, b = L("c2"), L("c2b")
    screen(a, "toast", still("toast", "alert:settled"), cam(box(TOAST_BOX, 2.0, 1000), box(TOAST_BOX, 1.6, 900)), item=n, cursor=False,
           tags=[tag("Test alert", 1560, 930, 0.0, 1.0, "dark", 44), tag("Pushy", 500, 420, frac(W("c2", "pushy"), a, b), 1.0, "red", 64),
                 tag("Misleading", 500, 560, frac(W("c2", "misleading"), a, b), 1.0, "red", 64),
                 tag("A virus?", 500, 700, frac(W("c2", "virus"), a, b), 1.0, "dark", 64)])
    quote(L("c2b"), "Don't click it.", item=n, accent=n)
    a, b = L("c3"), L("c4")
    screen(a, "alerts", still("alerts", "ask:prompt"), cam(FULL, box([0, 0, 900, 420], 1.0)), item=n, cursor=False,
           highlights=[hl(PROMPT, frac(W("c3", "simpler"), a, b), 1.0)], tags=[tag("The real cause?", 1350, 300, 0.2, 1.0, "dark", 60)])
    a, b = L("c4"), L("c5")
    allow, other = W("c4", "Allow"), W("c4", "even")
    screen(a, "alerts", steps("alerts", a, other, (a, "ask:prompt"), (allow - 0.4, "ask:allow:target"), (allow + 0.25, "ask:allowed")),
           cam(box(PROMPT, 2.8), box(PROMPT, 1.9)), item=n, highlights=[hl(ALLOW, frac(allow - 0.6, a, other), frac(allow + 0.25, a, other))])
    screen(other, "toast", steps("toast", other, b, (other, "before"), (other + 0.3, "alert", 2), (other + 0.8, "alert:settled")),
           cam([1300, 760, 1240], box(TOAST_BOX, 2.2, 1200)), item=n, cursor=False,
           tags=[tag("Even on other pages", 700, 900, 0.1, 1.0, "red", 56), tag("Test alert", 1560, 930, 0.25, 1.0, "dark", 44)])
    a, b = L("c5"), L("c6")
    screen(a, "alerts", still("alerts", "ask:allowed"), cam(box(CHIP, 5.5), box(CHIP, 4.5)), item=n, cursor=False,
           highlights=[hl(CHIP, frac(W("c5", "click"), a, b), 1.0)], tags=[tag("Still allowed?", 1350, 650, frac(W("c5", "box"), a, b), 1.0, "red", 56)])
    quote(L("c6"), "So who did you say yes to?", item=n, accent=n)
    a, b = L("c7"), L("c8")
    dots, st, priv, site, notif = W("c7", "three"), W("c7", "Settings"), W("c7", "Privacy"), W("c7", "Site"), W("c7", "Notifications")
    screen(a, "alerts", steps("alerts", a, b, (a, "menu:open:target"), (dots + 0.9, "menu:open:after"), (st - 0.25, "menu:settings:target"),
                              (st + 0.4, "settings:home"), (priv - 0.2, "settings:privacy:target"), (priv + 0.6, "settings:privacy-page"),
                              (site - 0.2, "settings:site:target"), (site + 0.6, "settings:site-page"), (notif - 0.2, "settings:notif:target"),
                              (notif + 0.5, "notif:top")),
           cam((0.0, [1660, 210, 600]), (frac(dots + 0.8, a, b), [1660, 210, 600]), (frac(st - 0.3, a, b), [1500, 560, 900]),
               (frac(st + 0.35, a, b), [1500, 560, 900]), (frac(st + 0.75, a, b), [640, 400, 1300]), (frac(priv + 0.55, a, b), [640, 400, 1300]),
               (frac(site - 0.2, a, b), [960, 680, 1200]), (frac(notif + 0.6, a, b), [960, 500, 1300]), (1.0, [960, 500, 1300])), item=n,
           highlights=[hl(DOTS, frac(dots, a, b), frac(dots + 0.9, a, b)), hl([1556, 752, 1900, 786], frac(st - 0.3, a, b), frac(st + 0.38, a, b), exact=True),
                       hl(NAV_PRIVACY, frac(priv - 0.15, a, b), frac(priv + 0.55, a, b)), hl(SITE_ROW, frac(site - 0.15, a, b), frac(site + 0.55, a, b)),
                       hl(NOTIF_ROW, frac(notif - 0.15, a, b), frac(notif + 0.45, a, b))],
           tags=[tag("Menu > Settings > Privacy and security > Site settings > Notifications", 960, 940, frac(st + 0.5, a, b), 1.0, "dark", 36)])
    a, b = L("c8"), L("c9")
    screen(a, "alerts", steps("alerts", a, b, (a, "notif:top"), (W("c8", "down") + 0.2, "notif:list")), cam([960, 600, 1300], box(ALLOWED_HEAD, 3.0)),
           item=n, cursor=False, highlights=[hl(ALLOWED_HEAD, frac(W("c8", "Allowed"), a, b), 1.0)])
    a, b = L("c9"), L("c9b")
    screen(a, "alerts", still("alerts", "notif:list"), cam(box(ALLOWED_ROW, 1.8), box(ALLOWED_ROW, 1.2)), item=n, cursor=False,
           highlights=[hl(ALLOWED_ROW, frac(W("c9", "recipe"), a, b), 1.0)], tags=[tag("We said yes to this one", 960, 250, frac(W("c9", "Here's"), a, b), 1.0, "red", 56)])
    a, b = L("c9b"), L("c10")
    screen(a, "alerts", still("alerts", "notif:list"), cam(box([600, 600, 1310, 880], 1.3), box([600, 660, 1310, 880], 1.15)), item=n, cursor=False,
           highlights=[hl(ALLOWED_HEAD, 0.1, frac(W("c9b", "names"), a, b)), hl(ALLOWED_ROW, frac(W("c9b", "names"), a, b), 1.0)],
           tags=[tag("Don't know it? Block it.", 960, 940, frac(W("c9b", "recognize") - 0.4, a, b), 1.0, "dark", 52)])
    a, b = L("c10"), L("c11")
    blk = W("c10", "Block")
    screen(a, "alerts", steps("alerts", a, b, (a, "notif:dots:target"), (W("c10", "dots") + 0.2, "notif:dots:after"), (blk - 0.1, "notif:block:target"),
                              (blk + 0.6, "notif:blocked")),
           cam((0.0, box([900, 700, 1400, 940], 1.5)), (frac(blk + 0.4, a, b), box([900, 700, 1400, 940], 1.35)), (1.0, [960, 640, 1100])), item=n,
           highlights=[hl(MENU_BLOCK, frac(blk - 0.15, a, b), frac(blk + 0.55, a, b))])
    a, b = L("c11"), L("c11b")
    screen(a, "alerts", still("alerts", "notif:blocked"), cam(box(BLOCKED_ROW, 1.9), box(BLOCKED_ROW, 1.4)), item=n, cursor=False,
           highlights=[hl(BLOCKED_ROW, 0.05, 1.0)], tags=[tag("Blocked", 960, 260, 0.05, 1.0, "green", 90)])
    a, b = L("c11b"), L("c12")
    screen(a, "alerts", still("alerts", "notif:dots:after"), cam(box([900, 700, 1400, 960], 1.6), box([900, 700, 1400, 960], 1.3)), item=n, cursor=False,
           highlights=[hl(MENU_REMOVE, frac(W("c11b", "Remove"), a, b), 1.0)])
    a, b = L("c12"), L("c13")
    dont = W("c12", "Don't")
    screen(a, "alerts", steps("alerts", a, b, (a, "notif:dontallow:target"), (dont + 0.5, "notif:done")), cam(box(DONT_ALLOW, 2.8), box(DONT_ALLOW, 2.0)),
           item=n, highlights=[hl(DONT_ALLOW, frac(dont, a, b), 1.0)])
    a, b = L("c13"), L("c14")
    screen(a, "alerts", still("alerts", "notif:done"), cam([955, 600, 760], [955, 600, 700]), item=n, cursor=False,
           highlights=[hl([625, 578, 1280, 620], frac(W("c13", "add"), a, b), 1.0)], tags=[tag("Add the good ones", 960, 920, frac(W("c13", "add"), a, b), 1.0, "green")])
    a, b = L("c14"), L("c15")
    screen(a, "alerts", still("alerts", "notif:top"), cam([960, 520, 1300], [960, 620, 1200]), item=n, cursor=False,
           tags=[tag("Chrome blocks some abusive ones", 960, 920, frac(W("c14", "blocks"), a, b), 1.0, "dark")])
    a, b = L("c15"), L("d1")
    screen(a, "link", still("link", "highlight"), cam(FULL, box(MARKED, 1.4)), item=n, cursor=False,
           highlights=[hl(MARKED, 0.3, 1.0)], tags=[tag("Next: the exact line", 1500, 900, 0.1, 1.0, "dark")])


# ------------------------------------------------------------------ 4 link to a sentence
def item4():
    n = 4
    chapter(n, "d1", "Link to one sentence", "", THUMBS[n])
    a = after_card("d1", W("d1", "send"))
    screen(a, "link", still("link", "top"), cam(FULL, [860, 420, 1300]), item=n, cursor=False,
           tags=[tag("\"It's somewhere in there\"", 960, 900, frac(W("d1", "somewhere"), a, END("d1")), 1.0, "dark")])
    a, b = L("d2"), L("d3")
    screen(a, "link", still("link", "top"), cam([860, 420, 1300], [760, 300, 1000]), item=n, cursor=False,
           tags=[tag("They start at the top", 1520, 300, 0.25, 1.0, "red")])
    a, b = L("d3"), L("d4")
    screen(a, "link", run_of("link", "scroll"), cam([946, 560, 1100], [946, 600, 1000]), item=n, cursor=False,
           tags=[tag("...and hunt, and hunt", 1500, 900, frac(W("d3", "hunt"), a, b), 1.0, "red")])
    a, b = L("d4"), L("d5")
    screen(a, "link", still("link", "scroll", -1), cam([946, 560, 1300], [946, 590, 1100]), item=n, cursor=False,
           tags=[tag("Right to the line?", 960, 420, frac(W("d4", "straight"), a, b), 1.0, "dark", 80)])
    a, b = L("d5"), L("d6")
    drag_start, menu = W("d5", "Drag"), W("d5", "right-click")
    screen(a, "link", steps("link", a, b, (a, "select:start"), (drag_start + 0.3, "select:move", 0), (drag_start + 0.55, "select:move", 1),
                            (drag_start + 0.8, "select:move", 2), (drag_start + 1.05, "select:move", 3), (drag_start + 1.3, "select:end"),
                            (menu, "menu:target"), (menu + 0.45, "menu:after")),
           cam(box(SENTENCE, 1.15), box(SENTENCE, 1.02)), item=n)
    a, b = L("d6"), L("d7")
    copy = W("d6", "Copy")
    click = max(copy + 1.2, b - 0.7)  # the menu stays open while the voice reads its name
    screen(a, "link", steps("link", a, b, (a, "menu:after"), (click - 0.3, "copy:target"), (click, "copy:after")),
           cam((0.0, box(COPY_LINK, 2.0)), (frac(click - 0.2, a, b), box(COPY_LINK, 1.7)), (1.0, [960, 420, 1200])), item=n,
           highlights=[hl(COPY_LINK, frac(a + 0.2, a, b), frac(click - 0.05, a, b))])
    a, b = L("d7"), L("d7b")
    paste = W("d7", "paste")
    screen(a, "paste", steps("paste", a, b, (a, "chat:empty"), (paste + 0.1, "chat:pasted")), cam(box([40, 170, 1400, 260], 1.0), box([40, 170, 1200, 260], 1.0)),
           item=n, cursor=False, highlights=[hl([56, 206, 1894, 252], frac(paste + 0.4, a, b), 1.0)],
           tags=[tag("Email or chat", 960, 700, frac(W("d7", "email"), a, b), 1.0, "dark", 56)])
    a, b = L("d7b"), L("d8")
    screen(a, "link", run_of("link", "select:start", "select:move", "select:end", u0=0.0, u1=0.6), cam(box(SENTENCE, 1.5), box(SENTENCE, 1.25)), item=n,
           tags=[tag("A phrase or a paragraph", 960, 940, frac(W("d7b", "phrase"), a, b), 1.0, "green")])
    a, b = L("d8"), L("d9")
    screen(a, "link", steps("link", a, b, (a, "pasted"), (W("d8", "opens"), "opening")), cam([960, 420, 1500], FULL), item=n, cursor=False,
           tags=[tag("Watch.", 960, 640, frac(W("d8", "watch"), a, b), 1.0, "dark", 90)])
    a, b = L("d9"), L("d10")
    screen(a, "link", still("link", "highlight"), cam((0.0, FULL), (frac(a + 0.9, a, b), box(MARKED, 1.35)), (1.0, box(MARKED, 1.15))), item=n,
           cursor=False, highlights=[hl(MARKED, frac(a + 0.7, a, b), 1.0)])
    flash(a)
    a, b = L("d10"), L("d11")
    screen(a, "link", still("link", "highlight2"), cam(box(MARKED, 1.25), box(MARKED, 1.6)), item=n, cursor=False,
           tags=[tag("No account", 620, 920, frac(W("d10", "account"), a, b), 1.0, "green"), tag("Nothing to install", 1260, 920, frac(W("d10", "install"), a, b), 1.0, "green")])
    a = L("d11")
    add(a, kind="card", card="badges", heading="Works in up-to-date browsers", item=n, title=ITEMS[n][0], site=ITEMS[n][1], y0=390, step=145,
        badges=[{"text": "Chrome", "at": max(0.1, W("d11", "Chrome") - a)}, {"text": "Edge", "at": max(0.3, W("d11", "Edge") - a)},
                {"text": "Firefox", "at": max(0.5, W("d11", "Firefox") - a)}, {"text": "Safari", "at": max(0.7, W("d11", "Safari") - a)}])
    a, b = L("d12"), L("d13")
    screen(a, "link", still("link", "top"), cam(box([0, 0, 1100, 500], 1.0), FULL), item=n, cursor=False,
           highlights=[hl([168, 46, 760, 78], 0.2, 0.6)], tags=[tag("Words changed? Page opens as normal", 960, 900, frac(W("d12", "changes"), a, b), 1.0, "dark")])
    a, b = L("d13"), L("d14")
    screen(a, "link", still("link", "highlight"), cam(box(MARKED, 1.15), box(MARKED, 1.4)), item=n, cursor=False,
           tags=[tag("Told you so.", 1500, 860, frac(W("d13", "right"), a, b), 1.0, "yellow", 80)])
    a, b = L("d14"), L("e1")
    screen(a, "reading", still("reading", "jump:settled"), cam(FULL, box(CUPS_LINE, 4.5)), item=n, cursor=False,
           highlights=[hl(CUPS_LINE, 0.3, 1.0)], tags=[tag("Next: instant answers", 1450, 880, 0.1, 1.0, "dark")])


# ------------------------------------------------------------------ 5 address bar
def item5():
    n = 5
    chapter(n, "e1", "Answers as you type", "", thumb("math", "cups:type", [100, 0, 860, 428], nth=5))
    a, b = after_card("e1", W("e1", "recipe")), L("e2")
    screen(a, "reading", still("reading", "jump:settled"), cam(box(CUPS_LINE, 4.5), box(CUPS_LINE, 3.0)), item=n, cursor=False,
           highlights=[hl(CUPS_LINE, frac(W("e1", "cups"), a, b), 1.0)], tags=[tag("= how many ml?", 1400, 900, frac(W("e1", "milliliters"), a, b), 1.0, "red", 64)])
    a, b = L("e2"), L("e3")
    screen(a, "reading", steps("reading", a, b, (a, "page:clean-top"), (W("e2", "scroll"), "jump:settled")), cam(FULL, [960, 640, 1600]), item=n,
           cursor=False, tags=[tag("Search, open, scroll...", 960, 900, frac(W("e2", "search"), a, b), 1.0, "dark")])
    a, b = L("e3"), L("e4")
    screen(a, "math", run_of("math", "cups:empty", "cups:type", u0=0.0, u1=0.95), cam(box([60, 30, 860, 220], 1.0, 800), box([120, 30, 800, 200], 1.0, 700)),
           item=n, cursor=False, tags=[tag("Don't press Enter", 1300, 700, frac(W("e3", "don't"), a, b), 1.0, "red", 56)])
    a, b = L("e4"), L("e6")
    screen(a, "math", still("math", "cups:answer"), cam((0.0, [520, 160, 900]), (frac(W("e5", "Two"), a, b), box(ANSWER, 1.6, 620)), (1.0, box(ANSWER, 1.45, 600))),
           item=n, cursor=False, highlights=[hl(ANSWER, frac(W("e4", "underneath"), a, b), 1.0)],
           tags=[tag("About 473 ml", 960, 780, frac(W("e5", "473"), a, b), 1.0, "green", 90)])
    a, b = L("e6"), L("e9b")
    screen(a, "math", run_of("math", "oven:empty", "oven:type", "oven:answer", u0=0.0, u1=0.7), cam(box([60, 30, 900, 240], 1.0, 820), box(ANSWER, 1.6, 700)),
           item=n, cursor=False, highlights=[hl(ANSWER, frac(W("e6", "177") - 0.2, a, b), 1.0)],
           tags=[tag("350 F = about 177 C", 960, 780, frac(W("e6", "177"), a, b), 1.0, "green", 80)])
    a, b = L("e9b"), L("e9c")
    screen(a, "math", steps("math", a, b, (a, "bill:empty"), (W("e9b", "Type") + 0.2, "bill:answer")),  # the typing frames show local suggestions
           cam(box([60, 30, 900, 320], 1.0, 860), box(ANSWER, 1.8, 720)),
           item=n, cursor=False, highlights=[hl(ANSWER, frac(W("e9b", "21.50") - 0.2, a, b), 1.0)],
           tags=[tag("$21.50 each", 960, 780, frac(W("e9b", "21.50"), a, b), 1.0, "green", 90)])
    a, b = L("e9c"), L("e10")
    screen(a, "percent", run_of("percent", "percent:empty", "percent:type", "percent:answer", u0=0.0, u1=0.6),
           cam(box([60, 30, 860, 220], 1.0, 800), box(ANSWER, 1.8, 720)), item=n, cursor=False,
           highlights=[hl(ANSWER, frac(W("e9c", "shows") - 0.1, a, b), 1.0)],
           tags=[tag("18% of 240 = 43.2", 960, 780, frac(W("e9c", "43.2."), a, b), 1.0, "green", 80)])
    a, b = L("e10"), L("e11")
    screen(a, "math", still("math", "bill:answer"), cam(box([100, 40, 700, 320], 1.1, 700), [760, 420, 1500]), item=n, cursor=False,
           tags=[tag("No new page", 420, 760, frac(W("e10", "page"), a, b), 1.0, "green"), tag("No adverts", 960, 760, frac(W("e10", "adverts"), a, b), 1.0, "green"),
                 tag("No phone", 1480, 760, frac(W("e10", "phone"), a, b), 1.0, "green")])
    a, b = L("e11"), L("e12")
    rows(a, [{"text": "Google as your search", "badge": "Needed", "colour": "accent", "at": 0.1},
             {"text": "An internet connection", "badge": "Needed", "colour": "accent", "at": max(0.4, W("e11", "internet") - a)},
             {"text": "Search suggestions on", "badge": "Needed", "colour": "accent", "at": max(0.6, W("e11", "internet") - a + 0.35)},
             {"text": "A private window", "badge": "No answers", "colour": "red", "at": max(0.8, W("e11", "won't") - a)}], n, y0=210, step=185)
    a, b = L("e12"), L("e13")
    screen(a, "math", still("math", "bill:answer"), cam(box(ANSWER, 1.7, 720), box(ANSWER, 1.35, 600)), item=n, cursor=False,
           highlights=[hl(ANSWER, 0.1, 1.0)], tags=[tag("Money? Check twice.", 960, 780, frac(W("e12", "money"), a, b), 1.0, "dark", 64)])
    a, b = L("e13"), L("f1")
    screen(a, "split", still("split", "side"), cam(box([0, 0, 1920, 700], 1.0), FULL), item=n, cursor=False,
           tags=[tag("Next: side by side", 960, 940, 0.1, 1.0, "dark")])


# ------------------------------------------------------------------ 6 split view
def item6():
    n = 6
    chapter(n, "f1", "Two pages side by side", "", THUMBS[n])
    a, b = L("f2"), L("f3")
    how = W("f2", "How")
    flick = ["flick:golden:after", "flick:lab:after", "flick:golden2:after", "lab"]
    pairs = [(a + 0.55 * k, flick[k % 4]) for k in range(int((how - a) / 0.55) + 1)]
    screen(a, "split", steps("split", a, b, *pairs, (how, "flick:golden2:after")), cam(box([0, 0, 1300, 700], 1.0), box([0, 0, 1100, 600], 1.0)), item=n, cursor=False,
           highlights=[hl(TAB_1, 0.0, frac(how, a, b))], tags=[tag("Both at once?", 960, 560, frac(how, a, b), 1.0, "dark", 80)])
    a, b = L("f3"), L("f4")
    drag_w, resize = W("f3", "drag"), W("f3", "resize")
    screen(a, "windows", steps("windows", a, b, (a, "tabs"), (drag_w, "tear:start"), (drag_w + 0.2, "tear:move", 0), (drag_w + 0.4, "tear:move", 1),
                               (drag_w + 0.6, "tear:move", 2), (drag_w + 0.8, "tear:move", 3), (drag_w + 1.0, "tear:end"), (resize - 0.3, "arrange", 0),
                               (resize - 0.1, "arrange", 1), (resize + 0.1, "arrange", 2), (resize + 0.35, "resize", 0), (resize + 0.6, "resize", 1),
                               (resize + 0.85, "resize", 2), (W("f3", "hand") + 0.3, "two:windows")),
           cam(FULL), item=n, tags=[tag("Two windows? Fiddly.", 960, 900, frac(W("f3", "hand"), a, b), 1.0, "red", 56)])
    a, b = L("f4"), L("f5")
    screen(a, "split", still("split", "flick:golden2:after"), cam(FULL, box([0, 0, 700, 300], 1.0)), item=n, cursor=False,
           highlights=[hl(TAB_1, frac(W("f4", "tab"), a, b), 1.0)])
    a, b = L("f5"), L("f6")
    screen(a, "split", steps("split", a, b, (a, "menu:target"), (W("f5", "Right-click") + 0.4, "menu:after"), (W("f5", "Add") + 0.6, "split:pick:target")),
           cam(box([0, 0, 760, 380], 1.0), box([0, 0, 640, 320], 1.0)), item=n,
           highlights=[hl(MENU_SPLIT, frac(W("f5", "Add") - 0.2, a, b), 1.0)])
    a, b = L("f6"), L("f7")
    pick = W("f6", "Pick")
    screen(a, "split", steps("split", a, b, (a, "split:pick:after"), (a + 0.5, "chooser"), (pick, "choose:target"), (pick + 0.6, "choose:after")),
           cam((0.0, FULL), (frac(pick - 0.3, a, b), box(CHOOSER, 2.4, 900)), (frac(pick + 0.6, a, b), box(CHOOSER, 2.4, 900)), (1.0, FULL)), item=n,
           highlights=[hl(CHOOSER, frac(W("f6", "tab"), a, b), frac(pick + 0.55, a, b))])
    a, b = L("f7"), L("f8")
    screen(a, "split", still("split", "side"), cam([960, 540, 1760], FULL), item=n, cursor=False,
           tags=[tag("One window", 960, 940, frac(W("f7", "one"), a, b), 1.0, "green", 64)])
    flash(a)
    a, b = L("f8"), L("f8b")
    screen(a, "split", run_of("split", "side", "scroll:right", "scroll:left", u0=0.0, u1=0.95), cam(FULL, [960, 600, 1760]), item=n, cursor=False,
           tags=[tag("Each side scrolls alone", 960, 180, frac(W("f8", "scrolls"), a, b), 1.0, "dark")])
    a, b = L("f8b"), L("f9")
    screen(a, "split", steps("split", a, b, (a, "focus:right:target"), (W("f8b", "use"), "focus:right:after")), cam([1440, 330, 1100], [1440, 320, 1020]),
           item=n, highlights=[hl([966, 88, 1900, 560], frac(W("f8b", "use"), a, b), 1.0)])
    a, b = L("f9"), L("f10")
    swap, stack, apart = W("f9", "swap"), W("f9", "stack"), W("f9", "apart")
    reversed_at = swap + 0.2
    stacked_at = max(stack + 0.2, reversed_at + 0.9)
    menu_at = max(apart - 0.2, stacked_at + 0.8)
    screen(a, "split", steps("split", a, b, (a, "icon:target"), (W("f9", "icon") + 0.3, "icon:after"), (swap - 0.1, "reverse:target"),
                             (reversed_at, "reversed"), (stacked_at - 0.25, "stack:target"), (stacked_at, "stacked"), (menu_at, "icon:after")),
           cam((0.0, box(ICON_MENU, 2.0, 800)), (frac(swap - 0.1, a, b), box(ICON_MENU, 1.8, 760)), (frac(reversed_at + 0.1, a, b), FULL),
               (frac(menu_at - 0.1, a, b), FULL), (frac(menu_at + 0.1, a, b), box(ICON_MENU, 1.8, 760)), (1.0, box(ICON_MENU, 1.7, 720))), item=n,
           highlights=[hl(ICON, frac(W("f9", "icon"), a, b), frac(swap - 0.2, a, b)), hl(SEPARATE, frac(menu_at + 0.1, a, b), 1.0)])
    a, b = L("f10"), L("f11")
    mac = W("f10", "Mac")
    screen(a, "split", still("split", "side"), cam(FULL, [960, 520, 1700]), item=n, cursor=False,
           keys=[keys(["Shift", "Alt", "N"], 0.05, frac(mac - 0.2, a, b), 960, 860, 0.7, 76), keys(["Cmd", "Option", "N"], frac(mac - 0.1, a, b), 1.0, 960, 860, 0.7, 76)])
    a, b = L("f11"), L("f12")
    screen(a, "formsplit", steps("formsplit", a, b, (a, "side"), (W("f11", "form") + 0.4, "side:scrolled")), cam(FULL, box([0, 90, 1920, 900], 1.0)),
           item=n, cursor=False, tags=[tag("Form", 480, 950, frac(W("f11", "form"), a, b), 1.0, "dark"), tag("Help page", 1440, 950, frac(W("f11", "instructions"), a, b), 1.0, "dark")])
    a, b = L("f12"), L("f13")
    screen(a, "split", still("split", "side"), cam(FULL, [1200, 540, 1600]), item=n, cursor=False,
           highlights=[hl([968, 112, 1868, 962], frac(W("f12", "thicker"), a, b), 1.0)],
           tags=[tag("Two pages max", 480, 940, frac(W("f12", "two"), a, b), 1.0, "red", 56),
                 tag("Active side", 1360, 300, frac(W("f12", "thicker"), a, b), 1.0, "green", 64)])
    a, b = L("f13"), L("g1")
    screen(a, "search", still("search", "tabs"), cam(FULL, box([0, 0, 900, 260], 1.0)), item=n, cursor=False,
           highlights=[hl(STRIP, 0.3, 1.0)], tags=[tag("Next: too many tabs", 960, 800, 0.1, 1.0, "dark")])


# ------------------------------------------------------------------ 7 tab search
def item7():
    n = 7
    chapter(n, "g1", "Search your tabs", "", thumb("search", "tabs", [0, 0, 400, 225]))  # not the search panel: it names the keys
    a, b = after_card("g1", W("g1", "Your")), L("g2")
    screen(a, "search", still("search", "tabs"), cam([960, 200, 1500], box([0, 0, 620, 80], 1.0, 420)), item=n, cursor=False,
           highlights=[hl(STRIP, 0.1, 1.0)])
    a, b = L("g2"), L("g3")
    screen(a, "search", still("search", "tabs"), cam(box([150, 0, 470, 60], 1.0, 360), box([330, 0, 650, 60], 1.0, 360)), item=n, cursor=False,
           tags=[tag("Where's the tent one?", 960, 700, 0.05, 1.0, "red", 72)])
    a, b = L("g3"), L("g4")
    screen(a, "search", still("search", "tabs"), cam(box([160, 0, 600, 60], 1.0, 480), box([170, 0, 610, 60], 1.0, 470)), item=n, cursor=False,
           highlights=[hl([cx - 22, 5, cx + 22, 37], k / 6, 1.0) for k, cx in enumerate((198, 290, 382, 474, 566))],  # one tab at a time
           tags=[tag("One... at... a... time?", 960, 760, 0.25, 1.0, "dark", 56)])
    a, b = L("g4"), L("g5")
    mac = W("g4", "Mac")
    screen(a, "search", steps("search", a, b, (a, "tabs"), (W("g4", "A") + 0.25, "search:open")),
           cam((0.0, FULL), (frac(W("g4", "A") + 0.3, a, b), FULL), (1.0, box([0, 0, 960, 540], 1.0))), item=n, cursor=False,
           keys=[keys(["Ctrl", "Shift", "A"], 0.05, frac(mac - 0.15, a, b), 1100, 860, 0.8, 76), keys(["Cmd", "Shift", "A"], frac(mac - 0.05, a, b), 1.0, 1100, 860, 0.4, 76)])
    a, b = L("g5"), L("g6")
    screen(a, "search", still("search", "search:open"), cam(box([0, 0, 1000, 560], 1.0), box([0, 40, 700, 430], 1.0)), item=n, cursor=False,
           tags=[tag("All your open tabs", 1400, 500, frac(W("g5", "open"), a, b), 1.0, "green")])
    a, b = L("g6"), L("g7")
    enter = W("g6", "Enter")
    screen(a, "search", steps("search", a, b, (a, "search:type", 0), (a + 0.3, "search:type", 1), (a + 0.55, "search:type", 2), (a + 0.8, "search:type", 3),
                              (enter + 0.25, "search:found")),
           cam((0.0, box([0, 40, 640, 380], 1.0)), (frac(enter, a, b), box([0, 40, 620, 370], 1.0)), (frac(enter + 0.45, a, b), FULL), (1.0, [860, 420, 1500])),
           item=n, cursor=False)
    flash(enter + 0.25)
    a, b = L("g7"), L("g7b")
    screen(a, "search", steps("search", a, b, (a, "search:list"), (W("g7", "closed") - 0.1, "search:recent")),
           cam((0.0, box([0, 0, 960, 540], 1.0)), (frac(W("g7", "closed"), a, b), box(RECENT, 2.2, 900)), (1.0, box(RECENT, 1.9, 800))), item=n, cursor=False,
           highlights=[hl(RECENT, frac(W("g7", "recently"), a, b), 1.0)])
    a, b = L("g7b"), L("g9")
    screen(a, "search", still("search", "search:list"), cam(box([0, 0, 960, 700], 1.0), box([0, 0, 900, 500], 1.0)), item=n, cursor=False,
           tags=[tag("Every window in this profile", 1400, 300, 0.1, 1.0, "green"), tag("(not private ones)", 1400, 420, frac(W("g7b", "except"), a, b), 1.0, "dark")])
    a, b = L("g9"), L("g10")
    screen(a, "search", still("search", "search:list"), cam(box([0, 130, 640, 360], 1.0), box([0, 130, 560, 320], 1.0)), item=n, cursor=False,
           tags=[tag("Page names: yes", 1400, 420, frac(W("g9", "names"), a, b), 1.0, "green"), tag("Words inside: no", 1400, 560, frac(W("g9", "inside") - 0.3, a, b), 1.0, "red")])
    a, b = L("g10"), L("g11")
    mac = W("g10", "Mac")
    screen(a, "search", still("search", "find:shelter"), cam((0.0, [1600, 260, 700]), (0.45, [1600, 260, 700]), (0.75, [960, 560, 1700]), (1.0, [960, 560, 1700])),
           item=n, cursor=False,
           keys=[keys(["Ctrl", "F"], 0.05, frac(mac - 0.15, a, b), 960, 860, 0.6, 76), keys(["Cmd", "F"], frac(mac - 0.05, a, b), 1.0, 960, 860, 0.4, 76)])
    a, b = L("g11"), L("g12")
    rc, pin, tiny = W("g11", "right-click"), W("g11", "Pin"), W("g11", "shrink")
    screen(a, "search", steps("search", a, b, (a, "pin:menu:target"), (rc + 0.45, "pin:menu:after"), (pin, "pin:pick:target"), (tiny, "pinned")),
           cam((0.0, box([0, 0, 900, 420], 1.0)), (frac(tiny - 0.2, a, b), box([0, 0, 760, 360], 1.0)), (1.0, box([0, 0, 640, 200], 1.0))), item=n,
           highlights=[hl(PIN_ROW, frac(pin - 0.2, a, b), frac(tiny, a, b)), hl(PINNED, frac(tiny + 0.1, a, b), 1.0)])
    a, b = L("g12"), L("i1")
    screen(a, "search", still("search", "tabs"), cam(FULL, box([0, 0, 1300, 500], 1.0)), item=n, cursor=False,
           tags=[tag("Next: a slow computer", 960, 800, 0.1, 1.0, "dark")])


# ------------------------------------------------------------------ 8 memory saver
def item8():
    n = 8
    chapter(n, "i1", "Let idle tabs sleep", "", THUMBS[n])
    a = after_card("i1", W("i1", "computer"))
    screen(a, "search", still("search", "tabs"), cam(box([0, 0, 1200, 400], 1.0), box([600, 0, 1800, 400], 1.0)), item=n, cursor=False,
           highlights=[hl(STRIP, 0.1, 1.0)], tags=[tag("Crawling...", 960, 760, 0.2, 1.0, "red", 80)])
    a, b = L("i2"), L("i3")
    screen(a, "search", still("search", "tabs"), cam(box([600, 0, 1800, 400], 1.0), FULL), item=n, cursor=False,
           tags=[tag("Close them all?", 640, 760, 0.1, 1.0, "dark", 64), tag("Keep them all?", 1340, 760, frac(W("i2", "keep"), a, b), 1.0, "green", 64)])
    a, b = L("i3"), L("i4")  # the result first: tabs asleep, not closed
    screen(a, "saver", still("saver", "asleep:tabs"), cam(box([40, 0, 330, 60], 1.3, 420), box([0, 0, 640, 200], 1.0)), item=n, cursor=False,
           highlights=[hl([46, 6, 74, 34], 0.15, 1.0), hl([284, 6, 312, 34], 0.15, 1.0)], tags=[tag("Asleep, not closed", 960, 800, 0.1, 1.0, "green", 64)])
    a, b = L("i4"), L("i5")
    dots, st, perf, on = W("i4", "three"), W("i4", "Settings"), W("i4", "Performance"), W("i4", "switch")
    screen(a, "saver", steps("saver", a, b, (a, "menu:open:target"), (dots + 0.6, "menu:open:after"), (st - 0.25, "menu:settings:target"),
                             (st + 0.35, "menu:settings:after"), (perf - 0.25, "nav:performance:target"), (perf + 0.35, "perf:page"),
                             (on - 0.2, "saver:on:target"), (on + 0.4, "saver:on:after"), (on + 1.0, "saver:balanced")),
           cam((0.0, [1660, 210, 600]), (frac(dots + 0.55, a, b), [1660, 210, 600]), (frac(st - 0.3, a, b), [1500, 560, 900]),
               (frac(st + 0.25, a, b), [1500, 560, 900]), (frac(perf - 0.1, a, b), [640, 420, 1300]), (frac(perf + 0.35, a, b), [640, 420, 1300]),
               (frac(on - 0.1, a, b), box([612, 598, 1292, 701], 1.4)), (frac(on + 0.6, a, b), box([612, 598, 1292, 858], 1.2)),
               (1.0, box([612, 598, 1292, 858], 1.15))), item=n,
           highlights=[hl(DOTS, frac(dots, a, b), frac(dots + 0.6, a, b)), hl([1556, 752, 1900, 786], frac(st - 0.25, a, b), frac(st + 0.33, a, b), exact=True),
                       hl(NAV_PERF, frac(perf - 0.15, a, b), frac(perf + 0.35, a, b)), hl(TOGGLE, frac(on - 0.1, a, b), frac(on + 1.0, a, b))])
    a, b = L("i5"), L("i6")
    screen(a, "saver", still("saver", "saver:balanced"), cam(box([612, 700, 1292, 858], 1.5), box([612, 700, 1292, 858], 1.2)), item=n, cursor=False,
           highlights=[hl([626, 750, 1190, 800], frac(W("i5", "Balanced"), a, b), 1.0)], tags=[tag("Recommended", 1650, 560, frac(W("i5", "recommends"), a, b), 1.0, "green")])
    a, b = L("i6"), L("i7")
    screen(a, "saver", still("saver", "saver:balanced"), cam(box([612, 598, 1292, 701], 1.25), box([612, 598, 1292, 701], 1.1)), item=n, cursor=False,
           tags=[tag("Give it a few hours", 960, 900, frac(W("i6", "hours"), a, b), 1.0, "dark")])
    a, b = L("i7"), L("i7b")
    circle, wake = W("i7", "circle"), W("i7", "wakes")
    close = box([40, 0, 330, 60], 1.2, 400)
    screen(a, "saver", steps("saver", a, b, (a, "asleep:tabs"), (circle + 0.7, "asleep:hover"), (wake, "wake:target"), (wake + 0.6, "awake")),
           cam((0.0, close), (frac(circle + 0.5, a, b), close), (frac(circle + 0.9, a, b), box([0, 0, 640, 340], 1.0)),
               (frac(wake + 0.4, a, b), box([0, 0, 640, 340], 1.0)), (1.0, FULL)), item=n,
           highlights=[hl([46, 6, 74, 34], frac(W("i7", "dotted"), a, b), frac(circle + 0.6, a, b)),
                       hl([284, 6, 312, 34], frac(W("i7", "dotted"), a, b), frac(circle + 0.6, a, b))],
           tags=[tag("Click it: it wakes and reloads", 960, 900, frac(wake, a, b), 1.0, "dark", 52)])
    a, b = L("i7b"), L("i8")
    add_at = W("i7b", "Add")
    screen(a, "saver", steps("saver", a, b, (a, "perf:page"), (W("i7b", "email"), "keep:add:target"), (W("i7b", "shouldn't"), "keep:manual:after"),
                             (add_at - 0.2, "keep:type:type", 0), (add_at + 0.1, "keep:type:type", 1), (add_at + 0.4, "keep:typed"), (add_at + 1.0, "keep:added")),
           cam((0.0, box([612, 160, 1292, 540], 1.2)), (frac(W("i7b", "email") + 0.3, a, b), box([660, 260, 1260, 900], 1.0)),
               (frac(add_at + 0.9, a, b), box([660, 260, 1260, 900], 1.0)), (1.0, box([612, 300, 1292, 660], 1.25))), item=n)
    a, b = L("i8"), L("i9")
    mac = W("i8", "Mac")
    press = W("i8", "Escape") + 0.3
    screen(a, "saver", still("saver", "awake"), cam(FULL, [960, 560, 1700]), item=n, cursor=False,
           keys=[keys(["Shift", "Esc"], frac(W("i8", "Shift") - 0.1, a, press), 1.0, 960, 880, 0.5, 80)],
           tags=[tag("Which tab is hungry?", 960, 180, 0.05, 1.0, "dark", 60)])
    screen(press, "tasks", still("tasks", "tasks:sorted"), cam([960, 640, 1500], [960, 560, 1100]), item=n, cursor=False,
           tags=[tag("Mac: menu > More tools > Task manager", 960, 900, frac(mac - 0.1, press, b), 1.0, "dark", 52)])
    a, b = L("i9"), L("i9b")
    screen(a, "tasks", still("tasks", "tasks:selected"), cam(box([640, 375, 1280, 703], 1.15), box([640, 440, 1280, 640], 1.1)), item=n,
           cursor=False, highlights=[hl([662, 490, 1262, 520], frac(W("i9", "running"), a, b), 1.0),
                                     hl([852, 452, 986, 625], frac(W("i9", "memory"), a, b), 1.0)],
           tags=[tag("Memory, tab by tab", 960, 940, frac(W("i9", "memory"), a, b), 1.0, "green")])
    a, b = L("i9b"), L("i10")
    reload_, stop = W("i9b", "reload"), W("i9b", "stop")
    screen(a, "tasks", still("tasks", "tasks:selected"), cam(box([640, 440, 1280, 690], 1.15), box([640, 440, 1280, 690], 1.05)), item=n,
           cursor=False, highlights=[hl([662, 490, 1262, 520], frac(W("i9b", "hogging"), a, reload_), 1.0),
                                     hl([1170, 643, 1264, 685], frac(W("i9b", "End"), a, reload_), 1.0)],
           tags=[tag("More rows highlighted? They stop too", 960, 940, frac(stop - 0.3, a, reload_), 1.0, "dark", 50)])
    lost = W("i9b", "typing") - 0.2
    screen(reload_ - 0.2, "endtask", still("endtask", "ended"), cam(box([620, 380, 1320, 600], 1.3), box([620, 380, 1320, 600], 1.15)), item=n,
           cursor=False, highlights=[hl([1180, 518, 1266, 568], 0.15, 1.0)], tags=[tag("Reload brings the page back", 960, 900, 0.1, 1.0, "green", 52)])
    screen(lost, "endtask", still("endtask", "reloaded", 1), cam(box([470, 200, 1110, 470], 1.5), box([470, 230, 1110, 430], 1.25)), item=n,
           cursor=False, highlights=[hl([470, 262, 1104, 398], frac(W("i9b", "lost"), lost, b), 1.0)],
           tags=[tag("The typed text is gone", 960, 940, frac(W("i9b", "lost") - 0.4, lost, b), 1.0, "red", 52)])
    a, b = L("i10"), L("i11")
    screen(a, "closed", still("closed", "form:typed"), cam(box(AREA_TYPED, 1.9), box(AREA_TYPED, 1.45)), item=n, cursor=False,
           tags=[tag("Memory Saver: half-filled forms usually stay awake", 960, 900, 0.0, 1.0, "green", 50)])
    a, b = L("i11"), L("i12")
    screen(a, "audio", still("audio", "playing"), cam(box([200, 0, 660, 90], 1.0, 480), box([270, 0, 590, 70], 1.0, 360)), item=n, cursor=False,
           highlights=[hl([462, 8, 490, 32], 0.2, 1.0)],
           tags=[tag("Memory Saver: music usually keeps playing", 960, 800, 0.05, 1.0, "green", 50)])
    a, b = L("i12"), L("j1")
    screen(a, "lens", still("lens", "photo"), cam(FULL, box(PHOTO_HOURS, 1.5)), item=n, cursor=False,
           tags=[tag("Words stuck in a photo?", 960, 940, frac(W("i12", "stuck"), a, b), 1.0, "dark", 56)])


# ------------------------------------------------------------------ 9 copy text from a picture
def item9():
    n = 9
    chapter(n, "j1", "Copy text from a photo", "", THUMBS[n])
    a = after_card("j1", W("j1", "photo"))
    screen(a, "lens", still("lens", "photo"), cam([960, 560, 1700], box(PHOTO_HOURS, 1.7)), item=n, cursor=False,
           tags=[tag("\"Type these out for me?\"", 960, 940, frac(W("j1", "friend"), a, END("j1")), 1.0, "dark")])
    a, b = L("j2"), L("j3")
    screen(a, "lens", run_of("lens", "try:move"), cam(box(PHOTO_HOURS, 1.55), box(PHOTO_HOURS, 1.35)), item=n,
           tags=[tag("Nothing highlights", 960, 940, frac(W("j2", "Nothing"), a, b), 1.0, "red", 56)])
    a, b = L("j3"), L("j4")
    screen(a, "lens", still("lens", "photo"), cam(box(PHOTO_HOURS, 1.35), box(PHOTO_HOURS, 1.8)), item=n, cursor=False,
           tags=[tag("Can Chrome read it?", 960, 940, frac(W("j3", "read") - 0.3, a, b), 1.0, "yellow", 64)])
    a, b = L("j4"), L("j5")
    rc, ch = W("j4", "right-click"), W("j4", "Search", 1)
    consent = W("j4", "Lens") + 0.1
    first_time = "First time? OK sends this page to Google"
    screen(a, "lens", steps("lens", a, b, (a, "menu:target"), (rc + 0.45, "menu:after"), (ch, "lens:pick:target"), (consent, "lens:consent")),
           cam((0.0, FULL), (frac(rc + 0.4, a, b), box(LENS_MENU, 2.6, 800)), (frac(consent - 0.1, a, b), box(LENS_MENU, 2.4, 760)),
               (frac(consent + 0.3, a, b), [960, 360, 1100]), (1.0, [960, 340, 1000])), item=n,
           highlights=[hl(LENS_MENU, frac(W("j4", "Search", 1), a, b), frac(consent, a, b))],
           tags=[tag(first_time, 960, 900, frac(consent, a, b), 1.0, "dark", 50)])
    a, b = L("j5"), L("j6")
    drag_at = W("j5", "Drag")
    screen(a, "lens", drag_keys(steps("lens", a, b, (a, "lens:go:target"), (a + 0.9, "lens:overlay"), (drag_at, "box:start"), (drag_at + 0.3, "box:move", 0),
                                      (drag_at + 0.55, "box:move", 1), (drag_at + 0.8, "box:move", 2), (drag_at + 1.05, "box:move", 3), (drag_at + 1.3, "box:end"))),
           cam((0.0, [960, 360, 1100]), (frac(a + 1.0, a, b), FULL), (frac(drag_at, a, b), box(HOURS_BOX, 2.2, 1000)), (1.0, box(HOURS_BOX, 1.9, 900))), item=n,
           tags=[tag(first_time, 960, 900, 0.0, frac(a + 0.9, a, b), "dark", 50)])
    a, b = L("j6"), L("j7")
    copy = W("j6", "Copy")
    screen(a, "lens", from_popup(steps("lens", a, b, (a, "box:popup"), (copy, "copy:target"), (copy + 0.6, "copy:after"))),
           cam(box([1000, 600, 1420, 920], 1.5), box([1000, 600, 1420, 920], 1.3)), item=n,
           highlights=[hl(COPY_TEXT, frac(a + 0.1, a, b), frac(copy + 0.55, a, b))],
           tags=[tag("Text copied", 1560, 300, frac(copy + 0.8, a, b), 1.0, "green", 64)])
    a, b = L("j7"), L("j8")
    typed = W("j7", "anywhere")
    screen(a, "lens", steps("lens", a, b, (a, "note:empty"), (W("j7", "paste") - 0.1, "note:click:target"), (typed, "note:pasted")),
           cam((0.0, [760, 420, 1520]), (frac(typed, a, b), [760, 420, 1520]), (frac(typed + 0.4, a, b), box(NOTE_LIST, 2.4, 1000)),
               (1.0, box(NOTE_LIST, 2.2, 940))), item=n)
    a, b = L("j8"), L("j9")
    screen(a, "lens", still("lens", "note:pasted"), cam(box(NOTE_LIST, 1.6, 800), box(NOTE_LIST, 1.25, 700)), item=n, cursor=False,
           highlights=[hl(NOTE_WEEKDAYS, 0.05, frac(W("j8", "Weekends"), a, b)), hl(NOTE_WEEKEND, frac(W("j8", "Weekends"), a, b), 1.0)])
    a = L("j9")
    add(a, kind="card", card="pair", item=n, title=ITEMS[n][0], site=ITEMS[n][1], heading="Even handwriting",
        left={"source": "lens", "frame": ix("lens", "photo"), "crop": [694, 508, 1282, 941]},
        right={"source": "lens", "frame": ix("lens", "note:pasted"), "crop": [20, 172, 505, 529]}, labels=["The sign", "Your text"])
    a, b = L("j9b"), L("j9c")
    screen(a, "lens", still("lens", "note:pasted"), cam(box(NOTE_LIST, 1.35, 700), box(NOTE_LIST, 2.0, 900)), item=n, cursor=False,
           tags=[tag("Not one letter typed", 1400, 700, frac(W("j9b", "letter") - 0.4, a, b), 1.0, "green", 64)])
    a = L("j9c")
    rows(a, [{"text": "A menu", "badge": "Try it", "colour": "accent", "at": max(0.05, W("j9c", "menu") - a - 0.2)},
             {"text": "A poster", "badge": "Try it", "colour": "accent", "at": max(0.2, W("j9c", "poster") - a - 0.2)},
             {"text": "A meeting whiteboard", "badge": "Try it", "colour": "accent", "at": max(0.4, W("j9c", "whiteboard") - a - 0.2)}], n)
    a, b = L("j11"), L("j12")
    screen(a, "lens", still("lens", "menu:after"), cam(box(PHOTO_HOURS, 1.8), box([588, 86, 1330, 1076], 1.0)), item=n, cursor=False,
           highlights=[hl(LENS_MENU, 0.2, 1.0)], tags=[tag("Web pictures + your photos", 1600, 940, frac(W("j11", "photos") - 0.3, a, b), 1.0, "dark", 44),
                                                        tag("Open a photo: Ctrl+O (Mac: Cmd+O)", 520, 940, frac(W("j11", "own") - 0.2, a, b), 1.0, "yellow", 44)])
    a, b = L("j12"), recap_at()
    screen(a, "lens", still("lens", "lens:consent"), cam([960, 300, 900], box(CONSENT_SENT, 1.7, 620)), item=n, cursor=False,
           highlights=[hl(CONSENT_SENT, frac(W("j12", "screenshot"), a, b), 1.0)], tags=[tag("Check numbers too", 960, 900, frac(W("j12", "numbers") - 0.3, a, b), 1.0, "red")])


# ------------------------------------------------------------------ recap and end
def recap_at():
    """a silent end card right after the last line (the video ends on the catch; the question is in the description)"""
    return TIMES[POS["j12"]][1] + 0.3


def recap():
    add(recap_at(), kind="card", card="grid", heading="All 9 at a glance", heading_size=72, transition="fade",
        tiles=[dict(t, at=0.05 * k) for k, t in enumerate(tiles())])


# ------------------------------------------------------------------ a change at least every 2 s
def punch(shot, every=1.6, gap=1.85, aspect=16 / 9):
    """extra quick zooms where a screen shot would show the same picture for longer than `gap` s (never cutting a ring)"""
    dur = shot["t1"] - shot["t0"]
    if shot["kind"] in ("card", "video", "wipe") or shot.get("steady") or dur <= gap:
        return
    changes = [0.0] + [k[0] * dur for k in shot.get("frames", [])[1:]] + [x["in"] * dur for x in shot.get("highlights", [])]
    changes += [x["in"] * dur for x in shot.get("tags", [])] + [x["in"] * dur for x in shot.get("keys", [])] + [dur]
    cams = shot.get("camera") or []
    for k0, k1 in zip(cams, cams[1:]):
        if abs(k1[1][2] - k0[1][2]) > 0.08 * k0[1][2] or abs(k1[1][0] - k0[1][0]) > 0.08 * k0[1][2]:
            changes += [k0[0] * dur, k1[0] * dur]
    changes = sorted(set(round(c, 2) for c in changes))
    times = []
    for a, b in zip(changes, changes[1:]):
        t = a + every
        while b - a > gap and t < b - 0.45:
            times.append(t)
            t += every
    if not times:
        return
    base = shot.get("camera") or cam(FULL)
    src = CAPS.get(shot.get("source"))
    levels = [0.85, 1.0, 0.88, 1.0, 0.83, 1.0]

    def fits(c, u, until):
        """every ring up during [u, until] stays inside this view, even after the renderer's slow 4 % drift"""
        x0, y0, x1, y1 = compose.drift(compose.view_rect(c, aspect, (src.w, src.h)), until)
        for h in shot.get("highlights", []):
            if h.get("in", 0) < until and h.get("out", 1) > u and "box" in h:
                bx0, by0, bx1, by1 = h["box"]
                if bx0 < x0 or by0 < y0 or bx1 > x1 or by1 > y1:
                    return False
        return True

    def zoomed(c, factor):
        """the punched camera; a view against one screen edge (a side panel, the tab strip) zooms toward that edge"""
        x0, y0, x1, y1 = compose.view_rect(c, aspect, (src.w, src.h))
        w, h = (x1 - x0) * factor, (y1 - y0) * factor
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        if (x0 <= 8) != (x1 >= src.w - 8):
            cx = x0 + w / 2 if x0 <= 8 else x1 - w / 2
        if (y0 <= 8) != (y1 >= src.h - 8):
            cy = y0 + h / 2 if y0 <= 8 else y1 - h / 2
        return [cx, cy, c[2] * factor]

    out, level = [], 1.0
    marks = sorted([(t / dur, "punch") for t in times] + [(k[0], "base") for k in base])
    punches = [u for u, what in marks if what == "punch"] + [1.0]
    n = 0
    for u, what in marks:
        c = compose.interp(base, u)
        if what == "base":
            out.append([u, zoomed(c, level)])
            continue
        new = levels[n % len(levels)]
        n += 1
        end = punches[n]
        if new < 1.0 and not (fits(zoomed(c, new), u, end) and fits(zoomed(compose.interp(base, end), new), u, end)):
            new = 1.0 if level < 1.0 else 1.1
        u1 = min(1.0, u + 0.2 / dur)
        c1 = compose.interp(base, u1)
        out.append([u, zoomed(c, level)])
        out.append([u1, zoomed(c1, new)])
        level = new
    out.sort(key=lambda k: k[0])
    shot["camera"] = out


def hold(shot, least=0.95):
    """every ring, tag and keycap row is up for at least `least` s: start it earlier (never before the picture it sits
    on appears), then end it later"""
    dur = shot["t1"] - shot["t0"]
    frames = [k[0] for k in shot.get("frames", [])]
    for item in shot.get("highlights", []) + shot.get("tags", []) + shot.get("keys", []):
        if item.get("exact"):
            continue
        a, b = max(0.0, item.get("in", 0.0)), min(1.0, item.get("out", 1.0))
        need = min(1.0, least / dur)
        if b - a < need:
            floor = max([u for u in frames if u <= a] or [0.0])
            a = max(floor, b - need)
            b = min(1.0, a + need)
        item["in"], item["out"] = round(a, 4), round(b, 4)


PARKED = {(1885, 640), (1885, 700), (1885, 1000)}  # where the capture scripts park the mouse between actions
PROBLEM = {1: "Closed by mistake?", 2: "Too much clutter?", 3: "Annoying alerts?", 4: "Send one sentence?", 5: "A quick sum?",
           6: "Two at once?", 7: "Too many tabs?", 8: "Slow computer?", 9: "Text in a photo?"}


def hide_method(shot):
    """the top-right pill names the problem until the voice gives the method (no answer before its question)"""
    n = shot.get("item")
    reveal = {1: "a3", 2: "b6", 3: "c7", 4: "d5", 5: "e3", 6: "f5", 7: "g4", 8: "i4", 9: "j4"}
    if n and shot["t0"] < L(reveal[n]) - 0.05:
        shot["site"] = PROBLEM[n]


def hide_parked(shot):
    """do not draw the pointer while it is parked at the screen's right edge"""
    src = CAPS.get(shot.get("source"))
    if not shot.get("cursor") or src is None or not src.events:
        return
    for k in shot.get("frames", []):
        if len(k) == 2 and tuple(src.events[k[1]].get("cursor") or ()) in PARKED:
            k.append(None)


def captions():
    words = [(w, s, e) for _, _, ws in TIMES for w, s, e in ws]
    chunks = compose.chunk_words(words)
    chunks[-1]["t1"] = min(chunks[-1]["t1"], recap_at())  # the end card has no words under the subscribe graphic
    return {"kind": "words", "chunks": chunks}


def main():
    hook()
    for item in (item1, item2, item3, item4, item5, item6, item7, item8, item9):
        item()
    recap()
    if MISSING:
        raise SystemExit("words not in their line:\n  " + "\n  ".join(MISSING))
    SHOTS.sort(key=lambda s: s["t0"])
    for a, b in zip(SHOTS, SHOTS[1:]):
        a["t1"] = b["t0"]
    SHOTS[-1]["t1"] = round(DURATION, 3)
    for shot in SHOTS:
        hide_method(shot)
        hide_parked(shot)
        hold(shot)
        punch(shot)
    used = {s.get("source") for s in SHOTS} | {s.get("a") for s in SHOTS} | {s.get("b") for s in SHOTS}
    for s in SHOTS:
        for t in [s.get("thumb"), s.get("left"), s.get("right")] + [x.get("thumb") for x in s.get("tiles", [])]:
            if t:
                used.add(t["source"])
    mid, end = L("e11"), recap_at()
    overlays = [captions(), {"kind": "subscribe", "t0": mid + 0.15, "t1": mid + 3.4, "xy": [960, 905], "scale": 0.55},
                {"kind": "subscribe", "t0": end + 0.4, "t1": DURATION - 0.45, "xy": [960, 1018], "scale": 0.55}] + OVERLAYS
    spec = {"fps": 30, "duration": round(DURATION, 3), "items": 9, "sources": {k: v for k, v in SOURCES.items() if k in used},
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
