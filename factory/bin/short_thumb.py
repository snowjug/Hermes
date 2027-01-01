#!/usr/bin/env python3
"""short_thumb.py <episode-dir> [variant ...] | <episode-dir> --pick <variant>: 1080x1920 custom thumbnails for a Short. YouTube takes them through the API since 3 Nov 2026 and shows them in search, on the
channel page and in shared links (the Shorts feed plays the video). Search may crop to the middle square, so words and pictures stay inside y 420-1500.

<episode>/publish/thumb_spec.json = {"variants": {"a": {...}, "b": {...}}}, each variant:
  "bg": "#rrggbb" or ["#top", "#bottom"],
  "top": 440,                              y of the first headline line
  "lines": [{"text": "STOP EMAILING", "color": "#0e1a2e", "box": "#d7263d" (optional), "size": 170 (optional max)}],   1-3 lines, at most 3 words
  "images": [{"src": "@4.2" (the frame of out/final.mp4 at 4.2 s) or a file path relative to the episode, "crop": [x, y, w, h], "at": [x, y, w, h],
              "radius": 32, "outline": [[x, y], ...] (dashed red outline, source pixels), "erase": [[x, y, w, h, "#rrggbb"]] (painted out), "badge": "BEFORE"}]
Writes publish/thumbnail_<variant>.jpg and prints the rule checks (words, capital height, safe area, picture size). ~/hermes-run/venv-media/bin/python runs it.
"""
import io
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
SAFE_TOP, SAFE_BOTTOM, MARGIN = 420, 1500, 40
MIN_CAP = 100
FONTS = Path.home() / "hermes-run/Hermes/Motion_as_kit/app/public/fonts"


def font(size: int, face: str = "w1000-900"):
    return ImageFont.truetype(str(FONTS / f"Archivo-{face}.ttf"), size)


def rgb(c: str):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def background(bg) -> Image.Image:
    if isinstance(bg, str):
        return Image.new("RGB", (W, H), rgb(bg))
    top, bottom = rgb(bg[0]), rgb(bg[1])
    col = Image.new("RGB", (1, H))
    for y in range(H):
        col.putpixel((0, y), tuple(round(a + (b - a) * y / (H - 1)) for a, b in zip(top, bottom)))
    return col.resize((W, H))


def source(ep: Path, src: str) -> Image.Image:
    if src.startswith("@"):
        png = subprocess.run(["ffmpeg", "-v", "error", "-ss", src[1:], "-i", str(ep / "out/final.mp4"), "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"],
                             capture_output=True, check=True).stdout
        return Image.open(io.BytesIO(png)).convert("RGB")
    p = Path(src)
    return Image.open(p if p.is_absolute() else ep / p).convert("RGB")


def dashed(draw: ImageDraw.ImageDraw, pts, color, width=12, dash=34, gap=22):
    carry, on = 0.0, True
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
        length = math.hypot(x1 - x0, y1 - y0)
        pos = 0.0
        while pos < length:
            step = min((dash if on else gap) - carry, length - pos)
            if on:
                a, b = pos / length, (pos + step) / length
                draw.line([(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)], fill=color, width=width)
            pos += step
            carry += step
            if carry >= (dash if on else gap) - 1e-6:
                carry, on = 0.0, not on


def picture(ep: Path, spec: dict) -> tuple[Image.Image, tuple[int, int, int, int]]:
    img = source(ep, spec["src"])
    for ex, ey, ew, eh, colour in spec.get("erase", []):  # source pixels painted out (a stamp, a stray label)
        ImageDraw.Draw(img).rectangle([ex, ey, ex + ew - 1, ey + eh - 1], fill=rgb(colour))
    x, y, w, h = spec.get("crop") or (0, 0, img.width, img.height)
    ax, ay, aw, ah = spec["at"]
    s = max(aw / w, ah / h)  # cover the box, centred on the crop
    cx, cy = x + w / 2, y + h / 2
    left, upper = cx - aw / s / 2, cy - ah / s / 2
    part = img.resize((aw, ah), Image.LANCZOS, box=(left, upper, left + aw / s, upper + ah / s))
    if spec.get("outline"):
        big = part.resize((aw * 2, ah * 2), Image.LANCZOS)
        pts = [((px - left) * s * 2, (py - upper) * s * 2) for px, py in spec["outline"]]
        dashed(ImageDraw.Draw(big), pts, (236, 30, 50), width=22, dash=60, gap=40)
        part = big.resize((aw, ah), Image.LANCZOS)
    return part, (ax, ay, aw, ah)


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius, fill=255)
    return m


