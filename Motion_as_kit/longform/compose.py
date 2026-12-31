"""compose.py SHOTS.json --out picture.mp4: render a long-form video from real screen captures, photos and clips.

SHOTS.json (built by an episode's storyboard.py):
  {"fps": 30, "duration": s, "sources": {name: path to a capture timeline .json, an image or a video},
   "shots": [{"t0", "t1", "kind": "screen"|"card"|"wipe"|"video", ...}], "overlays": [{"kind": "subscribe", "t0", "t1"}]}
Times inside a shot (camera, frames, highlights, tags) are fractions 0..1 of the shot.  Camera rectangles are [cx, cy, w]
in the source's CSS pixels (image pixels for images); their height follows the destination's aspect ratio.

  --stills 1.0,12.5 --sheet out.jpg [--cols 3]   only render those times into a contact sheet
  --range A B                                     only render the frames of [A, B) seconds (parallel chunks)
"""
from __future__ import annotations

import argparse
import bisect
import io
import json
import math
import pathlib
import subprocess
import sys
from collections import OrderedDict
from functools import lru_cache

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parent / "app/public/fonts"
W, H = 1920, 1080
WINDOW = (160, 78, 1600, 900)  # x, y, w, h of the framed "window" layout
CAPTION_Y = 1030
NAVY = (16, 33, 58)
WHITE = (255, 255, 255)
YELLOW = (255, 209, 70)
GREEN = (20, 184, 120)
RED = (255, 0, 51)
ACCENTS = {0: (255, 140, 0), 1: (255, 140, 0), 2: (0, 160, 130), 3: (124, 77, 255), 4: (18, 128, 214),
           5: (232, 62, 104), 6: (70, 150, 10), 7: (226, 86, 0), 8: (0, 130, 160), 9: (170, 40, 140)}


# ------------------------------------------------------------------ pure helpers (unit tested)
def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def smooth(u):
    u = clamp(u)
    return u * u * (3 - 2 * u)


def ease_out_back(u, s=1.6):
    u = clamp(u) - 1
    return 1 + u * u * ((s + 1) * u + s)


def key_at(keys, u):
    """index of the last key [ku, value] with ku <= u (0 before the first one)"""
    i = bisect.bisect_right([k[0] for k in keys], u + 1e-9) - 1
    return max(0, i)


def interp(keys, u):
    """eased interpolation of a keyframed list of numbers: keys = [[u, [a, b, ...]], ...] sorted by u"""
    if u <= keys[0][0]:
        return list(keys[0][1])
    if u >= keys[-1][0]:
        return list(keys[-1][1])
    i = min(key_at(keys, u), len(keys) - 2)  # within key_at's 1e-9 slack of the last key: still the last segment
    (u0, a), (u1, b) = keys[i], keys[i + 1]
    k = smooth((u - u0) / max(1e-9, u1 - u0))
    return [x + (y - x) * k for x, y in zip(a, b)]


def view_rect(cam, aspect, bounds):
    """[cx, cy, w] -> (x0, y0, x1, y1) with height w / aspect, shrunk and shifted so that it stays inside bounds (bw, bh)"""
    cx, cy, w = cam
    bw, bh = bounds
    h = w / aspect
    scale = min(1.0, bw / w, bh / h)
    w, h = w * scale, h * scale
    x0 = clamp(cx - w / 2, 0, bw - w)
    y0 = clamp(cy - h / 2, 0, bh - h)
    return (x0, y0, x0 + w, y0 + h)


def drift(view, u, amount=0.04):
    """push a view in by `amount` around its centre over the shot: a still page under a still camera fails the freeze gate"""
    x0, y0, x1, y1 = view
    k = 1.0 - amount * clamp(u)
    cx, cy, hw, hh = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * k / 2, (y1 - y0) * k / 2
    return (cx - hw, cy - hh, cx + hw, cy + hh)


def to_out(pt, view, size):
    """a source (CSS) point -> destination pixels of a view of size (w, h)"""
    x0, y0, x1, y1 = view
    return ((pt[0] - x0) * size[0] / (x1 - x0), (pt[1] - y0) * size[1] / (y1 - y0))


def key_cursor(key, events):
    """a frame key's cursor: its own third item [u, frame, [x, y]] when given (a real pointer position on a cleaner frame), else the frame's"""
    return key[2] if len(key) > 2 else events[key[1]].get("cursor")


def cursor_at(keys, events, u):
    """the cursor position (CSS) between the frame keys: moves towards the next frame's cursor; None when hidden"""
    i = key_at(keys, u)
    here = key_cursor(keys[i], events)
    if i + 1 >= len(keys):
        return here
    there = key_cursor(keys[i + 1], events)
    if here is None or there is None:
        return here
    u0, u1 = keys[i][0], keys[i + 1][0]
    k = smooth((u - u0) / max(1e-9, u1 - u0))
    return [here[0] + (there[0] - here[0]) * k, here[1] + (there[1] - here[1]) * k]


def spread(indices, u0=0.0, u1=1.0):
    """frame keys that show the events in order between u0 and u1 (each gets an equal slot)"""
    n = len(indices)
    return [[u0 + (u1 - u0) * k / n, i] for k, i in enumerate(indices)]


