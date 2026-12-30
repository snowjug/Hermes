"""tools.pdf24.org: merge three pages, sign the trip form, shrink a photo PDF."""
import sys
import time

from common import RUN, recorder, save_download

PDFS = RUN / "work/pdfs"
part = sys.argv[1] if len(sys.argv) > 1 else "explore"
r = recorder(f"pdf24_{part}", width=1440, height=810)
pg = r.page


def dump(label):
    print("==", label, pg.url)
    print(pg.evaluate("() => document.body.innerText").replace("\n", " | ")[:700])


def center(loc):
    b = loc.bounding_box(timeout=60000)
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def click_target(loc, tag, wait=2.0):
    x, y = center(loc)
    r.shot(tag + "-target", cursor=(x, y))
    loc.click()
    time.sleep(wait)
    r.shot(tag, click=True, cursor=(x, y))


def upload(files):
    with pg.expect_file_chooser(timeout=30000) as fc:
        pg.get_by_text("Choose file", exact=False).first.click()
    fc.value.set_files([str(PDFS / f) for f in files])


if part == "explore":
    r.goto("https://tools.pdf24.org/en/", wait=5)
    r.shot("home")
    dump("home")
    r.goto("https://tools.pdf24.org/en/merge-pdf", wait=5)
    r.shot("merge")
    dump("merge")
    upload(["trip-form.pdf", "packing-list.pdf", "bus-times.pdf"])
    time.sleep(12)
    r.shot("merge-files")
    dump("merge files")
    r.goto("https://tools.pdf24.org/en/sign-pdf", wait=5)
    r.shot("sign")
    dump("sign")
    upload(["trip-form.pdf"])
    time.sleep(12)
    r.shot("sign-loaded")
    dump("sign loaded")
    r.goto("https://tools.pdf24.org/en/compress-pdf", wait=5)
    upload(["holiday-photos.pdf"])
    time.sleep(12)
    r.shot("compress-files")
    dump("compress files")
def wait_enabled(label, limit=120):
    """wait until the big action button with this label can be clicked (uploads done)"""
    loc = pg.locator("button:visible", has_text=label).last
    for _ in range(limit):
        if loc.count() and loc.is_enabled():
            return loc
        time.sleep(1)
    raise RuntimeError(f"{label} never enabled")


SPOT = """(label) => { const all = Array.from(document.querySelectorAll('body *')).filter(e => (e.innerText || '').trim() === label && e.getBoundingClientRect().width > 40);
  if (!all.length) return null; const e = all[all.length - 1]; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }"""


