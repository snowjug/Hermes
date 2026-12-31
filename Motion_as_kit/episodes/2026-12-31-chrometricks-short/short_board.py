"""short_board.py: the shot list of the cut Short (a photo of opening hours becomes text), for longform/vertical.py.
Word times from data/lyrics.json, estimated before the voice exists.  Writes <run>/work/short_shots.json."""
import json
import pathlib
import sys

from PIL import Image, ImageDraw

EP = pathlib.Path(__file__).resolve().parent
LONG = EP.parent / "2026-12-31-chrometricks"
sys.path.insert(0, str(LONG))
sys.path.insert(0, str(EP.parents[1] / "longform"))
import compose as c  # noqa: E402
import storyboard as sb  # noqa: E402  (captures, punch-ins)

WORK = sb.WORK
DERIVED = WORK / "derived"
script = json.loads((EP / "script.json").read_text())
voice = json.loads((EP / "episode.json").read_text())["voice"]
ASPECT = 1000 / 860  # the Short's panel
YELLOW = (255, 210, 40)

SIGN = [772, 498, 1212, 968]          # lens "photo" frame: both boards' hours, CSS px
LIST = [44, 182, 184, 521]            # lens "note:pasted" frame: the pasted 14 lines
TIME_BOX = [984, 598, 1204, 930]      # the handwritten hours, padded so the box misses the digits
MENU = [990, 672, 1256, 706]
OK_BOX = [1088, 386, 1166, 430]       # the first-time "OK" of Lens
HOURS_BOX = [1040, 594, 1372, 842]
COPY_ROW = [1046, 850, 1196, 892]
SENT = [752, 326, 1166, 372]


def times():
    f = EP / "data/lyrics.json"
    if f.exists():
        lyr = json.loads(f.read_text())["lines"]
        dur = json.loads((EP / "data/audio.json").read_text())["duration"]
        return [(l["start"], l["end"], [(w["w"], w["start"], w["end"]) for w in l["words"]]) for l in lyr], dur, False
    t, out = voice["lead"], []
    for line in script["lines"]:
        words = line["text"].split()
        d = sum(0.35 + len(s.split()) / 3.2 for s in line["say"]) + voice["sentence_gap"] * (len(line["say"]) - 1)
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


KEYS = {"text", "hand", "seven", "chrome", "open", "rightclick", "search", "box", "copy", "paste", "handwriting", "menu",
        "poster", "google", "screenshot", "private", "check", "numbers", "list"}


def captions():
    """one or two words a chunk with a keyword pill; each chunk stays until the next one starts, but leaves a long pause
    (the silence before the result) clean"""
    chunks = []
    for _, _, words in TIMES:
        group = []
        for w, s, e in words:
            group.append((w, s, e))
            if len(group) == 2 or w.endswith((",", ".", ":", "?")):
                chunks.append(group)
                group = []
        if group:
            chunks.append(group)
    out = []
    for k, g in enumerate(chunks):
        t0 = g[0][1] - 0.05 if k else 0.0
        t1 = chunks[k + 1][0][1] - 0.05 if k + 1 < len(chunks) else DURATION
        if t1 - g[-1][2] > 0.7:
            t1 = g[-1][2] + 0.2
        key = next((w for w, _, _ in g if c.fold_word(w) in KEYS), "")
        out.append({"text": " ".join(w.rstrip(",.:") for w, _, _ in g), "t0": round(max(0.0, t0), 3), "t1": round(t1, 3), "key": key})
    return out


def shot_crop(cap, tag, box):
    src = sb.CAPS[cap]
    return src.frame(src.index(tag)).crop(tuple(int(v * src.dsf) for v in box))


