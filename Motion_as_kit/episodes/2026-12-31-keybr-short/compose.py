"""compose.py: the whole picture of this Short, composited with PIL from REAL screenshots of keybr.com (tools/capture.py).

    PY=~/hermes-run/venv-media/bin/python
    $PY compose.py --stills 0,1.2,3.5 --out sheet.jpg            # check frames (--full: full-size PNGs into the folder --out)
    nice -n 10 $PY compose.py                                    # out/picture.mp4 (1080x1920, 30 fps, no audio)

Timings come from data/lyrics.json (word timings of the finished voice) and data/audio.json (duration). Hard cuts between beats;
everything drawn over the screenshots (headlines, rings, highlights, chips, captions, step pills, subscribe card) is our own.
The typing inside the screenshots was entered by our capture script on the real site.
"""
import argparse
import json
import math
import os
import pathlib
import subprocess
from functools import lru_cache

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

EP = pathlib.Path(__file__).resolve().parent
KIT = EP.parents[1]
FONTS = KIT / "app/public/fonts"
CAP = pathlib.Path.home() / "hermes-run/daily/runs/r20261231-0000-1/assets/cap"
W, H, FPS = 1080, 1920, 30
CX = 470                                   # centre of the Shorts safe area (x 40..900)
X0, CW = 45, 850                           # the main column

INK, INK2, BONE = (29, 20, 51), (44, 33, 72), (247, 241, 227)
LIME, PINK, CYAN = (198, 244, 90), (255, 111, 168), (94, 211, 243)
WHITE, GREY = (255, 255, 255), (167, 159, 194)
CREAM_SITE = (244, 240, 239)               # keybr's own page background
RED = (255, 0, 51)                         # YouTube's button red
RADIUS = 36

Image.MAX_IMAGE_PIXELS = None
ST = json.loads((CAP / "static.json").read_text())
KEYS = json.loads((CAP / "keys.json").read_text())
UN = json.loads((CAP / "unlock.json").read_text())
WK = json.loads((CAP / "weak.json").read_text())


@lru_cache(maxsize=256)
def font(weight=900, size=60, width=1000):
    return ImageFont.truetype(str(FONTS / f"Archivo-w{width}-{weight}.ttf"), size)


