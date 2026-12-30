"""photopea.com: open the surfer photo, remove all seven surfers with the Spot Healing Brush, undo/redo, colours, text, export JPG."""
import io
import re
import time

import numpy as np
from PIL import Image

from common import ASSETS, DL, recorder, save_download

W, H = 1440, 810
r = recorder("photopea", width=W, height=H)
pg = r.page


def grab():
    return np.asarray(Image.open(io.BytesIO(pg.screenshot(type="png"))).convert("RGB")).astype(int)


def image_box():
    """the on-screen box (CSS px) of the opened photo: the non-background area of the main canvas"""
    canv = pg.evaluate("() => { const c = Array.from(document.querySelectorAll('canvas')).map(c => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return [c.x, c.y, c.x + c.width, c.y + c.height] }")
    im = grab()
    x0, y0, x1, y1 = [int(v * 2) for v in canv]
    sub = im[y0:y1, x0:x1]
    mask = np.abs(sub - sub[4, 4]).sum(axis=2) > 40
    cols = np.where(mask.mean(axis=0) > 0.3)[0]
    rows = np.where(mask.mean(axis=1) > 0.3)[0]
    return ((x0 + cols[0]) / 2, (y0 + rows[0]) / 2, (x0 + cols[-1] + 1) / 2, (y0 + rows[-1] + 1) / 2)


def center_of(text):
    """the centre of the first element with this exact text (or matching this regex)"""
    loc = pg.get_by_text(text) if isinstance(text, re.Pattern) else pg.get_by_text(text, exact=True)
    b = loc.first.bounding_box(timeout=30000)
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


r.goto("https://www.photopea.com/", wait=5)
r.shot("landing", cursor=(W * 0.62, H * 0.6))
h = pg.get_by_text("Fully Local", exact=True).first
h.scroll_into_view_if_needed()
time.sleep(1)
hb = h.bounding_box()
pb = pg.get_by_text("There are no uploads", exact=False).first.bounding_box()
r.mark("fully-local-box", [min(hb["x"], pb["x"]) - 12, hb["y"] - 10, max(hb["x"] + hb["width"], pb["x"] + pb["width"]) + 12, pb["y"] + pb["height"] + 10])
r.shot("fully-local")
pg.evaluate("window.scrollTo(0, 0)")
time.sleep(1)
btn = pg.get_by_role("button", name="Start using Photopea").first
(x, y), _ = r.center(btn)
r.shot("start-target", cursor=(x, y))
btn.click()
time.sleep(5)
r.shot("editor-home", click=True, cursor=(x, y))

x, y = center_of("Open From Computer")
r.shot("open-target", cursor=(x, y))
pg.mouse.click(x, y)
time.sleep(1)
pg.set_input_files("input[type=file]", str(ASSETS / "beach-sunset.jpg"))
time.sleep(12)
r.shot("opened", click=True, cursor=(x, y))
box = image_box()
r.mark("image-box", list(box))
print("image box", box, flush=True)

# pick the Spot Healing Brush (bandage) by clicking its toolbar icon
tx, ty = 19, 267  # at 1440x810 the toolbar is not grouped: move, marquee, lasso, wand, crop, eyedropper, then the bandage
r.shot("tool-target", cursor=(tx, ty))
pg.mouse.click(tx, ty)
time.sleep(2)
r.shot("tool", click=True, cursor=(tx, ty))
if not pg.get_by_text("Heal Selection").count():
    raise SystemExit("the Spot Healing Brush is not selected")
box = image_box()
r.mark("image-box", list(box))
print("image box after tool", box, flush=True)

# a bigger brush ( ']' grows it)
for i in range(11):
    pg.keyboard.press("]")
    time.sleep(0.15)
    if i % 2 == 1:
        r.shot("brush-grow", cursor=(box[0] + 90, box[1] + 90))

