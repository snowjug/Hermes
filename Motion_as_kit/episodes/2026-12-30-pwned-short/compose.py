"""compose.py: the whole picture of this Short, composited with PIL from REAL screenshots of haveibeenpwned.com (tools/capture.py).

    PY=~/hermes-run/venv-media/bin/python
    $PY compose.py --stills 0,1.2,3.5 --out sheet.jpg            # check frames (--full: full-size PNGs into the folder --out)
    nice -n 10 $PY compose.py                                    # out/picture.mp4 (1080x1920, 30 fps, no audio)

Timings come from data/lyrics.json (word timings of the finished voice) and data/audio.json (duration). Hard cuts between beats;
everything drawn over the screenshots (headlines, highlights, stickers, chips, code panel, captions, progress, subscribe card)
is our own.
"""
import argparse
import json
import math
import pathlib
import subprocess
import sys
from functools import lru_cache

from PIL import Image, ImageDraw, ImageFilter, ImageFont

EP = pathlib.Path(__file__).resolve().parent
KIT = EP.parents[1]
FONTS = KIT / "app/public/fonts"
CAP = pathlib.Path.home() / "hermes-run/daily/runs/r20261230-0000-1/assets/cap"
W, H, FPS = 1080, 1920, 30
CX = 470                                   # centre of the Shorts safe area (x 40..900)
X0, CW = 60, 820                           # the main column

INK, INK2, BONE = (14, 26, 43), (22, 38, 61), (255, 246, 227)
YELLOW, CORAL, MINT = (255, 203, 46), (255, 107, 87), (53, 208, 143)
MINT_L = (104, 226, 164)                   # the backdrop mint: 13+ grey levels from coral and yellow
WHITE, GREY, SLATE = (255, 255, 255), (147, 163, 184), (78, 95, 120)
RED_D = (200, 16, 46)                      # the dark red for big figures
RED = (255, 0, 51)                         # YouTube's button red
RADIUS = 38
FULL_HASH = "21BD12DC183F740EE76F27B78EB39C8AD972A757"   # SHA-1 of the example P@ssw0rd (the range API gets its first 5)

Image.MAX_IMAGE_PIXELS = None
META = json.loads((CAP / "meta.json").read_text())
DSF = META["dsf"]
RECTS = META["rects"]
RECT = {k: (v[0] if v else None) for k, v in RECTS.items()}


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
    return max(0.0, x * x * ((s + 1) * x + s) + 1)          # float noise at 0 would give a negative radius


def lerp(a, b, k):
    return a + (b - a) * k


def snap(t):
    return math.floor(t * FPS) / FPS


# ------------------------------------------------------------------ the voice timeline
LY = json.loads((EP / "data" / "lyrics.json").read_text())["lines"] if (EP / "data" / "lyrics.json").is_file() else None
AU = json.loads((EP / "data" / "audio.json").read_text()) if (EP / "data" / "audio.json").is_file() else None
if LY is None:  # placeholder timings until the voice exists (stills only)
    sc = json.loads((EP / "script.json").read_text())["lines"]
    t_, LY = 0.12, []
    for line in sc:
        ws = []
        for w_ in line["text"].split():
            ws.append({"w": w_, "start": t_, "end": t_ + 0.26})
            t_ += 0.3
        LY.append({"text": line["text"], "start": ws[0]["start"], "end": ws[-1]["end"], "words": ws})
        t_ += line.get("pause_after", 0.28)
    AU = {"duration": t_ + 0.7}
DUR = float(AU["duration"])
NFRAMES = round(DUR * FPS)


def key(w):
    return "".join(c for c in w.lower() if c.isalnum())


def word_t(i, word, end=False, nth=0):
    hits = [x for x in LY[i]["words"] if key(x["w"]) == key(word)]
    return hits[nth]["end" if end else "start"]


def cut(i):
    """the picture changes a moment before line i starts"""
    return max(0.0, snap(LY[i]["start"] - 0.14))


def on(i, word, lead=0.15):
    return snap(word_t(i, word) - lead)


T = {
    "b1": cut(1), "b2": cut(2), "b3": on(3, "open", 0.1), "b3b": snap(word_t(3, "check", end=True, nth=1) + 0.03),   # after "tap Check."
    "b4": snap(cut(4) + 0.35), "b4b": on(4, "only", 0.12),
    "b5": cut(5), "b5b": on(5, "use", 0.12), "b6": cut(6), "b7": cut(7), "b7b": on(7, "checks", 0.3), "b8": cut(8), "loop": snap(DUR - 0.3),
}
ORDER = ["b0", "b1", "b2", "b3", "b3b", "b4", "b4b", "b5", "b5b", "b6", "b7", "b7b", "b8", "loop"]
BEATS = [(n, T.get(n, 0.0)) for n in ORDER]
BG = {"b0": YELLOW, "b1": MINT, "b2": CORAL, "b3": INK2, "b3b": CORAL, "b4": BONE, "b4b": INK2, "b5": CORAL, "b5b": BONE, "b6": MINT_L,
      "b7": BONE, "b7b": INK2, "b8": YELLOW, "loop": YELLOW}


def beat_at(t):
    k = 0
    for i, (_, t0) in enumerate(BEATS):
        if t >= t0 - 1e-6:
            k = i
    return k