def grid_positions(n):
    """top-left corners and size of n tiles on the 1920x1080 frame: two centred rows, the first the longer one"""
    if n <= 7:
        return [(90 + 450 * c, 230) for c in range(4)] + [(315 + 450 * c, 610) for c in range(3)], (390, 340)
    top = (n + 1) // 2
    w, gap = min(390, (1840 - 20 * (top - 1)) // top), 20
    rows = []
    for y, count in ((230, top), (610, n - top)):
        x0 = (1920 - (count * w + (count - 1) * gap)) // 2
        rows += [(x0 + (w + gap) * c, y) for c in range(count)]
    return rows, (w, 340)


def check_shots(shots, duration, tol=0.02):
    """raise ValueError unless the shots cover [0, duration] in order without gaps or overlaps"""
    if not shots:
        raise ValueError("no shots")
    t = 0.0
    for i, s in enumerate(shots):
        if abs(s["t0"] - t) > tol:
            raise ValueError(f"shot {i} starts at {s['t0']:.2f}, expected {t:.2f}")
        if s["t1"] - s["t0"] <= 0.05:
            raise ValueError(f"shot {i} has no length ({s['t0']:.2f}-{s['t1']:.2f})")
        t = s["t1"]
    if abs(t - duration) > tol:
        raise ValueError(f"shots end at {t:.2f}, duration is {duration:.2f}")


def timing_problems(shots, min_visible=0.8):
    """keys that run backwards or outside the shot (a later frame hides an earlier one) and rings or tags too brief to see"""
    out = []
    for s in shots:
        at, dur = f"{s['t0']:.1f}s {s.get('source') or s.get('card') or s.get('kind')}", s["t1"] - s["t0"]
        for key in ("frames", "camera", "divider"):
            us = [k[0] for k in s.get(key) or []]
            if any(b < a for a, b in zip(us, us[1:])) or (us and (us[0] < -1e-9 or us[-1] > 1 + 1e-9)):
                out.append(f"{at}: {key} keys out of order or outside the shot {[round(u, 2) for u in us]}")
        for kind in ("highlights", "tags"):
            for item in s.get(kind) or []:
                if item.get("exact"):
                    continue
                seen = (min(item.get("out", 1.0), 1.0) - max(item.get("in", 0.0), 0.0)) * dur
                if seen < min_visible:
                    out.append(f"{at}: {kind[:-1]} {item.get('text') or item.get('box')} seen for {seen:.2f}s")
    return out


def fold_word(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def chunk_words(words, max_words=4, max_chars=24, max_gap=0.35, hold=1.0):
    """[(text, start, end)] -> caption chunks [{"t0", "t1", "words"}] for word-highlight captions: a new chunk after
    punctuation, a pause, max_words or max_chars; a chunk stays until the next one starts, but at most `hold` s after its
    last word"""
    chunks, cur = [], []
    for w in words:
        if cur and (len(cur) >= max_words or len(" ".join(x[0] for x in cur + [w])) > max_chars or w[1] - cur[-1][2] > max_gap):
            chunks.append(cur)
            cur = []
        cur.append(w)
        if w[0].rstrip().endswith((".", "?", "!", ":", ",", ";")):
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)
    out = []
    for k, chunk in enumerate(chunks):
        t0 = max(0.0, chunk[0][1] - 0.06)
        t1 = chunk[-1][2] + hold
        if k + 1 < len(chunks):
            t1 = min(t1, chunks[k + 1][0][1] - 0.06)
        out.append({"t0": round(t0, 3), "t1": round(max(t1, t0 + 0.1), 3), "words": [list(w) for w in chunk]})
    return out


def dashes(points, dash=26.0, gap=18.0, phase=0.0, upto=1.0):
    """the dash segments [((x0, y0), (x1, y1))] of a closed polygon, up to the fraction `upto` of its length"""
    edges = list(zip(points, points[1:] + points[:1]))
    total = sum(math.dist(a, b) for a, b in edges)
    limit = total * clamp(upto)
    out, walked, step = [], 0.0, dash + gap
    for a, b in edges:
        length = math.dist(a, b)
        s = -((walked - phase) % step)
        while s < length:
            u0, u1 = max(0.0, s), min(length, s + dash, max(0.0, limit - walked))
            if u1 > u0 + 0.5:
                out.append((tuple(a[i] + (b[i] - a[i]) * u0 / length for i in (0, 1)),
                            tuple(a[i] + (b[i] - a[i]) * u1 / length for i in (0, 1))))
            s += step
        walked += length
        if walked >= limit:
            break
    return out


def wrap(text, measure, max_w):
    """greedy word wrap: measure(str) -> width"""
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if cur and measure(trial) > max_w:
            lines.append(cur)
            cur = word
        else:
            cur = trial
    return lines + [cur] if cur else lines


# ------------------------------------------------------------------ drawing primitives
@lru_cache(maxsize=256)
def font(size, weight=900, width=1000):
    weight = min((300, 500, 700, 900), key=lambda w: (abs(w - weight), w))  # the files that ship
    return ImageFont.truetype(str(FONTS / f"Archivo-w{width}-{weight}.ttf"), size)


@lru_cache(maxsize=512)
def rr_mask(w, h, r, ss=3):
    m = Image.new("L", (w * ss, h * ss), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * ss - 1, h * ss - 1], r * ss, fill=255)
    return m.resize((w, h), Image.LANCZOS)


@lru_cache(maxsize=512)
def ring_mask(w, h, r, t, ss=2):
    m = Image.new("L", (w * ss, h * ss), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, w * ss - 1, h * ss - 1], r * ss, fill=255)
    d.rounded_rectangle([t * ss, t * ss, (w - t) * ss - 1, (h - t) * ss - 1], max(0, r - t) * ss, fill=0)
    return m.resize((w, h), Image.LANCZOS)


