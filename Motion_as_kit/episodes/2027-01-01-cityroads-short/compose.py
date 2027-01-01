"""compose.py: the whole picture of this Short, composited with PIL from REAL captures of city-roads (tools/capture.py).

    PY=~/hermes-run/venv-media/bin/python
    $PY compose.py --stills 0,1.2,3.5 --out sheet.jpg            # check frames (--full: full-size PNGs into the folder --out)
    $PY compose.py --beats                                       # beat start times
    nice -n 10 $PY compose.py                                    # out/picture.mp4 (1080x1920, 30 fps, no audio)

Timings come from data/lyrics.json and data/audio.json (PLACEHOLDER_VOICE=1: rough timings from script.json for layout stills).
Maps are the site's own PNG exports and the UI cards are real screenshots of the site. Headlines, stickers, tap rings, the
step chips, the bridge highlight, the loading bar, the phone outline, captions and the subscribe card are our own graphics (the gold maps get a
soft glow). Typing, colours and export were done by our script.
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
CAP = pathlib.Path.home() / "hermes-run/daily/runs/r20270101-0000-1/assets/cap"
W, H, FPS = 1080, 1920, 30
CX = 470                                    # centre of the Shorts safe area (x 40..900)

NAVY, NAVY2, GOLD = (11, 18, 48), (20, 28, 66), (242, 193, 78)
CREAM, WHITE, GREY = (244, 235, 214), (255, 255, 255), (140, 147, 184)
VERMILION, INK, SITE = (228, 87, 46), (20, 22, 40), (247, 242, 232)
RED = (255, 0, 51)                          # YouTube's button red
GLOW = {"paris_wide", "zoom_Barcelona", "mumbai_gold"}      # gold-on-navy exports

Image.MAX_IMAGE_PIXELS = None
META = json.loads((CAP / "meta.json").read_text())


@lru_cache(maxsize=256)
def font(weight=900, size=60, width=1000):
    return ImageFont.truetype(str(FONTS / f"Archivo-w{width}-{weight}.ttf"), size)


@lru_cache(maxsize=64)
def serif(size=150, weight=600, italic=False):
    return ImageFont.truetype(str(FONTS / f"Cormorant{'Italic' if italic else ''}-{weight}.ttf"), size)


@lru_cache(maxsize=None)
def img(name):
    src = Image.open(CAP / f"{name}.png").convert("RGB")
    if name == "mumbai_goldlines":
        return src.filter(ImageFilter.MinFilter(3))      # thin gold on the site's cream all but vanishes on a phone
    if name not in GLOW:
        return src
    bg = Image.new("RGB", src.size, NAVY)
    lit = ImageChops.subtract(src, bg).filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.2))
    return ImageChops.add(src, lit)                      # only the light lines bleed; the navy stays exactly navy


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
            ws.append({"w": w, "start": t, "end": t + 0.25})
            t += 0.29
        out.append({"words": ws, "start": ws[0]["start"], "end": ws[-1]["end"]})
        t += line.get("pause_after", 0.35)
    return out, t + 0.9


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


T = {"b1": cut(1), "b2": cut(2), "b2b": on(2, "Amsterdam's"), "b3": cut(3), "b3f": on(3, "hit"), "b3b": on(3, "and"),
     "b4": cut(4), "b4b": on(4, "something's"), "b5": cut(5), "b6": cut(6), "b6b": on(6, "grey"), "b7": on(7, "Customize"),
     "b7b": on(7, "gold", 0.14), "b7c": on(7, "midnight", 0.02), "sil": snap(LY[7]["end"] + 0.06), "b8": snap(LY[8]["start"] - 0.06),
     "b8b": on(8, "That's"), "loop": snap(DUR - 0.27)}
REVEAL = T["b8"]                             # the gold map lands right after the music drop (episode.json music.drop)
CTA_AT = snap(T["loop"] - 1.6)
SUB_AT = snap(T["loop"] - 1.1)               # the subscribe card: about 1 s, no more (storylab TS4)
ORDER = ["b0", "b1", "b2", "b2b", "b3", "b3f", "b3b", "b4", "b4b", "b5", "b6", "b6b", "b7", "b7b", "b7c", "sil", "b8", "b8b", "loop"]
BEATS = [(n, T.get(n, 0.0)) for n in ORDER]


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
def view(name, zoom=1.0, fx=W / 2, fy=H / 2):
    """the map export `name` cropped round (fx, fy) at `zoom` to a full frame -> (image, x0, y0) for placing overlays"""
    src = img(name)
    w, h = W / zoom, H / zoom
    x0 = clamp(fx - w / 2, 0, src.width - w)
    y0 = clamp(fy - h / 2, 0, src.height - h)
    return src.resize((W, H), Image.BICUBIC, box=(x0, y0, x0 + w, y0 + h)), x0, y0


@lru_cache(maxsize=64)
def rounded_mask(w, h, r):
    m = Image.new("L", (w * 2, h * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * 2 - 1, h * 2 - 1], r * 2, fill=255)
    return m.resize((w, h), Image.LANCZOS)


@lru_cache(maxsize=64)
def shadow(w, h, r=30, blur=30, alpha=150):
    pad = blur * 2
    s = Image.new("L", (w + pad * 2, h + pad * 2), 0)
    ImageDraw.Draw(s).rounded_rectangle([pad, pad, pad + w, pad + h], r, fill=alpha)
    out = Image.new("RGBA", s.size, (3, 5, 16, 0))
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


def place_center(dst, layer, cx, cy, scale=1.0, angle=0.0, alpha=1.0):
    if scale <= 0 or alpha <= 0:
        return
    if scale != 1.0:
        layer = layer.resize((max(1, round(layer.width * scale)), max(1, round(layer.height * scale))), Image.LANCZOS)
    if angle:
        layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
    paste_rgba(dst, layer, (cx - layer.width / 2, cy - layer.height / 2), alpha)


def words_width(s, f):
    words = s.split()
    return sum(f.getlength(w) for w in words) + 0.3 * f.size * (len(words) - 1)


@lru_cache(maxsize=256)
def text_layer(s, f, fill, pad=20, stroke=0, stroke_fill=None):
    """a line of text with a clear word space (tight display fonts read "TAPYOUR" otherwise)"""
    bb = f.getbbox(s, stroke_width=stroke)
    lay = Image.new("RGBA", (int(words_width(s, f)) + 2 * stroke + pad * 2, bb[3] - bb[1] + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    x = pad + stroke
    for w in s.split():
        d.text((x, pad - bb[1]), w, font=f, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
        x += f.getlength(w) + 0.3 * f.size
    return lay


def fit(s, weight, size, maxw, width=1000):
    f = font(weight, size, width)
    while words_width(s, f) > maxw and size > 20:
        size -= 2
        f = font(weight, size, width)
    return f


@lru_cache(maxsize=64)
def pill(s, size, fg, bg, padx=28, pady=16, border=None, weight=900, alpha=255):
    f = font(weight, size)
    asc = f.getbbox("H")
    w = int(f.getlength(s)) + padx * 2
    h = asc[3] - asc[1] + pady * 2
    lay = Image.new("RGBA", (w + 12, h + 12), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([6, 6, 6 + w, 6 + h], h / 2, fill=bg + (alpha,), outline=(border + (255,)) if border else None,
                        width=5 if border else 0)
    d.text((6 + padx, 6 + pady - asc[1]), s, font=f, fill=fg + (255,))
    return lay


def sticker(frame, text, cx, cy, t, at, angle=0.0, fg=NAVY, bg=GOLD, size=64, border=NAVY):
    if t < at:
        return
    lay = pill(text, size, fg, bg, 34, 26, border=border)
    place_center(frame, lay, cx, cy, 0.7 + 0.3 * back_out(clamp((t - at) / 0.22)), angle)


@lru_cache(maxsize=8)
def scrim(height, top_alpha=235, color=NAVY):
    """a vertical fade from `color` at the top to nothing, so headlines read over a busy map"""
    grad = Image.new("L", (1, height))
    for y in range(height):
        grad.putpixel((0, y), int(top_alpha * (1 - (y / height) ** 2.2)))
    lay = Image.new("RGBA", (W, height), color + (0,))
    lay.putalpha(grad.resize((W, height)))
    return lay


def headline(frame, lines, t_in, t, top=250, gap=14):
    """big centred lines [(text, size, colour, band colour or None)], popping in one after the other (all present at t_in=None)"""
    y = top
    for i, (s, size, color, band) in enumerate(lines):
        f = fit(s, 900, size, 820 if band is None else 780, 875)
        lay = text_layer(s, f, color, 20, 0 if band else 3, None if band else NAVY)
        h = lay.height - 40
        k = 1.0 if t_in is None else clamp((t - t_in + 1.5 / FPS - 0.06 * i) / 0.18)
        if k > 0:
            sc = 0.75 + 0.25 * back_out(k)
            if band is not None:
                bw, bh = lay.width - 40 + 52, h + 40
                bl = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
                ImageDraw.Draw(bl).rounded_rectangle([0, 0, bw - 1, bh - 1], 24, fill=band + (255,))
                bl.alpha_composite(lay, (6, 0))
                place_center(frame, bl, CX, y + h / 2 + 20, sc)
                y += 40
            else:
                place_center(frame, lay, CX, y + h / 2, sc)
        y += h + max(gap, int(0.16 * f.size))
    return y


def city_name(frame, name, t, t0, y=330, color=CREAM):
    """a gallery-print title: the city in a serif, a thin gold rule under it"""
    f = serif(170)
    while f.getlength(name) > 820 and f.size > 60:
        f = serif(f.size - 4)
    lay = text_layer(name, f, color, 20, 2, NAVY if color == CREAM else SITE)
    k = back_out(clamp((t - t0 + 1 / FPS) / 0.2))
    place_center(frame, lay, CX, y, 0.82 + 0.18 * k)
    d = ImageDraw.Draw(frame)
    half = int(150 * k)
    d.rectangle([CX - half, y + lay.height // 2 - 2, CX + half, y + lay.height // 2 + 4], fill=VERMILION if color == NAVY else GOLD)


@lru_cache(maxsize=32)
def crop_shot(name, box_css, width):
    """the part box_css = (x, y, w, h) (page CSS px; captures are 2x) of screenshot `name`, resized to `width` px"""
    x, y, w, h = box_css
    src = img(name)
    return src.resize((width, round(width * h / w)), Image.LANCZOS, box=(x * 2, y * 2, (x + w) * 2, (y + h) * 2))


def card(frame, content, cy, u=None, border=GOLD, cx=CX, push=0.0, zoom=0.04, width=6):
    """a real screenshot in a rounded card with a shadow -> (left, top, scale) of the card's content on screen. u = seconds
    since its cue: nothing is drawn before it (u < 0), then it settles in with a short fade"""
    w, h = content.size
    dy, sc, alpha = 0.0, 1.0, 1.0
    if u is not None:
        k = back_out(clamp(u / 0.2))
        dy, sc, alpha = 40 * (1 - k), 0.94 + 0.06 * k, clamp(u / 0.1)
    sc *= 1 + zoom * clamp(push)
    y = cy + dy
    if u is None or u >= 0:
        face = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        face.paste(content, (0, 0), rounded_mask(w, h, 24))
        line = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(line).rounded_rectangle([0, 0, w - 1, h - 1], 24, outline=border + (255,), width=width)
        face.alpha_composite(line)
        place_center(frame, shadow(w, h), cx, y + 18, sc, 0, alpha)
        place_center(frame, face, cx, y, sc, 0, alpha)
    return cx - w * sc / 2, y - h * sc / 2, sc


def on_card(pos, css_box, width, css_x, css_y):
    """screen position of page point (css_x, css_y) on a card made with crop_shot(.., css_box, width)"""
    left, top, sc = pos
    s = width / css_box[2] * sc
    return left + (css_x - css_box[0]) * s, top + (css_y - css_box[1]) * s


def tap(frame, x, y, t, t0, color=VERMILION):
    """a finger tap: a dot and a ring that grows and fades"""
    u = t - t0
    if u < -0.12 or u > 0.55:
        return
    lay = Image.new("RGBA", (260, 260), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    press = clamp((u + 0.12) / 0.12)
    r = 34 - 8 * clamp(1 - abs(u) / 0.1)
    d.ellipse([130 - r, 130 - r, 130 + r, 130 + r], fill=color + (int(170 * press),), outline=WHITE + (int(255 * press),), width=5)
    if u > 0:
        rr = 34 + 90 * ease_out(u / 0.45)
        d.ellipse([130 - rr, 130 - rr, 130 + rr, 130 + rr], outline=color + (int(255 * (1 - clamp(u / 0.55))),), width=9)
    paste_rgba(frame, lay, (x - 130, y - 130))


def typed_pill(frame, text, cx, cy, t, t0, t1, size=64):
    """a pill typed word by word (never half a word) over [t0, t1]; the pill is sized for the whole line, so nothing slides"""
    if t < t0:
        return
    words = text.split()
    n = min(len(words), int((t - t0) / max(1e-6, t1 - t0) * (len(words) - 1) + 1e-6) + 1)
    f = font(900, size)
    full = words_width(text, f)
    asc = f.getbbox("H")
    lay = Image.new("RGBA", (int(full) + 90, asc[3] - asc[1] + 60), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([0, 0, lay.width - 1, lay.height - 1], lay.height / 2, fill=CREAM + (255,))
    x = 45
    for w in words[:n]:
        d.text((x, 30 - asc[1]), w, font=f, fill=NAVY + (255,))
        x += f.getlength(w) + 0.3 * size
    if n < len(words) or int(t * 2.5) % 2 == 0:
        d.rectangle([x - 0.3 * size + 8, 24, x - 0.3 * size + 16, lay.height - 24], fill=VERMILION + (255,))
    place_center(frame, lay, cx, cy, 0.9 + 0.1 * back_out(clamp((t - t0) / 0.2)))


STEPS = [("1 CITY", "b3"), ("2 COLOUR", "b7"), ("3 SAVE", "b8")]


def steps(frame, t):
    """progress: 1 CITY, 2 COLOUR, 3 SAVE; later steps stay dim until their beat"""
    if t < T["b3"] or t >= T["b8b"]:
        return
    current = sum(1 for _, b in STEPS if t >= T[b]) - 1
    bw, bh, gap = 262, 66, 14
    x = CX - (bw * 3 + gap * 2) / 2
    for i, (label, b) in enumerate(STEPS):
        lay = Image.new("RGBA", (bw + 10, bh + 10), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        fill, ink, edge = (GOLD, NAVY, NAVY) if i == current else (CREAM, NAVY, NAVY) if i < current else (NAVY2, GREY, GREY)
        d.rounded_rectangle([5, 5, 5 + bw, 5 + bh], bh / 2, fill=fill + (245,), outline=edge + (255,), width=4)
        d.text((5 + bw / 2, 5 + bh / 2), label, font=font(900, 34), fill=ink, anchor="mm")
        u = clamp((t - T[b]) / 0.3) if i == current else 1.0
        place_center(frame, lay, x + bw / 2, 205, 1 + 0.1 * math.sin(math.pi * u) if u < 1 else 1.0)
        x += bw + gap


def credit(frame):
    """the data credit on every frame (OpenStreetMap asks for it)"""
    lay = pill("map data © OpenStreetMap", 28, CREAM, NAVY, 18, 10, weight=700, alpha=215)
    place_center(frame, lay, CX, 134)


def name_pill(frame, t, at):
    sticker(frame, "CITY ROADS · FREE", CX, 206, t, at, 0, NAVY, GOLD, 40)


@lru_cache(maxsize=1)
def backdrop_source():
    """the gold Paris, blurred and dimmed, drifting behind the screenshot cards (it gives the UI beats some depth)"""
    src = img("paris_wide").filter(ImageFilter.GaussianBlur(3))
    return Image.blend(Image.new("RGB", src.size, NAVY), src, 0.3)


def backdrop(frame, t, level=1.0):
    z = 1.35
    w, h = W / z, H / z
    u = t - T["b3"]
    x0 = (W - w) / 2 + 0.45 * (W - w) * math.sin(0.23 * u)                  # an endless slow drift, never a hard stop
    y0 = (H - h) / 2 - 0.3 * (H - h) * math.sin(0.17 * u + 0.6)
    back = backdrop_source().resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + w, y0 + h))
    frame.paste(back if level >= 1 else Image.blend(Image.new("RGB", (W, H), NAVY), back, level), (0, 0))


def circle_wipe(frame, top, cx, cy, k, ring=GOLD, rmax=2100):
    """paste `top` over frame inside a circle that grows with k (0..1), with a gold edge"""
    if k >= 1:
        frame.paste(top, (0, 0))
        return
    r = int(rmax * k)
    if r <= 0:
        return
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    frame.paste(top, (0, 0), mask)
    ImageDraw.Draw(frame).ellipse([cx - r, cy - r, cx + r, cy + r], outline=ring, width=14)


# ------------------------------------------------------------------ captions
CHUNKS = [
    ["This wallpaper is", "every road", "in Paris.", "Yours", "is free."],
    ["What shape", "is your", "city?"],
    ["Barcelona's heart", "is a", "checkerboard.", "Amsterdam's?", "A spider web."],
    ["Open the", "City Roads", "site,", "type", "your city,", "hit Find,", "and tap it."],
    ["Big places", "load slower.", "Watch", "Mumbai:", "something's", "crossing", "the harbour."],
    ["That's a", "sea bridge,", "right across", "the water."],
    ["All free.", "But", "grey isn't", "wall art."],
    ["Open", "Customize", "and pick", "gold on", "midnight blue."],
    ["Save", "the picture.", "That's your", "new", "wallpaper."],
]
KEY = {"wallpaper", "city", "checkerboard", "web", "roads", "type", "find", "tap", "slower", "harbour", "bridge", "free", "art",
       "customize", "gold", "blue", "save", "new", "barcelonas", "amsterdams", "mumbai"}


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
            plan.append([part[0]["start"] - 0.04, part[-1]["end"], ch.split(), i, [w["start"] for w in part]])
        assert j == len(words), (i, "chunks do not cover the line")
    for a, b in zip(plan, plan[1:]):
        said = a[1]
        # never carry words into the next picture
        a[1] = min([b[0], said + 0.6] + [t_ for _, t_ in BEATS if t_ >= a[0] + 0.2])
    plan[-1][1] = T["loop"]
    return plan


PLAN = caption_plan()


def captions(frame, t):
    """one zone, built word by word as spoken (positions come from the whole chunk, so nothing slides), key word boxed"""
    for t0, t1, tokens, line, starts in PLAN:
        if not (t0 <= t < t1):
            continue
        if line == 0:                      # the hook headline and the typed pill already show these words
            return
        upper = [w.upper() for w in tokens]
        hi = {next((i for i, w in enumerate(tokens) if key(w) in KEY), -1)}
        size = 86
        while True:
            f = font(900, size)
            space = f.getlength(" ") + 0.08 * size
            widths = [f.getlength(w) + (36 if i in hi else 0) for i, w in enumerate(upper)]
            total = sum(widths) + space * (len(upper) - 1)
            if total <= 790:
                break
            size -= 4
        asc = f.getbbox("H")
        ch = asc[3] - asc[1]
        lay = Image.new("RGBA", (int(total) + 70, ch + 70), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        d.rounded_rectangle([0, 0, lay.width - 1, lay.height - 1], 30, fill=NAVY + (245,))
        x, y = 35, 35
        ghost = tuple(round(lerp(NAVY[c], CREAM[c], 0.34)) for c in range(3)) + (245,)   # opaque: PIL text replaces alpha,
        for i, w in enumerate(upper):                                                    # a see-through fill let the map in
            if t < starts[i] - 0.04:                             # not spoken yet: a faint ghost keeps the chunk centred
                d.text((x + (18 if i in hi else 0), y - asc[1]), w, font=f, fill=ghost)
            elif i in hi:
                d.rounded_rectangle([x, y - 18, x + widths[i], y + ch + 18], 18, fill=GOLD + (255,))
                d.text((x + 18, y - asc[1]), w, font=f, fill=NAVY + (255,))
            else:
                d.text((x, y - asc[1]), w, font=f, fill=WHITE + (255,))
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
    click1, click2 = 0.4, 0.75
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
    bell(d, ox + Wc / 2 - 80, oy + 2, 30, tt > click2, S)
    lay = lay.resize((lay.width // S, lay.height // S), Image.LANCZOS)
    rise = back_out(clamp(tt / 0.3), 1.3)
    place_center(frame, lay, cx, cy + (1 - rise) * 60, s, 0, clamp(tt / 0.12 + 0.3))


def saved_chip(frame, t, alpha=1.0):
    """the real control that saves the picture: Customize, Export, "As an image (.png)\""""
    at = word_t(8, "Save") + 0.02
    if t < at:
        return
    lay = pill("SAVE: As an image (.png)", 48, NAVY, CREAM, 34, 26, border=NAVY)     # the site's own Export control
    place_center(frame, lay, CX, 330, 0.7 + 0.3 * back_out(clamp((t - at) / 0.22)), 0, alpha)