def wait_result(phrase, limit=420):
    """wait for the result box (PDF24 queues the job on its servers and shows it in a frame), then return the Download button's centre"""
    for _ in range(limit // 2):
        for frame in pg.frames:
            try:
                text = frame.evaluate("() => document.body ? document.body.innerText : ''")
            except Exception:  # a frame can vanish while we read it
                continue
            if phrase in text:
                time.sleep(1.5)
                print("result in frame", frame.url[:80])
                loc = frame.get_by_text("Download", exact=True).filter(visible=True).first
                return center(loc)
        time.sleep(2)
    r.shot("timeout", wait=0.5)
    print([f.url[:80] for f in pg.frames])
    raise RuntimeError(f"no {phrase}")


def download(tag, name, spot):
    x, y = spot
    r.shot(tag + "-download-target", cursor=(x, y))
    with pg.expect_download(timeout=90000) as dl:
        pg.mouse.click(x, y)
    path = save_download(dl.value, name)
    r.mark(tag + "-bytes", path.stat().st_size)
    time.sleep(1.5)
    r.shot(tag + "-downloaded", click=True, cursor=(x, y))


if part == "merge":
    r.goto("https://tools.pdf24.org/en/", wait=5)
    r.shot("home", cursor=(900, 560))
    click_target(pg.get_by_text("Merge PDF", exact=True).first, "tile", wait=5)
    x, y = center(pg.get_by_text("Choose files", exact=False).first)
    r.shot("choose-target", cursor=(x, y))
    upload(["trip-form.pdf", "packing-list.pdf", "bus-times.pdf"])
    for i in range(4):
        time.sleep(1.2)
        r.shot("uploading", click=i == 0, cursor=(x, y))
    btn = wait_enabled("Merge PDF")
    time.sleep(2)
    r.shot("files", cursor=(x, y))
    click_target(btn, "merge", wait=2)
    spot = wait_result("has merged")
    r.shot("result")
    dump("result")
    download("merge", "merged.pdf", spot)
elif part == "compress":
    r.goto("https://tools.pdf24.org/en/compress-pdf", wait=5)
    r.shot("page", cursor=(900, 560))
    x, y = center(pg.get_by_text("Choose files", exact=False).first)
    r.shot("choose-target", cursor=(x, y))
    upload(["holiday-photos.pdf"])
    for i in range(3):
        time.sleep(1.0)
        r.shot("uploading", click=i == 0, cursor=(x, y))
    btn = wait_enabled("Compress", limit=240)
    time.sleep(2)
    r.shot("files", cursor=(x, y))
    click_target(btn, "compress", wait=2)
    spot = wait_result("has compressed")
    r.shot("result")
    dump("result")
    download("compress", "compressed.pdf", spot)
if part.startswith("sign"):
    r.goto("https://tools.pdf24.org/en/sign-pdf", wait=5)
    r.shot("page", cursor=(900, 560))
    x, y = center(pg.get_by_text("Choose file", exact=False).first)
    r.shot("choose-target", cursor=(x, y))
    upload(["trip-form.pdf"])
    time.sleep(16)
    r.shot("editor", click=True, cursor=(x, y))
    print([f.url[:80] for f in pg.frames])
    ed = next((f for f in pg.frames if f.get_by_text("Insert signature").count()), pg.main_frame)
    if ed.get_by_text("Choose PDF or images").filter(visible=True).count():
        pick = ed.get_by_text("Choose PDF or images").filter(visible=True).first
        x, y = center(pick)
        r.shot("pick-target", cursor=(x, y))
        with pg.expect_file_chooser(timeout=30000) as fc:
            pick.click()
        fc.value.set_files(str(PDFS / "trip-form.pdf"))
        time.sleep(6)
        r.shot("form", click=True, cursor=(x, y))
    btn = ed.get_by_text("Insert signature").first
    x, y = center(btn)
    r.shot("insert-target", cursor=(x, y))
    btn.click()
    time.sleep(3)
    r.shot("sig-dialog", click=True, cursor=(x, y))
    print(ed.evaluate("() => document.body.innerText").replace("\n", " | ")[:900])
    print(ed.evaluate("""() => Array.from(document.querySelectorAll('canvas, button, [role=tab]')).map(e => { const b = e.getBoundingClientRect();
      return [e.tagName, (e.innerText || e.title || '').trim().slice(0, 25), Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; }).filter(v => v[4] > 0)"""))
if part == "sign2" or part == "sign":
    new = ed.get_by_text("+ New signature", exact=False).first
    x, y = center(new)
    r.shot("new-sig-target", cursor=(x, y))
    new.click()
    time.sleep(2.5)
    r.shot("draw-dialog", click=True, cursor=(x, y))
    tab = ed.get_by_text("Draw", exact=True).filter(visible=True).first
    x, y = center(tab)
    r.shot("draw-tab-target", cursor=(x, y))
    tab.click()
    time.sleep(1.5)
    r.shot("draw-pad", click=True, cursor=(x, y))
    pad = ed.locator("canvas").filter(visible=True).last
    b = pad.bounding_box()
    print("pad", b)
    ox, oy, k = b["x"] + 40, b["y"] + 15, min((b["width"] - 80) / 300, (b["height"] - 30) / 90)
    strokes = [
        [(8, 70), (20, 20), (24, 16), (36, 56), (50, 18), (54, 20), (62, 72)],
        [(84, 22), (110, 16), (136, 20)],
        [(110, 18), (100, 52), (98, 74)],
        [(128, 52), (118, 50), (112, 62), (118, 72), (130, 58), (132, 50), (130, 66), (136, 74), (146, 66), (152, 52), (156, 66), (162, 70), (168, 54),
         (168, 74), (160, 88), (150, 84), (164, 74), (182, 66), (192, 40), (194, 18), (188, 20), (184, 50), (186, 70), (194, 74), (204, 66)],
        # a closed round "o", then "r" and the flourish
        [(214, 52), (206, 54), (201, 61), (201, 68), (206, 73), (213, 71), (217, 64), (216, 56), (212, 52), (218, 56), (226, 56), (232, 54),
         (234, 62), (234, 72), (236, 62), (242, 55), (250, 54), (258, 58), (268, 60), (292, 52)],
    ]
    for stroke in strokes:
        sp = [(ox + px * k, oy + py * k) for px, py in stroke]
        pg.mouse.move(*sp[0])
        pg.mouse.down()
        for i, (qx, qy) in enumerate(sp[1:], 1):
            pg.mouse.move(qx, qy, steps=4)
            if i % 4 == 0 or i == len(sp) - 1:
                r.shot("signing", cursor=(qx, qy))
        pg.mouse.up()
    r.shot("signed", wait=0.8)
    apply = ed.get_by_text("Apply", exact=True).filter(visible=True).first
    x, y = center(apply)
    r.shot("apply-target", cursor=(x, y))
    apply.click()
    time.sleep(2)
    r.shot("applied", click=True, cursor=(x, y))
    # drag the placed signature (it lands mid-page) down onto the signature line
    x0, y0, x1, y1 = 894, 427, 822, 622
    r.shot("move-grab", cursor=(x0, y0))
    pg.mouse.move(x0, y0)
    pg.mouse.down()
    for i in range(1, 7):
        xx, yy = x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6
        pg.mouse.move(xx, yy, steps=3)
        r.shot("moving", cursor=(xx, yy))
    pg.mouse.up()
    time.sleep(1.5)
    r.shot("placed", click=True, cursor=(x1, y1))
    pg.mouse.click(1300, 700)
    time.sleep(1)
    r.shot("on-the-line", cursor=(1300, 700))
    save = ed.locator("button[title='Save PDF']").filter(visible=True).first
    x, y = center(save)
    r.shot("save-target", cursor=(x, y))
    save.click()
    time.sleep(4)
    r.shot("save-clicked", click=True, cursor=(x, y))
    ok = ed.get_by_text("Save PDF", exact=True).filter(visible=True).last  # the dialog's button
    x, y = center(ok)
    r.shot("save-ok-target", cursor=(x, y))
    with pg.expect_download(timeout=120000) as dl:
        ok.click()
    path = save_download(dl.value, "trip-form-signed.pdf")
    r.mark("signed-bytes", path.stat().st_size)
    time.sleep(2)
    r.shot("saved", click=True, cursor=(x, y))
r.close()