def paste_rr(canvas, xy, size, colour, radius, alpha=1.0, shadow=0):
    w, h = int(round(size[0])), int(round(size[1]))
    x, y = int(round(xy[0])), int(round(xy[1]))
    if w <= 0 or h <= 0:
        return
    mask = rr_mask(w, h, int(min(radius, w / 2, h / 2)))
    if shadow:
        sh = shadow_sprite(w, h, int(min(radius, w / 2, h / 2)), shadow)
        canvas.paste((10, 20, 40), (x - shadow * 2, y - shadow * 2 + shadow // 2), sh.point(lambda v: int(v * 0.35 * alpha)))
    if alpha < 1:
        mask = mask.point(lambda v: int(v * alpha))
    canvas.paste(colour, (x, y), mask)


@lru_cache(maxsize=128)
def shadow_sprite(w, h, r, blur):
    m = Image.new("L", (w + blur * 4, h + blur * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle([blur * 2, blur * 2, blur * 2 + w, blur * 2 + h], r, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur))


@lru_cache(maxsize=1024)
def text_sprite(text, size, colour, weight=900, width=1000, stroke=0, stroke_colour=NAVY):
    f = font(size, weight, width)
    x0, y0, x1, y1 = f.getbbox(text, stroke_width=stroke)
    asc, desc = f.getmetrics()
    im = Image.new("RGBA", (int(x1 - x0) + 4, asc + desc + 2 * stroke + 4), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((2 - x0, 2 + stroke), text, font=f, fill=colour + (255,), stroke_width=stroke, stroke_fill=stroke_colour + (255,))
    return im


def text_width(text, size, weight=900, width=1000):
    return font(size, weight, width).getlength(text)


def put(canvas, sprite, cx, cy, alpha=1.0, scale=1.0, anchor="mm"):
    """paste an RGBA sprite centred (mm), left-centred (lm) or right-centred (rm) at (cx, cy)"""
    if scale != 1.0:
        sprite = sprite.resize((max(1, int(sprite.width * scale)), max(1, int(sprite.height * scale))), Image.BICUBIC)
    if alpha <= 0:
        return
    if alpha < 1:
        a = sprite.getchannel("A").point(lambda v: int(v * alpha))
        sprite = sprite.copy()
        sprite.putalpha(a)
    x = cx - sprite.width / 2 if anchor[0] == "m" else cx if anchor[0] == "l" else cx - sprite.width
    canvas.paste(sprite, (int(round(x)), int(round(cy - sprite.height / 2))), sprite)


def text(canvas, s, cx, cy, size, colour=NAVY, weight=900, width=1000, anchor="mm", alpha=1.0, scale=1.0, stroke=0, stroke_colour=NAVY):
    put(canvas, text_sprite(s, size, colour, weight, width, stroke, stroke_colour), cx, cy, alpha=alpha, scale=scale, anchor=anchor)


def mix(a, b, k):
    return tuple(int(round(x + (y - x) * k)) for x, y in zip(a, b))


@lru_cache(maxsize=16)
def background(accent):
    top, bottom = mix(accent, WHITE, 0.86), mix(accent, WHITE, 0.72)
    ramp = Image.linear_gradient("L").resize((W, H))
    bg = Image.composite(Image.new("RGB", (W, H), bottom), Image.new("RGB", (W, H), top), ramp)
    blobs = Image.new("L", (W // 4, H // 4), 0)
    d = ImageDraw.Draw(blobs)
    d.ellipse([-60, -80, 150, 110], fill=90)
    d.ellipse([360, 170, 560, 330], fill=110)
    blobs = blobs.filter(ImageFilter.GaussianBlur(18)).resize((W, H), Image.BILINEAR)
    bg.paste(mix(accent, WHITE, 0.55), (0, 0), blobs)
    return bg


@lru_cache(maxsize=16)
def window_base(accent):
    """the background with the window's soft shadow baked in"""
    bg = background(accent).copy()
    x, y, w, h = WINDOW
    sh = shadow_sprite(w, h, 22, 22)
    bg.paste((30, 40, 70), (x - 44, y - 34), sh.point(lambda v: int(v * 0.38)))
    paste_rr(bg, (x - 4, y - 4), (w + 8, h + 8), WHITE, 26)
    return bg


@lru_cache(maxsize=4)
def cursor_sprite(scale_pct=100):
    s = 1.7 * scale_pct / 100
    pts = [(0, 0), (0, 34), (8, 27), (13.5, 39), (19.5, 36.5), (14, 25), (25, 25)]
    ss = 4
    size = (int(34 * s * ss), int(48 * s * ss))
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    shadow = Image.new("L", size, 0)
    ImageDraw.Draw(shadow).polygon([((x + 3) * s * ss, (y + 5) * s * ss) for x, y in pts], fill=110)
    im.paste((0, 0, 0, 255), (0, 0), shadow.filter(ImageFilter.GaussianBlur(3 * ss)))
    d = ImageDraw.Draw(im)
    outline = [((x + 1.5) * s * ss, (y + 1.5) * s * ss) for x, y in pts]
    d.polygon(outline, fill=(255, 255, 255, 255))
    d.line(outline + [outline[0]], fill=(10, 10, 10, 255), width=int(2.4 * s * ss), joint="curve")
    return im.resize((size[0] // ss, size[1] // ss), Image.LANCZOS)


def draw_cursor(img, xy, zoom=1.0):
    spr = cursor_sprite(int(clamp(zoom, 0.9, 1.45) * 100 // 5 * 5))
    off = 1.5 * 1.7 * clamp(zoom, 0.9, 1.45)
    img.paste(spr, (int(round(xy[0] - off)), int(round(xy[1] - off))), spr)


def ripples(frames, events, u, local, dur, length=0.45):
    """[(progress 0..1, cursor)] of the click ripple shown now.  A recording flags the screen a click leads to, so the ripple
    plays on the screen before it, in its last `length` s: the click, then the result (never a ripple on the new page)"""
    j = key_at(frames, u) + 1
    if j >= len(frames):
        return []
    ku, idx = frames[j][:2]
    ev, k = events[idx], (local - ku * dur) / length + 1
    at = key_cursor(frames[j], events)
    return [(k, at)] if ev.get("click") and at and 0 <= k < 1 else []


def draw_ripple(img, xy, k, colour):
    if not 0 <= k < 1:
        return
    r = 12 + 52 * (1 - (1 - k) ** 2)
    size = int(2 * r + 12)
    layer = Image.new("RGBA", (size * 2, size * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = size
    d.ellipse([c - r * 2, c - r * 2, c + r * 2, c + r * 2], outline=colour + (int(255 * (1 - k)),), width=12)
    if k < 0.45:
        d.ellipse([c - 20, c - 20, c + 20, c + 20], fill=colour + (int(150 * (1 - k / 0.45)),))
    layer = layer.resize((size, size), Image.LANCZOS)
    img.paste(layer, (int(xy[0] - size / 2), int(xy[1] - size / 2)), layer)


def draw_ring(img, box, k, colour, thickness=7):
    """a highlight ring around box (destination px); k = seconds since it appeared"""
    x0, y0, x1, y1 = box
    grow = 1 + 0.14 * (1 - smooth(k / 0.3))
    pulse = 1 + 0.012 * math.sin(k * 5.2)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w, h = (x1 - x0) * grow * pulse, (y1 - y0) * grow * pulse
    w, h = max(20, int(w / 2) * 2), max(20, int(h / 2) * 2)
    thickness = min(thickness, max(3, (min(w, h) - 13) // 2))  # a tiny ring thins, so its halo keeps a hole
    a = smooth(k / 0.2)
    pos = (int(round(cx - w / 2)), int(round(cy - h / 2)))
    halo = ring_mask(w + 12, h + 12, 22, thickness + 12).point(lambda v: int(v * 0.55 * a))
    img.paste(WHITE, (pos[0] - 6, pos[1] - 6), halo)
    img.paste(colour, pos, ring_mask(w, h, 16, thickness).point(lambda v: int(v * a)))


def spotlight(img, box, k):
    """dim everything outside box (destination px)"""
    a = smooth(k / 0.35) * 0.55
    if a <= 0.01:
        return
    s = 4
    m = Image.new("L", (img.width // s, img.height // s), int(255 * a))
    ImageDraw.Draw(m).rounded_rectangle([box[0] / s, box[1] / s, box[2] / s, box[3] / s], 6, fill=0)
    m = m.filter(ImageFilter.GaussianBlur(2)).resize(img.size, Image.BILINEAR)
    img.paste((6, 12, 24), (0, 0), m)


TAG_STYLES = {"yellow": (YELLOW, NAVY), "dark": (NAVY, WHITE), "green": (GREEN, WHITE), "white": (WHITE, NAVY),
              "red": ((232, 62, 80), WHITE)}


@lru_cache(maxsize=256)
def tag_sprite(label, style, size=38):
    bg, fg = TAG_STYLES[style]
    tw = int(text_width(label, size, 800))
    w, h = tw + size + 12, int(size * 1.75)
    im = Image.new("RGBA", (w + 24, h + 24), (0, 0, 0, 0))
    sh = shadow_sprite(w, h, h // 2, 6)
    im.paste((10, 20, 40, 255), (0, 4), sh.point(lambda v: int(v * 0.45)))
    im.paste(bg + (255,), (12, 12), rr_mask(w, h, h // 2))
    put(im, text_sprite(label, size, fg, 800), 12 + w / 2, 12 + h / 2 - 1)
    return im


@lru_cache(maxsize=256)
def key_sprite(label, size, down=False):
    """one keyboard key with its label; pressed keys sit 6 px lower on a thinner side and turn yellow"""
    w = max(int(size * 1.7), int(text_width(label, size, 800)) + int(size * 0.9))
    h = int(size * 1.7)
    depth = 5 if down else 11
    im = Image.new("RGBA", (w + 40, h + 40), (0, 0, 0, 0))
    sh = shadow_sprite(w, h, 18, 8)
    im.paste((10, 20, 40, 255), (20 - 16, 20 - 16 + 14), sh.point(lambda v: int(v * 0.35)))
    top = 20 + (11 - depth)
    im.paste((150, 160, 180, 255), (20, top + depth), rr_mask(w, h, 18))
    im.paste((YELLOW if down else WHITE) + (255,), (20, top), rr_mask(w, h, 18))
    put(im, text_sprite(label, size, NAVY, 800), 20 + w / 2, top + h / 2)
    return im


def draw_keys(img, labels, pos, k, left, size=64, press=None):
    """keycaps popping in one after another, joined by "+", centred on pos; after `press` s they are held down"""
    if k < 0 or left < 0:
        return
    down = press is not None and k >= press
    sprites = [key_sprite(label, size, down) for label in labels]
    plus = int(size * 0.8)
    total = sum(s.width - 24 for s in sprites) + plus * (len(sprites) - 1)
    x = pos[0] - total / 2
    for n, spr in enumerate(sprites):
        age = k - 0.09 * n
        if age >= 0:
            put(img, spr, x + (spr.width - 24) / 2, pos[1], alpha=min(smooth(age / 0.1), smooth(left / 0.15)),
                scale=0.6 + 0.4 * ease_out_back(age / 0.26))
        x += spr.width - 24
        if n + 1 < len(sprites):
            if k - 0.09 * (n + 1) >= 0:
                text(img, "+", x + plus / 2, pos[1], size, WHITE, 900, alpha=smooth(left / 0.15), stroke=4)
            x += plus


def draw_tag(img, label, pos, style, k, left, size=38, strike=None):
    """a popping label; k = seconds since shown, left = seconds until hidden, strike = seconds since its price was struck"""
    if k < 0 or left < 0:
        return
    scale = 0.6 + 0.4 * ease_out_back(k / 0.28)
    sprite = tag_sprite(label, style, size)
    if strike is not None and strike > 0:
        sprite = sprite.copy()
        w, h = sprite.size
        x0, x1 = 30, 30 + (w - 60) * smooth(strike / 0.3)
        ImageDraw.Draw(sprite).line([(x0, h / 2 + 6), (x1, h / 2 - 6)], fill=(228, 24, 36, 255), width=max(6, size // 6))
    put(img, sprite, pos[0], pos[1], alpha=min(smooth(k / 0.12), smooth(left / 0.15)), scale=scale)


# ------------------------------------------------------------------ sources
class Capture:
    def __init__(self, path):
        self.path = pathlib.Path(path)
        data = json.loads(self.path.read_text())
        self.w, self.h, self.dsf = data["width"], data["height"], data["dsf"]
        self.stream = self.path.parent / data["stream"]
        self.events = [e for e in data["events"] if "offset" in e]
        self.marks = {e["mark"]: e["value"] for e in data["events"] if "mark" in e}
        # small rectangles to paint out (CSS px), e.g. a notice our recording setup caused; "from" = first frame index
        self.patches = data.get("patches", [])
        self.cache = OrderedDict()

    def index(self, tag, nth=0):
        found = [e["i"] for e in self.events if e["tag"] == tag]
        return found[nth]

    def indices(self, *tags):
        return [e["i"] for e in self.events if e["tag"] in tags]

    def frame(self, i):
        if i not in self.cache:
            e = self.events[i]
            with open(self.stream, "rb") as f:
                f.seek(e["offset"])
                data = f.read(e["length"])
            img = Image.open(io.BytesIO(data)).convert("RGB")
            for p in self.patches:
                if i >= p.get("from", 0):
                    x0, y0, x1, y1 = (int(round(v * self.dsf)) for v in p["box"])
                    img.paste(tuple(p["colour"]), (x0, y0, x1, y1))
            self.cache[i] = img
            if len(self.cache) > 4:  # frames are read in order; 24 decoded frames per recording added up to gigabytes
                self.cache.popitem(last=False)
        else:
            self.cache.move_to_end(i)
        return self.cache[i]


class Still:
    dsf = 1

    def __init__(self, path):
        self.img = Image.open(path).convert("RGB")
        self.w, self.h = self.img.size
        self.events = []

    def frame(self, i=0):
        return self.img


class Clip:
    """a video file decoded sequentially; frame(t) seeks forward (or restarts) to time t"""
    dsf = 1

    def __init__(self, path, fps=30):
        self.path, self.fps = str(path), fps
        probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                                "-of", "csv=p=0", self.path], capture_output=True, text=True, check=True).stdout
        self.w, self.h = (int(v) for v in probe.strip().split(",")[:2])
        self.proc, self.pos, self.last = None, -1, None

    def _start(self, k):
        if self.proc:
            self.proc.kill()
        self.proc = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{k / self.fps:.4f}", "-i", self.path, "-an", "-vf",
                                      f"fps={self.fps}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        self.pos = k - 1

    def frame(self, t):
        k = max(0, int(round(t * self.fps)))
        if self.proc is None or k < self.pos or k > self.pos + 90:
            self._start(k)
        size = self.w * self.h * 3
        while self.pos < k:
            raw = self.proc.stdout.read(size)
            if len(raw) < size:
                return self.last
            self.pos += 1
            self.last = Image.frombytes("RGB", (self.w, self.h), raw)
        return self.last


def open_source(path, fps=30):
    p = str(path)
    if p.endswith(".json"):
        return Capture(p)
    if p.lower().endswith((".mp4", ".webm", ".mov", ".mkv")):
        return Clip(p, fps)
    return Still(p)


# ------------------------------------------------------------------ the renderer
class Composer:
    def __init__(self, spec, base="."):
        self.spec = spec
        self.fps = spec.get("fps", 30)
        self.duration = spec["duration"]
        base = pathlib.Path(base)
        self.sources = {k: open_source(base / v if not v.startswith("/") else v, self.fps) for k, v in spec["sources"].items()}
        self.shots = spec["shots"]
        check_shots(self.shots, self.duration)
        self.starts = [s["t0"] for s in self.shots]

    # ---- shots
    def shot_at(self, t):
        return max(0, bisect.bisect_right(self.starts, t + 1e-9) - 1)

    def frame(self, t):
        i = self.shot_at(t)
        shot = self.shots[i]
        img = self.render_shot(i, t)
        tr = shot.get("transition")
        k = t - shot["t0"]
        if tr and i > 0 and k < 0.32:
            prev = self.render_shot(i - 1, self.shots[i - 1]["t1"] - 1 / self.fps)
            if tr == "push":
                e = smooth(k / 0.32)
                canvas = Image.new("RGB", (W, H))
                canvas.paste(prev, (int(-W * e * 0.35), 0))
                canvas.paste(img, (int(W * (1 - e)), 0))
                img = canvas
            else:
                img = Image.blend(prev, img, smooth(k / 0.32))
        for o in self.spec.get("overlays", []):
            if o["kind"] == "subscribe" and o["t0"] <= t < o["t1"] + 0.4:
                subscribe_card(img, t - o["t0"], o["t1"] - o["t0"], o.get("xy", [960, 540]), o.get("scale", 1.0))
            elif o["kind"] == "words":
                k = bisect.bisect_right([ch["t0"] for ch in o["chunks"]], t) - 1
                if k >= 0 and t < o["chunks"][k]["t1"]:
                    over = shot.get("layout", "window") == "full" and shot["kind"] != "card"
                    karaoke(img, o["chunks"][k], t, over)
            elif o["kind"] == "flash" and o["t0"] <= t < o["t0"] + 0.25:
                img = Image.blend(img, Image.new("RGB", img.size, WHITE), 0.75 * (1 - (t - o["t0"]) / 0.25))
        return img

    def render_shot(self, i, t):
        shot = self.shots[i]
        dur = shot["t1"] - shot["t0"]
        local = min(max(0.0, t - shot["t0"]), dur)
        u = local / dur
        kind = shot["kind"]
        accent = ACCENTS[shot.get("accent", shot.get("item", 0))]
        if kind == "card":
            img = CARDS[shot["card"]](self, shot, local, u, accent)
        else:
            img = self.render_screen(shot, local, u, accent)
        if shot.get("item"):
            header(img, shot["item"], shot.get("title", ""), shot.get("site"), accent, self.spec.get("items", 7))
        if shot.get("caption"):
            prev = self.shots[i - 1].get("caption") if i else None
            k = 1.0 if i == 0 or prev == shot["caption"] else local  # frame 0 already holds the claim
            caption(img, shot["caption"], k, shot.get("layout", "window") == "full" and kind != "card")
        for tag in shot.get("tags", []):
            a, b = tag.get("in", 0.0), tag.get("out", 1.0)
            if a <= u <= b:
                strike = local - tag["strike_at"] * dur if "strike_at" in tag else None
                k = local - a * dur + (1.0 if i == 0 and a <= 0 else 0.0)  # frame 0 already holds the claim
                draw_tag(img, tag["text"], tag["pos"], tag.get("style", "yellow"), k, b * dur - local, tag.get("size", 38), strike)
        for keys in shot.get("keys", []):
            a, b = keys.get("in", 0.0), keys.get("out", 1.0)
            if a <= u <= b:
                draw_keys(img, keys["labels"], keys["pos"], local - a * dur, b * dur - local, keys.get("size", 64), keys.get("press"))
        return img

    def source_view(self, shot, u, size, source):
        cam = interp(shot["camera"], u) if shot.get("camera") else [source.w / 2, source.h / 2, source.w]
        return drift(view_rect(cam, size[0] / size[1], (source.w, source.h)), u)

    def render_screen(self, shot, local, u, accent):
        full = shot.get("layout", "window") == "full"
        x, y, w, h = (0, 0, W, H) if full else WINDOW
        dur = shot["t1"] - shot["t0"]
        src = self.sources[shot["a"] if shot["kind"] == "wipe" else shot["source"]]
        view = self.source_view(shot, u, (w, h), src)
        box = tuple(v * src.dsf for v in view)
        if shot["kind"] == "video":
            raw = src.frame(shot.get("in", 0.0) + local * shot.get("speed", 1.0))
        elif shot["kind"] == "wipe":
            raw = None
        else:
            frames = shot.get("frames") or [[0.0, 0]]
            raw = src.frame(frames[key_at(frames, u)][1])
        if shot["kind"] == "wipe":
            content = wipe_content(self, shot, u, view, (w, h))
        else:
            content = raw.resize((w, h), Image.BICUBIC, box=box)
        zoom = w / (view[2] - view[0]) / (w / src.w)
        for hl in shot.get("highlights", []):
            a, b = hl.get("in", 0.0), hl.get("out", 1.0)
            if a <= u <= b:
                if "poly" in hl:  # a red dashed outline that draws itself, then marches
                    pts = [to_out(p, view, (w, h)) for p in hl["poly"]]
                    age = local - a * dur
                    d = ImageDraw.Draw(content)
                    for p0, p1 in dashes(pts, phase=age * 30, upto=age / 0.6):
                        d.line([p0, p1], fill=(228, 24, 36), width=hl.get("width", 10))
                    continue
                p0 = to_out(hl["box"][:2], view, (w, h))
                p1 = to_out(hl["box"][2:], view, (w, h))
                if hl.get("style") == "spot":
                    spotlight(content, (*p0, *p1), local - a * dur)
                draw_ring(content, (*p0, *p1), local - a * dur, hl.get("colour") and tuple(hl["colour"]) or accent)
        if shot.get("cursor") and src.events:
            frames = shot["frames"]
            pos = cursor_at(frames, src.events, u)
            for k, at in ripples(frames, src.events, u, local, dur):
                draw_ripple(content, to_out(at, view, (w, h)), k, accent)
            if pos is not None:
                draw_cursor(content, to_out(pos, view, (w, h)), min(zoom, 1.45))
        if full:
            return content
        img = window_base(accent).copy()
        img.paste(content, (x, y), rr_mask(w, h, 22))
        return img

    # ---- output
    def render(self, out, t0=0.0, t1=None, crf=19, preset="medium"):
        t1 = self.duration if t1 is None else t1
        n0, n1 = int(round(t0 * self.fps)), int(round(t1 * self.fps))
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(self.fps), "-i", "-",
               "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p",
               "-c:v", "libx264", "-preset", preset, "-crf", str(crf), "-color_primaries", "bt709", "-color_trc", "bt709",
               "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart", str(out)]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        for n in range(n0, n1):
            proc.stdin.write(self.frame(n / self.fps).tobytes())
            if (n - n0) % 300 == 0:
                print(f"frame {n} / {n1}", flush=True)
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError("ffmpeg failed")

    def stills(self, times, sheet, cols=3, cell=640):
        cells = []
        ch = cell * H // W
        for t in times:
            im = Image.new("RGB", (cell, ch + 22), (0, 0, 0))
            im.paste(self.frame(t).resize((cell, ch), Image.LANCZOS), (0, 22))
            ImageDraw.Draw(im).text((4, 3), f"{t:.2f}", fill=(255, 255, 0), font=font(16, 700))  # beside the frame, never over it
            cells.append(im)
        rows = (len(cells) + cols - 1) // cols
        out = Image.new("RGB", (cell * cols + 4 * (cols - 1), rows * (ch + 22) + 4 * (rows - 1)), (80, 80, 80))
        for k, im in enumerate(cells):
            out.paste(im, ((k % cols) * (cell + 4), (k // cols) * (ch + 26)))
        out.save(sheet, quality=88)


# ------------------------------------------------------------------ fixed overlays
def header(img, item, title, site, accent, total=7):
    paste_rr(img, (40, 12), (58, 58), accent, 29)
    text(img, str(item), 69, 40, 36, WHITE)
    text(img, title, 116, 40, 34, NAVY, 800, anchor="lm")
    x = 960 - (total - 1) * 22
    for k in range(1, total + 1):
        if k == item:
            paste_rr(img, (x - 22, 29), (44, 22), accent, 11)
        elif k < item:
            paste_rr(img, (x - 9, 31), (18, 18), accent, 9)
        else:
            paste_rr(img, (x - 9, 31), (18, 18), WHITE, 9)
            img.paste(mix(accent, WHITE, 0.35), (x - 9, 31), ring_mask(18, 18, 9, 3))
        x += 44
    if site:
        w = int(text_width(site, 32, 800)) + 56
        paste_rr(img, (1880 - w, 14), (w, 54), NAVY, 27)
        text(img, site, 1880 - w / 2, 40, 32, WHITE, 800)


def caption(img, label, k, over_video=False):
    a = smooth(k / 0.25)
    dy = 18 * (1 - a)
    size = 58
    while text_width(label, size) > 1700 and size > 44:
        size -= 2
    if over_video:
        w = int(text_width(label, size)) + 80
        paste_rr(img, (960 - w / 2, CAPTION_Y - 52 + dy), (w, 96), WHITE, 48, alpha=a, shadow=10)
        text(img, label, 960, CAPTION_Y - 4 + dy, size, NAVY, alpha=a)
    else:
        text(img, label, 960, CAPTION_Y + dy, size, NAVY, alpha=a)


def karaoke(img, chunk, t, over_video, size=62):
    """one caption chunk, the word being said boxed; a white plate behind it over full-screen video"""
    words = chunk["words"]
    texts = [w[0] for w in words]
    while True:
        widths = [text_width(s, size) for s in texts]
        space = size * 0.3
        total = sum(widths) + space * (len(texts) - 1)
        if total <= 1680 or size <= 40:
            break
        size -= 4
    age = t - chunk["t0"]
    y = CAPTION_Y + 12 * (1 - smooth(age / 0.14))
    if over_video:
        paste_rr(img, (960 - total / 2 - 40, y - 52), (total + 80, 96), WHITE, 48, shadow=10)
        y -= 4
    now = max(0, bisect.bisect_right([w[1] for w in words], t + 0.04) - 1)
    x = 960 - total / 2
    for i, (s, wd) in enumerate(zip(texts, widths)):
        if i == now:
            paste_rr(img, (x - 12, y - size * 0.66), (wd + 24, size * 1.3), YELLOW, 18)
        text(img, s, x, y, size, NAVY, anchor="lm")
        x += wd + space


def flame_avatar(canvas, cx, cy, r):
    s = 4
    m = int(r * 2.2 * s)
    disc = Image.new("RGB", (m, m), (242, 58, 29))
    ramp = Image.linear_gradient("L").resize((m, m))
    disc = Image.composite(disc, Image.new("RGB", (m, m), (255, 178, 58)), ramp)
    mask = Image.new("L", (m, m), 0)
    c = m / 2
    ImageDraw.Draw(mask).ellipse([c - r * s, c - r * s, c + r * s, c + r * s], fill=255)

    def bez(p0, p1, p2, p3, n=24):
        return [tuple((1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t ** 2 * p2[k] + t ** 3 * p3[k] for k in range(2))
                for t in (i / n for i in range(n + 1))]
    R = r * s
    P = lambda a, b: (c + a * R, c + b * R)
    path = (bez(P(0, 0.62), P(-0.5, 0.6), P(-0.58, 0.05), P(-0.22, -0.22)) + bez(P(-0.22, -0.22), P(-0.2, 0.02), P(-0.06, 0.08), P(-0.02, -0.05))
            + bez(P(-0.02, -0.05), P(-0.12, -0.35), P(0.02, -0.55), P(0.12, -0.68)) + bez(P(0.12, -0.68), P(0.16, -0.38), P(0.52, -0.18), P(0.44, 0.22))
            + bez(P(0.44, 0.22), P(0.4, 0.5), P(0.22, 0.62), P(0, 0.62)))
    d = ImageDraw.Draw(disc)
    d.polygon(path, fill=(255, 255, 255))
    d.ellipse([c + 0.02 * R - 0.16 * R, c + 0.34 * R - 0.24 * R, c + 0.02 * R + 0.16 * R, c + 0.34 * R + 0.24 * R], fill=(242, 58, 29))
    out = disc.resize((int(m / s), int(m / s)), Image.LANCZOS)
    canvas.paste(out, (int(cx - out.width / 2), int(cy - out.height / 2)), mask.resize(out.size, Image.LANCZOS))


def bell(canvas, cx, cy, r, filled, rot, colour=(15, 15, 15)):
    s = 4
    m = int(r * 3 * s)
    im = Image.new("RGBA", (m, m), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = m / 2
    R = r * s

    def quad(p0, p1, p2, n=16):
        return [tuple((1 - t) ** 2 * p0[k] + 2 * (1 - t) * t * p1[k] + t ** 2 * p2[k] for k in range(2)) for t in (i / n for i in range(n + 1))]
    P = lambda a, b: (c + a * R, c + b * R)
    pts = (quad(P(-0.75, 0.45), P(-0.62, 0.25), P(-0.62, -0.05)) + quad(P(-0.62, -0.05), P(-0.62, -0.72), P(0, -0.78))
           + quad(P(0, -0.78), P(0.62, -0.72), P(0.62, -0.05)) + quad(P(0.62, -0.05), P(0.62, 0.25), P(0.75, 0.45)))
    if filled:
        d.polygon(pts, fill=colour + (255,))
    else:
        d.line(pts + [pts[0]], fill=colour + (255,), width=int(0.16 * R), joint="curve")
    d.ellipse([c - 0.17 * R, c + 0.62 * R - 0.17 * R, c + 0.17 * R, c + 0.62 * R + 0.17 * R], fill=colour + (255,))
    im = im.rotate(math.degrees(rot), resample=Image.BICUBIC, center=(c, c - 0.9 * R))
    im = im.resize((m // s, m // s), Image.LANCZOS)
    canvas.paste(im, (int(cx - im.width / 2), int(cy - im.height / 2)), im)


def subscribe_card(img, tt, span, xy=(960, 540), scale=1.0):
    """the channel's subscribe graphic (app/src/scenes/_subscribe.ts redrawn): rise, click SUBSCRIBE, ring the bell"""
    if tt < 0 or tt > span + 0.4:
        return
    rise = ease_out_back(tt / 0.45, 1.2)
    out = smooth((tt - span) / 0.35)
    a = smooth(tt / 0.15) * (1 - out)
    if a <= 0.01:
        return
    cw, ch = 860, 172
    card = Image.new("RGBA", (cw + 80, ch + 100), (0, 0, 0, 0))
    ox, oy = 40, 30
    sh = shadow_sprite(cw, ch, ch // 2, 18)
    card.paste((0, 0, 0, 255), (ox - 36, oy - 22), sh.point(lambda v: int(v * 0.35)))
    card.paste((255, 255, 255, 255), (ox, oy), rr_mask(cw, ch, ch // 2))
    flame_avatar(card, ox + 92, oy + ch / 2, 60)
    text(card, "Tool Man", ox + 176, oy + ch / 2 - 22, 44, (15, 15, 15), 800, anchor="lm")
    text(card, "@tooladay", ox + 178, oy + ch / 2 + 30, 26, (96, 96, 96), 500, anchor="lm")
    done = tt >= 0.9
    label = "SUBSCRIBED" if done else "SUBSCRIBE"
    bw = int(max(text_width("SUBSCRIBED", 30, 800), text_width("SUBSCRIBE", 30, 800))) + 64 + (34 if done else 0)
    bx, by, bh = ox + cw - 150 - bw, oy + ch / 2 - 34, 68
    press = max(0.0, 1 - abs(tt - 0.93) / 0.09)
    shrink = int(bw * 0.03 * press), int(bh * 0.03 * press)
    paste_rr(card, (bx + shrink[0], by + shrink[1]), (bw - 2 * shrink[0], bh - 2 * shrink[1]), (232, 232, 232, 255) if done else RED + (255,), 34)
    fg = (15, 15, 15) if done else WHITE
    text(card, label, bx + bw / 2 + (14 if done else 0), by + bh / 2, 30, fg, 800)
    if done:
        d = ImageDraw.Draw(card)
        cx0, cy0 = bx + 34, by + bh / 2
        d.line([(cx0 - 9, cy0), (cx0 - 2, cy0 + 8), (cx0 + 11, cy0 - 9)], fill=(15, 15, 15, 255), width=5, joint="curve")
    ring = math.sin((tt - 1.45) * 34) * 0.4 * math.exp(-(tt - 1.45) * 3.2) if tt > 1.45 else 0.0
    bell(card, ox + cw - 80, oy + ch / 2 + 2, 30, tt > 1.45, ring)
    # the cursor glides in, clicks the button, then the bell
    p0 = (ox + cw + 40, oy + ch + 60)
    p1 = (bx + bw * 0.6, oy + ch / 2 + 8)
    p2 = (ox + cw - 76, oy + ch / 2 + 10)
    if tt >= 0.35:
        if tt < 1.2:
            k = smooth((tt - 0.35) / 0.5)
            pos = (p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k)
        else:
            k = smooth((tt - 1.15) / 0.28)
            pos = (p1[0] + (p2[0] - p1[0]) * k, p1[1] + (p2[1] - p1[1]) * k)
        if tt < 2.3:
            draw_cursor(card, pos, 1.0)
    w, h = int(card.width * scale), int(card.height * scale)
    card = card.resize((w, h), Image.LANCZOS)
    y = xy[1] + (1 - rise) * 120 * scale + out * 160 * scale
    put(img, card, xy[0], y, alpha=a)


# ------------------------------------------------------------------ cards and wipes (registered by name)
def wipe_content(comp, shot, u, view, size):
    """before/after: source "a" left of a moving divider, source "b" right of it (both the same view)"""
    a, b = comp.sources[shot["a"]], comp.sources[shot["b"]]
    w, h = size
    fa = shot.get("a_frame", 0)
    fb = shot.get("b_frame", 0)
    ia = a.frame(fa).resize((w, h), Image.BICUBIC, box=tuple(v * a.dsf for v in view))
    ib = b.frame(fb).resize((w, h), Image.BICUBIC, box=tuple(v * b.dsf for v in view))
    keys = shot.get("divider", [[0.0, [0.0]], [1.0, [1.0]]])
    split = int(interp(keys, u)[0] * w)
    out = ib  # "after" everywhere, then "before" to the right of the divider (the wipe reveals the result left to right)
    if split < w:
        out.paste(ia.crop((split, 0, w, h)), (split, 0))
    if 0 < split < w:
        d = ImageDraw.Draw(out)
        d.rectangle([split - 3, 0, split + 3, h], fill=WHITE)
        d.ellipse([split - 34, h // 2 - 34, split + 34, h // 2 + 34], fill=WHITE)
        d.polygon([(split - 22, h // 2), (split - 6, h // 2 - 14), (split - 6, h // 2 + 14)], fill=NAVY)
        d.polygon([(split + 22, h // 2), (split + 6, h // 2 - 14), (split + 6, h // 2 + 14)], fill=NAVY)
    labels = shot.get("labels", ["AFTER", "BEFORE"])
    if split > 260:
        draw_tag(out, labels[0], (150, 80), "green", u * 10, 10)
    if split < w - 260:
        draw_tag(out, labels[1], (w - 160, 80), "dark", u * 10, 10)
    return out


CARDS = {}


def card(name):
    def add(fn):
        CARDS[name] = fn
        return fn
    return add


def card_canvas(accent, u, zoom=0.035):
    return background(accent).copy()


def slow_zoom(img, u, amount=0.035, cx=0.5, cy=0.5):
    bw, bh = img.size
    k = 1 + amount * u
    w, h = bw / k, bh / k
    x0 = clamp(bw * cx - w / 2, 0, bw - w)
    y0 = clamp(bh * cy - h / 2, 0, bh - h)
    return img.resize((bw, bh), Image.BICUBIC, box=(x0, y0, x0 + w, y0 + h))


def thumb_of(comp, ref, size):
    """a rounded thumbnail of a source frame: ref = {"source", "frame", "crop": [x0, y0, x1, y1] (CSS)}"""
    src = comp.sources[ref["source"]]
    img = src.frame(ref.get("frame", 0))
    crop = ref.get("crop") or [0, 0, src.w, src.h]
    box = [v * src.dsf for v in crop]
    w, h = size
    cw, ch = box[2] - box[0], box[3] - box[1]
    if cw / ch > w / h:  # too wide: trim the sides
        nw = ch * w / h
        box[0] += (cw - nw) / 2
        box[2] = box[0] + nw
    else:
        nh = cw * h / w
        box[1] += (ch - nh) / 2
        box[3] = box[1] + nh
    return img.resize((w, h), Image.BICUBIC, box=tuple(box))


def framed(canvas, img, xy, radius=20, border=8, shadow=18, alpha=1.0):
    x, y = xy
    paste_rr(canvas, (x - border, y - border), (img.width + 2 * border, img.height + 2 * border), WHITE, radius + border, shadow=shadow, alpha=alpha)
    mask = rr_mask(img.width, img.height, radius)
    if alpha < 1:
        mask = mask.point(lambda v: int(v * alpha))
    canvas.paste(img, (int(x), int(y)), mask)


@card("chapter")
def chapter_card(comp, shot, local, u, accent):
    img = background(accent).copy()
    k = smooth(local / 0.4)
    paste_rr(img, (130, 250), (230, 230), accent, 115, shadow=16)
    text(img, str(shot["number"]), 245, 362, 150, WHITE, 900, scale=0.7 + 0.3 * ease_out_back(local / 0.4))
    size = 84 if len(shot["heading"]) < 16 else 70
    lines = wrap(shot["heading"], lambda s: text_width(s, size), 700)
    for n, line in enumerate(lines):
        text(img, line, 130 + (1 - k) * -60, 570 + 88 * n, size, NAVY, 900, anchor="lm", alpha=k)
    if shot.get("instead"):
        k2 = smooth((local - 0.35) / 0.35)
        size = 46
        while size > 34 and text_width(shot["instead"], size, 700) > 690:  # stay left of the picture
            size -= 2
        text(img, shot["instead"], 134 + (1 - k2) * -40, 660 + 88 * (len(lines) - 1), size, mix(NAVY, accent, 0.25), 700, anchor="lm", alpha=k2)
    if shot.get("thumb"):
        k3 = smooth((local - 0.15) / 0.5)
        t = thumb_of(comp, shot["thumb"], (960, 540))
        framed(img, t, (870 + (1 - k3) * 320, 260 - 14 * u), alpha=smooth((local - 0.1) / 0.3))
    return slow_zoom(img, u, 0.03)


@card("price")
def price_card(comp, shot, local, u, accent):
    img = background(accent).copy()
    k = smooth(local / 0.35)
    paste_rr(img, (200, 300), (690, 420), WHITE, 40, shadow=20, alpha=k)
    text(img, shot["paid_name"], 545, 390, 60, NAVY, 800, alpha=k)
    text(img, shot["paid_price"], 545, 510, 130, (200, 40, 60), 900, alpha=k, scale=0.85 + 0.15 * ease_out_back(local / 0.45))
    text(img, shot.get("paid_note", "a month"), 545, 620, 44, mix(NAVY, WHITE, 0.3), 700, alpha=k)
    s = smooth((local - shot.get("strike_at", 0.9)) / 0.35)
    if s > 0:
        d = ImageDraw.Draw(img)
        d.line([(300, 560), (300 + 490 * s, 450 - 20 * s)], fill=(200, 40, 60), width=16)
    k2 = smooth((local - shot.get("free_at", 1.3)) / 0.35)
    if k2 > 0:
        paste_rr(img, (1030 + (1 - k2) * 200, 300), (690, 420), accent, 40, shadow=20, alpha=k2)
        dx = (1 - k2) * 200
        text(img, shot["free_name"], 1375 + dx, 390, 60, WHITE, 800, alpha=k2)
        text(img, "FREE", 1375 + dx, 510, 150, WHITE, 900, alpha=k2, scale=0.8 + 0.2 * ease_out_back((local - shot.get("free_at", 1.3)) / 0.45))
        text(img, shot.get("free_note", "in your browser"), 1375 + dx, 630, 44, WHITE, 700, alpha=k2)
    if shot.get("source"):
        text(img, shot["source"], 960, 800, 28, mix(NAVY, WHITE, 0.35), 500)
    return slow_zoom(img, u, 0.035)


@card("pair")
def pair_card(comp, shot, local, u, accent):
    """two crops side by side with a label under each: shot["left"/"right"] = {"source", "frame", "crop"}, shot["labels"]"""
    img = background(accent).copy()
    if shot.get("heading"):
        text(img, shot["heading"], 960, 150, 70, NAVY, 900, alpha=smooth(local / 0.3))
    for k, (ref, x) in enumerate(((shot["left"], 130), (shot["right"], 1030))):
        a = smooth((local - 0.3 * k) / 0.35)
        if a > 0:
            framed(img, thumb_of(comp, ref, (760, 560)), (x + (1 - a) * (100 if k else -100), 250), alpha=a)
            draw_tag(img, shot["labels"][k], (x + 380, 868), "green" if k else "dark", local - 0.3 * k, 99, 46)
    return slow_zoom(img, u, 0.03)


@card("bars")
def bars_card(comp, shot, local, u, accent):
    """compare sizes: shot["rows"] = [{"label", "value", "unit", "colour": "accent"|"grey"|"red", "at": s}]"""
    img = background(accent).copy()
    text(img, shot.get("heading", ""), 960, 170, 66, NAVY, 900, alpha=smooth(local / 0.3))
    rows = shot["rows"]
    top = max(r["value"] for r in rows)
    colours = {"accent": accent, "grey": (150, 160, 175), "red": (214, 60, 70), "green": GREEN}
    y = 300
    for r in rows:
        k = smooth((local - r.get("at", 0.0)) / 0.6)
        if local >= r.get("at", 0.0):
            text(img, r["label"], 200, y, 44, NAVY, 800, anchor="lm", alpha=smooth((local - r.get("at", 0.0)) / 0.2))
            bw = max(30, 1350 * r["value"] / top * k)
            paste_rr(img, (200, y + 42), (bw, 70), colours[r.get("colour", "accent")], 20)
            text(img, r["shown"], 200 + bw + 24, y + 78, 52, NAVY, 900, anchor="lm", alpha=smooth((local - r.get("at", 0.0) - 0.3) / 0.3))
        y += 190
    if shot.get("note"):
        k = smooth((local - shot.get("note_at", 0.0)) / 0.3)
        if local >= shot.get("note_at", 0.0):
            w = int(text_width(shot["note"], 46, 800)) + 90
            paste_rr(img, (960 - w / 2, 815), (w, 92), accent, 46, alpha=k, shadow=10)
            text(img, shot["note"], 960, 861, 46, WHITE, 800, alpha=k)
    if shot.get("source"):
        text(img, shot["source"], 960, 940, 28, mix(NAVY, WHITE, 0.35), 500)
    return slow_zoom(img, u, 0.035)


@card("rows")
def rows_card(comp, shot, local, u, accent):
    """rows of "what you do" with a FREE / PAY badge: shot["rows"] = [{"text", "badge", "colour": "green"|"red", "at"}]"""
    img = background(accent).copy()
    colours = {"green": GREEN, "red": (214, 60, 70), "accent": accent}
    y = shot.get("y0", 330)
    for r in shot["rows"]:
        k = local - r.get("at", 0.0)
        if k >= 0:
            a = smooth(k / 0.25)
            x = 260 + (1 - a) * -80
            paste_rr(img, (x, y - 80), (1400, 160), WHITE, 40, shadow=16, alpha=a)
            text(img, r["text"], x + 70, y, 62, NAVY, 800, anchor="lm", alpha=a)
            w = int(text_width(r["badge"], 52)) + 90
            paste_rr(img, (x + 1400 - 60 - w, y - 52), (w, 104), colours[r.get("colour", "accent")], 52, alpha=a)
            text(img, r["badge"], x + 1400 - 60 - w / 2, y, 52, WHITE, alpha=a, scale=0.8 + 0.2 * ease_out_back(k / 0.35))
        y += shot.get("step", 230)
    if shot.get("source"):
        text(img, shot["source"], 960, 850, 28, mix(NAVY, WHITE, 0.35), 500)
    return slow_zoom(img, u, 0.035)


@card("grid")
def grid_card(comp, shot, local, u, accent):
    """seven tiles; shot["tiles"] = [{"title", "sub", "thumb"?, "at": s}]; tiles not yet at their time show their number only"""
    img = background(accent).copy()
    if shot.get("heading"):
        text(img, shot["heading"], 960, 110, shot.get("heading_size", 76), NAVY, 900, alpha=smooth(local / 0.3))
    tiles = shot["tiles"]
    positions, (w, h) = grid_positions(len(tiles))
    pw, ph, mid = w - 32, 202, w // 2
    for n, (tile, (x, y)) in enumerate(zip(tiles, positions), 1):
        col = ACCENTS[n]
        k = smooth((local - tile.get("at", 0.0)) / 0.3)
        paste_rr(img, (x, y), (w, h), WHITE, 28, shadow=14)
        if k <= 0:
            text(img, str(n), x + mid, y + 170, 120, mix(col, WHITE, 0.6), 900)
            continue
        paste_rr(img, (x, y), (w, h), WHITE, 28, alpha=k)
        if tile.get("thumb"):
            t = thumb_of(comp, tile["thumb"], (pw, ph))
            img.paste(t, (x + 16, y + 16), rr_mask(pw, ph, 18))
        else:
            paste_rr(img, (x + 16, y + 16), (pw, ph), mix(col, WHITE, 0.78), 18, alpha=k)
            text(img, tile.get("icon", str(n)), x + mid, y + 117, 88, col, 900, alpha=k)
        paste_rr(img, (x + 14, y + 14), (62, 62), col, 31)
        text(img, str(n), x + 45, y + 44, 36, WHITE, 900)
        size = 40
        while size > 24 and text_width(tile["title"], size, 800) > w - 30:
            size -= 2
        text(img, tile["title"], x + mid, y + 262, size, NAVY, 800, alpha=k, scale=0.85 + 0.15 * ease_out_back((local - tile.get("at", 0.0)) / 0.35))
        if tile.get("sub"):
            text(img, tile["sub"], x + mid, y + 310, 28, mix(NAVY, WHITE, 0.3), 700, alpha=k)
        ring = tile.get("ring")  # [from, to] s: drawn round the tile while it is named
        if ring and ring[0] <= local < ring[1]:
            img.paste(col, (x - 10, y - 10), ring_mask(w + 20, h + 20, 36, 10))
    return slow_zoom(img, u, 0.025)


@card("badges")
def badges_card(comp, shot, local, u, accent):
    """a headline and big check badges appearing one by one: shot["badges"] = [{"text", "at"}]"""
    img = background(accent).copy()
    if shot.get("thumb"):
        t = thumb_of(comp, shot["thumb"], (1920, 1080))
        img = Image.blend(img, t, 0.16)
    text(img, shot.get("heading", ""), 960, 250, 82, NAVY, 900, alpha=smooth(local / 0.3))
    y = shot.get("y0", 450)
    for b in shot["badges"]:
        k = local - b.get("at", 0.0)
        if k >= 0:
            w = int(text_width(b["text"], 60, 800)) + 180
            x = 960 - w / 2
            paste_rr(img, (x, y - 62), (w, 124), WHITE, 62, shadow=14, alpha=smooth(k / 0.2))
            paste_rr(img, (x + 18, y - 44), (88, 88), GREEN, 44, alpha=smooth(k / 0.2))
            d = ImageDraw.Draw(img)
            cx0 = x + 62
            if k > 0.12:
                d.line([(cx0 - 22, y), (cx0 - 6, y + 18), (cx0 + 24, y - 18)], fill=WHITE, width=11, joint="curve")
            text(img, b["text"], x + 130, y, 60, NAVY, 800, anchor="lm", alpha=smooth(k / 0.2))
        y += shot.get("step", 170)
    return slow_zoom(img, u, 0.035)


@card("quote")
def quote_card(comp, shot, local, u, accent):
    """big plain words (a question or a call to comment), optional small lines under it"""
    img = background(accent).copy()
    lines = wrap(shot["words"], lambda s: text_width(s, 90), 1500)
    y = 540 - 60 * (len(lines) - 1) - (60 if shot.get("sub") else 0)
    for j, ln in enumerate(lines):
        k = smooth((local - 0.12 * j) / 0.35)
        text(img, ln, 960, y + (1 - k) * 40, 90, NAVY, 900, alpha=k)
        y += 120
    if shot.get("sub"):
        k = smooth((local - shot.get("sub_at", 1.0)) / 0.3)
        w = int(text_width(shot["sub"], 50, 800)) + 90
        paste_rr(img, (960 - w / 2, y + 10), (w, 100), accent, 50, alpha=k, shadow=12)
        text(img, shot["sub"], 960, y + 60, 50, WHITE, 800, alpha=k)
    return slow_zoom(img, u, 0.04)


# ------------------------------------------------------------------ command line
def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("shots")
    ap.add_argument("--out")
    ap.add_argument("--range", nargs=2, type=float)
    ap.add_argument("--stills")
    ap.add_argument("--every-shot", action="store_true", help="one still per shot (65%% through it): view this sheet before any render")
    ap.add_argument("--sheet")
    ap.add_argument("--cols", type=int, default=3)
    ap.add_argument("--cell", type=int, default=640)
    ap.add_argument("--crf", type=int, default=19)
    ap.add_argument("--preset", default="medium")
    a = ap.parse_args(argv)
    spec = json.loads(pathlib.Path(a.shots).read_text())
    comp = Composer(spec, pathlib.Path(a.shots).parent)
    if a.stills or a.every_shot:
        times = [float(v) for v in a.stills.split(",")] if a.stills else [s["t0"] + 0.65 * (s["t1"] - s["t0"]) for s in spec["shots"]]
        comp.stills(times, a.sheet or "stills.jpg", a.cols, a.cell)
        return 0
    t0, t1 = a.range or (0.0, comp.duration)
    comp.render(a.out, t0, t1, crf=a.crf, preset=a.preset)
    return 0


if __name__ == "__main__":
    sys.exit(main())