# ------------------------------------------------------------------ the beats
FLIPS = [("city_London", "London", CREAM), ("city_Manhattan", "Manhattan", CREAM), ("city_Chandigarh", "Chandigarh", NAVY)]
PARIS_FOCUS = (450, 930)                     # near the Seine, in export px
ETOILE = (262, 850)                          # the star of avenues round the Arc de Triomphe, in export px
TYPE_BOX = (40, 318, 460, 92)                # the site's title and subtitle
NAME_BOX = (49, 408, 192, 48)                # the left part of its search box: the typed name (and its placeholder), big
FINDB_BOX = (352, 408, 139, 48)              # the right part: the "Find City Bounds" link, big
FIND_AT = (422, 431)                         # that link, page CSS px
LIST_BOX = (49, 8, 442, 139)
LOAD_BOX = (54, 52, 118, 30)                 # the spinner and "Loaded N%", big enough to read on a phone
BAR_BOX = (8, 8, 222, 48)                    # the "Customize..." button, big
SWATCH_BOX = (165, 96, 180, 48)              # the three colour swatches with their names
PICK_LINES = (183, 133, 221, 234)
PICK_BG = (246, 133, 221, 234)
PICK_AT = (CX, 600)


def bridge_screen(x0, y0, zoom):
    """the Atal Setu (projected through the app's camera in the harbour export), west to east, on screen"""
    pts = sorted(META["bridge_harbour"], key=lambda p: p[0])
    return [((x * 2 - x0) * zoom, (y * 2 - y0) * zoom) for x, y in pts]


