"""wormhole.app: drop a big video, get a link, open it as the recipient and download it."""
import time

from common import ASSETS, RUN, recorder, save_download

VIDEO = RUN / "work/holiday-video.mp4"

r = recorder("wormhole", width=1440, height=810)
pg = r.page


def center(loc):
    b = loc.bounding_box(timeout=60000)
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def text(page=None):
    return (page or pg).evaluate("() => document.body.innerText")


r.goto("https://wormhole.app/", wait=6)
r.shot("home", cursor=(900, 600))
btn = pg.get_by_text("Select files to send", exact=False).first
x, y = center(btn)
r.shot("select-target", cursor=(x, y))
print("inputs", pg.evaluate("() => [...document.querySelectorAll('input')].map(e => e.type)"))
pg.set_input_files("input[type=file]", str(VIDEO))
link = None
for i in range(40):
    time.sleep(0.8)
    r.shot("uploading", click=i == 0, cursor=(x, y))
    link = pg.evaluate("""() => { const t = [...document.querySelectorAll('input, a, p, span, div')].map(e => e.value || e.href || e.textContent || '')
      .find(v => /wormhole\\.app\\/[A-Za-z0-9]{5,}#/.test(v)); return t ? t.match(/https:\\/\\/wormhole\\.app\\/[A-Za-z0-9]+#[A-Za-z0-9_-]+/)[0] : null; }""")
    done = "expires" in text().lower() and "%" not in text()
    if link and (done or i > 25):
        break
print("link found:", bool(link), "| text:", text().replace("\n", " | ")[:500])
time.sleep(2)
r.shot("ready", cursor=(x, y))
copy = pg.get_by_text("Copy Link", exact=False).filter(visible=True)
if copy.count():
    cx, cy = center(copy.first)
    r.shot("copy-target", cursor=(cx, cy))
    copy.first.click()
    time.sleep(1.2)
    r.shot("copied", click=True, cursor=(cx, cy))

# the other person: a brand-new browser context, the link only
ctx2 = r.browser.new_context(viewport={"width": 1440, "height": 810}, device_scale_factor=2, locale="en-US", accept_downloads=True)
pg2 = ctx2.new_page()
pg2.goto(link, wait_until="domcontentloaded", timeout=90000)
time.sleep(8)
r.use(pg2)
r.shot("friend", cursor=(900, 600))
print("friend sees:", text(pg2).replace("\n", " | ")[:400])
dl_btn = pg2.get_by_text("Download", exact=False).filter(visible=True).first
dx, dy = center(dl_btn)
r.shot("friend-download-target", cursor=(dx, dy))
with pg2.expect_download(timeout=180000) as dl:
    dl_btn.click()
time.sleep(0.8)
r.shot("friend-downloading", click=True, cursor=(dx, dy))
path = save_download(dl.value, "holiday-video-received.mp4")
r.mark("received-bytes", path.stat().st_size)
time.sleep(2)
r.shot("friend-done", cursor=(dx, dy))
path.unlink()  # only the size matters; keep the disk small
ctx2.close()
r.close()
