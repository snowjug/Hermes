"""photopea.com, for real: open the CC0 beach photo of the thumbnail (publish/thumb_src/before.jpg, Arnaud Mesureur).
First the obvious way (the Crop tool: drag past him and half the beach goes), undone; then the fair way: click a rough
outline around him with the Polygonal Lasso, Edit > Fill > Content-Aware, and he is gone.  A synthetic freehand drag
is read as a click (the lasso stays empty), the Polygonal Lasso's clicks and the crop handles work like a viewer's.
Every frame is a screenshot of the site; the exported result is saved too (work/downloads/man-gone.jpg).

    python3 ~/hermes-run/bin/runslot -- ~/hermes-run/venv-media/bin/python captures/cap_vanish.py
"""
import io
import json
import time

import numpy as np
from PIL import Image

from common import EP, recorder, save_download

W, H = 1440, 810
PHOTO = EP / "publish/thumb_src/before.jpg"
# the thumbnail's tight outline of him (outline.json), pushed out by 14 px: a loose loop left a visible patch and a doubled ship
OUTLINE = json.loads((EP / "publish/thumb_src/outline.json").read_text())["man"]


def offset(poly, d):
    """each corner moved outward by about d along the bisector of its two edges (y points down, corners listed clockwise)"""
    area = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]))
    s = 1 if area > 0 else -1

    def normal(a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        n = (dx * dx + dy * dy) ** 0.5 or 1.0
        return (s * dy / n, -s * dx / n)

    out = []
    for i, p in enumerate(poly):
        n1, n2 = normal(poly[i - 1], p), normal(p, poly[(i + 1) % len(poly)])
        mx, my = n1[0] + n2[0], n1[1] + n2[1]
        m = (mx * mx + my * my) ** 0.5 or 1.0
        k = d / max(0.45, (mx * n1[0] + my * n1[1]) / m)
        out.append((p[0] + mx / m * k, p[1] + my / m * k))
    return out


LOOP = offset([tuple(p) for p in OUTLINE], 14)

r = recorder("vanish", width=W, height=H)
pg = r.page


def grab():
    return np.asarray(Image.open(io.BytesIO(pg.screenshot(type="png"))).convert("RGB")).astype(int)


def image_box():
    """the on-screen box (CSS px) of the opened photo: the non-background area of the biggest canvas"""
    canv = pg.evaluate("() => { const c = Array.from(document.querySelectorAll('canvas')).map(c => c.getBoundingClientRect())"
                       ".sort((a, b) => b.width * b.height - a.width * a.height)[0]; return [c.x, c.y, c.x + c.width, c.y + c.height] }")
    im = grab()
    x0, y0, x1, y1 = [int(v * 2) for v in canv]
    sub = im[y0:y1, x0:x1]
    mask = np.abs(sub - sub[4, 4]).sum(axis=2) > 40
    cols = np.where(mask.mean(axis=0) > 0.3)[0]
    rows = np.where(mask.mean(axis=1) > 0.3)[0]
    return ((x0 + cols[0]) / 2, (y0 + rows[0]) / 2, (x0 + cols[-1] + 1) / 2, (y0 + rows[-1] + 1) / 2)


def center_of(text):
    b = pg.get_by_text(text, exact=True).first.bounding_box(timeout=30000)
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


r.goto("https://www.photopea.com/", wait=5)
btn = pg.get_by_role("button", name="Start using Photopea").first
(x, y), _ = r.center(btn)
btn.click()
time.sleep(5)
x, y = center_of("Open From Computer")
pg.mouse.click(x, y)
time.sleep(1)
pg.set_input_files("input[type=file]", str(PHOTO))
time.sleep(14)
box = image_box()
r.mark("image-box", list(box))
print("image box", box, flush=True)
r.shot("opened", show_cursor=False)

sx, sy = (box[2] - box[0]) / 2400, (box[3] - box[1]) / 1600
toolbar_x = 19
TOOL_Y = {"lasso": 144, "crop": 207}  # the tool icons at 1440x810

# the obvious way: crop him out (the left handle, dragged past him), then take it back
r.shot("crop-tool-target", cursor=(toolbar_x, TOOL_Y["crop"]))
pg.keyboard.press("c")
time.sleep(1.5)
r.shot("crop-tool", click=True, cursor=(toolbar_x, TOOL_Y["crop"]))
hx, hy = box[0], (box[1] + box[3]) / 2
tx = box[0] + 1330 * sx
pg.mouse.move(hx, hy)
time.sleep(0.4)
r.shot("crop-handle", cursor=(hx, hy))
pg.mouse.down()
time.sleep(0.3)
for i in range(1, 9):
    cx = hx + (tx - hx) * i / 8
    pg.mouse.move(cx, hy)
    time.sleep(0.08)
    r.shot("crop-drag", cursor=(cx, hy))
pg.mouse.up()
time.sleep(1.5)
r.shot("crop-preview", cursor=(tx, hy))
pg.keyboard.press("Enter")
time.sleep(4)
r.shot("cropped", show_cursor=False)
pg.keyboard.press("Control+z")
time.sleep(3)
r.shot("uncropped", show_cursor=False)

# the Polygonal Lasso (right-click the lasso icon for its group): click a rough outline around him
lx, ly = toolbar_x, TOOL_Y["lasso"]
r.shot("lasso-target", cursor=(lx, ly))
pg.mouse.click(lx, ly, button="right")
time.sleep(1.2)
r.shot("lasso-flyout", click=True, cursor=(lx, ly))
poly = pg.get_by_text("Polygonal Lasso", exact=False)
if poly.count() and poly.first.is_visible():
    b = poly.first.bounding_box()
    px, py = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    pg.mouse.move(px, py)
    time.sleep(0.4)
    r.shot("lasso-poly-target", cursor=(px, py))
    pg.mouse.click(px, py)
    time.sleep(1)
    r.shot("lasso", click=True, cursor=(px, py))
    r.mark("flyout", True)
else:
    pg.keyboard.press("l")
    time.sleep(0.8)
    pg.keyboard.press("Shift+L")
    time.sleep(1.2)
    r.shot("lasso", click=True, cursor=(lx, ly))
    r.mark("flyout", False)
r.mark("lasso-icon", [lx - 17, ly - 16, lx + 17, ly + 16])
P = [(box[0] + ix * sx, box[1] + iy * sy) for ix, iy in LOOP]
pg.mouse.move(*P[0])
time.sleep(0.5)
r.shot("draw-start", cursor=P[0])
for k, p in enumerate(P):
    pg.mouse.click(*p)
    time.sleep(0.35)
    nxt = P[(k + 1) % len(P)]
    pg.mouse.move(*nxt)  # the rubber band runs to the next corner: the outline grows on screen
    time.sleep(0.25)
    r.shot("draw", click=True, cursor=nxt)
pg.mouse.dblclick(*P[0])
time.sleep(2.5)
r.shot("selected", cursor=P[0])
r.shot("selected", wait=0.35, cursor=P[0])

# Edit > Fill... > Content-Aware
x, y = center_of("Edit")
r.shot("edit-target", cursor=(x, y))
pg.mouse.click(x, y)
time.sleep(1.5)
r.shot("edit-menu", click=True, cursor=(x, y))
item = pg.get_by_text("Fill...", exact=True).first
b = item.bounding_box(timeout=30000)
fx, fy = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
pg.mouse.move(fx, fy)
time.sleep(0.8)
r.shot("fill-target", cursor=(fx, fy))
pg.mouse.click(fx, fy)
time.sleep(2.5)
selects = pg.locator("select:visible")
chosen = None
for i in range(selects.count()):
    options = selects.nth(i).evaluate("e => Array.from(e.options).map(o => o.text)")
    aware = next((o for o in options if "content" in o.lower()), None)
    if aware:
        sb = selects.nth(i).bounding_box()
        r.shot("fill-dialog", click=True, cursor=(fx, fy))
        r.shot("aware-target", cursor=(sb["x"] + sb["width"] / 2, sb["y"] + sb["height"] / 2))
        selects.nth(i).select_option(label=aware)
        time.sleep(1.2)
        r.shot("aware", click=True, cursor=(sb["x"] + sb["width"] / 2, sb["y"] + sb["height"] / 2))
        chosen = aware
        break
if not chosen:
    raise SystemExit("no Content Aware option in the Fill dialog")
ok = pg.get_by_text("OK", exact=True).last
b = ok.bounding_box(timeout=30000)
ox, oy = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
pg.mouse.move(ox, oy)
time.sleep(0.6)
r.shot("ok-target", cursor=(ox, oy))
pg.mouse.click(ox, oy)
time.sleep(18)
r.shot("filled", click=True, cursor=(ox, oy))
pg.keyboard.press("Control+d")
time.sleep(2.5)
r.shot("clean", show_cursor=False)

# tidy up what the first fill left behind (the honest second pass): click round each leftover, Content-Aware again
FIXES = [[(1135, 355), (1235, 362), (1290, 595), (1272, 632), (1212, 622), (1178, 505), (1135, 432)],  # smudges in the sky
         [(1042, 766), (1124, 766), (1124, 803), (1042, 803)],                                         # a copied ship
         [(1062, 1150), (1300, 1140), (1296, 1236), (1066, 1236)]]                                     # where his feet were


def fill_aware():
    pg.keyboard.press("Shift+F5")
    time.sleep(2)
    selects = pg.locator("select:visible")
    for i in range(selects.count()):
        options = selects.nth(i).evaluate("e => Array.from(e.options).map(o => o.text)")
        aware = next((o for o in options if "content" in o.lower()), None)
        if aware:
            selects.nth(i).select_option(label=aware)
            break
    else:
        raise SystemExit("no Content Aware option in the Fill dialog")
    time.sleep(1)
    ok = pg.get_by_text("OK", exact=True).last
    b = ok.bounding_box(timeout=30000)
    at = (b["x"] + b["width"] / 2, b["y"] + b["height"] / 2)
    r.shot("fix-dialog", cursor=at)
    ok.click()
    time.sleep(12)
    return at


for n, fix in enumerate(FIXES):
    pts = [(box[0] + ix * sx, box[1] + iy * sy) for ix, iy in fix]
    x0, y0 = (int(min(v[i] for v in pts) * 2) for i in (0, 1))
    x1, y1 = (int(max(v[i] for v in pts) * 2) for i in (0, 1))
    before = grab()[y0:y1, x0:x1]
    for attempt in range(3):
        for p in pts:
            pg.mouse.click(*p)
            time.sleep(0.3)
        time.sleep(0.6)  # apart from the last corner, so it is not read as a double-click
        pg.mouse.click(*pts[0])  # a click on the start closes the loop (a double-click here sometimes cleared it)
        time.sleep(1.2)
        r.shot("fix-loop", click=True, cursor=pts[0])
        at = fill_aware()
        pg.keyboard.press("Control+d")
        time.sleep(2)
        changed = float((np.abs(grab()[y0:y1, x0:x1] - before).sum(axis=2) > 24).mean())
        print(f"fix {n}: {100 * changed:.0f} % of its area changed", flush=True)
        if changed > 0.02:
            break
        pg.keyboard.press("Control+z")
        time.sleep(2)
    r.shot("fix-filled", click=True, cursor=at)
r.shot("fixed", wait=0.5, show_cursor=False)

# export the real result, for the before/after shots
x, y = center_of("File")
pg.mouse.click(x, y)
time.sleep(1.2)
pg.get_by_text("Export as", exact=False).first.hover()
time.sleep(1.2)
x, y = center_of("JPG")
pg.mouse.click(x, y)
time.sleep(4)
with pg.expect_download(timeout=90000) as dl:
    pg.get_by_text("Save", exact=True).last.click()
save_download(dl.value, "man-gone.jpg")
r.close()
print(json.dumps({"ok": True}))
