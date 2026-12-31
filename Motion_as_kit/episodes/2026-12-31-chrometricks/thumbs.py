"""thumbs.py: publish/thumbnail.jpg and thumbnail_alt.jpg from real recorded frames only (NEW-FORMAT rules).

The picture: the real cafe sign with Chrome Lens's selection (lens capture, "copy:after") and the real "Copy text" menu
row from the same recording, magnified where the menu was.  Words: "TYPING FROM PHOTOS?" (picked by the
youtube-strategist sub-agent); the alternate asks "STILL TYPING IT?".
"""
import pathlib
import sys

from PIL import Image

EP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(EP.parents[1] / "longform"))
import compose as c  # noqa: E402

WORK = pathlib.Path.home() / "hermes-run/daily/runs/r20261231-0250-1/work"
PUB = EP / "publish"
W, H = 1280, 720
YELLOW, NAVY, WHITE = (255, 213, 0), (14, 26, 48), (255, 255, 255)
SIGN = (1025, 535, 1395, 945)     # CSS px in the lens capture
COPY_ROW = (1045, 859, 1194, 895)


def crop(tag, box):
    src = c.Capture(WORK / "cap/lens.json")
    return src.frame(src.index(tag)).crop(tuple(int(round(v * src.dsf)) for v in box))


def card(canvas, img, centre, border=8, radius=22):
    """a real screenshot with a white frame and a soft shadow; returns its on-frame box"""
    w, h = img.width + 2 * border, img.height + 2 * border
    x, y = int(centre[0] - w / 2), int(centre[1] - h / 2)
    sh = c.shadow_sprite(w, h, radius, 22)
    canvas.paste((20, 20, 30), (x - (sh.width - w) // 2, y - (sh.height - h) // 2 + 10), sh.point(lambda v: int(v * 0.45)))
    canvas.paste(WHITE, (x, y), c.rr_mask(w, h, radius))
    canvas.paste(img, (x + border, y + border), c.rr_mask(img.width, img.height, radius - border))
    return x + border, y + border, img.width, img.height


def make(lines):
    img = Image.new("RGB", (W, H), YELLOW)
    hero = crop("copy:after", SIGN).resize((625, 692), Image.LANCZOS)
    x, _, _, _ = card(img, hero, (W - 625 / 2 - 18, H / 2))
    row = crop("copy:target", COPY_ROW)
    card(img, row.resize((555, round(555 * row.height / row.width)), Image.LANCZOS), (978, 600), border=7, radius=20)
    size = 200
    while max(c.text_width(t, size, 900, 750) for t in lines) > x - 70:
        size -= 2
    top = 272
    for k, line in enumerate(lines):
        c.text(img, line, 40, top + k * int(size * 0.98), size, NAVY, 900, 750, anchor="lm")
    logo = Image.open("/opt/google/chrome/product_logo_256.png").convert("RGBA").resize((128, 128), Image.LANCZOS)
    img.paste(logo, (44, 40), logo)
    cap = c.font(size, 900, 750).getbbox("H")
    print(" ".join(lines), "| font", size, f"| cap {100 * (cap[3] - cap[1]) / H:.1f}% of height")
    return img


if __name__ == "__main__":
    PUB.mkdir(exist_ok=True)
    sheet = Image.new("RGB", (1140, 730), (90, 90, 90))  # 640, 320 and 168 px wide, as a viewer sees them
    for k, (name, lines) in enumerate((("thumbnail", ("TYPING", "FROM", "PHOTOS?")), ("thumbnail_alt", ("STILL", "TYPING", "IT?")))):
        im = make(lines)
        im.save(PUB / f"{name}.jpg", quality=93)
        for x, w in ((0, 640), (650, 320), (975, 168)):
            sheet.paste(im.resize((w, w * 9 // 16), Image.LANCZOS), (x, k * 370))
    sheet.save(WORK / "thumbs_sheet.jpg", quality=90)