def paste(canvas: Image.Image, part: Image.Image, box, radius: int):
    ax, ay, aw, ah = box
    shadow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shadow).rounded_rectangle([ax, ay + 18, ax + aw, ay + ah + 18], radius, fill=110)
    canvas.paste((0, 0, 0), (0, 0), shadow.filter(ImageFilter.GaussianBlur(22)))
    canvas.paste(part, (ax, ay), rounded_mask((aw, ah), radius))


def badge(draw: ImageDraw.ImageDraw, text: str, x: int, y: int):
    f = font(52, "w875-900")
    l, t, r, b = f.getbbox(text)
    draw.rounded_rectangle([x, y, x + r - l + 44, y + b - t + 34], 18, fill=(14, 26, 46))
    draw.text((x + 22 - l, y + 17 - t), text, font=f, fill=(255, 255, 255))


def render(ep: Path, v: dict) -> tuple[Image.Image, list[str]]:
    canvas = background(v["bg"])
    problems, boxes = [], []
    for spec in v.get("images", []):
        part, box = picture(ep, spec)
        paste(canvas, part, box, spec.get("radius", 32))
        boxes.append(box)
    draw = ImageDraw.Draw(canvas)
    for spec, box in zip(v.get("images", []), boxes):
        if spec.get("badge"):
            badge(draw, spec["badge"], box[0] + 20, box[1] + 20)
    y = v.get("top", 440)
    words = sum(len(line["text"].split()) for line in v["lines"])
    if words > 3:
        problems.append(f"{words} words (at most 3)")
    for line in v["lines"]:
        pad = 30 if line.get("box") else 0
        size = line.get("size", 220)
        face = line.get("face", "w1000-900")
        while size > 40:
            f = font(size, face)
            l, t, r, b = f.getbbox(line["text"])
            if r - l + 2 * pad <= W - 2 * MARGIN - 20:
                break
            size -= 4
        cap = -f.getbbox("H", anchor="ls")[1]
        if cap < MIN_CAP:
            problems.append(f"capitals of {line['text']!r} are {cap}px (at least {MIN_CAP})")
        tw, th = r - l, cap
        x = (W - tw) // 2
        if line.get("box"):
            draw.rounded_rectangle([x - pad, y - 22, x + tw + pad, y + th + 26], 24, fill=rgb(line["box"]))
        draw.text((x - l, y + th), line["text"], font=f, fill=rgb(line["color"]), anchor="ls",
                  stroke_width=line.get("stroke", 0), stroke_fill=rgb(line.get("stroke_color", "#000000")))
        boxes.append((x - pad, y, tw + 2 * pad, th))
        y += th + v.get("gap", 64)
    n_pictures = len(v.get("images", []))
    for bx, by, bw, bh in boxes:
        if bx < MARGIN - 1 or bx + bw > W - MARGIN + 1 or by < SAFE_TOP - 1 or by + bh > SAFE_BOTTOM + 1:
            problems.append(f"box {bx},{by},{bw}x{bh} leaves the middle square (x {MARGIN}-{W - MARGIN}, y {SAFE_TOP}-{SAFE_BOTTOM})")
    for tx, ty, tw, th in boxes[n_pictures:]:
        if any(tx < ax + aw and ax < tx + tw and ty - 22 < ay + ah and ay < ty + th + 26 for ax, ay, aw, ah in boxes[:n_pictures]):
            problems.append(f"a headline line overlaps a picture (line box {tx},{ty},{tw}x{th})")
    pictures = sum(b[2] * b[3] for b in boxes[:n_pictures])
    if pictures < 0.45 * W * (SAFE_BOTTOM - SAFE_TOP):
        problems.append(f"the picture is {pictures / (W * (SAFE_BOTTOM - SAFE_TOP)):.0%} of the middle square (at least 45 %)")
    return canvas, problems


def main(argv) -> int:
    if not argv:
        print(__doc__)
        return 2
    ep = Path(argv[0])
    if "--pick" in argv:  # the chosen variant becomes publish/thumbnail.jpg, which upload_piece.py sends with the Short
        v = argv[argv.index("--pick") + 1]
        shutil.copyfile(ep / f"publish/thumbnail_{v}.jpg", ep / "publish/thumbnail.jpg")
        print(f"publish/thumbnail.jpg = thumbnail_{v}.jpg")
        return 0
    variants = json.loads((ep / "publish/thumb_spec.json").read_text(encoding="utf-8"))["variants"]
    bad = 0
    for name in argv[1:] or sorted(variants):
        img, problems = render(ep, variants[name])
        out = ep / f"publish/thumbnail_{name}.jpg"
        img.save(out, quality=92)
        bad += bool(problems)
        print(f"{out.name}: {out.stat().st_size // 1024} KB" + ("".join(f"\n  CHECK {p}" for p in problems) or " (rules OK)"))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