@lru_cache(maxsize=None)
def img(tag):
    return Image.open(CAP / f"{tag}.jpg").convert("RGB")


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def ease_out(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_io(x):
    x = clamp(x)
    return 4 * x * x * x if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def back_out(x, s=1.7):
    x = clamp(x) - 1
    return max(0.0, x * x * ((s + 1) * x + s) + 1)


def lerp(a, b, k):
    return a + (b - a) * k


def snap(t):
    return math.floor(t * FPS) / FPS


# ------------------------------------------------------------------ the voice timeline
def placeholder_voice():
    """rough word timings from script.json, only for layout stills before the voice exists (PLACEHOLDER_VOICE=1)"""
    t, out = 0.12, []
    for line in json.loads((EP / "script.json").read_text())["lines"]:
        ws = []
        for w in line["text"].split():
            ws.append({"w": w, "start": t, "end": t + 0.26})
            t += 0.29
        out.append({"words": ws, "start": ws[0]["start"], "end": ws[-1]["end"]})
        t += line.get("pause_after", 0.36)
    return out, t + 0.6


if os.environ.get("PLACEHOLDER_VOICE"):
    LY, DUR = placeholder_voice()
else:
    LY = json.loads((EP / "data" / "lyrics.json").read_text())["lines"]
    DUR = float(json.loads((EP / "data" / "audio.json").read_text())["duration"])
NFRAMES = round(DUR * FPS)


def key(w):
    return "".join(c for c in w.lower() if c.isalnum())


def word_t(i, word, end=False):
    return [x for x in LY[i]["words"] if key(x["w"]) == key(word)][0]["end" if end else "start"]


def cut(i):
    """the picture changes a moment before line i starts"""
    return max(0.0, snap(LY[i]["start"] - 0.14))


def on(i, word, lead=0.12):
    return snap(word_t(i, word) - lead)


T = {"b1": cut(1), "b2": cut(2), "b3": cut(3), "b4": cut(4), "b5": cut(5), "b6": snap(word_t(5, "few", end=True) + 0.04),
     "b6b": on(6, "every"), "b7": on(7, "Get"), "b8": cut(8), "b8b": on(8, "you", 0.32), "b9": cut(9), "loop": snap(DUR - 0.27)}
REVEAL = snap(LY[6]["start"] + 0.07)        # the R turns orange and SLOWEST lands, just after the music drop (episode.json music.drop)
SUB_AT = snap(T["loop"] - 1.5)              # the subscribe card: 1.5 s, no more (storylab TS4)
ORDER = ["b0", "b1", "b2", "b3", "b4", "b5", "b6", "b6b", "b7", "b8", "b8b", "b9", "loop"]
BEATS = [(n, T.get(n, 0.0)) for n in ORDER]
BG = {"b0": LIME, "b1": INK, "b2": BONE, "b3": PINK, "b4": INK2, "b5": LIME, "b6": PINK, "b6b": INK, "b7": BONE, "b8": CYAN,
      "b8b": INK, "b9": LIME, "loop": LIME}


def beat_at(t):
    k = 0
    for i, (_, t0) in enumerate(BEATS):
        if t >= t0 - 1e-6:
            k = i
    return k


def beat_span(name):
    i = ORDER.index(name)
    t1 = BEATS[i + 1][1] if i + 1 < len(BEATS) else DUR
    return BEATS[i][1], t1


# ------------------------------------------------------------------ drawing helpers
@lru_cache(maxsize=64)
def rounded_mask(w, h, r):
    m = Image.new("L", (w * 2, h * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * 2 - 1, h * 2 - 1], r * 2, fill=255)
    return m.resize((w, h), Image.LANCZOS)


@lru_cache(maxsize=64)
def shadow(w, h, r=RADIUS, blur=30, alpha=120):
    pad = blur * 2
    s = Image.new("L", (w + pad * 2, h + pad * 2), 0)
    ImageDraw.Draw(s).rounded_rectangle([pad, pad, pad + w, pad + h], r, fill=alpha)
    out = Image.new("RGBA", s.size, (10, 6, 22, 0))
    out.putalpha(s.filter(ImageFilter.GaussianBlur(blur)))
    return out


def paste_rgba(dst, src, xy, alpha=1.0):
    if alpha <= 0:
        return
    x, y = int(round(xy[0])), int(round(xy[1]))
    mask = src.getchannel("A")
    if alpha < 1:
        mask = mask.point(lambda v: int(v * alpha))
    if dst.mode == "RGBA":
        lay = src.copy()
        lay.putalpha(mask)
        dst.alpha_composite(lay, (max(0, x), max(0, y)), (max(0, -x), max(0, -y)))
    else:
        dst.paste(src, (x, y), mask)


@lru_cache(maxsize=256)
def text_layer(s, f, fill, pad=20):
    bb = f.getbbox(s)
    lay = Image.new("RGBA", (bb[2] - bb[0] + pad * 2, bb[3] - bb[1] + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(lay).text((pad - bb[0], pad - bb[1]), s, font=f, fill=fill)
    return lay


def place_center(dst, layer, cx, cy, scale=1.0, angle=0.0, alpha=1.0):
    if scale <= 0 or alpha <= 0:
        return
    if scale != 1.0:
        layer = layer.resize((max(1, round(layer.width * scale)), max(1, round(layer.height * scale))), Image.LANCZOS)
    if angle:
        layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
    paste_rgba(dst, layer, (cx - layer.width / 2, cy - layer.height / 2), alpha)


def fit(s, weight, size, maxw, width=1000):
    f = font(weight, size, width)
    while f.getlength(s) > maxw and size > 20:
        size -= 2
        f = font(weight, size, width)
    return f


def pill(s, f, fg, bg, padx=28, pady=16, border=None):
    asc = f.getbbox("H")
    w = int(f.getlength(s)) + padx * 2
    h = asc[3] - asc[1] + pady * 2
    lay = Image.new("RGBA", (w + 12, h + 12), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([6, 6, 6 + w, 6 + h], h / 2, fill=bg + (255,), outline=(border + (255,)) if border else None,
                        width=6 if border else 0)
    d.text((6 + padx, 6 + pady - asc[1]), s, font=f, fill=fg + (255,))
    return lay


def card(frame, content, y, x=None, u=None, border=INK, push=0.0, zoom=0.03):
    """a screenshot in a rounded card with a shadow and a border; x defaults to centred on CX; u = seconds since it appeared;
    push 0..1 = a slow camera push (3 % unless zoom says more) over the beat. Returns (centre x, centre y, scale) for overlays."""
    w, h = content.size
    x = CX - w / 2 if x is None else x
    face = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    face.paste(content, (0, 0), rounded_mask(w, h, RADIUS))
    line = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(line).rounded_rectangle([0, 0, w - 1, h - 1], RADIUS, outline=border + (255,), width=9)
    face.alpha_composite(line)
    dy, sc = 0.0, 1.0
    if u is not None:
        k = back_out(clamp(u / 0.22))
        dy, sc = 46 * (1 - k), 0.93 + 0.07 * k
    sc *= 1 + zoom * clamp(push)
    cx, cy = x + w / 2, y + h / 2 + dy
    place_center(frame, shadow(w, h), cx, cy + 18, sc)
    place_center(frame, face, cx, cy, sc)
    return cx, cy, sc


def shot_crop(tag, box_css, origin_css, dsf, width):
    """the part box_css = (x, y, w, h) (page CSS px) of capture `tag` (whose top-left is origin_css), resized to `width` px"""
    x, y, w, h = box_css
    ox, oy = origin_css
    src = img(tag)
    w, h = min(w, src.width / dsf), min(h, src.height / dsf)
    bx = (clamp(x - ox, 0, max(0.0, src.width / dsf - w)) * dsf, clamp(y - oy, 0, max(0.0, src.height / dsf - h)) * dsf)
    height = round(width * h / w)
    return src.resize((width, height), Image.LANCZOS, box=(bx[0], bx[1], min(src.width, bx[0] + w * dsf), min(src.height, bx[1] + h * dsf)))


def headline(frame, lines, t_in, t, top=250, gap=16):
    """big centred lines [(text, size, colour, band colour or None)], popping in one after the other (all present at t_in)"""
    y = top
    for i, (s, size, color, band) in enumerate(lines):
        f = fit(s, 900, size, 820 if band is None else 790, 875)
        lay = text_layer(s, f, color)
        h = lay.height - 40
        k = 1.0 if t_in is None else clamp((t - t_in + 1.5 / FPS - 0.05 * i) / 0.18)
        if k > 0:
            sc = 0.75 + 0.25 * back_out(k)
            if band is not None:
                bw, bh = lay.width - 40 + 56, h + 44
                bl = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
                ImageDraw.Draw(bl).rounded_rectangle([0, 0, bw - 1, bh - 1], 30, fill=band + (255,))
                bl.alpha_composite(lay, (8, 2))
                place_center(frame, bl, CX, y + h / 2 + 30, sc)
                y += 42
            else:
                place_center(frame, lay, CX, y + h / 2, sc)
        y += h + max(gap, int(0.16 * f.size))
    return y


def ring(frame, cx, cy, r, color, width=12, alpha=1.0):
    if alpha <= 0 or r <= 0:
        return
    pad = width + 4
    lay = Image.new("RGBA", (int(2 * r + 2 * pad), int(2 * r + 2 * pad)), (0, 0, 0, 0))
    ImageDraw.Draw(lay).ellipse([pad, pad, pad + 2 * r, pad + 2 * r], outline=color + (255,), width=width)
    paste_rgba(frame, lay, (cx - r - pad, cy - r - pad), alpha)


def brand_pill(frame, y, dark_bg):
    lay = pill("keybr.com  ·  FREE", font(900, 40), INK if dark_bg else WHITE, BONE if dark_bg else INK)
    place_center(frame, lay, CX, y)


def steps(frame, t, dark):
    """1 HANDS, 2 TYPE, 3 LEVEL UP: later steps stay greyed out until their beat"""
    if t < T["b3"] or t >= T["b8"]:
        return
    items = [("1 HANDS", T["b3"]), ("2 TYPE", T["b4"]), ("3 LEVEL UP", T["b5"])]
    current = sum(1 for _, t0 in items if t >= t0) - 1
    bw, bh, gap = 266, 72, 14
    x = CX - (bw * 3 + gap * 2) / 2
    for i, (label, t0) in enumerate(items):
        lay = Image.new("RGBA", (bw + 10, bh + 10), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        shown = t >= t0
        here = (LIME, INK) if dark else (INK, LIME)
        fill, ink = here if i == current else (WHITE, INK) if shown else (((70, 58, 100), (178, 168, 210)) if dark else ((216, 210, 226), (104, 90, 142)))
        d.rounded_rectangle([5, 5, 5 + bw, 5 + bh], bh / 2, fill=fill + (255,), outline=INK + (255,), width=5)
        d.text((5 + bw / 2, 5 + bh / 2), label, font=font(900, 40), fill=ink, anchor="mm")
        u = clamp((t - t0) / 0.3) if shown else 1.0
        place_center(frame, lay, x + bw / 2, 165, 1 + 0.08 * math.sin(math.pi * u) if shown and u < 1 else 1.0)
        x += bw + gap


# ------------------------------------------------------------------ captions
CHUNKS = [
    ["Looking down", "to type?", "You can't see", "your typos."],
    ["Know why", "F and J have", "bumps?"],
    ["It's not about", "those two", "letters."],
    ["They park", "your whole", "hand,", "no peeking."],
    ["But which", "letter", "is slowing", "you down?"],
    ["keybr dot com", "times each", "one,", "starting with", "a few."],
    ["The letter", "holding you", "back", "goes into", "every word."],
    ["Think you're", "done?", "Get faster,", "and it adds", "more letters."],
    ["Free,", "with ads.", "You need a", "real", "keyboard."],
    ["Type one", "lesson.", "Which letter", "does it pick?"],
]
SHOW = {"keybr dot com": ["keybr.com"]}   # the site's name as it is written
KEY = {"type", "typos", "bumps", "letters", "park", "hand", "peeking", "slowing", "keybrcom", "times", "few", "holding", "every",
       "faster", "more", "free", "keyboard", "lesson", "pick"}


def caption_plan():
    plan = []
    for i, line in enumerate(LY):
        words = line["words"]
        j = 0
        for ch in CHUNKS[i]:
            n = len(ch.split())
            part = words[j:j + n]
            assert [key(w["w"]) for w in part] == [key(x) for x in ch.split()], (i, ch, [w["w"] for w in part])
            j += n
            tokens = SHOW.get(ch, ch.split())
            starts = [w["start"] for w in part] if len(tokens) == len(part) else [part[0]["start"]] * len(tokens)
            plan.append([part[0]["start"] - 0.04, part[-1]["end"], tokens, i, starts])
        assert j == len(words), (i, "chunks do not cover the line")
    for a, b in zip(plan, plan[1:]):
        said = a[1]
        a[1] = min([b[0], said + 0.6] + [t_ for _, t_ in BEATS if t_ >= said])   # never carry spoken words into the next picture
    plan[-1][1] = T["loop"]
    return plan


PLAN = caption_plan()
NO_CAPTIONS = {"b0", "b8"}   # the screen already shows these words; a second copy would only clutter (RUNBOOK 19 P38)


def typed_words(frame, text, t, t0, t1, y, color):
    """text (lines split by a newline) typed word by word (never half a word) over [t0, t1], with a blinking caret, centred at y"""
    lines = [ln.split() for ln in text.split("\n")]
    total = sum(len(ln) for ln in lines)
    n = int(clamp((t - t0) / (t1 - t0)) * (total - 1) + 1e-6) + 1 if t >= t0 else 0
    if n <= 0:
        return
    f = min((fit(" ".join(ln), 900, 84, 820, 875) for ln in lines), key=lambda f_: f_.size)
    lh = int(f.size * 1.12)
    done = 0
    for k, ln in enumerate(lines):
        take = max(0, min(len(ln), n - done))
        done += len(ln)
        if not take:
            continue
        full = f.getlength(" ".join(ln))
        shown = " ".join(ln[:take])
        lay = Image.new("RGBA", (int(full) + 80, lh + 40), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        d.text((20, (lh + 40) // 2), shown, font=f, fill=color + (255,), anchor="lm")
        last = n <= done
        if last and (int(t * 2.5) % 2 == 0 or n < total):
            x = 20 + f.getlength(shown) + 10
            d.rectangle([x, 20, x + 10, lh + 16], fill=color + (255,))
        place_center(frame, lay, CX + 10, y + (k - (len(lines) - 1) / 2) * lh)


def captions(frame, t, bg):
    """one zone, built word by word as spoken (word positions come from the whole chunk, so nothing slides), key word boxed"""
    for t0, t1, tokens, _, starts in PLAN:
        if not (t0 <= t < t1):
            continue
        if ORDER[beat_at(t0 + 0.05)] in NO_CAPTIONS:   # its words were on screen in that beat: do not carry it over
            return
        dark = sum(bg) / 3 < 100
        upper = [w.upper() for w in tokens]
        hi = {next((i for i, w in enumerate(tokens) if key(w) in KEY), -1)}
        size = 88
        while True:
            f = font(900, size)
            space = f.getlength(" ")
            widths = [f.getlength(w) + (40 if i in hi else 0) for i, w in enumerate(upper)]
            total = sum(widths) + space * (len(upper) - 1)
            if total <= 830:
                break
            size -= 4
        asc = f.getbbox("H")
        ch = asc[3] - asc[1]
        lay = Image.new("RGBA", (int(total) + 80, ch + 90), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        x, y = 40, 40
        col = WHITE if dark else INK
        for i, w in enumerate(upper):
            if t < starts[i] - 0.04:                            # not spoken yet: a faint ghost keeps the chunk centred
                d.text((x + (20 if i in hi else 0), y - asc[1]), w, font=f, fill=col + (80,))
            elif i in hi:
                pill_col = LIME if dark else INK
                d.rounded_rectangle([x, y - 24, x + widths[i], y + ch + 24], 22, fill=pill_col + (255,))
                d.text((x + 20, y - asc[1]), w, font=f, fill=(INK if dark else WHITE) + (255,))
            else:
                d.text((x, y - asc[1]), w, font=f, fill=col + (255,))
            x += widths[i] + space
        k = clamp((t - t0) / 0.12)
        place_center(frame, lay, CX, 1385, 0.86 + 0.14 * back_out(k))
        return


# ------------------------------------------------------------------ the subscribe card (the channel's, as in app/src/scenes/_subscribe.ts)
def bez(p0, p1, p2, p3, n=24):
    out = []
    for i in range(n + 1):
        u = i / n
        v = 1 - u
        out.append((v ** 3 * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u ** 3 * p3[0],
                    v ** 3 * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u ** 3 * p3[1]))
    return out


def avatar(lay, x, y, r, S):
    grad = Image.new("RGB", (int(2 * r * S), int(2 * r * S)))
    gd = ImageDraw.Draw(grad)
    a, b = (255, 178, 58), (242, 58, 29)
    for row in range(grad.height):
        k = row / max(1, grad.height - 1)
        gd.line([(0, row), (grad.width, row)], fill=tuple(round(lerp(a[c], b[c], k)) for c in range(3)))
    m = Image.new("L", grad.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, grad.width - 1, grad.height - 1], fill=255)
    lay.paste(grad, (int((x - r) * S), int((y - r) * S)), m)
    d = ImageDraw.Draw(lay)

    def P(dx, dy):
        return ((x + dx * r) * S, (y + dy * r) * S)

    path = bez(P(0, .62), P(-.5, .6), P(-.58, .05), P(-.22, -.22))
    path += bez(P(-.22, -.22), P(-.2, .02), P(-.06, .08), P(-.02, -.05))
    path += bez(P(-.02, -.05), P(-.12, -.35), P(.02, -.55), P(.12, -.68))
    path += bez(P(.12, -.68), P(.16, -.38), P(.52, -.18), P(.44, .22))
    path += bez(P(.44, .22), P(.4, .5), P(.22, .62), P(0, .62))
    d.polygon(path, fill=(255, 255, 255))
    d.ellipse([*P(.02 - .16, .34 - .24), *P(.02 + .16, .34 + .24)], fill=(242, 58, 29))


def bell(d, x, y, r, filled, S):
    def P(dx, dy):
        return ((x + dx * r) * S, (y + dy * r) * S)

    pts = [P(-.75, .45)] + bez(P(-.75, .45), P(-.62, .25), P(-.62, .25), P(-.62, -.05), 8) + bez(P(-.62, -.05), P(-.62, -.72), P(-.3, -.78), P(0, -.78), 12)
    pts += bez(P(0, -.78), P(.3, -.78), P(.62, -.72), P(.62, -.05), 12) + bez(P(.62, -.05), P(.62, .25), P(.62, .25), P(.75, .45), 8)
    col = (15, 15, 15)
    if filled:
        d.polygon(pts, fill=col)
    d.line(pts + [pts[0]], fill=col, width=int(r * .16 * S), joint="curve")
    d.ellipse([*P(-.17, .45), *P(.17, .79)], fill=col)


def subscribe(frame, t, t0, cx, cy, s=0.92):
    tt = t - t0
    if tt < 0:
        return
    S = 2
    Wc, Hc, pad = 860, 172, 90
    lay = Image.new("RGBA", ((Wc + 2 * pad) * S, (Hc + 2 * pad) * S), (0, 0, 0, 0))
    ox, oy = pad + Wc / 2, pad + Hc / 2
    sh = Image.new("L", lay.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([(ox - Wc / 2) * S, (oy - Hc / 2 + 14) * S, (ox + Wc / 2) * S, (oy + Hc / 2 + 14) * S], Hc / 2 * S, fill=90)
    shl = Image.new("RGBA", lay.size, (0, 0, 0, 0))
    shl.putalpha(sh.filter(ImageFilter.GaussianBlur(20 * S)))
    lay.alpha_composite(shl)
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([(ox - Wc / 2) * S, (oy - Hc / 2) * S, (ox + Wc / 2) * S, (oy + Hc / 2) * S], Hc / 2 * S, fill=(255, 255, 255, 255),
                        outline=INK + (255,), width=3 * S)
    avatar(lay, ox - Wc / 2 + 92, oy, 60, S)
    d = ImageDraw.Draw(lay)
    d.text(((ox - Wc / 2 + 176) * S, (oy - 6) * S), "Tool Man", font=font(900, 44 * S), fill=(15, 15, 15), anchor="ls")
    d.text(((ox - Wc / 2 + 178) * S, (oy + 36) * S), "@tooladay", font=font(500, 26 * S), fill=(96, 96, 96), anchor="ls")
    click1, click2 = 0.5, 0.95
    done = tt >= click1
    press1 = clamp(1 - abs(tt - click1 - 0.03) / 0.09) if click1 - 0.06 < tt < click1 + 0.12 else 0
    fb = font(900, 30 * S)
    label = "SUBSCRIBED" if done else "SUBSCRIBE"
    bw = max(fb.getlength("SUBSCRIBED"), fb.getlength("SUBSCRIBE")) / S + 64 + (34 if done else 0)
    bx, by, bh = ox + Wc / 2 - 130 - bw, oy - 34, 68
    shrink = 1 - 0.06 * press1
    bcx = bx + bw / 2
    d.rounded_rectangle([(bcx - bw / 2 * shrink) * S, (oy - bh / 2 * shrink) * S, (bcx + bw / 2 * shrink) * S, (oy + bh / 2 * shrink) * S],
                        bh / 2 * S, fill=(232, 232, 232) if done else RED)
    d.text(((bcx + (14 if done else 0)) * S, oy * S), label, font=fb, fill=(15, 15, 15) if done else (255, 255, 255), anchor="mm")
    if done:
        x0 = bx + 34
        d.line([((x0 - 9) * S, oy * S), ((x0 - 2) * S, (oy + 8) * S), ((x0 + 11) * S, (oy - 9) * S)], fill=(15, 15, 15), width=5 * S, joint="curve")
    bx_bell = ox + Wc / 2 - 80
    bell(d, bx_bell, oy + 2, 30, tt > click2, S)
    p0 = (ox + Wc / 2 + 40, oy + Hc / 2 + 70)
    p1 = (bx + bw * 0.6, oy + 8)
    p2 = (bx_bell + 4, oy + 10)
    cxp, cyp = p0
    if 0.12 <= tt < 0.68:
        k = ease_io((tt - 0.12) / 0.34)
        cxp, cyp = lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k)
    elif tt >= 0.68:
        k = ease_io((tt - 0.66) / 0.24)
        cxp, cyp = lerp(p1[0], p2[0], k), lerp(p1[1], p2[1], k)
    leave = clamp((tt - 1.5) / 0.35)
    if tt > 0.1 and leave < 1:
        press = max(press1, clamp(1 - abs(tt - click2 - 0.03) / 0.09) if click2 - 0.06 < tt < click2 + 0.12 else 0)
        sc = 1.15 * (1 - 0.12 * press)
        pts = [(0, 0), (0, 52), (13, 40), (23, 61), (32, 57), (22, 36), (40, 36)]
        cur = [((cxp + leave * 160 + px * sc) * S, (cyp + leave * 120 + py * sc) * S) for px, py in pts]
        d.polygon(cur, fill=(255, 255, 255, int(255 * (1 - leave))))
        d.line(cur + [cur[0]], fill=(17, 17, 17, int(255 * (1 - leave))), width=3 * S, joint="curve")
    lay = lay.resize((lay.width // S, lay.height // S), Image.LANCZOS)
    rise = back_out(clamp(tt / 0.36), 1.3)
    place_center(frame, lay, cx, cy + (1 - rise) * 120, s, 0, clamp(tt / 0.12 + 0.3))


# ------------------------------------------------------------------ the real screens
STATIC_KB = ST["clips"]["kb_static"]
SKEYS = ST["rects"]["keys"]


def kb_zoom(width, css):
    """the part css = (x, y, w, h) of the static keyboard shot, `width` px wide -> (image, scale css->px)"""
    im = shot_crop("kb_static", css, STATIC_KB[:2], ST["dsf"], width)
    return im, width / css[2]


def bump_ring(frame, cx, cy, r):
    """a dark ring inside a light one, so it reads on any key colour"""
    ring(frame, cx, cy, r + 9, BONE, 10)
    ring(frame, cx, cy, r, INK, 17)


TY = json.loads((CAP / "typo.json").read_text())
TY_WORDS = TY["words"][:9]
TY_ROWS = (3, 2, 3)            # words per big row of the hook card
_TYTXT = " ".join(TY_WORDS) + " "
_TYLET = [i for i, c in enumerate(_TYTXT) if c != " "]
TY_WRONG = [_TYLET[k] for k in (2, 7, 12, 20, 27)]   # the letters tools/capture.py mistyped first
TY_WRONG_FRAMES = [i for i, f in enumerate(TY["frames"]) if f["wrong"]]
TY_FIRST = TY_WRONG_FRAMES[0] + 3                    # frame 0 already shows a typo
TY_SPAN = 1.4                                        # seconds to type the rest of the card


def ty_ring_at(n):
    """the n-th red ring: from 0.3 s, 0.2 s apart, never before its letter has been typed"""
    typed = max(0, TY_WRONG_FRAMES[n] - TY_FIRST) / (len(TY["frames"]) - 1 - TY_FIRST) * TY_SPAN
    return max(0.3 + 0.2 * n, typed + 0.05)


def typo_card(frame, t, y=545, scale=0.85):
    """the real practice text (its first eight words cropped into three big rows), typed through, keybr's own red typo marks"""
    frames = TY["frames"]
    k = clamp(t / TY_SPAN)
    src = img(frames[TY_FIRST + int(k * (len(frames) - 1 - TY_FIRST) + 1e-6)]["file"])
    dsf, (ox, oy) = TY["dsf"], TY["clip"][:2]
    ch = TY["chars"]
    spans, a, w0 = [], 0, 0
    for n in TY_ROWS:
        row = " ".join(TY_WORDS[w0:w0 + n])
        spans.append((a, a + len(row) - 1))
        a += len(row) + 1
        w0 += n
    crops = []
    for a, b in spans:
        x0, x1 = ch[a][1] - ox, ch[b][1] + ch[b][3] - ox           # no margin: a margin caught slices of the cursor underline
        y0 = ch[a][2] - oy - 5
        box = (x0 * dsf, y0 * dsf, x1 * dsf, (y0 + 36) * dsf)
        crops.append(src.resize((round((x1 - x0) * dsf * scale), round(36 * dsf * scale)), Image.LANCZOS, box=box))
    pad, gap = 34, 6
    cw = max(c.width for c in crops) + 2 * pad
    hh = sum(c.height for c in crops) + gap * (len(crops) - 1) + 2 * pad
    content = Image.new("RGB", (cw, hh), CREAM_SITE)
    tops, yy = [], pad
    for c in crops:
        content.paste(c, (pad, yy))
        tops.append(yy)
        yy += c.height + gap
    cx, cy, sc = card(frame, content, y, border=INK, push=t / 2.5)
    n_ = 0
    for i in TY_WRONG:
        row = next((r for r, (a, b) in enumerate(spans) if a <= i <= b), None)
        if row is None:
            continue
        a = spans[row][0]
        ix = pad + (ch[i][1] - ch[a][1] + ch[i][3] / 2) * dsf * scale
        iy = tops[row] + (ch[i][2] - ch[a][2] + 5 + ch[i][4] / 2) * dsf * scale
        u = clamp((t - ty_ring_at(n_)) / 0.2)
        n_ += 1
        if u > 0:
            slam = 1.6 - 0.6 * ease_out(u)
            ring(frame, cx + (ix - cw / 2) * sc, cy + (iy - hh / 2) * sc, 40 * slam * sc, RED, 9, clamp(u * 2))
    return y + hh


SLOW = (255, 150, 50)                       # the orange of the slow letter (keybr paints its worst keys orange to red)


def key_box():
    """the letter block and space bar, in page CSS px (the same crop kb_of makes of the typing screenshots)"""
    k = SKEYS
    q, p, sp = k["Q"], k["P"], k["Space"]
    return (q[0] - 5, q[1] - 5, p[0] + p[2] - q[0] + 10, sp[1] + sp[3] - q[1] + 10)


def bumps_box():
    """the close-up round F and J, in page CSS px"""
    f_, j_ = SKEYS["F"], SKEYS["J"]
    return (f_[0] - 14, f_[1] - 35, j_[0] + 46 - f_[0] + 14, f_[3] + 70)


def hook_keys(frame, t, y, width=720):
    """under the typo card: the on-screen keyboard (keybr's own colours) with the F and J bumps ringed, and R ringed in orange
    as the promise 'your slowest key'"""
    css = key_box()
    content, s = kb_zoom(width, css)
    cx, cy, sc = card(frame, content, y, push=t / 2.5)

    def centre(letter):
        r = SKEYS[letter]
        return (cx + ((r[0] + r[2] / 2 - css[0]) * s - content.width / 2) * sc,
                cy + ((r[1] + r[3] / 2 - css[1]) * s - content.height / 2) * sc)

    kw = SKEYS["F"][2] * s
    for letter in ("F", "J"):
        px, py = centre(letter)
        rad = kw * 0.58 * (1 + 0.08 * math.sin(t * 2 * math.pi * 1.3))
        ring(frame, px, py, rad + 4, BONE, 4)
        ring(frame, px, py, rad, INK, 9)
    if t >= 0.6:                                       # the key shape lit round R (not a ring: the F ring sits just below)
        px, py = centre("R")
        a, half = clamp((t - 0.6) / 0.15), kw / 2 * sc + 4
        lay = Image.new("RGBA", (int(2 * half + 20), int(2 * half + 20)), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        d.rounded_rectangle([7, 7, 13 + 2 * half, 13 + 2 * half], 14, outline=INK + (255,), width=12)
        d.rounded_rectangle([10, 10, 10 + 2 * half, 10 + 2 * half], 11, outline=SLOW + (255,), width=7)
        place_center(frame, lay, px, py, alpha=a)
    sticker(frame, "SLOWEST KEY?", cx, y + content.height - 48, t, 0.6, -3, INK, SLOW, 44)


ZONES_F, ZONES_J = (0.363, 0.557), (0.546, 0.557)     # the index fingertips on F and J, as fractions of zones.jpg


def zones_crop(k, width=850):
    """the help page's hands-on-keyboard figure (below its caption), cropped to the two index fingers; k = 0 wider .. 1 tight.
    Returns (image, the crop box in zones.jpg px)"""
    zones = img("zones")
    fw, fh = zones.size
    x0, y0, x1, y1 = 0.19 * fw, 0.2 * fh, 0.73 * fw, fh - 10
    grow = lerp(1.2, 1.0, k)
    w, h = (x1 - x0) * grow, (y1 - y0) * grow
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    top = clamp(cy - h / 2, 0.15 * fh, max(0.15 * fh, fh - h))
    left = clamp(cx - w / 2, 0, fw - w)
    box = (left, top, left + w, min(fh, top + h))
    return zones.resize((width, round(width * (box[3] - box[1]) / w)), Image.LANCZOS, box=box), box


def key_frame(t, t0, t1, first, last):
    """which keystroke screenshot shows at t when keys first..last are typed evenly over [t0, t1] (held 60 %, then released)"""
    n = last - first
    u = clamp((t - t0) / max(1e-6, t1 - t0), 0, 0.9999) * n
    i = first + int(u)
    held = (u - int(u)) < 0.6
    return i, f"key_{i:02d}_{'d' if held else 'u'}"


def kb_of(tag, width):
    """the letter block and space bar of a practice-region screenshot (number row and Tab / Shift cut: bigger keys on a phone)"""
    k = KEYS["rects"]["keys"]
    q, p, sp = k["Q"], k["P"], k["Space"]
    box = (q[0] - 5, q[1] - 5, p[0] + p[2] - q[0] + 10, sp[1] + sp[3] - q[1] + 10)
    return shot_crop(tag, box, KEYS["region"][:2], KEYS["dsf"], width)


@lru_cache(maxsize=8)
def side_fade(w, h, edge=64):
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    for i in range(edge):
        a = int(255 * (1 - i / edge) ** 1.4)
        d.line([(i, 0), (i, h)], fill=a)
        d.line([(w - 1 - i, 0), (w - 1 - i, h)], fill=a)
    return m


def text_window(tag, i, width, wcss=330):
    """two text lines of a practice-region screenshot around the cursor at keystroke i, the cut words faded at both sides"""
    chars = KEYS["chars"]
    c = chars[min(i + 1, len(chars) - 1)]
    tr = KEYS["rects"]["text"]
    cx = c[1] + c[3] / 2
    x = clamp(cx - wcss * 0.4, tr[0] - 4, tr[0] + tr[2] - wcss + 4)
    out = shot_crop(tag, (x, tr[1] - 3, wcss, tr[3] + 6), KEYS["region"][:2], KEYS["dsf"], width)
    out.paste(Image.new("RGB", out.size, CREAM_SITE), (0, 0), side_fade(*out.size))
    return out


def strip_tile(tag, rects, k, size):
    """the k-th letter tile of a strip screenshot, size x size px"""
    r = rects["letters"][k][1]
    dsf = UN["dsf"]
    ox, oy = (rects["strip"][0] - 12, rects["strip"][1] - 12)
    box = ((r[0] - ox + 0.75) * dsf, (r[1] - oy + 0.75) * dsf, (r[0] - ox + r[2] - 0.75) * dsf, (r[1] - oy + r[3] - 0.75) * dsf)
    return img(tag).resize((size, size), Image.LANCZOS, box=box)


def strip_rows(tag, rects, width, ncols=6, rows=2, current=None):
    """the first ncols*rows letter tiles of a strip screenshot, re-flowed into rows for a phone screen; the site's current-letter
    box is redrawn round that tile (its own outline is cut off with the tile's edge)"""
    gap = 14
    tile = (width - gap * (ncols - 1)) // ncols
    out = Image.new("RGB", (width, tile * rows + gap * (rows - 1)), CREAM_SITE)
    d = ImageDraw.Draw(out)
    for k, (letter, _) in enumerate(rects["letters"][:ncols * rows]):
        x, y = (k % ncols) * (tile + gap), (k // ncols) * (tile + gap)
        out.paste(strip_tile(tag, rects, k, tile), (x, y))
        if letter == current:
            d.rectangle([x, y, x + tile - 1, y + tile - 1], outline=INK, width=9)
    return out


def padded(content, pad=22):
    out = Image.new("RGB", (content.width + 2 * pad, content.height + 2 * pad), CREAM_SITE)
    out.paste(content, (pad, pad))
    return out


def sticker(frame, text, cx, cy, t, at, angle, fg=INK, bg=LIME, size=74):
    if t < at:
        return
    lay = pill(text, font(900, size), fg, bg, 36, 30, border=BONE if bg != BONE else INK)
    place_center(frame, lay, cx, cy, 0.7 + 0.3 * back_out(clamp((t - at) / 0.25)), angle)


def typing_cards(frame, t, t0, t1, first, last, wcss, y_text, y_kb, border):
    """the real typing: the text window round the cursor over the on-screen keyboard, keys first..last over [t0, t1]"""
    i, tag = key_frame(t, t0, t1, first, last)
    u = t - t0
    push = u / max(1e-6, t1 - t0)
    card(frame, text_window(tag, i, 850, wcss=wcss), y_text, u=u, border=border, push=push)
    card(frame, kb_of(tag, 850), y_kb, u=u - 0.05, border=border, push=push)


def weak_words(frame, u, span, y):
    """the R lesson: the first words of the real text board, each r tinted in turn"""
    tc = WK["text_clip"]
    tr = WK["rects"]["text"]
    cw = WK["r_rects"][0][2]                                   # the board is monospaced: end the crop on a word boundary
    chars = 0
    for w_ in WK["words"]:
        if chars and chars + 1 + len(w_) > 19:
            break
        chars += (1 if chars else 0) + len(w_)
    wcss = 6 + chars * cw + 3
    content = shot_crop("weak_text", (tr[0] - 6, tc[1] + 4, wcss, tc[3] - 8), tc[:2], WK["dsf"], 850)
    s = 850 / wcss
    lay = Image.new("RGB", content.size, WHITE)
    d = ImageDraw.Draw(lay)
    shown = [rr for rr in WK["r_rects"] if rr[0] - (tr[0] - 6) + rr[2] <= wcss]
    k = ease_io(clamp((u - 0.1) / min(0.5, span * 0.7))) * len(shown)
    for j, rr in enumerate(shown):
        if j < k:
            x0, y0 = (rr[0] - (tr[0] - 6)) * s, (rr[1] - (tc[1] + 4)) * s
            d.rounded_rectangle([x0, y0, x0 + rr[2] * s, y0 + rr[3] * s], 8, fill=LIME)
    card(frame, ImageChops.multiply(content, lay), y, u=u, border=LIME, push=u / max(1e-6, span))


START_TILES = 6                              # keybr's first letters: E N I A R L
GRID_Y, WEAK_Y = 590, 580                    # card tops of the start grid and of the weak-letter grid


def paste_scaled(dst, face, x, y, sx, sy):
    """face (w x h) centred on the w x h cell at (x, y), scaled sx by sy"""
    w, h = max(1, round(face.width * sx)), max(1, round(face.height * sy))
    dst.paste(face.resize((w, h), Image.LANCZOS), (round(x + (face.width - w) / 2), round(y + (face.height - h) / 2)))


def tint(face, colour):
    return ImageChops.multiply(face, Image.new("RGB", face.size, colour))


def six_letters(t, u):
    """the start grid: the six letters keybr starts with light up one by one as it times them; the locked ones fade back"""
    tile = (726 - 3 * 14) // 4
    content = padded(strip_rows("strip_00", UN["rects"], 726, ncols=4, rows=3))
    d = ImageDraw.Draw(content)
    t_first, t_all = word_t(5, "times"), word_t(5, "few")
    for k in range(12):
        x, y = 22 + (k % 4) * (tile + 14), 22 + (k // 4) * (tile + 14)
        face = content.crop((x, y, x + tile, y + tile))
        if k >= START_TILES:
            a = clamp((u - 0.2 - 0.1 * (k - START_TILES)) / 0.2)
            content.paste(Image.blend(face, Image.new("RGB", face.size, BONE), 0.65 * a), (x, y))
            continue
        t_k = t_first + 0.14 * k
        if t >= t_k:
            pop = 1 + 0.12 * math.sin(math.pi * clamp((t - t_k) / 0.2)) + 0.08 * math.sin(math.pi * clamp((t - t_all) / 0.25))
            paste_scaled(content, tint(face, LIME), x, y, pop, pop)
        elif t >= t_k - 0.14:                                    # the timer ring: keybr times each letter
            d.arc([x + 14, y + 14, x + tile - 14, y + tile - 14], -90, -90 + 360 * (t - t_k + 0.14) / 0.14, fill=INK, width=12)
    return content


def grid_tile_on_screen(k, ncols, tile, size, y, sc):
    """screen centre and width of tile k of a padded grid card whose content is `size` px, drawn at card top y and scale sc"""
    gx = 22 + (k % ncols) * (tile + 14) + tile / 2
    gy = 22 + (k // ncols) * (tile + 14) + tile / 2
    return CX + (gx - size[0] / 2) * sc, y + size[1] / 2 + (gy - size[1] / 2) * sc, tile * sc


def weak_reveal(frame, t, t0, t1):
    """the R tile flies over from the start grid, waits grey through the music drop, then turns orange: keybr's slowest key"""
    tile = (800 - 2 * 14) // 3
    k = [c for c, _ in WK["rects"]["letters"]].index("R")
    gx, gy = 22 + (k % 3) * (tile + 14), 22 + (k // 3) * (tile + 14)
    content = padded(strip_rows("weak_strip", WK["rects"], 800, ncols=3, rows=2))
    content.paste(Image.new("RGB", (tile, tile), CREAM_SITE), (gx, gy))
    u = t - t0
    push = u / max(1e-6, t1 - t0)
    cx, cy, sc = card(frame, content, WEAK_Y, u=u, push=push)
    tx, ty = cx + (gx + tile / 2 - content.width / 2) * sc, cy + (gy + tile / 2 - content.height / 2) * sc
    size, fly = tile * sc, 0.3
    g_size = (726 + 44, ((726 - 3 * 14) // 4) * 3 + 28 + 44)
    bx, by, bs = grid_tile_on_screen(START_TILES - 2, 4, (726 - 3 * 14) // 4, g_size, GRID_Y, 1.08)
    q = ease_io(clamp(u / fly))
    px, py, ps = lerp(bx, tx, q), lerp(by, ty, q), lerp(bs, size, q)
    grow = 1 + 0.12 * clamp((u - fly) / max(1e-6, REVEAL - t0 - fly))
    grey = strip_tile("strip_00", UN["rects"], k, tile)
    face, sx = grey, 1.0
    v = (t - REVEAL) / 0.16
    if v >= 0:                                                   # flip from grey to the site's orange
        sx = abs(1 - 2 * clamp(v))
        face = grey if v < 0.5 else strip_tile("weak_strip", WK["rects"], k, tile)
        grow = lerp(1.12, 1.06, clamp((t - REVEAL) / 0.3))
    w = max(2, round(ps * grow * max(0.04, sx)))
    h = max(2, round(ps * grow))
    lay = face.resize((w, h), Image.LANCZOS).convert("RGBA")
    ImageDraw.Draw(lay).rectangle([0, 0, w - 1, h - 1], outline=INK + (255,), width=6)
    place_center(frame, lay, px, py)
    if t >= REVEAL:
        ring(frame, tx, ty, size * 0.66 * (1 + 0.05 * math.sin((t - REVEAL) * 2 * math.pi * 1.6)), INK, 16, clamp((t - REVEAL) / 0.15))
    sticker(frame, "SLOWEST", tx, cy + content.height / 2 * sc + 78, t, REVEAL, -4, BONE, INK, 76)


def unlock_grid(t, t_t, t_o):
    """keybr's letter strip around two unlocks: T (then O) flips from the site's own locked tile to its new tile"""
    tile = (726 - 3 * 14) // 4
    s1, s2 = UN["strips"][1]["file"], UN["strips"][2]["file"]
    tag = s2 if t >= t_o else s1
    content = padded(strip_rows(tag, UN["rects"], 726, ncols=4, rows=3))
    d = ImageDraw.Draw(content)
    for k, at, old in ((6, t_t, UN["strips"][0]["file"]), (7, t_o, s1)):
        x, y = 22 + (k % 4) * (tile + 14), 22 + (k // 4) * (tile + 14)
        v = (t - at) / 0.18
        content.paste(Image.new("RGB", (tile, tile), CREAM_SITE), (x, y))
        if v < 0.5:
            paste_scaled(content, strip_tile(old, UN["rects"], k, tile), x, y, 1 - 2 * clamp(v), 1.0)
            continue
        newest = k == 7 or t < t_o
        face = strip_tile(s2 if k == 7 or not newest else s1, UN["rects"], k, tile)     # T turns green with keybr after O
        pop = 1 + 0.14 * math.sin(math.pi * clamp((t - at - 0.09) / 0.25))
        paste_scaled(content, face, x, y, max(0.02, min(1.0, 2 * v - 1)) * pop, pop)
        if newest:
            d.rectangle([x, y, x + tile - 1, y + tile - 1], outline=INK, width=9)        # keybr's own current-letter box
            d.rounded_rectangle([x - 10, y - 10, x + tile + 9, y + tile + 9], 12, outline=LIME, width=9)  # our highlight
    return content


# ------------------------------------------------------------------ the beats
def draw(t):
    name = ORDER[beat_at(t)]
    if name == "loop":                      # the last quarter second is frame 0 again, so the Short loops
        return draw(0.0)
    bg = BG[name]
    frame = Image.new("RGB", (W, H), bg)
    t0, t1 = beat_span(name)
    u = t - t0
    dark = sum(bg) / 3 < 100
    if name == "b0":
        headline(frame, [("LOOKING DOWN", 112, INK, None), ("TO TYPE?", 150, BONE, INK)], None, t, top=250)
        typo_card(frame, t)
        hook_keys(frame, t, 1010)
        typed_words(frame, "YOU CAN'T SEE\nYOUR TYPOS.", t, word_t(0, "you") - 0.05, word_t(0, "typos"), 1445, INK)
    elif name == "b1":                      # the two keys, close up
        headline(frame, [("WHY THE", 140, BONE, None), ("BUMPS?", 180, INK, LIME)], t0, t)
        f_, j_ = SKEYS["F"], SKEYS["J"]
        css = bumps_box()
        content, s = kb_zoom(850, css)
        cx_, cy_, sc_ = card(frame, content, 590, u=u, border=LIME, push=u / (t1 - t0))
        for letter in (f_, j_):
            px = cx_ + ((letter[0] + letter[2] / 2 - css[0]) * s - content.width / 2) * sc_
            py = cy_ + ((letter[1] + letter[3] / 2 - css[1]) * s - content.height / 2) * sc_
            bump_ring(frame, px, py, letter[2] * s * 0.6 * (1 + 0.06 * math.sin(u * 2 * math.pi * 1.3)))
    elif name == "b2":                      # pull back from F and J: every key matters, then the real typing
        headline(frame, [("NOT JUST", 130, INK, None), ("F AND J", 150, BONE, INK)], t0, t)
        zoom = 0.36
        if u < zoom:
            k = ease_io(u / zoom)
            content, _ = kb_zoom(850, [lerp(a, b, k) for a, b in zip(bumps_box(), key_box())])
            card(frame, content, round(lerp(590, 850, k)), border=LIME if k < 0.5 else INK, push=1 - k)
        else:
            i, tag = key_frame(t, t0 + zoom, t1, 0, 20)
            push = (u - zoom) / max(1e-6, t1 - t0 - zoom)
            card(frame, text_window(tag, i, 850, wcss=240), 575, u=u - zoom, border=INK, push=push)
            card(frame, kb_of(tag, 850), 850, border=INK, push=push)
        brand_pill(frame, 1248, dark)
    elif name == "b3":                      # the site's own hands diagram
        headline(frame, [("YOUR", 118, INK, None), ("HOME BASE", 150, BONE, INK)], t0, t)
        content, box = zones_crop(ease_out(clamp(u / (t1 - t0))))
        cx_, cy_, sc_ = card(frame, content, 575, u=u)
        s = content.width / (box[2] - box[0])
        zw, zh = img("zones").size
        for j, (fx, fy) in enumerate((ZONES_F, ZONES_J)):
            pop = clamp((t - word_t(3, "whole") - 0.12 * j) / 0.25)
            if pop > 0:
                px = cx_ + ((fx * zw - box[0]) * s - content.width / 2) * sc_
                py = cy_ + ((fy * zh - box[1]) * s - content.height / 2) * sc_
                bump_ring(frame, px, py, 58 * back_out(pop))
        brand_pill(frame, 1248, dark)
    elif name == "b4":                      # which letter? the on-screen keyboard lights every key pressed
        headline(frame, [("WHICH", 160, BONE, None), ("LETTER?", 180, INK, LIME)], t0, t)
        typing_cards(frame, t, t0, t1, 20, len(KEYS["keys"]), 210, 640, 920, LIME)
    elif name == "b5":
        headline(frame, [("6 LETTERS", 130, INK, None), ("TO START", 130, BONE, INK)], t0, t)
        card(frame, six_letters(t, u), GRID_Y, u=u, push=u / (t1 - t0), zoom=0.08)
    elif name == "b6":
        headline(frame, [("IT FINDS", 122, INK, None), ("YOUR WEAK KEY", 130, BONE, INK)], t0, t)
        weak_reveal(frame, t, t0, t1)
    elif name == "b6b":                     # the orange R flies up into the headline, then every word has an r
        fly = 0.25
        if u >= fly * 0.8:
            headline(frame, [("R", 250, LIME, None), ("EVERYWHERE", 122, INK, LIME)], t0 + fly * 0.8, t, top=250)
        weak_words(frame, u, t1 - t0, 720)
        if u < fly:
            k = ease_io(u / fly)
            tile = (800 - 2 * 14) // 3
            face = strip_tile("weak_strip", WK["rects"], 4, tile)
            size = lerp(tile * 1.09, 180, k)
            place_center(frame, face.convert("RGBA"), CX, lerp(1006, 345, k), size / tile, 0, 1 - 0.6 * clamp((k - 0.6) / 0.4))
    elif name == "b7":                      # two real unlocks: T on "faster", O on "adds"
        t_t, t_o = word_t(7, "faster"), word_t(7, "adds")
        if t < t_t:
            headline(frame, [("GET", 130, INK, None), ("FASTER", 130, BONE, INK)], t0, t)
        else:
            n = 2 if t >= t_o else 1
            headline(frame, [(f"+{n} LETTER{'S' if n > 1 else ''}", 130, INK, None), ("UNLOCKED", 130, BONE, INK)],
                     t_o if t >= t_o else t_t, t)
        content = unlock_grid(t, t_t, t_o)
        card(frame, content, 560, u=u, push=u / (t1 - t0))
        for letter, at, stop in (("T", t_t, t_o), ("O", t_o, t1)):
            if at <= t < stop:
                sticker(frame, f"NEW LETTER: {letter}", CX, 560 + content.height + 66, t, at, -3, INK, LIME, 58)
    elif name == "b8":                      # free: the real practice keeps typing underneath
        lay = pill("keybr.com", font(900, 130), BONE, INK, 56, 34)
        place_center(frame, lay, CX, 330, 0.8 + 0.2 * back_out(clamp(u / 0.3)))
        typing_cards(frame, t, t0, t1 + 0.5, 0, 20, 240, 520, 810, INK)
        sticker(frame, "FREE (WITH ADS)", CX - 40, 1240, t, t0 + 0.05, -5, INK, LIME)
        sticker(frame, "NO SIGN-UP", CX + 110, 1390, t, t0 + 0.25, 4, BONE, INK)
    elif name == "b8b":
        headline(frame, [("THE CATCH:", 122, BONE, None), ("NEEDS A KEYBOARD", 118, INK, LIME)], t0, t)
        content, _ = zones_crop(ease_out(clamp(u / (t1 - t0))))
        card(frame, content, 575, u=u, border=LIME)
    elif name == "b9":
        headline(frame, [("YOUR", 118, INK, None), ("WEAK KEY?", 150, BONE, INK)], t0, t)
        i, tag = key_frame(t, t0, t1, 4, 24)
        card(frame, kb_of(tag, 760), 600, u=u, push=u / (t1 - t0))
        subscribe(frame, t, SUB_AT, CX, 1120, 0.92)
    steps(frame, t, dark)
    if name not in NO_CAPTIONS:
        captions(frame, t, bg)
    return frame


# ------------------------------------------------------------------ output
def stills(times, out, full):
    ims = [draw(x) for x in times]
    if full:
        d = pathlib.Path(out)
        d.mkdir(parents=True, exist_ok=True)
        for x, im in zip(times, ims):
            im.save(d / f"f{x:06.2f}.png")
        return
    cw, ch = 360, 640
    cols = min(6, len(ims))
    rows = math.ceil(len(ims) / cols)
    sheet = Image.new("RGB", (cols * cw, rows * (ch + 30)), (40, 40, 40))
    d = ImageDraw.Draw(sheet)
    for k, (x, im) in enumerate(zip(times, ims)):
        px, py = (k % cols) * cw, (k // cols) * (ch + 30)
        d.text((px + 8, py + 4), f"t={x:.2f} {ORDER[beat_at(x)]}", font=font(500, 22), fill=(255, 255, 255))
        sheet.paste(im.resize((cw, ch), Image.LANCZOS), (px, py + 30))
    sheet.save(out, quality=88)


def render():
    out = EP / "out"
    out.mkdir(exist_ok=True)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
           "-vf", "scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p",
           "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
           "-movflags", "+faststart", str(out / "picture.mp4")]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for n in range(NFRAMES):
        p.stdin.write(draw(n / FPS).tobytes())
    p.stdin.close()
    if p.wait():
        raise SystemExit("ffmpeg failed")
    print(f"out/picture.mp4: {NFRAMES} frames, {DUR:.2f} s")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--stills")
    ap.add_argument("--out", default=str(EP / "work" / "sheet.jpg"))
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--beats", action="store_true")
    a = ap.parse_args()
    if a.beats:
        for n, t_ in BEATS:
            print(f"{n:5s} {t_:6.2f}")
    elif a.stills:
        pathlib.Path(a.out).parent.mkdir(parents=True, exist_ok=True)
        stills([float(x) for x in a.stills.split(",")], a.out, a.full)
    else:
        render()