def bridge_part(pts, k):
    """the points of the bridge from the west end up to fraction k of its on-screen width"""
    inside = [p for p in pts if -40 <= p[0] <= W + 40]
    if len(inside) < 2:
        return []
    xmax = lerp(inside[0][0], inside[-1][0], clamp(k))
    return [p for p in inside if p[0] <= xmax]


def draw_bridge(frame, seg):
    """a highlighter stroke along the bridge, with a dot at its head"""
    if len(seg) < 2:
        return
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.line(seg, fill=VERMILION + (110,), width=34, joint="curve")
    d.line(seg, fill=VERMILION + (255,), width=10, joint="curve")
    x, y = seg[-1]
    d.ellipse([x - 18, y - 18, x + 18, y + 18], fill=VERMILION + (255,), outline=WHITE + (255,), width=4)
    paste_rgba(frame, lay, (0, 0))


def phone(frame, content, k, drift=0.0):
    """the finished picture shrinks into a plain phone outline (k 0..1), then keeps breathing a little: our graphic, so it is
    tagged ILLUSTRATION"""
    e = ease_io(k)
    s = lerp(1.0, 0.43, e) * (1 + 0.02 * clamp(drift / 2.5))
    cx, cy = lerp(W / 2, CX, e), lerp(H / 2, 700, e)
    w, h = round(W * s), round(H * s)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).rounded_rectangle([cx - w / 2 - 30, cy - h / 2 - 30, cx + w / 2 + 30, cy + h / 2 + 30], 100 * s + 30,
                                           fill=GOLD + (int(70 * e),))
    paste_rgba(frame, glow.filter(ImageFilter.GaussianBlur(40)), (0, 0))
    small = content.resize((w, h), Image.LANCZOS)
    radius = max(1, int(90 * e * s))
    frame.paste(small, (round(cx - w / 2), round(cy - h / 2)), rounded_mask(w, h, radius))
    if e > 0.05:
        d = ImageDraw.Draw(frame)
        d.rounded_rectangle([cx - w / 2 - 8, cy - h / 2 - 8, cx + w / 2 + 8, cy + h / 2 + 8], radius + 8, outline=CREAM, width=int(lerp(2, 12, e)))
        d.rounded_rectangle([cx - 70 * e, cy - h / 2 + 14, cx + 70 * e, cy - h / 2 + 14 + 30 * e], 15, fill=(5, 8, 22))
    if e >= 1:
        place_center(frame, pill("ILLUSTRATION", 28, CREAM, NAVY2, 16, 8, weight=700), cx, cy + h / 2 + 36)