# ------------------------------------------------------------------ drawing helpers
@lru_cache(maxsize=64)
def rounded_mask(w, h, r):
    m = Image.new("L", (w * 2, h * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * 2 - 1, h * 2 - 1], r * 2, fill=255)
    return m.resize((w, h), Image.LANCZOS)


@lru_cache(maxsize=64)
def shadow(w, h, r=RADIUS, blur=34, alpha=110):
    pad = blur * 2
    s = Image.new("L", (w + pad * 2, h + pad * 2), 0)
    ImageDraw.Draw(s).rounded_rectangle([pad, pad, pad + w, pad + h], r, fill=alpha)
    out = Image.new("RGBA", s.size, INK + (0,))
    out.putalpha(s.filter(ImageFilter.GaussianBlur(blur)))
    return out


def paste_rgba(dst, src, xy, alpha=1.0):
    """blend an RGBA layer onto the RGB frame or an RGBA panel (negative offsets are clipped)"""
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


def fit(s, weight, size, maxw, width=1000):
    f = font(weight, size, width)
    while f.getlength(s) > maxw and size > 20:
        size -= 2
        f = font(weight, size, width)
    return f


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


def pill(s, f, fg, bg, padx=26, pady=14, border=None):
    asc = f.getbbox("H")
    w = int(f.getlength(s)) + padx * 2
    h = asc[3] - asc[1] + pady * 2
    lay = Image.new("RGBA", (w + 12, h + 12), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([6, 6, 6 + w, 6 + h], h / 2, fill=bg + (255,), outline=(border + (255,)) if border else None, width=5 if border else 0)
    d.text((6 + padx, 6 + pady - asc[1]), s, font=f, fill=fg + (255,))
    return lay


def entrance(u):
    k = back_out(clamp(u / 0.22))
    return 40 * (1 - k), 0.94 + 0.06 * k


# ------------------------------------------------------------------ the screen windows
def crop_window(tag, x, y, wcss, h=720, w=CW):
    """the w x h picture of a capture: the window of width wcss CSS px whose top-left is (x, y) in PAGE coords -> (image, view)"""
    im = img(tag)
    info = META["shots"][tag]
    ox, oy = info.get("origin", [0, 0])
    sy = 0 if info["full"] else info["scrollY"]
    scale = w / wcss
    hcss = h / scale
    x = clamp(x - ox, 0, im.width / DSF - wcss)
    top = clamp(y - sy - oy, 0, im.height / DSF - hcss)
    out = im.resize((w, h), Image.LANCZOS, box=(x * DSF, top * DSF, (x + wcss) * DSF, (top + hcss) * DSF))
    return out, (x + ox, top + sy + oy, scale)


def card_xy(view, rect):
    """a page-coords rect -> card coords [x0, y0, x1, y1]"""
    x, y, s = view
    return [(rect[0] - x) * s, (rect[1] - y) * s, (rect[0] + rect[2] - x) * s, (rect[1] + rect[3] - y) * s]


def highlight(card, view, rects, k, color=YELLOW, alpha=60, bar=7):
    """a marker sweeping over the lines of `rects`: k in 0..1 across all of them"""
    boxes = [card_xy(view, r) for r in rects]
    total = sum(b[2] - b[0] for b in boxes)
    done = total * ease_io(k)
    lay = Image.new("RGBA", card.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    for b in boxes:
        w = b[2] - b[0]
        take = clamp(done / w) * w
        if take > 1:
            d.rounded_rectangle([b[0] - 4, b[1] - 2, b[0] + take + 4, b[3] + 2], 6, fill=color + (alpha,))
            d.rectangle([b[0] - 4, b[3] + 2, b[0] + take + 4, b[3] + 2 + bar], fill=color + (255,))
        done = max(0.0, done - w)
    card.paste(lay, (0, 0), lay)


def ripple(card, view, cx, cy, t, color=YELLOW):
    if t < 0 or t > 0.5:
        return
    x, y, s = view
    px, py = (cx - x) * s, (cy - y) * s
    k = t / 0.5
    lay = Image.new("RGBA", card.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    r = 30 + 130 * ease_out(k)
    d.ellipse([px - r, py - r, px + r, py + r], outline=color + (int(255 * (1 - k)),), width=14)
    if t < 0.18:
        d.ellipse([px - 34, py - 34, px + 34, py + 34], fill=color + (170,))
    card.paste(lay, (0, 0), lay)


def finger(card, view, cx, cy, t):
    """a translucent touch point that glides to the button just before the tap at t = 0"""
    if t < -0.55 or t > 0.25:
        return
    x, y, s = view
    px, py = (cx - x) * s, (cy - y) * s
    k = ease_io(clamp((t + 0.55) / 0.45))
    fx, fy = px + (1 - k) * 90, py + (1 - k) * 170
    lay = Image.new("RGBA", card.size, (0, 0, 0, 0))
    r = 46 if t < 0 else 38
    ImageDraw.Draw(lay).ellipse([fx - r, fy - r, fx + r, fy + r], fill=(255, 255, 255, 150), outline=INK + (230,), width=7)
    card.paste(lay, (0, 0), lay)


def draw_card(frame, content, y, x=X0, dy=0.0, scale=1.0):
    """screen content in a rounded card with a shadow and an ink border, its top-left at (x, y)"""
    w, h = content.size
    face = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    face.paste(content, (0, 0), rounded_mask(w, h, RADIUS))
    border = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(border).rounded_rectangle([0, 0, w - 1, h - 1], RADIUS, outline=INK + (255,), width=10)
    face.alpha_composite(border)
    cx, cy = x + w / 2, y + h / 2 + dy
    place_center(frame, shadow(w, h), cx, cy + 20, scale)
    place_center(frame, face, cx, cy, scale)


def panel(frame, x, y, w, h, painter, u=None, fill=BONE):
    """a card of our own: painter(layer, draw, w, h) fills it"""
    lay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([0, 0, w - 1, h - 1], RADIUS, fill=fill + (255,), outline=INK + (255,), width=9)
    painter(lay, d, w, h)
    dy, sc = entrance(u) if u is not None else (0.0, 1.0)
    cx, cy = x + w / 2, y + h / 2 + dy
    place_center(frame, shadow(w, h), cx, cy + 20, sc)
    place_center(frame, lay, cx, cy, sc)


def headline(frame, lines, t_in, t, top=230, gap=14, pop=True, pulse=None):
    """big centred lines [(text, size, colour, weight, width)], popping in one after the other; pulse = {line: time}"""
    y = top
    for i, (s, size, color, *rest) in enumerate(lines):
        weight = rest[0] if rest else 900
        width = rest[1] if len(rest) > 1 else 875
        f = fit(s, weight, size, 830, width)
        lay = text_layer(s, f, color)
        h = lay.height - 40
        beat = 1.0
        if pulse and i in pulse:
            beat += 0.045 * math.sin(math.pi * clamp((t - pulse[i] + 0.06) / 0.42))
        if not pop or t_in is None:
            place_center(frame, lay, CX, y + h / 2, beat)
        else:
            k = clamp((t - t_in + 1.5 / FPS - 0.05 * i) / 0.18)
            if k > 0:
                place_center(frame, lay, CX, y + h / 2, (0.75 + 0.25 * back_out(k)) * beat)
        y += h + max(gap, int(0.18 * f.size))
    return y


# ------------------------------------------------------------------ fixed pieces
def url_pill(frame, text, y, dark_bg, size=40):
    lay = pill(text, font(900, size), INK if dark_bg else WHITE, BONE if dark_bg else INK, 30, 16)
    place_center(frame, lay, CX, y)


def progress(frame, t, dark):
    """1 CHECK, 2 CHANGE, 3 EMAIL: later steps stay hidden until their beat"""
    if t < T["b3"] or t >= T["b8"]:
        return
    steps = [("1", "CHECK", T["b3"]), ("2", "CHANGE", T["b5"]), ("3", "EMAIL", T["b7b"])]
    current = sum(1 for _, _, t0 in steps if t >= t0) - 1
    bw, bh, gap = 264, 74, 14
    x = CX - (bw * 3 + gap * 2) / 2
    for i, (n, label, t0) in enumerate(steps):
        lay = Image.new("RGBA", (bw + 10, bh + 10), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        shown = t >= t0
        here = (YELLOW, INK) if dark else (INK, YELLOW)
        fill, ink = here if i == current else (WHITE, INK) if shown else ((55, 72, 98) if dark else (205, 210, 218), SLATE)
        d.rounded_rectangle([5, 5, 5 + bw, 5 + bh], bh / 2, fill=fill + (255,), outline=INK + (255,), width=5)
        if shown:
            d.text((5 + bw / 2, 5 + bh / 2), f"{n}  {label}", font=font(900, 38), fill=ink, anchor="mm")
        else:
            for k in (-1, 0, 1):
                dot = GREY if dark else SLATE
                d.ellipse([5 + bw / 2 + k * 30 - 8, 5 + bh / 2 - 8, 5 + bw / 2 + k * 30 + 8, 5 + bh / 2 + 8], fill=dot)
        u = clamp((t - t0) / 0.3) if shown else 1.0
        sc = 1 + 0.08 * math.sin(math.pi * u) if shown and u < 1 else 1.0
        place_center(frame, lay, x + bw / 2, 158, sc)
        x += bw + gap


# ------------------------------------------------------------------ captions
CHUNKS = [
    ["This password", "leaked", "six million", "times."],
    ["Yet it has", "a capital,", "a symbol", "and a number."],
    ["Attackers can try", "leaked passwords", "on your other", "accounts."],
    ["To check yours,", "open this page,", "type it", "and tap Check."],
    ["The site says", "your password", "never leaves", "your device.", "Only a tiny", "scrambled piece", "is sent."],
    ["Red?", "Change it", "everywhere.", "Use a different", "password for", "every site."],
    ["Green doesn't", "prove it's strong.", "It just isn't", "on their list."],
    ["It's called", "Have I Been Pwned,", "and it's free.", "It checks", "your email too."],
    ["So, would", "yours pass?"],
]
KEY = {"password", "leaked", "six", "million", "capital", "symbol", "number", "attackers", "accounts", "yours", "page", "type", "tap",
       "device", "scrambled", "sent", "red", "change", "everywhere", "different", "green", "strong", "list", "pwned", "free", "email", "pass"}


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
            plan.append([part[0]["start"] - 0.04, part[-1]["end"], ch.split(), i])
        assert j == len(words), (i, "chunks do not cover the line")
    for a, b in zip(plan, plan[1:]):
        a[1] = min(b[0], a[1] + 0.6)
        if b[3] != a[3]:
            a[1] = min(a[1], cut(b[3]))             # never carry a line's caption over into the next picture
    plan[-1][1] = T["loop"]
    for p in plan:
        if p[3] == 4:
            p[0] = max(p[0], T["b4"])                   # "the site says" must not sit under the red result card
    return plan


PLAN = caption_plan()


def key_index(tokens):
    norm = [key(w) for w in tokens]
    if "six" in norm and "million" in norm:
        return {norm.index("six"), norm.index("million")}
    for i, n in enumerate(norm):
        if n in KEY:
            return {i}
    return set()


def captions(frame, t, bg):
    for t0, t1, tokens, li in PLAN:
        if not (t0 <= t < t1):
            continue
        dark = sum(bg) / 3 < 100
        upper = [w.upper() for w in tokens]
        hi = key_index(tokens)
        size = 90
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
        for i, w in enumerate(upper):
            if i in hi:
                pill_col = YELLOW if dark else INK
                d.rounded_rectangle([x, y - 24, x + widths[i], y + ch + 24], 22, fill=pill_col + (255,))
                d.text((x + 20, y - asc[1]), w, font=f, fill=(INK if dark else WHITE) + (255,))
            else:
                d.text((x, y - asc[1]), w, font=f, fill=(WHITE if dark else INK) + (255,))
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
    S = 2                                   # supersampling
    Wc, Hc, pad = 860, 172, 90
    lay = Image.new("RGBA", ((Wc + 2 * pad) * S, (Hc + 2 * pad) * S), (0, 0, 0, 0))
    ox, oy = pad + Wc / 2, pad + Hc / 2
    sh = Image.new("L", lay.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle([(ox - Wc / 2) * S, (oy - Hc / 2 + 14) * S, (ox + Wc / 2) * S, (oy + Hc / 2 + 14) * S], Hc / 2 * S, fill=90)
    shl = Image.new("RGBA", lay.size, (0, 0, 0, 0))
    shl.putalpha(sh.filter(ImageFilter.GaussianBlur(20 * S)))
    lay.alpha_composite(shl)
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([(ox - Wc / 2) * S, (oy - Hc / 2) * S, (ox + Wc / 2) * S, (oy + Hc / 2) * S], Hc / 2 * S, fill=(255, 255, 255, 255), outline=(14, 26, 43, 255), width=3 * S)
    avatar(lay, ox - Wc / 2 + 92, oy, 60, S)
    d = ImageDraw.Draw(lay)
    d.text(((ox - Wc / 2 + 176) * S, (oy - 6) * S), "Tool Man", font=font(900, 44 * S), fill=(15, 15, 15), anchor="ls")
    d.text(((ox - Wc / 2 + 178) * S, (oy + 36) * S), "@tooladay", font=font(500, 26 * S), fill=(96, 96, 96), anchor="ls")
    click1, click2 = 0.55, 1.0               # faster than the kit's 0.9 / 1.45: the Short's last beat is short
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
    if click1 < tt < click1 + 0.5:
        k = (tt - click1) / 0.5
        fx = Image.new("RGBA", lay.size, (0, 0, 0, 0))
        ImageDraw.Draw(fx).rounded_rectangle([(bx - 18 * k) * S, (by - 18 * k) * S, (bx + bw + 18 * k) * S, (by + bh + 18 * k) * S], (bh + 36 * k) / 2 * S,
                                             outline=RED + (int(150 * (1 - k)),), width=6 * S)
        lay.alpha_composite(fx)
        d = ImageDraw.Draw(lay)
    bx_bell = ox + Wc / 2 - 80
    bell(d, bx_bell, oy + 2, 30, tt > click2, S)
    if click2 < tt < click2 + 0.7:
        k = (tt - click2) / 0.7
        fx = Image.new("RGBA", lay.size, (0, 0, 0, 0))
        fd = ImageDraw.Draw(fx)
        for i in range(9):
            ang = i / 9 * math.tau + 0.3
            dist = 30 + 70 * ease_out(k)
            rr = 5 * (1 - k) + 2
            px, py = bx_bell + math.cos(ang) * dist, oy - 2 + math.sin(ang) * dist
            col = (RED if i % 3 else (255, 178, 58)) + (int(255 * (1 - k)),)
            fd.ellipse([(px - rr) * S, (py - rr) * S, (px + rr) * S, (py + rr) * S], fill=col)
        lay.alpha_composite(fx)
        d = ImageDraw.Draw(lay)
    # the cursor
    p0 = (ox + Wc / 2 + 40, oy + Hc / 2 + 70)
    p1 = (bx + bw * 0.6, oy + 8)
    p2 = (bx_bell + 4, oy + 10)
    cxp, cyp = p0
    if 0.15 <= tt < 0.75:
        k = ease_io((tt - 0.15) / 0.35)
        cxp, cyp = lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k)
    elif tt >= 0.75:
        k = ease_io((tt - 0.72) / 0.24)
        cxp, cyp = lerp(p1[0], p2[0], k), lerp(p1[1], p2[1], k)
    leave = clamp((tt - 1.6) / 0.4)
    if tt > 0.12 and leave < 1:
        press = max(press1, clamp(1 - abs(tt - click2 - 0.03) / 0.09) if click2 - 0.06 < tt < click2 + 0.12 else 0)
        sc = 1.15 * (1 - 0.12 * press)
        pts = [(0, 0), (0, 52), (13, 40), (23, 61), (32, 57), (22, 36), (40, 36)]
        cur = [((cxp + leave * 160 + px * sc) * S, (cyp + leave * 120 + py * sc) * S) for px, py in pts]
        d.polygon(cur, fill=(255, 255, 255, int(255 * (1 - leave))))
        d.line(cur + [cur[0]], fill=(17, 17, 17, int(255 * (1 - leave))), width=3 * S, joint="curve")
    lay = lay.resize((lay.width // S, lay.height // S), Image.LANCZOS)
    rise = back_out(clamp(tt / 0.4), 1.3)
    place_center(frame, lay, cx, cy + (1 - rise) * 120, s, 0, clamp(tt / 0.12 + 0.3))


# ------------------------------------------------------------------ the pieces of the beats
def check_disc(d, x, y, r, k, fill=MINT):
    """a drawn tick in a disc (the font has no check mark)"""
    if k <= 0:
        return
    rr = r * back_out(k)
    d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=fill + (255,), outline=INK + (255,), width=6)
    d.line([(x - rr * .45, y + rr * .02), (x - rr * .12, y + rr * .34), (x + rr * .48, y - rr * .34)], fill=INK + (255,), width=9, joint="curve")


def count_strip(frame, t, t0, y=950, x=X0):
    """the real result, cropped to its title and count line, with a marker under the number"""
    u = t - t0
    z = ease_out(clamp(u / 2.6))
    wcss = lerp(372, 356, z)
    view_img, view = crop_window("pw_result_full", (432 - wcss) / 2, lerp(688, 691, z), wcss, h=262)
    highlight(view_img, view, [RECT["count"]], clamp((u - 0.05) / 0.5), YELLOW, 40, 8)
    draw_card(frame, view_img, y, x)


def password_box(frame, t, ticks):
    """our own label: the example password, then the three boxes it ticks"""
    rows = [("CAPITAL", word_t(1, "capital")), ("SYMBOL", word_t(1, "symbol")), ("NUMBER", word_t(1, "number"))]

    def paint(lay, d, w, h):
        d.text((w / 2, 80), "P@ssw0rd", font=font(900, 128), fill=INK, anchor="mm")
        if not ticks:
            d.text((w / 2, 185), "an example password", font=font(700, 44), fill=SLATE, anchor="mm")
            return
        for i, (label, at) in enumerate(rows):
            x = 36 + i * 252
            k = clamp((t - max(at - 0.05, T["b1"] + 0.04 * i)) / 0.2)
            d.text((x + 72, 185), label, font=font(900, 38, 875), fill=INK if k > 0 else GREY, anchor="lm")
            if k > 0:
                check_disc(d, x + 30, 184, 30, k)
            else:
                d.ellipse([x, 154, x + 60, 214], outline=GREY, width=6)

    panel(frame, X0, 665, CW, 248, paint)


def leak_chip(frame, t):
    at = 1.05
    if t < at:
        return
    k = clamp((t - at) / 0.22)
    lay = pill("pwned = found in a leak", font(900, 38), INK, YELLOW, 26, 13, border=INK)
    place_center(frame, lay, 640, 952, 0.6 + 0.4 * back_out(k), -3)


ACCOUNTS = [("EMAIL", "mail"), ("SHOPPING", "bag"), ("SOCIAL", "people")]


def icon(d, kind, cx, cy, col):
    if kind == "mail":
        d.rounded_rectangle([cx - 34, cy - 24, cx + 34, cy + 24], 6, outline=col, width=6)
        d.line([(cx - 31, cy - 20), (cx, cy + 4), (cx + 31, cy - 20)], fill=col, width=6, joint="curve")
    elif kind == "bag":
        d.polygon([(cx - 30, cy - 14), (cx + 30, cy - 14), (cx + 36, cy + 34), (cx - 36, cy + 34)], outline=col, width=6)
        d.arc([cx - 16, cy - 36, cx + 16, cy + 2], 180, 360, fill=col, width=6)
    else:
        for dx, dy, r in ((-14, -10, 13), (18, -6, 11)):
            d.ellipse([cx + dx - r, cy + dy - r, cx + dx + r, cy + dy + r], outline=col, width=6)
        d.arc([cx - 40, cy + 6, cx + 12, cy + 50], 180, 360, fill=col, width=6)
        d.arc([cx + 2, cy + 8, cx + 40, cy + 46], 180, 360, fill=col, width=6)


def account_rows(frame, t, t0, y0, mode, at):
    """our own illustration: three accounts. mode "same" = one password everywhere (`at` = when each is tried),
    "change" = that shared password is flagged, "new" = a different password for each (`at` = when each gets it)"""
    colours = [(31, 111, 235), (124, 58, 237), (16, 150, 110)]
    for i, (name, kind) in enumerate(ACCOUNTS):
        u = t - t0 - 0.07 * i
        if u < 0:
            continue
        tried = mode == "same" and t >= at[i]
        given = mode == "new" and t >= at[i]

        def paint(lay, d, w, h, i=i, name=name, kind=kind, tried=tried, given=given):
            icon(d, kind, 72, h / 2, INK)
            d.text((138, h / 2 - 2), name, font=font(900, 44, 875), fill=INK, anchor="lm")
            dots_col = colours[i] if given else RED_D if mode != "new" else INK
            shape = i if given else 0
            for k in range(8):
                x, y = 440 + k * 30, h / 2
                if shape == 1:
                    d.rectangle([x - 10, y - 10, x + 10, y + 10], fill=dots_col)
                elif shape == 2:
                    d.polygon([(x, y - 13), (x + 12, y + 9), (x - 12, y + 9)], fill=dots_col)
                else:
                    d.ellipse([x - 10, y - 10, x + 10, y + 10], fill=dots_col)
            if tried:
                k = clamp((t - at[i]) / 0.18)
                r = 34 * back_out(k)
                d.ellipse([w - 76 - r, h / 2 - r, w - 76 + r, h / 2 + r], fill=RED_D + (255,), outline=INK + (255,), width=5)
                d.text((w - 76, h / 2), "!", font=font(900, int(max(20, 48 * k))), fill=WHITE, anchor="mm")
            if given:
                check_disc(d, w - 76, h / 2, 34, clamp((t - at[i]) / 0.18))
            if mode == "change":
                k = clamp((t - t0 - 0.35 - 0.1 * i) / 0.25)
                if k > 0:
                    d.line([(428, h / 2), (428 + 250 * ease_out(k), h / 2)], fill=INK + (255,), width=10)
                    tag = pill("NEW", font(900, 34), INK, YELLOW, 18, 10, border=INK)
                    place_center(lay, tag, w - 82, h / 2, 0.5 + 0.5 * back_out(k))

        dy, sc = entrance(u)
        panel_x, panel_y = X0, int(y0 + i * 138 + dy)
        lay = Image.new("RGBA", (CW, 120), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        d.rounded_rectangle([0, 0, CW - 1, 119], 32, fill=WHITE + (255,), outline=INK + (255,), width=7)
        paint(lay, d, CW, 120)
        place_center(frame, shadow(CW, 120, 32), panel_x + CW / 2, panel_y + 60 + 14, sc)
        place_center(frame, lay, panel_x + CW / 2, panel_y + 60, sc)


def illustration_note(frame, y, colour):
    place_center(frame, text_layer("our illustration", font(700, 34), colour), CX, y)


def code_panel(frame, t, t0, lifting):
    """our own drawing of what happens to the example (FACTS F5): the scrambled code and the 5 characters that are sent"""
    u = t - t0

    def paint(lay, d, w, h):
        if not lifting:
            d.text((w / 2, 110), "“the password itself", font=font(900, 54, 875), fill=INK, anchor="mm")
            d.text((w / 2, 178), "remains private”", font=font(900, 54, 875), fill=INK, anchor="mm")
            d.text((w / 2, 246), "haveibeenpwned.com", font=font(700, 34), fill=SLATE, anchor="mm")
            d.line([(70, 300), (w - 70, 300)], fill=GREY, width=4)
            d.text((w / 2, 360), "P@ssw0rd, scrambled on your device:", font=font(900, 36), fill=INK, anchor="mm")
            code = "".join(ch if i < 16 * ease_io((u - 0.2) / 0.7) else "•" for i, ch in enumerate(FULL_HASH[:14]))
            f = font(900, 80, 750)
            mark = clamp((t - word_t(4, "device") + 0.1) / 0.25)          # the 5 characters that will be sent light up
            left = w / 2 - f.getlength(FULL_HASH[:14] + "…") / 2
            if mark > 0:
                d.rounded_rectangle([left - 10, 470 - 48, left - 10 + (f.getlength(code[:5]) + 20) * ease_out(mark), 470 + 46], 12, fill=YELLOW + (255,))
            d.text((left, 470), code + "…", font=f, fill=INK if mark > 0 else SLATE, anchor="lm")
            return
        d.text((w / 2, 70), "what gets sent:", font=font(900, 44), fill=INK, anchor="mm")
        five = Image.new("RGBA", (500, 220), (0, 0, 0, 0))
        fd = ImageDraw.Draw(five)
        fd.rounded_rectangle([10, 20, 490, 200], 30, fill=YELLOW + (255,), outline=INK + (255,), width=9)
        fd.text((250, 112), FULL_HASH[:5], font=font(900, 140, 875), fill=INK, anchor="mm")
        lift = ease_out(clamp((u - 0.05) / 0.45))
        place_center(lay, five, w / 2, lerp(330, 215, lift), lerp(0.7, 1.0, lift))
        if u > 0.45:
            a = clamp((u - 0.45) / 0.2)
            place_center(lay, pill("SENT", font(900, 48), INK, MINT, 30, 12, border=INK), w - 130, 340, 1.0, 8, a)
        d.line([(70, 400), (w - 70, 400)], fill=GREY, width=4)
        if u > 0.45:
            a = clamp((u - 0.45) / 0.25)
            place_center(lay, pill("the rest stays on your device", font(900, 40), WHITE, INK, 30, 15), w / 2, 485, 1.0, 0, a)

    panel(frame, X0, 500, CW, 580, paint, u)


def beat_content(name, t, t0, t1, frame):
    u = t - t0
    k = clamp(u / max(0.01, t1 - t0))
    dy, sc = entrance(u)
    if name in ("b0", "loop"):
        if name == "loop":
            t, t0, u = 0.0, 0.0, 0.0
        headline(frame, [("THIS PASSWORD LEAKED", 80, INK, 900, 875), ("6,421,554", 250, RED_D, 900, 875), ("TIMES", 96, INK, 900, 875)],
                 None, t, top=236, gap=24, pop=False, pulse=None if name == "loop" else {1: word_t(0, "six")})
        password_box(frame, t, False)
        count_strip(frame, t, t0)
        leak_chip(frame, t)
    elif name == "b1":
        headline(frame, [("LOOKS", 130, INK), ("STRONG?", 200, INK)], t0, t, top=254, gap=8, pulse={1: word_t(1, "number")})
        password_box(frame, t, True)
        count_strip(frame, t, 0.0)
        leak_chip(frame, t)
    elif name == "b2":
        headline(frame, [("REUSED IT?", 170, INK), ("one leak can open more", 58, INK, 700, 1000)], t0, t, top=200, gap=18)
        count_strip(frame, t, t0, y=470)
        tried = [max(t0 + 0.55, word_t(2, "leaked")), word_t(2, "other"), word_t(2, "accounts")]
        account_rows(frame, t, t0 + 0.12, 760, "same", tried)
        illustration_note(frame, 1196, INK)
        url_pill(frame, "haveibeenpwned.com/Passwords · free", 1262, False, 36)
    elif name == "b3":
        headline(frame, [("FREE PASSWORD", 110, WHITE), ("CHECK", 170, YELLOW)], t0, t, top=238, gap=6)
        tap_at = word_t(3, "tap")
        type_start, type_end = word_t(3, "page"), max(word_t(3, "page") + 0.6, tap_at - 0.4)
        n = len("P@ssw0rd")
        typed = int(clamp((t - type_start) / (type_end - type_start)) * n + 1e-6)
        # the whole field and button, then in close for the typing, then out again for the tap (no sideways pan)
        z = ease_io((t - (word_t(3, "page") - 0.15)) / 0.3) * (1 - ease_io((t - (tap_at - 0.4)) / 0.3))
        view_img, view = crop_window(f"pw_type_{typed}", 4, lerp(472, 484, z), lerp(424, 260, z), h=250)
        finger(view_img, view, RECT["check"][0] + RECT["check"][2] / 2, RECT["check"][1] + RECT["check"][3] / 2, t - tap_at)
        ripple(view_img, view, RECT["check"][0] + RECT["check"][2] / 2, RECT["check"][1] + RECT["check"][3] / 2, t - tap_at, YELLOW)
        draw_card(frame, view_img, 635, dy=dy, scale=sc)
        url_pill(frame, "haveibeenpwned.com/Passwords", 1046, True, 44)
        place_center(frame, text_layer("type the address yourself", font(700, 48), WHITE), CX, 1142)
    elif name == "b3b":
        headline(frame, [("RED MEANS", 124, INK), ("LEAKED", 180, INK)], t0, t, top=234, gap=6)
        v = ease_out(clamp(u / 0.6))
        view_img, view = crop_window("pw_result_full", 12, lerp(621, 624, v), 408, h=628)
        highlight(view_img, view, [RECT["count"]], clamp((u - 0.1) / 0.4), YELLOW, 45, 9)
        draw_card(frame, view_img, 540, dy=dy, scale=sc)
        url_pill(frame, "haveibeenpwned.com/Passwords", 1236, False, 40)
    elif name == "b4":
        headline(frame, [("IT STAYS", 180, INK), ("on your device", 70, INK, 700, 1000)], t0, t, top=236, gap=18)
        code_panel(frame, t, t0, False)
        illustration_note(frame, 1134, INK)
    elif name == "b4b":
        headline(frame, [("ONLY THIS", 150, WHITE), ("is sent", 120, YELLOW)], t0, t, top=232, gap=8)
        code_panel(frame, t, t0, True)
        illustration_note(frame, 1134, WHITE)
    elif name == "b5":
        headline(frame, [("DO THIS NOW", 140, INK)], t0, t, top=240)
        view_img, view = crop_window("pw_result_full", 24, lerp(806, 810, ease_io(k)), lerp(386, 382, ease_io(k)), h=256)
        highlight(view_img, view, RECTS["never"] + RECTS["advice"], clamp((u - 0.15) / 0.8), YELLOW, 55)
        draw_card(frame, view_img, 420, dy=dy, scale=sc)
        account_rows(frame, t, t0, 760, "change", [])
        illustration_note(frame, 1196, INK)
    elif name == "b5b":
        headline(frame, [("ONE SITE,", 150, INK), ("ONE PASSWORD", 130, INK)], t0, t, top=236, gap=6)
        span = word_t(5, "site", end=True) - t0
        given = [t0 + 0.15 + i * max(0.2, span / 4) for i in range(3)]
        account_rows(frame, t, t0, 620, "new", given)
        illustration_note(frame, 1070, INK)
    elif name == "b6":
        headline(frame, [("NOT FOUND ≠", 130, INK), ("STRONG", 190, INK)], t0, t, top=234, gap=6)
        v = ease_io(k)
        view_img, view = crop_window("good_full", lerp(22, 30, v), lerp(636, 640, v), lerp(388, 372, v), h=566)
        highlight(view_img, view, RECTS["not_mean"], clamp((u - 0.45) / 0.9), YELLOW, 70)
        highlight(view_img, view, RECTS["merely"], clamp((t - word_t(6, "it") + 0.05) / 0.9), WHITE, 45)
        draw_card(frame, view_img, 590, dy=dy, scale=sc)
        url_pill(frame, "haveibeenpwned.com/Passwords", 1236, False, 36)
    elif name == "b7":
        headline(frame, [("FREE", 220, INK), ("no sign-up", 76, INK, 700, 1000)], t0, t, top=234, gap=14, pulse={0: word_t(7, "free")})
        v = ease_io(clamp(u / max(0.5, t1 - t0)))
        punch = 0.06 * math.sin(math.pi * clamp((t - word_t(7, "pwned") + 0.05) / 0.4))     # the name lands
        view_img, view = crop_window("home", 0, lerp(126, 134, v), 432, h=500)
        draw_card(frame, view_img, 600, dy=dy, scale=sc * (lerp(1.0, 1.03, v) + punch))
        url_pill(frame, "haveibeenpwned.com", 1190, False, 44)
    elif name == "b7b":
        headline(frame, [("ALSO CHECK", 130, WHITE), ("YOUR EMAIL", 160, YELLOW)], t0, t, top=236, gap=6)
        v = ease_io(k)
        view_img, view = crop_window("home_typed", lerp(6, 10, v), lerp(296, 300, v), lerp(420, 412, v), h=452)
        highlight(view_img, view, RECTS["home_head"], clamp((u - 0.3) / 0.7), YELLOW, 55)
        draw_card(frame, view_img, 590, dy=dy, scale=sc)
        url_pill(frame, "haveibeenpwned.com", 1140, True, 44)
    elif name == "b8":
        headline(frame, [("YOUR TURN", 180, INK)], t0, t, top=240)

        def paint(lay, d, w, h):
            d.text((w / 2, 100), "haveibeenpwned.com", font=fit("haveibeenpwned.com", 900, 76, w - 80, 875), fill=INK, anchor="mm")
            d.text((w / 2, 196), "/Passwords", font=font(900, 96, 875), fill=RED_D, anchor="mm")
            d.text((w / 2, 292), "free · no sign-up", font=font(700, 46), fill=SLATE, anchor="mm")

        panel(frame, X0, 520, CW, 640, paint, u)
        subscribe(frame, t, t0 + 0.1, CX, 1010, 0.86)


def backdrop(t, col):
    """flat colour with a quiet drifting dot texture"""
    frame = Image.new("RGB", (W, H), col)
    d = ImageDraw.Draw(frame)
    dot = tuple(int(c * 0.9) if sum(col) / 3 > 100 else int(c + (255 - c) * 0.08) for c in col)
    off = (t * 24) % 72
    for y in range(-1, H // 72 + 2):
        for x in range(-1, W // 72 + 2):
            px, py = x * 72 + off, y * 72 + off * 0.5 + (36 if x % 2 else 0)
            d.ellipse([px - 5, py - 5, px + 5, py + 5], fill=dot)
    return frame


def render(t):
    i = beat_at(t)
    name, t0 = BEATS[i]
    t1 = BEATS[i + 1][1] if i + 1 < len(BEATS) else DUR
    bg = BG[name]
    frame = backdrop(t, bg)
    beat_content(name, t, t0, t1, frame)
    if name != "loop":
        progress(frame, t, sum(bg) / 3 < 100)
    captions(frame, 0.02 if name == "loop" else t, bg)
    return frame


def frame_at(n):
    return render(n / FPS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stills", help="comma separated times; writes a contact sheet")
    ap.add_argument("--out", default=None)
    ap.add_argument("--full", action="store_true", help="with --stills: one full-size PNG per time into the folder --out")
    a = ap.parse_args()
    if a.stills:
        times = [float(x) for x in a.stills.split(",")]
        if a.full:
            out = pathlib.Path(a.out)
            out.mkdir(parents=True, exist_ok=True)
            for t in times:
                frame_at(round(t * FPS)).save(out / f"t{t:06.2f}.png")
            print("\n".join(str(p) for p in sorted(out.glob('*.png'))))
            return
        cols = 4
        cw, ch = 360, 640
        sheet = Image.new("RGB", (cols * (cw + 8), ((len(times) + cols - 1) // cols) * (ch + 34)), (80, 80, 80))
        d = ImageDraw.Draw(sheet)
        for k, t in enumerate(times):
            x, y = (k % cols) * (cw + 8), (k // cols) * (ch + 34)
            sheet.paste(frame_at(round(t * FPS)).resize((cw, ch), Image.LANCZOS), (x, y + 30))
            d.text((x + 6, y + 4), f"t={t:.2f}", font=font(700, 22), fill="white")
        sheet.save(a.out or "sheet.jpg", quality=88)
        print(a.out or "sheet.jpg", "beats:", [(n, round(v, 2)) for n, v in BEATS], "dur", round(DUR, 2))
        return
    out = EP / "out"
    out.mkdir(exist_ok=True)
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
           "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "17",
           "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart",
           str(out / "picture.part.mp4")]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for n in range(NFRAMES):
        p.stdin.write(frame_at(n).tobytes())
        if n % 90 == 0:
            print(f"frame {n}/{NFRAMES}", flush=True)
    p.stdin.close()
    if p.wait():
        sys.exit("ffmpeg failed")
    (out / "picture.part.mp4").replace(out / "picture.mp4")
    print("wrote", out / "picture.mp4", NFRAMES, "frames")


if __name__ == "__main__":
    main()