sx, sy = (box[2] - box[0]) / 2400, (box[3] - box[1]) / 1599
P = lambda ix, iy: (box[0] + ix * sx, box[1] + iy * sy)
STROKES = [
    ("s4", [(1008, 606), (998, 654), (1054, 646)]),
    ("s5", [(938, 664), (950, 716), (890, 722)]),
    ("s6", [(1336, 626), (1334, 680)]),
    ("s1", [(422, 608), (428, 638), (434, 664)]),
    ("s2", [(294, 696), (282, 726), (236, 744)]),
    ("s3", [(2, 760), (40, 780)]),
    ("s7", [(1406, 778), (1392, 824), (1474, 830), (1310, 842)]),
]
for name, pts in STROKES:
    screen = [P(*p) for p in pts]
    before = grab()
    pg.mouse.move(*screen[0])
    time.sleep(0.4)
    r.shot(f"{name}-aim", cursor=screen[0])
    pg.mouse.down()
    time.sleep(0.4)
    for (ax, ay), (bx, by) in zip(screen, screen[1:]):
        for i in range(1, 5):
            xx, yy = ax + (bx - ax) * i / 4, ay + (by - ay) * i / 4
            pg.mouse.move(xx, yy)
            time.sleep(0.12)
            if i % 2 == 0:
                r.shot(f"{name}-paint", cursor=(xx, yy))
    pg.mouse.up()
    time.sleep(4)
    pg.mouse.move(box[0] + 60, box[1] + 60)
    time.sleep(0.6)
    after = grab()
    xs, ys = [p[0] for p in screen], [p[1] for p in screen]
    reg = (slice(int(2 * min(ys)) - 6, int(2 * max(ys)) + 6), slice(max(0, int(2 * min(xs)) - 6), int(2 * max(xs)) + 6))
    changed = int((np.abs(after[reg] - before[reg]).sum(axis=2) > 30).sum())
    print(f"{name}: {changed} px changed", flush=True)
    r.shot(f"{name}-done", cursor=(box[0] + 60, box[1] + 60))

r.shot("clean", wait=1.0, show_cursor=False)
Image.fromarray(grab()[int(box[1] * 2):int(box[3] * 2), int(box[0] * 2):int(box[2] * 2)].astype(np.uint8)).save(DL / "photopea-clean-view.jpg", quality=92)

# undo / redo
pg.keyboard.press("Control+z")
time.sleep(2)
r.shot("undo", show_cursor=False)
pg.keyboard.press("Control+Shift+z")
time.sleep(2)
r.shot("redo", show_cursor=False)

# colours: Image > Adjustments > Vibrance
x, y = center_of("Image")
r.shot("image-menu-target", cursor=(x, y))
pg.mouse.click(x, y)
time.sleep(1.2)
r.shot("image-menu", click=True, cursor=(x, y))
x, y = center_of("Adjustments")
pg.mouse.move(x, y)
time.sleep(1.2)
r.shot("adjustments", cursor=(x, y))
x, y = center_of("Vibrance...")
r.shot("vibrance-target", cursor=(x, y))
pg.mouse.click(x, y)
time.sleep(2)
r.shot("vibrance-dialog", click=True, cursor=(x, y))
slider = pg.locator("input[type=range]:visible").first
b = slider.bounding_box()
for v in (20, 40, 60):
    cx, cy = b["x"] + b["width"] * (v + 100) / 200, b["y"] + b["height"] / 2
    slider.fill(str(v))
    slider.dispatch_event("input")
    slider.dispatch_event("change")
    time.sleep(1.5)
    r.shot("vibrance-slide", cursor=(cx, cy))
x, y = center_of("OK")
r.shot("vibrance-ok", cursor=(x, y))
pg.mouse.click(x, y)
time.sleep(2.5)
r.shot("vibrance-done", click=True, cursor=(x, y))

# add text with the Type tool
pg.keyboard.press("t")
time.sleep(1.5)
# a bigger font: the Size field of the options bar
r.shot("size-target", cursor=(310, 48))
pg.mouse.click(310, 48)
time.sleep(0.8)
pg.keyboard.press("Control+a")
pg.keyboard.type("150", delay=80)
pg.keyboard.press("Enter")
time.sleep(1.5)
r.shot("size-set", click=True, cursor=(310, 48))
tx, ty = P(560, 1250)
r.shot("type-target", cursor=(tx, ty))
pg.mouse.click(tx, ty)
time.sleep(1.5)
r.shot("type-cursor", click=True, cursor=(tx, ty))
for word in ("Beach", " day", " 2026"):
    pg.keyboard.type(word, delay=60)
    time.sleep(0.8)
    r.shot("typing", cursor=(tx, ty))
pg.keyboard.press("Control+Enter")
time.sleep(2)
r.shot("text-done", show_cursor=False)

# export as JPG
x, y = center_of("File")
r.shot("file-target", cursor=(x, y))
pg.mouse.click(x, y)
time.sleep(1.2)
r.shot("file-menu", click=True, cursor=(x, y))
x, y = center_of(re.compile(r"^Export as", re.I))
pg.mouse.move(x, y)
time.sleep(1.2)
r.shot("export-as", cursor=(x, y))
x, y = center_of("JPG")
r.shot("jpg-target", cursor=(x, y))
pg.mouse.click(x, y)
time.sleep(4)
r.shot("jpg-dialog", click=True, cursor=(x, y))
x, y = center_of("Save")
r.shot("save-target", cursor=(x, y))
with pg.expect_download(timeout=90000) as dl:
    pg.mouse.click(x, y)
path = save_download(dl.value, "beach-clean.jpg")
r.mark("download-bytes", path.stat().st_size)
time.sleep(1.5)
r.shot("saved", click=True, cursor=(x, y))
r.close()
