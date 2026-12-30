"""The 30 Dec thumbnail (daily/FEEDBACK-30DEC A): the man vanishing. Left: the CC0 photo with a dashed outline of what gets
erased; right: the same photo after Photopea's Content-Aware Fill (captures/heal_person.py, then three small clean-up
passes of the same fill). One block of words above the corner where YouTube prints the length. A fresh
youtube-strategist picked it over two other variants (8/10) and asked for exactly this layout.

Photo: publish/thumb_src/before.jpg, CC0, by Arnaud Mesureur (Unsplash),
https://commons.wikimedia.org/wiki/File:Man_standing_beach_silhouette_(Unsplash).jpg

    ~/hermes-run/venv-media/bin/python thumbs_30dec.py [out.jpg]
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance

EP = Path(__file__).resolve().parent
sys.path.insert(0, str(EP.parents[1] / "longform"))
import compose as c  # noqa: E402

SRC = EP / "publish" / "thumb_src"
W, H = 1280, 720
INK, RED, WHITE = (16, 18, 28), (228, 24, 36), (255, 255, 255)
WORDS = "ERASE PEOPLE"


def pop(im):  # the sunset was shot dark: the same lift and saturation on both halves so it reads on a phone
    im = im.point([int(round(255 * (v / 255) ** 0.68)) for v in range(256)] * 3)
    return ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.08)).enhance(1.45)


def main(out: Path) -> None:
    before = Image.open(SRC / "before.jpg").convert("RGB").resize((2400, 1600), Image.LANCZOS)
    after = Image.open(SRC / "after.jpg").convert("RGB").resize((2400, 1600), Image.LANCZOS)
    poly = [tuple(p) for p in json.loads((SRC / "outline.json").read_text())["man"]]
    cw, ch = 790, 889  # crop of the 2400x1600 photo for each 640x720 half
    box = (1140 - cw // 2, 318, 1140 - cw // 2 + cw, 318 + ch)
    img = Image.new("RGB", (W, H))
    img.paste(pop(before.crop(box)).resize((640, 720), Image.LANCZOS), (0, 0))
    img.paste(pop(after.crop(box)).resize((640, 720), Image.LANCZOS), (640, 0))

    ss = 3
    layer = Image.new("RGBA", (640 * ss, 720 * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
    pts = [(((x - cx) * 1.06 + cx - box[0]) * 640 / cw * ss, ((y - cy) * 1.03 + cy - box[1]) * 720 / ch * ss) for x, y in poly]
    pts.append(pts[0])
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        n = max(1, int(((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5 / (22 * ss)))
        for k in range(n):
            u0, u1 = k / n, (k + 0.62) / n
            d.line([(ax + (bx - ax) * u0, ay + (by - ay) * u0), (ax + (bx - ax) * u1, ay + (by - ay) * u1)],
                   fill=RED + (255,), width=10 * ss)
    layer = layer.resize((640, 720), Image.LANCZOS)
    img.paste(layer, (0, 0), layer)
    ImageDraw.Draw(img).rectangle([632, 0, 648, 720], fill=WHITE)

    size = int(150 / 0.72)
    while c.text_width(WORDS, size, 900, 875) > 1200:
        size -= 4
    c.text(img, WORDS, W // 2, 548, size, WHITE, 900, 875, anchor="mm", stroke=14, stroke_colour=INK)
    img.save(out, quality=93)


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else EP / "publish" / "thumbnail.jpg")
    print("thumbnail written")