def draw(t):
    t = max(0.0, min(t, DUR - 1e-6))
    name = ORDER[beat_at(t)]
    t0, t1 = beat_span(name)
    u = t - t0
    span = max(1e-6, t1 - t0)
    frame = Image.new("RGB", (W, H), NAVY)

    if name == "b0":
        # an immediate zoom out from the Seine that keeps moving until 2 s; the claim is whole at frame 0; then a punch in
        k = 1 - (1 - clamp(t / 2.0)) ** 2
        fx, fy = PARIS_FOCUS
        punch = ease_io((t - 2.0) / 0.6)
        if t < 2.0:
            z, fx, fy = lerp(1.9, 1.02, k), lerp(fx, W / 2, k), lerp(fy, H / 2, k)
        else:
            z = lerp(1.02, 1.5 + 0.04 * clamp(t - 2.6, 0, 2), punch)
            fx, fy = lerp(W / 2, ETOILE[0] + 140, punch), lerp(H / 2, ETOILE[1] + 100, punch)
        m, _, y0 = view("paris_wide", z, fx, fy)
        frame.paste(m, (0, int(80 * k)))
        labels = int((1715 - y0) * z + 80 * k)           # the export's own labels: cover them only when they are in view
        if labels < H:
            ImageDraw.Draw(frame).rectangle([0, labels, W, H], fill=NAVY)
        paste_rgba(frame, scrim(780), (0, 0))
        headline(frame, [("THIS WALLPAPER IS", 82, CREAM, None), ("EVERY ROAD", 150, CREAM, None), ("IN PARIS", 176, NAVY, GOLD)],
                 None, t, top=200)
        typed_pill(frame, "YOURS IS FREE", CX, 690, t, 1.95, 2.6)        # typed as the voice says it
    elif name == "b1":
        n = len(FLIPS)
        step = span / n
        i = min(n - 1, int(u / step))
        stem, label, ink = FLIPS[i]
        uu = u - i * step
        punch = 0.06 * (1 - ease_out(uu / 0.25))
        m, _, _ = view(stem, 1.1 + punch + 0.03 * uu / step, W / 2, 872)
        frame.paste(m, (0, 0))
        dark_map = ink == CREAM
        paste_rgba(frame, scrim(580, 236, NAVY if dark_map else (234, 217, 181)), (0, 0))
        city_name(frame, label, t, t0 + i * step, 360, ink)
        name_pill(frame, t, T["b1"])
    elif name in ("b2", "b2b"):
        stem, label = ("zoom_Barcelona", "Barcelona") if name == "b2" else ("zoom_Amsterdam", "Amsterdam")
        fx, fy = (540, 860) if name == "b2" else (540, 880)
        m, _, _ = view(stem, 1.1 + 0.14 * ease_io(u / span), fx, fy)
        frame.paste(m, (0, 0))
        paste_rgba(frame, scrim(600, 236, NAVY if name == "b2" else (14, 59, 58)), (0, 0))
        city_name(frame, label, t, t0, 370, CREAM)
        name_pill(frame, t, T["b1"])
    elif name in ("b3", "b3f"):
        backdrop(frame, t)
        if name == "b3":
            headline(frame, [("SEARCH", 150, CREAM, None), ("YOUR TOWN", 130, NAVY, GOLD)], t0, t, top=290)
        else:
            headline(frame, [("HIT", 150, CREAM, None), ("FIND", 190, NAVY, GOLD)], t0, t, top=290)
        card(frame, crop_shot("home", TYPE_BOX, 860), 690, u=t - T["b3"])
        typed_t0, typed_t1 = T["b3"] + 0.3, T["b3f"] - 0.15
        n = int(clamp((t - typed_t0) / max(1e-6, typed_t1 - typed_t0)) * 6)
        shot = "home" if t < typed_t0 or n == 0 else f"type_{min(5, n - 1)}"
        pos = card(frame, crop_shot(shot, NAME_BOX, 760), 940, u=t - T["b3"] - 0.06, width=8)
        if name == "b3":
            tx, ty = on_card(pos, NAME_BOX, 760, 196, 431)          # in the box, clear of the typed name
            tap(frame, tx, ty, t, typed_t0 - 0.12)
        if t >= typed_t0 + 0.2:             # the link appears on the site once something is typed
            pos = card(frame, crop_shot("type_5", FINDB_BOX, 560), 1170, u=t - typed_t0 - 0.2, border=GOLD, width=8)
            tx, ty = on_card(pos, FINDB_BOX, 560, *FIND_AT)
            tap(frame, tx, ty, t, word_t(3, "Find") - 0.05)
    elif name == "b3b":
        backdrop(frame, t)
        headline(frame, [("TAP YOUR", 140, CREAM, None), ("CITY", 170, NAVY, GOLD)], t0, t, top=290)
        pos = card(frame, crop_shot("list", LIST_BOX, 850), 850, u=u, push=u / span)
        tx, ty = on_card(pos, LIST_BOX, 850, 250, 110)
        tap(frame, tx, ty, t, word_t(3, "tap") + 0.05)
    elif name == "b4":
        backdrop(frame, t)
        headline(frame, [("LARGE CITIES", 120, CREAM, None), ("MAY NEED 200MB+", 110, NAVY, GOLD)], t0, t, top=300)
        sticker(frame, "THE SITE'S OWN WARNING", CX, 640, t, t0 + 0.25, -2, NAVY, CREAM, 40)
        n = len(META["loads"]) - 1                      # skip the barely started first state
        i = 1 + min(n - 1, int(clamp(u / max(1e-6, span - 0.05)) * n))
        card(frame, crop_shot(f"load_{i}", LOAD_BOX, 720), 900, u=u - 0.08, border=CREAM, width=6, push=u / span, zoom=0.08)
        if u >= 0.08:                                    # our bar, at the percentage the site shows
            pct = int(META["loads"][i].split()[1].rstrip("%")) / 100
            d = ImageDraw.Draw(frame)
            d.rounded_rectangle([110, 1060, 830, 1100], 20, fill=NAVY2, outline=CREAM, width=3)
            d.rounded_rectangle([116, 1066, 116 + int(708 * pct), 1094], 14, fill=GOLD)
        sticker(frame, "SLOWED TO SHOW PROGRESS", CX, 1185, t, t0 + 0.25, 0, CREAM, NAVY2, 34, GOLD)
    elif name == "b4b":
        # the plain map is drawn out from the middle (the site shows it all at once; the reveal is our transition), then the
        # camera dives to the harbour crossing the voice points at
        e = ease_io((u - 0.35) / max(1e-6, span - 0.35))
        z = lerp(1.12, 1.55, e)
        m, _, y0 = view("mumbai_plain", z, lerp(540, 640, e), lerp(880, 1920, e))
        if (1715 - y0) * z < H:
            ImageDraw.Draw(m).rectangle([0, int((1715 - y0) * z), W, H], fill=SITE)
        backdrop(frame, t)
        circle_wipe(frame, m, CX, 860, ease_out(u / 0.6), rmax=1400)
        sticker(frame, "WATCH THE HARBOUR", CX, 330, t, t0 + 0.12, -2, NAVY, GOLD, 56)
    elif name == "b5":
        # the camera follows the head of the highlight along the bridge
        k = ease_io((t - (word_t(5, "sea") - 0.35)) / 1.2)
        z = 1.08 + 0.14 * ease_io(u / span)
        fx = lerp(440, 640, k)
        m, x0, y0 = view("mumbai_harbour", z, fx, H - (H / z) / 2)
        frame.paste(m, (0, 0))
        pts = bridge_screen(x0, y0, z)
        draw_bridge(frame, bridge_part(pts, k))
        ImageDraw.Draw(frame).rectangle([0, 1700, W, H], fill=SITE)    # the export's own labels would sit half cut here
        near = min(pts, key=lambda p: abs(p[0] - (CX + 40)))      # labels round the bridge, not over it
        sticker(frame, "ATAL SETU", CX, int(near[1]) - 190, t, word_t(5, "bridge") - 0.1, -2, WHITE, VERMILION, 60)
        sea = text_layer("the sea", serif(78, 600, True), (86, 110, 150), 20)
        under = max((p[1] for p in pts if CX + 130 <= p[0] <= CX + 330), default=near[1])   # the line moves under the pan
        place_center(frame, sea, CX + 230, under + 55, alpha=clamp((t - word_t(5, "bridge") - 0.3) / 0.3))
    elif name == "b6":
        m, _, _ = view("mumbai_south", 1.12 + 0.1 * ease_out(u / span), 520, 800)
        frame.paste(m, (0, 0))
        sticker(frame, "ALL FREE", CX, 420, t, t0 + 0.08, -4, NAVY, GOLD, 130)
        sticker(frame, "NO SIGN-UP", CX + 40, 640, t, t0 + 0.2, 3, CREAM, NAVY, 70, GOLD)
    elif name == "b6b":
        e = ease_io(u / span)
        z = 1.1 + 0.12 * e
        m, _, y0 = view("mumbai_plain", z, lerp(540, 500, e), lerp(880, 940, e))
        if (1715 - y0) * z < H:
            ImageDraw.Draw(m).rectangle([0, int((1715 - y0) * z), W, H], fill=SITE)
        frame.paste(m, (0, 0))
        headline(frame, [("GREY?", 180, CREAM, NAVY), ("NOT ART YET", 100, NAVY, GOLD)], t0, t, top=280)
        pos = card(frame, crop_shot("mumbai_plain_screen", BAR_BOX, 720), 1150, u=u - 0.3, border=NAVY)
        tx, ty = on_card(pos, BAR_BOX, 720, 196, 32)     # beside the word, not on it
        tap(frame, tx, ty, t, t1 - 0.3)
    elif name in ("b7", "b7b", "b7c", "sil"):
        # the real colours as the site applies them: gold lines first (on its cream), then the midnight pick; navy lands after
        plain, _, _ = view("mumbai_plain")
        frame.paste(plain, (0, 0))
        t_gold = T["b7b"] + 0.1
        if t >= t_gold:
            gold, _, _ = view("mumbai_goldlines")
            circle_wipe(frame, gold, *PICK_AT, ease_out((t - t_gold) / 0.35))
        if name == "b7":
            headline(frame, [("PICK YOUR", 120, CREAM, NAVY), ("COLOURS", 150, NAVY, GOLD)], t0, t, top=280)
            pos = card(frame, crop_shot("customize", SWATCH_BOX, 820), 780, u=u - 0.1, push=u / span, border=NAVY)
            tx, ty = on_card(pos, SWATCH_BOX, 820, 190, 114)
            tap(frame, tx, ty, t, word_t(7, "pick") - 0.02)
        else:
            headline(frame, [("LINES", 130, NAVY, GOLD)] if name == "b7b" else [("BACKGROUND", 110, CREAM, NAVY)],
                     t0, t, top=270)
            bob = 6 * math.sin((t - T["b7b"]) * 4.0)
            if name == "b7b":
                card(frame, crop_shot("pick_lines_set", PICK_LINES, 440), 640 + bob, u=t - T["b7b"], border=NAVY)
            else:
                t_type = word_t(7, "blue") - 0.05
                shot = "pick_background_open" if t < t_type else "pick_background_set"
                grow = 1 + 0.06 * ease_io((t - T["sil"]) / max(1e-6, T["b8"] - T["sil"]))
                card(frame, crop_shot(shot, PICK_BG, round(440 * grow)), 640 + bob, u=t - T["b7c"], border=NAVY)
                # the labels need a light colour too, or the city name and map credit vanish on navy
                sticker(frame, "+ LABELS: CREAM", CX, 975, t, T["b7c"] + 0.15, -2, NAVY, CREAM, 52, NAVY)
    elif name == "b8":
        # the reveal: midnight blue floods out from the picker, then the finished picture is left clean
        gold_lines, _, _ = view("mumbai_goldlines")
        m, _, _ = view("mumbai_gold", 1.0 + 0.05 * ease_out((t - REVEAL) / 2.0))
        frame.paste(gold_lines, (0, 0))
        circle_wipe(frame, m, *PICK_AT, ease_out((t - REVEAL) / 0.35))
        if t - REVEAL < 0.15:                            # the picker rides the flood for a moment
            card(frame, crop_shot("pick_background_set", PICK_BG, 466), 640 + 6 * math.sin((t - T["b7b"]) * 4.0), border=NAVY)
        saved_chip(frame, t)
    elif name == "b8b":
        m, _, _ = view("mumbai_gold", 1.0 + 0.05 * ease_out((t - REVEAL) / 2.0))
        backdrop(frame, t, 0.55)
        phone(frame, m, u / 0.45, drift=u - 0.45)
        if u < 0.25:
            saved_chip(frame, t, 1 - u / 0.25)
        if t >= CTA_AT:
            headline(frame, [("WHICH CITY WOULD YOU PICK?", 64, NAVY, GOLD)], CTA_AT, t, top=170)
        subscribe(frame, t, SUB_AT, CX, 1248, 0.62)         # under the phone, not across the wallpaper
    else:                                                     # loop: a gold ring opens back onto the first frame
        k = ease_io(u / span)
        last = draw(T["loop"] - 1.0 / FPS)
        circle_wipe(last, draw_hook_start(), CX, 860, k, rmax=1300)
        return last
    steps(frame, t)
    credit(frame)                                           # the OpenStreetMap credit stays through the end card
    captions(frame, t)
    return frame


@lru_cache(maxsize=1)
def draw_hook_start():
    return draw(0.0)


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
