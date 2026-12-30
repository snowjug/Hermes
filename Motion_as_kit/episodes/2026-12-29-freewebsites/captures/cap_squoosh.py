"""squoosh.app: shrink a 7.5 MB photo, compare with the slider, lower the quality, resize option, download."""
import re
import time

from common import ASSETS, recorder, save_download

SIZE = re.compile(r"([\d.]+)\s*(kB|MB)")


def sizes(page):
    return SIZE.findall(page.evaluate("() => document.body.innerText"))


def wait_output(page, not_like=None, limit=90):
    """wait until both the original and a (new) output size are shown and no spinner text '…' is left"""
    for _ in range(limit):
        found = sizes(page)
        if len(found) >= 2 and found[-1] != not_like and "…" not in page.evaluate("() => document.body.innerText"):
            time.sleep(1.5)
            return found[-1]
        time.sleep(1)
    raise RuntimeError("no output size")


r = recorder("squoosh")
r.goto("https://squoosh.app/", wait=5)
r.shot("home")
r.page.set_input_files("input[type=file]", str(ASSETS / "juniper.jpg"))
out75 = wait_output(r.page)
print("quality 75 output:", out75, sizes(r.page))
r.mark("size75", out75)
r.shot("loaded")

# zoom out to the whole photo with the mouse wheel (Squoosh pinch-zooms), then back into the detail
for i in range(6):
    r.page.mouse.move(520, 300)
    r.page.mouse.wheel(0, 240)
    time.sleep(0.6)
    r.shot("zoomout", cursor=(520, 300))
r.shot("whole", wait=1.5)
for i in range(6):
    r.page.mouse.wheel(0, -240)
    time.sleep(0.6)
    r.shot("zoomin", cursor=(520, 300))
r.shot("detail", wait=1.5)

# drag the comparison line left and right
y = 360
r.page.mouse.move(640, y)
r.shot("slider", cursor=(640, y))
r.page.mouse.down()
for x in list(range(640, 260, -76)) + list(range(260, 1000, 82)) + list(range(1000, 640, -72)) + [640]:
    r.page.mouse.move(x, y)
    time.sleep(0.25)
    r.shot("drag", cursor=(x, y))
r.page.mouse.up()
r.shot("slider-end", wait=1)

# quality slider down to 50
q = r.page.locator("input[type=range][name=quality]")
box = q.bounding_box()
x = box["x"] + box["width"] * 0.5
cy = box["y"] + box["height"] / 2
r.shot("q50-target", cursor=(x, cy))
q.fill("50")
q.dispatch_event("change")
out50 = wait_output(r.page, not_like=out75)
print("quality 50 output:", out50)
r.mark("size50", out50)
r.shot("q50", click=True, cursor=(x, cy))


def wait_size(page, expected, limit=90):
    """wait until the output shows this exact size again (no stale value, no spinner)"""
    for _ in range(limit):
        found = sizes(page)
        if found and found[-1] == expected:
            time.sleep(2)
            if sizes(page)[-1] == expected:
                return
        time.sleep(1)
    raise RuntimeError(f"output size did not come back to {expected}: {sizes(page)}")


# the resize switch
resize = r.page.locator("input[name='resize.enable']")
b = resize.bounding_box()
cx, cy = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
r.shot("resize-target", cursor=(cx, cy))
resize.click(force=True)
time.sleep(3)
r.shot("resize-open", click=True, cursor=(cx, cy))
resize.click(force=True)
time.sleep(3)
wait_size(r.page, out50)

link = r.page.locator("a[title=Download]").last
b = link.bounding_box()
cx, cy = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
r.shot("download-target", cursor=(cx, cy))
with r.page.expect_download(timeout=60000) as dl:
    link.click()
path = save_download(dl.value, "juniper-squoosh.jpg")
r.mark("download-bytes", path.stat().st_size)
r.shot("downloaded", wait=1, click=True, cursor=(cx, cy))
r.close()
