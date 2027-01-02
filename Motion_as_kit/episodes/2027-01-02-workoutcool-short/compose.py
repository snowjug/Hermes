"""compose.py: the whole picture of this Short, composited with PIL from REAL captures of workout.cool (tools/capture.py).

    PY=~/hermes-run/venv-media/bin/python
    $PY compose.py --stills 0,1.2,3.5 --out sheet.jpg      # check frames (--full: full-size PNGs into the folder --out)
    $PY compose.py --beats                                 # beat start times
    nice -n 10 $PY compose.py                              # out/picture.mp4 (1080x1920, 30 fps, no audio)

Timings come from data/lyrics.json and data/audio.json (PLACEHOLDER_VOICE=1: rough timings from script.json for layout
stills). The screens are crops of real screenshots of workout.cool (no account); the walkthrough is one session (Bench +
Dumbbell ticked, every move shown needs only those). Exercise pictures (Fit'distance) are cropped out and no video is shown.
Headlines, step chips, stickers, the TAKEN crosses, tap rings, backgrounds, captions and the subscribe card are ours.
"""
import argparse
import json
import math
import os
import pathlib
import subprocess
from functools import lru_cache

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

EP = pathlib.Path(__file__).resolve().parent
KIT = EP.parents[1]
FONTS = KIT / "app/public/fonts"
CAP = pathlib.Path.home() / "hermes-run/daily/runs/r20270102-0320-1/assets/cap"
W, H, FPS = 1080, 1920, 30
CX = 480                                    # centre of the Shorts safe area (x 60..900 for cards)
CAPTION_Y = 1428

INK, INK2, GRAPHITE = (16, 18, 20), (27, 31, 36), (58, 65, 75)
VOLT, WHITE = (204, 255, 51), (255, 255, 255)
CORAL, BLUE, GREEN, ASH = (255, 106, 61), (47, 107, 255), (34, 197, 94), (154, 163, 174)
RED = (255, 0, 51)                          # YouTube's button red

Image.MAX_IMAGE_PIXELS = None
META = json.loads((CAP / "meta.json").read_text())
STORY = META["story"]


# ------------------------------------------------------------------ basics
@lru_cache(maxsize=256)
def font(weight=900, size=60, width=1000):
    return ImageFont.truetype(str(FONTS / f"Archivo-w{width}-{weight}.ttf"), size)


@lru_cache(maxsize=None)
def img(name):
    return Image.open(CAP / f"{name}.png").convert("RGB")


def px_per_css(name):
    if name.startswith("st_"):
        return 3
    if name.startswith("premium360_") or name.endswith("_4x"):
        return 4
    return 2


@lru_cache(maxsize=128)
def crop(name, box, width):
    """page box = (x0, y0, x1, y1) in CSS px of screenshot `name`, resized to `width` px"""
    s = px_per_css(name)
    x0, y0, x1, y1 = box
    return img(name).resize((width, round(width * (y1 - y0) / (x1 - x0))), Image.LANCZOS, box=(x0 * s, y0 * s, x1 * s, y1 * s))


def xywh(b, pad=0.0):
    return (b[0] - pad, b[1] - pad, b[0] + b[2] + pad, b[1] + b[3] + pad)


