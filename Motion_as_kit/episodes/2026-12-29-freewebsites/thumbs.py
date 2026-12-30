"""thumbs.py: publish/thumbnail.jpg (A, picked by youtube-strategist) and thumbnail_alt.jpg (B), from real recorded frames only (NEW-FORMAT rules).

A: "STOP PAYING" + the healing result (surfers -> gone), one arrow.
B: "7 FREE SITES" + the real Photopea editor screen.
"""
import pathlib
import sys

from PIL import Image, ImageDraw

EP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(EP.parents[1] / "longform"))
import compose as c  # noqa: E402

WORK = pathlib.Path.home() / "hermes-run/daily/runs/r20261229-2150-1/work"
PUB = EP / "publish"
W, H = 1280, 720
YELLOW, SKY, NAVY, RED, WHITE = (255, 213, 0), (44, 196, 255), (14, 26, 48), (230, 30, 40), (255, 255, 255)


def card(canvas, img, xy, angle=0.0, border=12, radius=26):
    """a real screenshot as a tilted card with a white frame and a soft shadow"""
    w, h = img.width + 2 * border, img.height + 2 * border
    layer = Image.new("RGBA", (w + 80, h + 80), (0, 0, 0, 0))
    sh = c.shadow_sprite(w, h, radius, 18)
    layer.paste((20, 20, 30, 255), (40 - 36, 40 - 26), sh.point(lambda v: int(v * 0.45)))
    layer.paste(WHITE + (255,), (40, 40), c.rr_mask(w, h, radius))
    layer.paste(img, (40 + border, 40 + border), c.rr_mask(img.width, img.height, radius - border))
    layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
    canvas.paste(layer, (int(xy[0] - layer.width / 2), int(xy[1] - layer.height / 2)), layer)


def words(canvas, lines, x, y, size, gap):
    for k, line in enumerate(lines):
        c.text(canvas, line, x, y + k * gap, size, NAVY, 900, 750, anchor="lm")


def arrow(canvas, p0, p1, width=30, head=64, colour=RED):
    import math
    ss = 3
    layer = Image.new("RGBA", (W * ss, H * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    tip = (p1[0] * ss, p1[1] * ss)
    base = (p1[0] - head * math.cos(ang), p1[1] - head * math.sin(ang))
    for col, grow in ((WHITE + (255,), 8), (colour + (255,), 0)):
        d.line([(p0[0] * ss, p0[1] * ss), (base[0] * ss, base[1] * ss)], fill=col, width=(width + 2 * grow) * ss)
        side = head * 0.62 + grow
        pts = [tip if not grow else ((p1[0] + grow * 1.6 * math.cos(ang)) * ss, (p1[1] + grow * 1.6 * math.sin(ang)) * ss),
               ((base[0] + side * math.sin(ang)) * ss, (base[1] - side * math.cos(ang)) * ss),
               ((base[0] - side * math.sin(ang)) * ss, (base[1] + side * math.cos(ang)) * ss)]
        d.polygon(pts, fill=col)
    layer = layer.resize((W, H), Image.LANCZOS)
    canvas.paste(layer, (0, 0), layer)


pp = c.Capture(WORK / "cap/photopea.json")


def crop_css(img_i, box):
    return pp.frame(img_i).crop(tuple(int(v * pp.dsf) for v in box))


def punchy(im):
    """the recording is hazy: darken the mid tones and add colour so people and sea read on a phone"""
    from PIL import ImageEnhance
    im = im.point([int(round(255 * (v / 255) ** 1.55)) for v in range(256)] * 3)
    return ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.12)).enhance(1.25)


def variant_a():
    """the result: the same three surfers there (top) and gone (bottom)"""
    img = Image.new("RGB", (W, H), SKY)
    ox, oy = pp.marks["image-box"][:2]
    box = (381, 361, 551, 455)  # CSS: three of the surfers, large (below the pier)
    crop = tuple(int(v * pp.dsf) for v in (box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy))
    cw, ch = 626, 345
    hero = Image.new("RGB", (cw, ch * 2 + 10), WHITE)
    for k, name in enumerate(("beach-before", "beach-after")):
        part = Image.open(WORK / f"derived/{name}.jpg").crop(crop).resize((cw, ch), Image.LANCZOS)
        hero.paste(punchy(part), (0, k * (ch + 10)))
    card(img, hero, (940, 360), angle=0.0, border=8, radius=20)
    words(img, ["STOP", "PAYING"], 44, 262, 170, 196)
    arrow(img, (1020, 270), (1020, 450), width=30, head=66)
    img.save(PUB / "thumbnail.jpg", quality=93)


def variant_b():
    """the free editor itself: toolbar, layers and the photo (it looks like a paid app)"""
    img = Image.new("RGB", (W, H), YELLOW)
    shot = crop_css(pp.index("opened"), (0, 30, 1128, 748))
    hero = shot.resize((820, 522), Image.LANCZOS)
    card(img, hero, (846, 360), angle=-2.0, border=10, radius=20)
    words(img, ["7 FREE", "SITES"], 34, 250, 136, 160)
    arrow(img, (110, 520), (392, 548), width=26, head=56)
    img.save(PUB / "thumbnail_alt.jpg", quality=93)


if __name__ == "__main__":
    PUB.mkdir(exist_ok=True)
    variant_a()
    variant_b()
    sheet = Image.new("RGB", (1140, 720), (90, 90, 90))  # 640, 320 and 168 px wide, as a viewer sees them
    for k, name in enumerate(("thumbnail", "thumbnail_alt")):
        im = Image.open(PUB / f"{name}.jpg")
        for x, w in ((0, 640), (650, 320), (975, 168)):
            sheet.paste(im.resize((w, w * 9 // 16), Image.LANCZOS), (x, k * 360))
    sheet.save(WORK / "thumbs_sheet.jpg", quality=90)
    print("written")