def card(canvas, img, xy, radius=36, border=14):
    x, y = xy
    sh = c.shadow_sprite(img.width + 2 * border, img.height + 2 * border, radius, 30)
    canvas.paste((8, 14, 30), (x - border - (sh.width - img.width - 2 * border) // 2, y - border - (sh.height - img.height - 2 * border) // 2 + 16),
                 sh.point(lambda v: int(v * 0.5)))
    c.paste_rr(canvas, (x - border, y - border), (img.width + 2 * border, img.height + 2 * border), c.WHITE, radius + border)
    canvas.paste(img, (x, y), c.rr_mask(img.width, img.height, radius))


def arrow(canvas, x0, x1, y, width=64):
    ss, head = 3, 118
    layer = Image.new("RGBA", (canvas.width * ss, canvas.height * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for colour, g in ((c.NAVY + (255,), 14), (YELLOW + (255,), 0)):
        d.line([(x0 * ss, y * ss), ((x1 - head + 4) * ss, y * ss)], fill=colour, width=(width + 2 * g) * ss)
        d.polygon([((x1 + 1.8 * g) * ss, y * ss), ((x1 - head - g) * ss, (y - 74 - g) * ss), ((x1 - head - g) * ss, (y + 74 + g) * ss)],
                  fill=colour)
    layer = layer.resize(canvas.size, Image.LANCZOS)
    canvas.paste(layer, (0, 0), layer)


def proof():
    """frame 0, the result: the sign, an arrow, and the same seven days as typed text (twice the panel's size)"""
    img = Image.new("RGB", (2000, 1720), c.NAVY)
    sign = shot_crop("lens", "photo", SIGN).resize((1198, 1280), Image.LANCZOS)
    typed = shot_crop("lens", "note:pasted", LIST).resize((529, 1280), Image.LANCZOS)
    card(img, sign, (70, 250))
    card(img, typed, (1401, 250))
    c.text(img, "PHOTO", 70 + 599, 130, 110, c.WHITE, 900, 875)
    c.text(img, "TEXT", 1401 + 264, 130, 110, YELLOW, 900, 875)
    arrow(img, 1190, 1420, 890)
    out = DERIVED / "short-proof.jpg"
    img.save(out, quality=94)
    return str(out)


def handwriting():
    """two of the handwritten times (Friday, Saturday) next to the text Chrome read from them"""
    img = Image.new("RGB", (2000, 1720), c.NAVY)
    rows = [([996, 788, 1192, 832], [52, 398, 140, 422]), ([996, 834, 1192, 878], [52, 446, 140, 470])]
    c.text(img, "BY HAND", 540, 430, 104, c.WHITE, 900, 875)
    c.text(img, "PASTED", 1470, 430, 104, YELLOW, 900, 875)
    for k, (hand, typed) in enumerate(rows):
        y = 620 + 460 * k
        a = shot_crop("lens", "photo", hand).resize((780, 175), Image.LANCZOS)
        b = shot_crop("lens", "note:pasted", typed).resize((720, 196), Image.LANCZOS)
        card(img, a, (150, y + 11), radius=24)
        card(img, b, (1130, y), radius=24)
        arrow(img, 945, 1110, y + 98, width=44)
    out = DERIVED / "short-handwriting.jpg"
    img.save(out, quality=94)
    return str(out)


def window():
    """the photo open in Chrome: the real tab and address bar above the real photo"""
    img = Image.new("RGB", (2000, 1720), c.NAVY)
    bar = shot_crop("lens", "photo", [0, 0, 620, 86]).resize((1840, 255), Image.LANCZOS)
    photo = shot_crop("lens", "photo", [590, 86, 1330, 1080]).resize((774, 1040), Image.LANCZOS)
    card(img, bar, (80, 90), radius=24)
    card(img, photo, (613, 390), radius=24)
    out = DERIVED / "short-window.jpg"
    img.save(out, quality=94)
    return str(out)


def end_card():
    """the long video as the viewer will see it: its thumbnail over its title"""
    img = Image.new("RGB", (2000, 1720), c.NAVY)
    thumb = LONG / "publish/thumbnail.jpg"
    thumb = Image.open(thumb if thumb.exists() else LONG / "publish/thumb_a.jpg").convert("RGB").resize((1840, 1035), Image.LANCZOS)
    img.paste(thumb, (80, 75), c.rr_mask(1840, 1035, 40))
    title = json.loads((LONG / "episode.json").read_text())["title"]
    for k, line in enumerate(c.wrap(title, lambda s: c.text_width(s, 112, 900, 875), 1800)):
        c.text(img, line, 1000, 1230 + 135 * k, 112, c.WHITE, 900, 875)
    c.paste_rr(img, (500, 1490), (1000, 120), YELLOW, 60)
    c.text(img, "Full list on the channel", 1000, 1550, 68, c.NAVY, 800)
    out = DERIVED / "short-endcard.jpg"
    img.save(out, quality=94)
    return str(out)


def shots():
    DERIVED.mkdir(parents=True, exist_ok=True)
    for name, make in (("proof", proof), ("hand", handwriting), ("window", window), ("end_card", end_card)):
        sb.SOURCES[name] = make()
        sb.CAPS[name] = c.Still(sb.SOURCES[name])
    S, flashes = [], []

    def add(t0, src, frames=None, camera=None, **kw):
        S.append({"t0": round(t0, 3), "kind": "screen", "source": src, "frames": frames or [[0.0, 0]], "camera": camera, **kw})

    def cam(*keys):
        if len(keys) == 1:
            return [[0.0, keys[0]], [1.0, keys[0]]]
        return [[k / (len(keys) - 1), v] for k, v in enumerate(keys)]

    def tag(text, x, y, a=0.0, z=1.0, style="yellow", size=54):
        return {"text": text, "pos": [x, y], "in": a, "out": z, "style": style, "size": size}

    add(0.0, "proof", camera=cam([1000, 860, 2000], [1000, 860, 1900]))
    add(W(1, "text") - 0.1, "proof", camera=cam([1290, 800, 1380], [1300, 805, 1340]), cut=True, steady=True)  # handwriting -> text
    a, b = L(2), END(2)
    add(a, "lens", frames=[[0.0, sb.ix("lens", "photo")]], camera=cam([989, 708, 545], [989, 712, 530]), steady=True,
        highlights=[sb.hl(TIME_BOX, sb.frac(a + 0.15, a, b), 1.0)],
        tags=[tag("Written by hand", 480, 478, sb.frac(W(2, "written"), a, b), 1.0, "red", 58)])
    a, b = L(3), END(3)
    add(a, "lens", frames=[[0.0, sb.ix("lens", "photo")]], camera=cam([960, 620, 900], [968, 640, 720]))
    add(W(3, "Chrome"), "window", camera=cam([1000, 860, 2000], [1000, 800, 1860]), cut=True, steady=True,
        tags=[tag("Ctrl+O opens a photo (Mac: Cmd+O)", 482, 1250, 0.05, 1.0, "yellow", 46)])
    a, consent = L(4), W(4, "Lens") + 0.15
    add(a, "lens", frames=sb.steps("lens", a, consent, (a, "menu:target"), (W(4, "right-click") + 0.25, "menu:after"), (W(4, "choose"), "lens:pick:target")),
        camera=cam([1040, 660, 640], [1108, 650, 470], [1108, 660, 430]), cursor=True,
        highlights=[sb.hl(MENU, sb.frac(W(4, "Search", 1), a, consent), 1.0)])
    overlay, click = consent + 0.85, W(5, "click")
    add(consent, "lens", frames=[[0.0, sb.ix("lens", "lens:consent")], [0.45, sb.ix("lens", "lens:go:target")]],
        camera=cam([960, 265, 640], [960, 265, 600]), cursor=True, highlights=[sb.hl(OK_BOX, 0.45, 1.0)],
        tags=[tag("First time? Click OK", 482, 1200, 0.0, 1.0, "dark", 56)])
    drag = max(W(5, "Drag"), overlay + 0.05)
    if drag + 1.1 > click - 0.15:
        raise SystemExit(f"the drag ({drag:.2f}-{drag + 1.05:.2f}) runs into the Copy text popup at {click - 0.15:.2f}")
    add(overlay, "lens", frames=sb.drag_keys(sb.steps("lens", overlay, click, (overlay, "lens:overlay"), (drag, "box:start"), (drag + 0.25, "box:move", 0),
                                                      (drag + 0.45, "box:move", 1), (drag + 0.65, "box:move", 2), (drag + 0.85, "box:move", 3),
                                                      (drag + 1.05, "box:end"))),
        camera=cam([1150, 700, 720], [1206, 718, 450], [1206, 718, 430]), cursor=True)
    drop = TIMES[4][1] + 0.05  # the voice stops here: the music drops until "Paste"
    add(click - 0.15, "lens", frames=sb.from_popup(sb.steps("lens", click - 0.15, drop, (click - 0.15, "box:popup"), (click + 0.1, "copy:target"), (drop - 0.02, "copy:after"))),
        camera=cam([1160, 830, 500], [1125, 870, 360]), cursor=True, highlights=[sb.hl(COPY_ROW, 0.0, sb.frac(drop - 0.02, click - 0.15, drop))])
    paste = W(6, "Paste")
    add(drop, "lens", frames=sb.steps("lens", drop, paste, (drop, "note:empty"), (paste - 0.25, "note:click:target")),
        camera=cam([330, 330, 620], [280, 310, 520]), cursor=True, steady=True, tags=[tag("Ctrl+V (Mac: Cmd+V)", 700, 800, 0.0, 1.0, "dark", 52)])
    add(paste, "lens", frames=[[0.0, sb.ix("lens", "note:pasted")]], camera=cam([175, 351, 480], [150, 355, 440]), cut=True,
        tags=[tag("All 7 days", 760, 620, sb.frac(W(6, "seven"), paste, END(6)), 1.0, "green", 80)])
    flashes.append(round(paste, 3))
    a, b = L(7), END(7)
    add(a, "hand", camera=cam([1000, 860, 2000], [1000, 860, 1900]), steady=True)
    a, b = L(8), END(8)
    add(a, "proof", camera=cam([1000, 860, 1960], [1000, 860, 2000]), steady=True,
        tags=[tag("A menu?", 300, 1240, sb.frac(W(8, "menu"), a, b), 1.0, "yellow", 60),
              tag("A poster?", 660, 1240, sb.frac(W(8, "poster"), a, b), 1.0, "green", 60)])
    a, b = L(9), END(9)
    shot2, check = W(9, "screenshot"), W(9, "check")
    private = W(9, "private")
    add(a, "lens", frames=[[0.0, sb.ix("lens", "lens:consent")]], camera=cam([960, 300, 820], [960, 290, 760]))
    add(shot2, "lens", frames=[[0.0, sb.ix("lens", "lens:consent")]], camera=cam([960, 320, 520], [960, 320, 490]), cut=True, steady=True,
        highlights=[sb.hl(SENT, 0.0, 1.0)],
        tags=[tag("Sent to Google", 482, 1200, 0.0, sb.frac(private, shot2, check), "red", 60),
              tag("Skip private documents", 482, 1200, sb.frac(private, shot2, check), 1.0, "yellow", 60)])
    add(check, "hand", camera=cam([1000, 860, 2000], [1000, 860, 1900]), cut=True, steady=True,
        tags=[tag("Check the numbers", 482, 1200, 0.0, 1.0, "green", 60)])
    a = L(10)
    add(a, "end_card", camera=cam([1000, 860, 2000], [1000, 860, 1960]), highlights=[sb.hl([490, 1480, 1510, 1620], 0.3, 1.0)])
    add(max(TIMES[9][1] + 0.15, DURATION - 0.55), "proof", camera=cam([1000, 860, 2000]), cut=True)  # the loop back to frame 0
    for a, b in zip(S, S[1:]):
        a["t1"] = b["t0"]
    S[-1]["t1"] = round(DURATION, 3)
    for shot in S:
        if shot["source"] != "end_card":  # a punch-in would crop the card's words
            sb.hold(shot, 0.7)
            sb.punch(shot, every=1.4, gap=1.7, aspect=ASPECT)
    return S, flashes


def main():
    S, flashes = shots()
    used = {s.get("source") for s in S}
    headline = [{"word": w, "t": 0.0} for w in ("PHOTO", "TO", "TEXT,", "NO", "TYPING")]
    spec = {"fps": 30, "duration": round(DURATION, 3), "sources": {k: v for k, v in sb.SOURCES.items() if k in used}, "shots": S,
            "headline": headline, "badge": {"text": "Chrome · Google Lens · free", "t": 0.6}, "captions": captions(), "flashes": flashes,
            "estimate": ESTIMATE}
    c.check_shots(S, spec["duration"], tol=0.001)
    (WORK / "short_shots.json").write_text(json.dumps(spec, ensure_ascii=False, indent=1))
    print(f"{len(S)} shots, {DURATION:.1f} s ({'estimate' if ESTIMATE else 'voice'}), shot lengths:",
          [round(s["t1"] - s["t0"], 1) for s in S])


if __name__ == "__main__":
    main()