def centre(b):
    return b[0] + b[2] / 2, b[1] + b[3] / 2


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def ease_out(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def ease_io(x):
    x = clamp(x)
    return 4 * x * x * x if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def back_out(x, s=1.6):
    x = clamp(x) - 1
    return max(0.0, x * x * ((s + 1) * x + s) + 1)


def lerp(a, b, k):
    return a + (b - a) * k


def snap(t):
    return math.floor(t * FPS) / FPS


def key(w):
    return "".join(c for c in w.lower() if c.isalnum())


# ------------------------------------------------------------------ the voice timeline
def placeholder_voice():
    """rough word timings from script.json, only for layout stills before the voice exists (PLACEHOLDER_VOICE=1)"""
    t, out = 0.12, []
    for line in json.loads((EP / "script.json").read_text())["lines"]:
        ws = []
        for w in line["text"].split():
            ws.append({"w": w, "start": t, "end": t + 0.27})
            t += 0.31
        out.append({"words": ws, "start": ws[0]["start"], "end": ws[-1]["end"]})
        t += 0.3 + max(0.0, line.get("pause_after", 0.3) - 0.3)
    return out, t + 0.2


if os.environ.get("PLACEHOLDER_VOICE"):
    LY, DUR = placeholder_voice()
else:
    LY = json.loads((EP / "data" / "lyrics.json").read_text())["lines"]
    DUR = float(json.loads((EP / "data" / "audio.json").read_text())["duration"])
NFRAMES = round(DUR * FPS)


def word_t(i, word, end=False, nth=0):
    return [x for x in LY[i]["words"] if key(x["w"]) == key(word)][nth]["end" if end else "start"]


def cut(i):
    """the picture changes a moment before line i starts"""
    return max(0.0, snap(LY[i]["start"] - 0.14))


def on(i, word, lead=0.1, nth=0):
    return snap(word_t(i, word, nth=nth) - lead)


T = {
    "now": on(0, "Now"),                    # NOW WHAT? muscle roulette
    "kit": cut(1),                          # "Say it's packed": the equipment screen
    "muscles": cut(2),                      # "But which moves?": the whole body map, pushing in
    "tapm": on(2, "Tap"),                   # tap chest and biceps
    "go": snap(LY[2]["end"] + 0.06),        # the real Continue button, inside the silence
    "moves": snap(LY[3]["start"] - 0.06),   # the RESULT (music drops just before: episode.json music.drop)
    "how": on(3, "with"),                   # the written steps
    "list": cut(4),                         # "Think it's just a list?" then the real Start button
    "live": cut(5),                         # the live session
    "free": on(5, "Free,"),                 # the free plan card
    "paid": on(5, "The"),                   # the catch
    "home": cut(6),                         # "No gym yet?": one shot, equipment then the bodyweight list
    "cta": on(6, "before", 0.1),            # which muscle first? over the last words; the video loops on a hard cut
}
ORDER = ["hook", "now", "kit", "muscles", "tapm", "go", "moves", "how", "list", "live", "free", "paid", "home", "cta"]
BEATS = [(n, T.get(n, 0.0)) for n in ORDER]
assert all(a[1] < b[1] for a, b in zip(BEATS, BEATS[1:])), [(n, round(t, 2)) for n, t in BEATS]


def beat_at(t):
    k = 0
    for i, (_, t0) in enumerate(BEATS):
        if t >= t0 - 1e-6:
            k = i
    return k


def beat_span(name):
    i = ORDER.index(name)
    return BEATS[i][1], (BEATS[i + 1][1] if i + 1 < len(BEATS) else DUR)


# ------------------------------------------------------------------ drawing helpers
@lru_cache(maxsize=128)
def rounded_mask(w, h, r):
    m = Image.new("L", (w * 2, h * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * 2 - 1, h * 2 - 1], r * 2, fill=255)
    return m.resize((w, h), Image.LANCZOS)


@lru_cache(maxsize=64)
def shadow(w, h, r=34, blur=30, alpha=140):
    pad = blur * 2
    s = Image.new("L", (w + pad * 2, h + pad * 2), 0)
    ImageDraw.Draw(s).rounded_rectangle([pad, pad, pad + w, pad + h], r, fill=alpha)
    out = Image.new("RGBA", s.size, (6, 8, 10, 0))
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


def place_center(dst, layer, cx, cy, scale=1.0, angle=0.0, alpha=1.0, smooth=False):
    if scale <= 0 or alpha <= 0:
        return
    if smooth and 0.85 <= scale <= 1.15:
        # sub-pixel placement and size, so slow scrolls and push-ins glide instead of stepping a whole pixel every few frames
        layer = layer.convert("RGBa")                          # premultiplied: no dark fringe on rotated or shifted edges
        layer = ImageOps.expand(layer, 2)                      # a clear margin, so a card edge at the border can anti-alias
        if abs(angle) > 0.02:
            layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
        w, h = layer.width * scale, layer.height * scale
        left, top = cx - w / 2, cy - h / 2
        x0, y0 = math.floor(left), math.floor(top)
        fx, fy = left - x0, top - y0
        layer = layer.transform((math.ceil(w + fx), math.ceil(h + fy)), Image.AFFINE,
                                (1 / scale, 0, -fx / scale, 0, 1 / scale, -fy / scale), Image.BICUBIC).convert("RGBA")
        paste_rgba(dst, layer, (x0, y0), alpha)
        return
    if abs(scale - 1.0) > 1e-4:
        layer = layer.resize((max(1, round(layer.width * scale)), max(1, round(layer.height * scale))), Image.BICUBIC)
    if abs(angle) > 0.02:
        layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
    paste_rgba(dst, layer, (cx - layer.width / 2, cy - layer.height / 2), alpha)


def words_width(s, f):
    words = s.split()
    return sum(f.getlength(w) for w in words) + 0.28 * f.size * (len(words) - 1)


@lru_cache(maxsize=256)
def text_layer(s, size, fill, width=875, weight=900, pad=24):
    f = font(weight, size, width)
    bb = f.getbbox(s)
    lay = Image.new("RGBA", (int(words_width(s, f)) + pad * 2, bb[3] - bb[1] + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    x = pad
    for w in s.split():
        d.text((x, pad - bb[1]), w, font=f, fill=fill + (255,))
        x += f.getlength(w) + 0.28 * f.size
    return lay


def fit_size(s, size, maxw, width=875, weight=900):
    while words_width(s, font(weight, size, width)) > maxw and size > 20:
        size -= 2
    return size


def headline(frame, lines, t, t0, top=290, maxw=800, gap=22):
    """centred big lines [(text, size, colour, box or None)] popping in one after the other (all there when t0 is None)"""
    y = top
    for i, (s, size, color, box) in enumerate(lines):
        size = fit_size(s, size, maxw - (60 if box else 0))
        lay = text_layer(s, size, color)
        h = lay.height - 48
        k = 1.0 if t0 is None else clamp((t - t0 + 1.5 / FPS - 0.07 * i) / 0.18)
        sc = 0.72 + 0.28 * back_out(k)
        if box is not None:
            bw, bh = lay.width - 48 + 64, h + 44
            if k > 0:
                bl = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
                ImageDraw.Draw(bl).rounded_rectangle([0, 0, bw - 1, bh - 1], 26, fill=box + (255,))
                bl.alpha_composite(lay, (8, -2))
                place_center(frame, bl, CX, y + bh / 2, sc)
            y += bh + gap
        else:
            if k > 0:
                place_center(frame, lay, CX, y + h / 2, sc)
            y += h + gap
    return y


@lru_cache(maxsize=64)
def pill(s, size, fg, bg, padx=30, pady=18, border=None, weight=900, width=1000):
    f = font(weight, size, width)
    asc = f.getbbox("H")
    w = int(words_width(s, f)) + padx * 2
    h = asc[3] - asc[1] + pady * 2
    lay = Image.new("RGBA", (w + 12, h + 12), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([6, 6, 6 + w, 6 + h], h / 2, fill=bg + (255,), outline=(border + (255,)) if border else None,
                        width=5 if border else 0)
    x = 6 + padx
    for word in s.split():
        d.text((x, 6 + pady - asc[1]), word, font=f, fill=fg + (255,))
        x += f.getlength(word) + 0.28 * size
    return lay


def sticker(frame, text, cx, cy, t, at, angle=0.0, fg=INK, bg=VOLT, size=64, border=INK, dur=0.2):
    if t < at:
        return
    lay = pill(text, size, fg, bg, 36, 28, border=border)
    place_center(frame, lay, cx, cy, 0.6 + 0.4 * back_out(clamp((t - at) / dur)), angle)


@lru_cache(maxsize=8)
def stripes(base, line):
    """a wide diagonal athletic pattern; drifting it keeps the background alive"""
    tile = Image.new("RGB", (W + 240, H + 240), base)
    d = ImageDraw.Draw(tile)
    for x in range(-H - 240, W + 240, 240):
        d.polygon([(x, H + 240), (x + 56, H + 240), (x + H + 296, 0), (x + H + 240, 0)], fill=line)
    return tile


BG = {"volt": (VOLT, (198, 249, 44), (236, 255, 170)), "ink": (INK, (21, 24, 28), (44, 54, 66)),
      "coral": (CORAL, (250, 100, 56), (255, 150, 112)), "brick": ((196, 56, 38), (186, 50, 34), (228, 96, 72))}


@lru_cache(maxsize=4)
def glow(kind):
    """a soft light behind the content and a light vignette"""
    light = Image.new("L", (W // 4, H // 4), 0)
    d = ImageDraw.Draw(light)
    cx, cy = CX // 4, 820 // 4
    for i in range(40, 0, -1):
        r = i * 7
        d.ellipse([cx - r, cy - r * 1.2, cx + r, cy + r * 1.2], fill=int(190 * (1 - i / 40) ** 1.4))
    light = light.filter(ImageFilter.GaussianBlur(12)).resize((W, H), Image.BICUBIC)
    lay = Image.new("RGBA", (W, H), BG[kind][2] + (0,))
    lay.putalpha(light)
    return lay


def background(kind, t):
    base, line, _ = BG[kind]
    off = int((t * 46) % 240)
    frame = stripes(base, line).crop((off, 0, off + W, H))         # the stripes drift against the cards' push
    frame.paste(glow(kind), (0, 0), glow(kind))
    return frame


def card_face(content, pad=0, r=34, border=None, width=7, fill=WHITE):
    w, h = content.width + 2 * pad, content.height + 2 * pad
    face = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    inner = Image.new("RGB", (w, h), fill)
    inner.paste(content, (pad, pad))
    face.paste(inner, (0, 0), rounded_mask(w, h, r))
    if border:
        ring = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(ring).rounded_rectangle([0, 0, w - 1, h - 1], r, outline=border + (255,), width=width)
        face.alpha_composite(ring)
    return face


def card(frame, content, cy, t, t0, cx=CX, border=None, push=0.03, span=2.5, rise=70, r=34, width=7, pad=0, tilt=2.5,
         fill=WHITE):
    """a screenshot crop (inside a `pad` px margin) as a rounded card with a shadow -> (left, top, scale) of the crop on
    screen. Settles in at t0 with a small tilt and keeps pushing in slowly"""
    if t < t0:
        return None
    w, h = content.width + 2 * pad, content.height + 2 * pad
    k = back_out(clamp((t - t0) / 0.24), 1.2)
    sc = (0.9 + 0.1 * k) * (1 + push * ease_io((t - t0) / span))
    dy = rise * (1 - k)
    angle = tilt * (1 - k)
    face = card_face(content, pad, r, border, width, fill)
    place_center(frame, shadow(w, h, r), cx, cy + dy + 22, sc, angle, smooth=True)
    place_center(frame, face, cx, cy + dy, sc, angle, smooth=True)
    return cx - w * sc / 2 + pad * sc, cy + dy - h * sc / 2 + pad * sc, sc


def point(pos, box, width, css_x, css_y):
    """screen position of page point (css_x, css_y) on a card made from crop(name, box, width)"""
    left, top, sc = pos
    s = width / (box[2] - box[0]) * sc
    return left + (css_x - box[0]) * s, top + (css_y - box[1]) * s


def tap(frame, x, y, t, t0, color=CORAL):
    """a finger tap: a dot that presses and a ring that grows and fades"""
    u = t - t0
    if u < -0.14 or u > 0.55:
        return
    lay = Image.new("RGBA", (300, 300), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    press = clamp((u + 0.14) / 0.14)
    r = 40 - 10 * clamp(1 - abs(u) / 0.1)
    d.ellipse([150 - r, 150 - r, 150 + r, 150 + r], fill=color + (int(200 * press),), outline=WHITE + (int(255 * press),), width=6)
    if u > 0:
        rr = 40 + 100 * ease_out(u / 0.45)
        d.ellipse([150 - rr, 150 - rr, 150 + rr, 150 + rr], outline=color + (int(255 * (1 - clamp(u / 0.55))),), width=11)
    paste_rgba(frame, lay, (x - 150, y - 150))


def badge(frame, kind):
    """the tool's name and that it is free, on the walkthrough"""
    lay = pill("workout.cool · FREE", 34, INK if kind != "volt" else VOLT, VOLT if kind != "volt" else INK, 24, 14)
    place_center(frame, lay, CX, 196)


STEPS = [("EQUIPMENT", "kit"), ("MUSCLES", "muscles"), ("EXERCISES", "moves")]


def check_mark(d, x, y, s, color):
    d.line([(x - s, y), (x - s * 0.3, y + s * 0.7), (x + s, y - s * 0.7)], fill=color, width=max(3, int(s * 0.45)), joint="curve")


def steps(frame, t, kind):
    """progress through the app's three steps: done ones ticked, later ones faint until their beat"""
    current = sum(1 for _, b in STEPS if t >= T[b]) - 1
    bw, bh, gap = 262, 64, 14
    x = CX - (bw * 3 + gap * 2) / 2
    dark = kind != "volt"
    for i, (label, b) in enumerate(STEPS):
        lay = Image.new("RGBA", (bw + 12, bh + 12), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        box = [6, 6, 6 + bw, 6 + bh]
        if i == current:
            fill, fg, edge = (VOLT, INK, VOLT) if dark else (INK, VOLT, INK)
        elif i < current:
            fill, fg, edge = (INK2, VOLT, VOLT) if dark else (WHITE, INK, INK)
        else:
            fill, fg, edge = (INK2, ASH, GRAPHITE) if dark else (VOLT, (90, 110, 30), (120, 150, 40))
        d.rounded_rectangle(box, bh / 2, fill=fill + (255,), outline=edge + (255,), width=4)
        tx = 6 + bw / 2 + (16 if i < current else 0)
        d.text((tx, 6 + bh / 2), label, font=font(900, 31, 875), fill=fg + (255,), anchor="mm")
        if i < current:
            check_mark(d, tx - font(900, 31, 875).getlength(label) / 2 - 22, 6 + bh / 2, 11, fg + (255,))
        u = clamp((t - T[b]) / 0.3) if i == current else 1.0
        place_center(frame, lay, x + bw / 2, 274, 1 + 0.12 * math.sin(math.pi * u) if u < 1 else 1.0)
        x += bw + gap


# ------------------------------------------------------------------ exercise rows of one screenshot
@lru_cache(maxsize=32)
def row_card(name, index, width):
    """the muscle badge and the name of one exercise row (the third-party picture and the buttons are left out)"""
    if name == "st_list":
        r = STORY["rows"][index]
        box = (r["badge"][0] - 8, r["row"][1] + 16, 318, r["row"][1] + 45)    # the longest name here ends at x 310
    else:                                                  # the bodyweight list (2x capture, rows 61 css apart from y 364)
        box = (82, 364 + 61 * index + 16, 304, 364 + 61 * index + 45)   # tight on the names, so they read big
    body = crop(name, box, width - 40)
    lay = Image.new("RGBA", (width, body.height + 28), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([0, 0, width - 1, lay.height - 1], 24, fill=WHITE + (255,))
    lay.paste(body, (20, 14))
    return lay


def rows(frame, t, t0, name, count, ys, width=780, gap=0.08, slide=900, alpha=1.0, tilt=0.0, blur=0.0):
    """exercise rows flying in from the right, one by one"""
    for i in range(count):
        at = t0 + i * gap
        if t < at:
            break
        lay = row_card(name, i, width)
        k = back_out(clamp((t - at) / 0.28), 1.1)
        cx = CX + slide * (1 - k)
        if blur > 0:                                           # blur the content only, so the card keeps crisp rounded edges
            a = lay.getchannel("A")
            flat = Image.new("RGB", lay.size, WHITE)
            flat.paste(lay, (0, 0), a)
            lay = flat.filter(ImageFilter.GaussianBlur(blur)).convert("RGBA")
            lay.putalpha(a)
        place_center(frame, shadow(lay.width, lay.height, 26, 16, 90), cx, ys[i] + 12, 1.0, tilt, alpha, smooth=True)
        place_center(frame, lay, cx, ys[i], 1 + 0.012 * ease_io((t - at) / 2.5), tilt, alpha, smooth=True)


# ------------------------------------------------------------------ captions
CHUNKS = {
    0: ["You just paid", "for the gym.", "Now what", "do you do", "in there?"],
    1: ["Say it's", "packed,", "and all you get is", "a bench", "and dumbbells."],
    2: ["But which", "moves?", "Tap the", "muscles", "you want", "on this body."],
    3: ["There's your", "workout.", "Six moves,", "with steps", "for each."],
    4: ["Think it's", "just a list?", "Press Start."],
    5: ["workout.cool", "tracks", "every set.", "Free,", "no sign-up.", "The catch?", "You pay for", "advanced stats,",
        "unlimited history", "and no ads."],
    6: ["No gym yet?", "Go to", "workout.cool,", "pick", "Bodyweight,", "and train", "before you pay", "for one."],
}
# chunks a big headline already shows at the same moment: one text per beat
SUPPRESSED = {(0, "You just paid"), (0, "for the gym."), (0, "Now what"), (3, "Six moves,"), (5, "The catch?"), (6, "No gym yet?"),
              (6, "workout.cool,")}
KEY_WORDS = {"packed", "bench", "dumbbells", "moves", "muscles", "body", "workout", "steps", "list", "start", "set", "free",
             "signup", "ads", "stats", "history", "gym", "workoutcool", "bodyweight", "train", "pay"}


def caption_plan():
    plan = []
    for i, chunks in CHUNKS.items():
        words = LY[i]["words"]
        j = 0
        for ch in chunks:
            n = len(ch.split())
            part = words[j:j + n]
            assert [key(w["w"]) for w in part] == [key(x) for x in ch.split()], (i, ch, [w["w"] for w in part])
            j += n
            plan.append([part[0]["start"] - 0.04, part[-1]["end"], ch, i, [w["start"] for w in part]])
        assert j == len(words), (i, "chunks do not cover the line")
    for a, b in zip(plan, plan[1:]):
        a[1] = min([b[0], a[1] + 0.6] + [at for beat, at in BEATS if at >= a[0] + 0.25 and beat != "cta"])
    plan[-1][1] = min(DUR, plan[-1][1] + 0.5)
    return [p for p in plan if (p[3], p[2]) not in SUPPRESSED]


PLAN = caption_plan()


@lru_cache(maxsize=256)
def caption_layer(chunk, shown):
    tokens = chunk.split()
    words = [w.rstrip(",") for w in tokens]
    words = [w if key(w) == "workoutcool" else w.upper() for w in words]
    hi = next((i for i, w in enumerate(tokens) if key(w) in KEY_WORDS), -1)
    size = 80
    while True:
        f = font(900, size)
        space = 0.3 * size
        widths = [f.getlength(w) + (36 if i == hi else 0) for i, w in enumerate(words)]
        total = sum(widths) + space * (len(words) - 1)
        if total <= 740 or size <= 50:
            break
        size -= 4
    asc = f.getbbox("H")
    ch = asc[3] - asc[1]
    lay = Image.new("RGBA", (int(total) + 70, ch + 70), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([0, 0, lay.width - 1, lay.height - 1], 30, fill=INK + (255,), outline=(96, 104, 116, 255), width=3)
    ghost = tuple(round(lerp(INK[c], WHITE[c], 0.68)) for c in range(3)) + (255,)    # opaque: PIL text replaces alpha
    x, y = 35, 35
    for i, w in enumerate(words):
        if i >= shown:
            d.text((x + (18 if i == hi else 0), y - asc[1]), w, font=f, fill=ghost)
        elif i == hi:
            d.rounded_rectangle([x, y - 19, x + widths[i], y + ch + 19], 18, fill=VOLT + (255,))
            d.text((x + 18, y - asc[1]), w, font=f, fill=INK + (255,))
        else:
            d.text((x, y - asc[1]), w, font=f, fill=WHITE + (255,))
        x += widths[i] + space
    return lay


def captions(frame, t):
    """one zone, built word by word as spoken (ghosts keep the chunk still), the key word boxed"""
    for t0, t1, chunk, line, starts in PLAN:
        if not (t0 <= t < t1):
            continue
        shown = sum(1 for s in starts if t >= s - 0.04)
        k = clamp((t - t0) / 0.12)
        place_center(frame, caption_layer(chunk, shown), CX, CAPTION_Y, 0.86 + 0.14 * back_out(k))
        return


# ------------------------------------------------------------------ the channel's subscribe card (as app/src/scenes/_subscribe.ts)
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
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([(ox - Wc / 2) * S, (oy - Hc / 2) * S, (ox + Wc / 2) * S, (oy + Hc / 2) * S], Hc / 2 * S, fill=(255, 255, 255, 255),
                        outline=INK + (255,), width=3 * S)
    avatar(lay, ox - Wc / 2 + 92, oy, 60, S)
    d = ImageDraw.Draw(lay)
    d.text(((ox - Wc / 2 + 176) * S, (oy - 6) * S), "Tool Man", font=font(900, 44 * S), fill=(15, 15, 15), anchor="ls")
    d.text(((ox - Wc / 2 + 178) * S, (oy + 36) * S), "@tooladay", font=font(500, 26 * S), fill=(96, 96, 96), anchor="ls")
    click1, click2 = 0.35, 0.65
    done = tt >= click1
    press1 = clamp(1 - abs(tt - click1 - 0.03) / 0.09) if click1 - 0.06 < tt < click1 + 0.12 else 0
    fb = font(900, 30 * S)
    label = "SUBSCRIBED" if done else "SUBSCRIBE"
    bw = max(fb.getlength("SUBSCRIBED"), fb.getlength("SUBSCRIBE")) / S + 64 + (34 if done else 0)
    bx = ox + Wc / 2 - 130 - bw
    shrink = 1 - 0.06 * press1
    bcx = bx + bw / 2
    d.rounded_rectangle([(bcx - bw / 2 * shrink) * S, (oy - 34 * shrink) * S, (bcx + bw / 2 * shrink) * S, (oy + 34 * shrink) * S],
                        34 * S, fill=(232, 232, 232) if done else RED)
    d.text(((bcx + (14 if done else 0)) * S, oy * S), label, font=fb, fill=(15, 15, 15) if done else (255, 255, 255), anchor="mm")
    if done:
        x0 = bx + 34
        d.line([((x0 - 9) * S, oy * S), ((x0 - 2) * S, (oy + 8) * S), ((x0 + 11) * S, (oy - 9) * S)], fill=(15, 15, 15), width=5 * S, joint="curve")
    bell(d, ox + Wc / 2 - 80, oy + 2, 30, tt > click2, S)
    lay = lay.resize((lay.width // S, lay.height // S), Image.LANCZOS)
    rise = back_out(clamp(tt / 0.3), 1.3)
    place_center(frame, lay, cx, cy + (1 - rise) * 60, s, 0, clamp(tt / 0.12 + 0.3))


# ------------------------------------------------------------------ crops (CSS px)
MAP_BOX = (4, 516, 536, 986)                     # the front + back body map
TORSO_BOX = (0, 520, 270, 759)                   # head to waist, same shape as MAP_BOX
EQ_BOX = (4, 450, 536, 1026)                     # the eight equipment cards
HOW_HEAD = (22, 228, 338, 394)                   # title, tags and the Video tab of "See instructions" (360 px page)
HOW_STEPS = (30, 820, 330, 964)                  # written steps 1-3 (the embedded video above them is not shown)
STEP_LINES = [(827, 859), (874, 909), (921, 956)]
START_BOX = (140, 1127, 400, 1175)               # the middle of the real "Start Workout" button
CONTINUE_BOX = (276, 1127, 529, 1175)            # the real "Continue" button
PROGRESS_BOX = (17, 176, 176, 286)               # the two live numbers of the session (360 px page)
VOLUME_BOX = (184, 176, 343, 286)
SET_BOX = (30, 470, 348, 722)                    # SET 1 with reps, weight and "Finish Set"
SET_DONE_BOX = (30, 470, 348, 677)
FINISH_AT = (189, 696)
FREE_BOX = (60, 124, 270, 224)                   # premium360_free: FREE, $0 /forever (card coordinates)
SIGNUP_BOX = (54, 513, 160, 533)                 # "No signup required"
PRO_TITLE = (28, 132, 316, 176)                  # premium360_pro lines (card coordinates)
PRO_W = 760                                      # the Premium lines on screen, big enough to read on a phone
PRO_ADS = (27, 322, 317, 351)
PRO_HISTORY = (27, 355, 317, 384)
PRO_STATS = (27, 389, 317, 439)


def front_muscle(name):
    """css centre of the biggest visible part of a muscle on the front figure"""
    parts = [b for b in STORY["muscles"][name] if b[0] < 270]
    return centre(max(parts, key=lambda b: b[2] * b[3]))


def any_muscle(name):
    parts = META["demo"]["muscles_cta"][name]
    return centre(max(parts, key=lambda b: b[2] * b[3]))


# ------------------------------------------------------------------ the beats
def hook_beat(t):
    """frame 0: the claim over the lit front figure; within the first second the first moves of the session land under it"""
    frame = background("volt", t)
    headline(frame, [("PAID FOR", 170, INK, None), ("THE GYM?", 190, VOLT, INK)], t, None, top=214)
    push = ease_io((t - 0.95) / 0.85)
    target = (4, 524, 238, 694)                                     # push into chest and biceps, head and hands kept
    box = tuple(lerp(a, b, push) for a, b in zip(MAP_BOX, target))     # both whole figures, then into the chest
    fig = img("st_map_both").resize((round(480 * (box[2] - box[0]) / (box[3] - box[1])), 480), Image.BICUBIC,
                                    box=tuple(v * 3 for v in box))
    edge = round((265 - box[0]) / (box[2] - box[0]) * fig.width)    # the back figure fades as the push starts
    if push > 0 and edge < fig.width:
        side = fig.crop((edge, 0, fig.width, fig.height))
        fig.paste(Image.blend(side, Image.new(side.mode, side.size, WHITE), clamp(push * 8)), (edge, 0))
    front = (121 - box[0]) / (box[2] - box[0]) * fig.width           # the front figure glides to the middle as the other fades
    face = Image.new("RGB", (760, 500), WHITE)
    face.paste(fig, (round(lerp((760 - fig.width) / 2, 380 - front, clamp(push * 3))), 10))
    z = 1 + 0.03 * ease_out(t / 1.8)
    mask = rounded_mask(760, 500, 34)
    lay = Image.new("RGBA", (760, 500), (0, 0, 0, 0))
    lay.paste(face, (0, 0), mask)
    ImageDraw.Draw(lay).rounded_rectangle([0, 0, 759, 499], 34, outline=INK + (255,), width=7)
    place_center(frame, shadow(760, 500), CX, 856 + 22, z, smooth=True)
    place_center(frame, lay, CX, 856, z, smooth=True)
    rows(frame, t, -0.7, "st_list", 3, [1188, 1310, 1432], width=740, gap=0.12, slide=1000)    # settled on frame 0
    sticker(frame, "6 MOVES", 690, 566, t, 0.35, 6, INK, VOLT, 56, INK, dur=0.25)    # the result's size, tagged on the card
    return frame


ROULETTE = ["CHEST", "BACK", "QUADRICEPS", "ABDOMINALS", "SHOULDERS", "BICEPS", "GLUTES", "TRICEPS", "CALVES"]


def now_beat(t, u):
    """which muscle? the real map flashing one muscle after another, a question mark jumping to each"""
    frame = background("ink", t)
    headline(frame, [("NOW WHAT?", 190, VOLT, None)], t, T["now"], top=262)
    step = 0.2
    i = int(max(0.0, u - 0.12) / step)
    name = ROULETTE[i % len(ROULETTE)]
    shot = "map_both" if u < 0.12 else f"map_one_{name.lower()}"
    box = MAP_BOX
    pos = card(frame, crop(shot, box, 840), 960, t, T["now"], border=VOLT, push=0.05, span=1.7, tilt=0)
    if pos and u >= 0.12:
        x, y = point(pos, box, 840, *any_muscle(name))
        v = (u - 0.12) % step
        q = pill("?", 84, INK, VOLT, 26, 20, border=INK)
        place_center(frame, q, x + 46, y - 40, 0.7 + 0.3 * back_out(clamp(v / 0.12)), 8 if i % 2 else -8)
    return frame


TAKEN = ["Barbell", "Kettlebell", "Plate", "Band", "Pull-up bar"]
EQ_W = 790                                               # the equipment grid on screen, big enough to read its labels


def cross(frame, x0, y0, x1, y1, k, color=CORAL):
    """our hand-drawn X over a card: "taken" in the story the voice tells"""
    if k <= 0:
        return
    d = ImageDraw.Draw(frame)
    a = clamp(k / 0.5)
    b = clamp((k - 0.5) / 0.5)
    for (sx, sy, ex, ey, f) in ((x0, y0, x1, y1, a), (x1, y0, x0, y1, b)):
        if f > 0:
            d.line([(sx, sy), (lerp(sx, ex, f), lerp(sy, ey, f))], fill=color, width=16)
            for px, py in ((sx, sy), (lerp(sx, ex, f), lerp(sy, ey, f))):
                d.ellipse([px - 8, py - 8, px + 8, py + 8], fill=color)


@lru_cache(maxsize=8)
def eq_view(shot, taken):
    """the equipment grid with the first `taken` cards of TAKEN greyed out"""
    view = crop(shot, EQ_BOX, EQ_W).copy()
    s = EQ_W / (EQ_BOX[2] - EQ_BOX[0])
    for which in TAKEN[:taken]:
        x, y, w, h = STORY["cards"][which]
        box = (round((x - EQ_BOX[0]) * s), round((y - EQ_BOX[1]) * s), round((x + w - EQ_BOX[0]) * s), round((y + h - EQ_BOX[1]) * s))
        part = view.crop(box)
        grey = Image.blend(part.convert("L").convert("RGB"), Image.new("RGB", part.size, (150, 154, 160)), 0.45)
        view.paste(grey, box[:2])
    return view


def kit_beat(t, u, span):
    frame = background("ink", t)
    badge(frame, "ink")
    steps(frame, t, "ink")
    bench, dumbbells = on(1, "bench", 0.05), on(1, "dumbbells.", 0.05)
    shot = "st_eq_none" if t < bench else "st_eq_bench" if t < dumbbells else "st_eq_both"
    first = on(1, "packed,", 0.0)
    gap = 0.12
    taken = sum(1 for i in range(len(TAKEN)) if t >= first + i * gap)
    content = eq_view(shot, taken)
    pos = card(frame, content, 794, t, T["kit"], border=VOLT, push=0.025, span=span, pad=24)
    if pos:
        for i, which in enumerate(TAKEN):
            x, y, w, h = STORY["cards"][which]
            x0, y0 = point(pos, EQ_BOX, content.width, x + w * 0.22, y + h * 0.16)
            x1, y1 = point(pos, EQ_BOX, content.width, x + w * 0.78, y + h * 0.84)
            cross(frame, x0, y0, x1, y1, ease_out((t - first - i * gap) / 0.18))
        for which, at in (("Bench", bench), ("Dumbbell", dumbbells)):
            px, py = point(pos, EQ_BOX, content.width, *centre(STORY["cards"][which]))
            tap(frame, px, py, t, at)
    return frame


def map_card(frame, t, shot, box, t0, cy=866, border=VOLT, span=2.5, push=0.04):
    """the body map in one fixed card shape (box has MAP_BOX's shape), zoomable by animating `box`"""
    s = px_per_css(shot)
    view = img(shot).resize((780, 689), Image.LANCZOS, box=tuple(v * s for v in box))
    return card(frame, view, cy, t, t0, border=border, push=push, span=span, tilt=0, rise=0)


def muscles_beat(t, u, span):
    frame = background("ink", t)
    badge(frame, "ink")
    steps(frame, t, "ink")
    z = ease_io((t - (T["tapm"] - 0.45)) / 0.45)                  # push into the front torso, into the next beat
    box = tuple(lerp(a, b, z) for a, b in zip(MAP_BOX, TORSO_BOX))
    map_card(frame, t, "st_map_none", box, T["muscles"], span=1.4)
    return frame


def tapm_beat(t, u, span):
    frame = background("ink", t)
    badge(frame, "ink")
    steps(frame, t, "ink")
    chest_at, biceps_at = on(2, "muscles", 0.0), on(2, "body.", 0.05)
    shot = "st_map_none" if t < chest_at else "st_map_chest" if t < biceps_at else "st_map_both"
    pos = map_card(frame, t, shot, TORSO_BOX, T["muscles"], span=3.0)
    if pos:
        for at, name in ((chest_at, "CHEST"), (biceps_at, "BICEPS")):
            x, y = point(pos, TORSO_BOX, 780, *front_muscle(name))
            tap(frame, x, y, t, at)
    return frame


def go_beat(t, u, span):
    frame = background("ink", t)
    badge(frame, "ink")
    steps(frame, t, "ink")
    k = ease_io(u / 0.15)
    view = img("st_map_both").resize((780, 689), Image.LANCZOS, box=tuple(v * 3 for v in TORSO_BOX))
    card(frame, view, lerp(866, 756, k), t, T["muscles"], border=VOLT, push=0.0, tilt=0, rise=0)
    press = T["go"] + min(0.3, span * 0.5)
    s = (0.6 + 0.4 * back_out(clamp(u / 0.2))) * (1 - 0.07 * clamp(1 - abs(t - press) / 0.09))
    btn = crop("st_map_both", CONTINUE_BOX, 600)
    face = Image.new("RGBA", btn.size, (0, 0, 0, 0))
    face.paste(btn, (0, 0), rounded_mask(*btn.size, btn.height // 2))
    place_center(frame, shadow(*btn.size, btn.height // 2, 22, 160), CX, 1222 + 16, s)
    place_center(frame, face, CX, 1222, s)
    tap(frame, CX + 250, 1226, t, press)                   # beside the label, not on the arrow
    return frame


def moves_beat(t, u, span):
    frame = background("volt", t)
    badge(frame, "volt")
    steps(frame, t, "volt")
    headline(frame, [("6 MOVES", 200, INK, None)], t, T["moves"], top=352)
    ys = [600 + 122 * i for i in range(6)]
    rows(frame, t, T["moves"] + 0.04, "st_list", 6, ys, width=780, gap=0.07)
    six = on(3, "Six", 0.05)                               # a visible count: an outline glides up the six rows and
    if t >= six:                                           # rests on the first move, which the next shot opens
        k = ease_io((t - six) / max(0.2, T["how"] - 0.08 - six))
        y = lerp(ys[5], ys[0], k)
        h = row_card("st_list", 0, 780).height
        ImageDraw.Draw(frame).rounded_rectangle([CX - 396, y - h / 2 - 6, CX + 396, y + h / 2 + 6], 32, outline=INK, width=8)
    return frame


@lru_cache(maxsize=4)
def how_card():
    head = crop("st_instr", HOW_HEAD, 760)
    body = crop("st_instr", HOW_STEPS, 760)
    lay = Image.new("RGB", (760, head.height + body.height + 24), WHITE)
    lay.paste(head, (0, 0))
    lay.paste(body, (0, head.height + 12))
    return lay


def how_beat(t, u, span):
    content = how_card()
    if u < 0.22:                                           # match cut: the steps sheet grows out of the first move's row
        last = T["how"] - 1.0 / FPS
        under = moves_beat(last, last - T["moves"], T["how"] - T["moves"])
        k = ease_out(u / 0.22)
        bare = background("volt", t)
        badge(bare, "volt")
        steps(bare, t, "volt")
        frame = Image.blend(under, bare, k)                # the list fades as the sheet opens, nothing pops off
        face, cy, sc = card_face(content, 14, 34, INK), lerp(600, 832, k), lerp(0.3, 1.0, k)
        if sc >= 0.85:
            place_center(frame, shadow(face.width, face.height, 34), CX, cy + 22, sc, smooth=True)
        place_center(frame, face, CX, cy, sc, smooth=True)
        return frame
    frame = background("volt", t)
    badge(frame, "volt")
    steps(frame, t, "volt")
    pos = card(frame, content, 832, t, T["how"], border=INK, push=0.07, span=span, pad=14)
    if pos:
        left, top, sc = pos
        head_h = round(760 * (HOW_HEAD[3] - HOW_HEAD[1]) / (HOW_HEAD[2] - HOW_HEAD[0]))
        s = 760 / (HOW_STEPS[2] - HOW_STEPS[0])
        mark = Image.new("RGB", (W, H), WHITE)              # a marker multiplies: paper turns yellow, text stays dark
        d = ImageDraw.Draw(mark)
        for i, (a, b) in enumerate(STEP_LINES):              # our marker sweeps the three steps
            k = ease_out((t - T["how"] - 0.25 - 0.28 * i) / 0.3)
            if k <= 0:
                continue
            ya = top + (head_h + 12 + (a - HOW_STEPS[1]) * s - 6) * sc
            yb = top + (head_h + 12 + (b - HOW_STEPS[1]) * s + 6) * sc
            d.rounded_rectangle([left + 40 * sc, ya, left + (40 + 700 * k) * sc, yb], 12, fill=(255, 234, 100))
        frame = ImageChops.multiply(frame, mark)
    return frame


def list_rows(t):
    """the six moves scroll slowly while the voice asks whether it is only a list"""
    up = 90 * ease_io((t - T["list"]) / max(1e-6, T["live"] - T["list"]))
    return [628 + 122 * i - up for i in range(6)]


def list_beat(t, u, span):
    frame = background("ink", t)
    badge(frame, "ink")
    steps(frame, t, "ink")
    press_at = on(4, "list?", 0.0)                        # the real button answers "just a list?"
    k = ease_out((t - press_at) / 0.22)
    rows(frame, t, T["list"] - 0.5, "st_list", 6, list_rows(t), width=780, gap=0.03, slide=600, tilt=2.0 * (1 - k * 0.4),
         alpha=1 - 0.5 * k, blur=5 * k)
    if t >= press_at:
        start_at = on(4, "Start.", 0.05)
        btn = crop("st_list_start", START_BOX, 780)
        face = Image.new("RGBA", btn.size, (0, 0, 0, 0))
        face.paste(btn, (0, 0), rounded_mask(*btn.size, btn.height // 2))
        ImageDraw.Draw(face).rounded_rectangle([0, 0, btn.width - 1, btn.height - 1], btn.height // 2, outline=WHITE + (255,), width=8)
        y = lerp(1180, 900, back_out(clamp((t - press_at) / 0.28), 1.1))          # rises from above the caption
        s = (1 - 0.06 * clamp(1 - abs(t - start_at) / 0.09)) * (1 + 0.025 * math.sin((t - press_at) * 10))
        place_center(frame, shadow(*btn.size, btn.height // 2, 26, 180), CX, y + 22, s)
        place_center(frame, face, CX, y, s)
        tap(frame, CX + 310, y + 12, t, start_at)
    return frame


def session_card(frame, t, done, t0):
    """the two live numbers and SET 1 of the real session"""
    stats = "st_done" if done else "st_filled"
    for box, x in ((PROGRESS_BOX, CX - 200), (VOLUME_BOX, CX + 200)):
        bump = 0.08 * math.sin(math.pi * clamp((t - t0) / 0.3)) if done else 0.0
        card(frame, crop(stats, box, 372), 452, t, T["live"], cx=x, border=VOLT if done else None, push=bump, span=0.3,
             width=8, tilt=0)
    shot, box = ("st_done", SET_DONE_BOX) if done else ("st_filled", SET_BOX)
    content = crop(shot, box, 700)
    return card(frame, content, 640 + content.height / 2, t, T["live"] + 0.06, border=GREEN if done else None,
                push=0.02, span=2.0, width=10, tilt=0, pad=10)


def live_beat(t, u, span):
    frame = background("ink", t)
    badge(frame, "ink")
    finish_tap = on(5, "tracks", 0.1)                      # the tick lands as the voice says "tracks"
    done_at = finish_tap + 0.12
    done = t >= done_at
    pos = session_card(frame, t, done, done_at)
    if not done and pos:
        x, y = point(pos, SET_BOX, 700, *FINISH_AT)
        tap(frame, x, y, t, finish_tap)
    if done:
        sticker(frame, "1/6 DONE · 120 KG VOLUME", CX, 1236, t, done_at + 0.1, -2, INK, VOLT, 46)
    return frame


@lru_cache(maxsize=2)
def signup_line():
    """the free plan's "No signup required", its grey text deepened so it doesn't read as an empty input box, with our tick"""
    text = crop("premium360_free", SIGNUP_BOX, 690).convert("RGB").point(lambda v: max(0, min(255, round(255 - (255 - v) * 2.0))))
    lay = Image.new("RGB", (760, text.height), WHITE)
    lay.paste(text, (70, 0))
    y = text.height / 2
    ImageDraw.Draw(lay).line([(22, y), (40, y + 17), (70, y - 19)], fill=(22, 163, 74), width=12, joint="curve")
    return lay


def free_beat(t, u, span):
    frame = background("volt", t)
    badge(frame, "volt")
    card(frame, crop("premium360_free", FREE_BOX, 760), 660, t, T["free"], border=INK, push=0.04, span=span, pad=30)
    signup_at = on(5, "no", 0.05)
    card(frame, signup_line(), 1110, t, signup_at, border=CORAL, push=0.04, span=span, width=10, pad=30, tilt=-2.5)
    return frame


@lru_cache(maxsize=2)
def pro_card():
    """PREMIUM and the three paid things the voice names, as the site lists them (the price differs by region: not shown)"""
    parts = [crop("premium360_pro", b, PRO_W) for b in (PRO_TITLE, PRO_ADS, PRO_HISTORY, PRO_STATS)]
    h = sum(p.height for p in parts) + 70
    lay = Image.new("RGB", (PRO_W, h), WHITE)
    y, tops = 6, []
    for i, p in enumerate(parts):
        lay.paste(p, (0, y))
        tops.append((y, y + p.height))
        y += p.height + (28 if i == 0 else 14)
    return lay, tops


def paid_beat(t, u, span):
    warn_at = on(5, "unlimited", 0.0)                      # second shot: a deeper red as the history limit lands
    frame = background("coral" if t < warn_at else "brick", t)
    headline(frame, [("THE CATCH", 150, WHITE, INK)], t, T["paid"], top=250)
    content, tops = pro_card()
    pos = card(frame, content, 806, t, T["paid"] + 0.05, border=INK, push=0.07, span=1.5, pad=26)
    if pos:
        left, top, sc = pos
        d = ImageDraw.Draw(frame)
        for at, part in ((on(5, "advanced", 0.05), 3), (on(5, "unlimited", 0.05), 2), (on(5, "no", 0.05, nth=1), 1)):
            k = ease_out((t - at) / 0.22)
            if k > 0:
                ya, yb = tops[part]
                d.rounded_rectangle([left - 10 * sc, top + (ya + 4) * sc, left + (-10 + (PRO_W + 20) * k) * sc, top + (yb - 4) * sc],
                                    18, outline=CORAL, width=8)
    sticker(frame, "NO ACCOUNT?", CX, 1158, t, warn_at, -2, WHITE, INK, 44, None)
    sticker(frame, "ONLY 10 WORKOUTS SAVED", CX, 1270, t, warn_at + 0.12, 1.5, INK, WHITE, 46, INK)
    return frame


@lru_cache(maxsize=2)
def url_pill():
    return pill("workout.cool", 84, INK, WHITE, 48, 30, border=INK)


def home_beat(t, u, span):
    """one shot: no gym? go to workout.cool, pick Bodyweight, and the home moves slide in"""
    frame = background("ink", t)
    headline(frame, [("NO GYM?", 180, VOLT, None)], t, T["home"], top=232)
    url_at = on(6, "yet?", 0.0)
    if t >= url_at:
        place_center(frame, url_pill(), CX, 516, 0.7 + 0.3 * back_out(clamp((t - url_at) / 0.22)))
    picked = on(6, "pick", 0.55)                           # a beat early, so the list can be read before the question
    rows_at = picked + 0.28                                # the tap shows, then the moves slide in over the screen
    shot = "eq_none" if t < picked else "eq_bodyweight"
    gone = ease_io((t - rows_at) / 0.22)
    content = crop(shot, EQ_BOX, 580)
    if gone < 1:
        layer = frame.copy() if gone > 0 else frame                 # fades out in place, clear of the caption
        pos = card(layer, content, 975, t, T["home"], border=VOLT, push=0.14, span=picked - T["home"], pad=20)
        if gone > 0:
            frame = Image.blend(frame, layer, 1 - gone)
        elif pos:
            x, y = point(pos, EQ_BOX, content.width, *centre(META["demo"]["cards"]["Bodyweight"]))
            tap(frame, x, y, t, picked)
    rows(frame, t, rows_at, "ex_bw", 3, [740, 892, 1044], width=820, gap=0.05)
    sticker(frame, "NO WEIGHTS", CX, 1205, t, rows_at + 0.2, -3, INK, VOLT, 60)
    return frame


CTA_MUSCLES = ["CHEST", "BACK", "QUADRICEPS", "ABDOMINALS", "SHOULDERS", "GLUTES", "BICEPS"]


def cta_beat(t, u, span):
    frame = background("volt", t)
    headline(frame, [("WHICH MUSCLE", 130, INK, None), ("FIRST?", 190, VOLT, INK)], t, None, top=208)
    i = int(max(0.0, u - 0.05) / 0.28) % len(CTA_MUSCLES)
    card(frame, crop(f"map_one_{CTA_MUSCLES[i].lower()}", MAP_BOX, 690), 850, t, T["cta"], border=INK, push=0.03, span=span,
         width=8, tilt=0)
    subscribe(frame, t, T["cta"], CX, 1240, 0.66)
    return frame


def circle_wipe(frame, top, cx, cy, k, ring=VOLT, rmax=2200):
    if k >= 1:
        frame.paste(top, (0, 0))
        return
    r = int(rmax * k)
    if r <= 0:
        return
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    frame.paste(top, (0, 0), mask)
    ImageDraw.Draw(frame).ellipse([cx - r, cy - r, cx + r, cy + r], outline=ring, width=18)


BEAT_FN = {"now": lambda t, u, s: now_beat(t, u), "kit": kit_beat, "muscles": muscles_beat, "tapm": tapm_beat, "go": go_beat,
           "moves": moves_beat, "how": how_beat, "list": list_beat, "live": live_beat, "free": free_beat, "paid": paid_beat,
           "home": home_beat, "cta": cta_beat}
# circle wipes into a beat: (centre, ring colour)
WIPES = {"moves": ((CX, 1222), VOLT), "live": ((CX, 900), GREEN)}


def beat_frame(name, t):
    t0, t1 = beat_span(name)
    u, span = t - t0, max(1e-6, t1 - t0)
    return hook_beat(t) if name == "hook" else BEAT_FN[name](t, u, span)


def scene(t):
    name = ORDER[beat_at(t)]
    t0, t1 = beat_span(name)
    u, span = t - t0, max(1e-6, t1 - t0)
    frame = beat_frame(name, t)
    if name in WIPES and u < 0.22:
        prev = scene_before(t0)
        out = prev.copy()
        (cx, cy), ring = WIPES[name]
        circle_wipe(out, frame, cx, cy, ease_out(u / 0.22), ring=ring)
        frame = out
    captions(frame, t)
    return frame


@lru_cache(maxsize=4)
def scene_before(at):
    return beat_frame(ORDER[beat_at(at - 1.0 / FPS)], at - 1.0 / FPS)


def draw(t):
    return scene(max(0.0, min(t, DUR - 1e-6)))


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
    rows_ = math.ceil(len(ims) / cols)
    sheet = Image.new("RGB", (cols * cw, rows_ * (ch + 30)), (60, 0, 60))
    d = ImageDraw.Draw(sheet)
    for k, (x, im) in enumerate(zip(times, ims)):
        px, py = (k % cols) * cw, (k // cols) * (ch + 30)
        d.text((px + 8, py + 4), f"t={x:.2f} {ORDER[beat_at(x)]}", font=font(500, 22), fill=(255, 255, 255))
        sheet.paste(im.resize((cw - 4, ch), Image.LANCZOS), (px, py + 30))
    sheet.save(out, quality=88)


def render():
    out = EP / "out"
    out.mkdir(exist_ok=True)
    cmd = ["ffmpeg", "-hide_banner", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s",
           f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf",
           "scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p",
           "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-color_primaries", "bt709", "-color_trc", "bt709",
           "-colorspace", "bt709", "-movflags", "+faststart", str(out / "picture.mp4")]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for n in range(NFRAMES):
        p.stdin.write(draw(n / FPS).tobytes())
    p.stdin.close()
    if p.wait():
        raise SystemExit("ffmpeg failed")
    print(f"out/picture.mp4: {NFRAMES} frames, {DUR:.2f} s")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stills")
    ap.add_argument("--out", default="sheet.jpg")
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--beats", action="store_true")
    a = ap.parse_args()
    if a.beats:
        for n, t in BEATS:
            print(f"{t:6.2f} {n}")
        print(f"{DUR:6.2f} end ({NFRAMES} frames)")
    elif a.stills:
        stills([float(x) for x in a.stills.split(",")], a.out, a.full)
    else:
        render()


if __name__ == "__main__":
    main()
