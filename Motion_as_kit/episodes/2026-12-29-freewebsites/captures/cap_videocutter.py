"""online-video-cutter.com: cut the husky howl (27 s - 35 s) out of a 47 s clip, preview it, save and download it."""
import time

from common import ASSETS, recorder, save_download

r = recorder("videocutter", height=800)
pg = r.page
r.goto("https://online-video-cutter.com/", wait=6)
r.shot("home")
(x, y), _ = r.center(pg.get_by_text("Choose File", exact=False).first)
r.shot("choose-target", cursor=(x, y))
pg.set_input_files("input[type=file]", str(ASSETS / "husky.mp4"))
time.sleep(18)
r.shot("editor", cursor=(x, y))

times = lambda: pg.evaluate("() => Array.from(document.querySelectorAll('input')).filter(e => /\\d/.test(e.value)).map(e => e.value)")
print("start values", times())
y = 612
# timeline: 0 s at x=40, 47 s at x=1240 (CSS px)
x_at = lambda t: 40 + t * 1200 / 47.0


def drag_handle(x0, x1, tag):
    pg.mouse.move(x0, y)
    r.shot(tag + "-grab", cursor=(x0, y))
    pg.mouse.down()
    for i in range(1, 9):
        xx = x0 + (x1 - x0) * i / 8
        pg.mouse.move(xx, y)
        time.sleep(0.35)
        r.shot(tag, cursor=(xx, y))
    pg.mouse.up()
    time.sleep(1.5)
    r.shot(tag + "-done", cursor=(x1, y))


drag_handle(35, x_at(27.0) - 5, "start")
print("after start drag", pg.evaluate("() => document.body.innerText.match(/\\d\\d:\\d\\d\\.\\d/g)"))
drag_handle(1245, x_at(35.0) + 5, "end")
print("after end drag", pg.evaluate("() => document.body.innerText.match(/\\d\\d:\\d\\d\\.\\d/g)"), times())

play = pg.locator("button.btn-play").first
(px, py), _ = r.center(play)
r.shot("play-target", cursor=(px, py))
play.click()
for i in range(20):
    time.sleep(0.2)
    r.shot("playing", cursor=(px, py))
play.click()

save = pg.locator("button.btn-cut").first
(sx, sy), _ = r.center(save)
r.shot("save-target", cursor=(sx, sy))
save.click()
for i in range(3):
    time.sleep(1.0)
    r.shot("saving", cursor=(sx, sy), click=i == 0)
# wait for the result page (a download button appears)
for _ in range(120):
    time.sleep(2)
    body = pg.evaluate("() => document.body.innerText")
    if "Download" in body or "download" in body.lower() and "Saving" not in body:
        break
time.sleep(3)
r.shot("result", cursor=(sx, sy))
print(body.replace("\n", " | ")[:700])
# the result page's download control is labelled Save and is not always a <button>: take the deepest visible "Save" element
spot = pg.evaluate("""() => { const all = Array.from(document.querySelectorAll('body *')).filter(e => (e.innerText || '').trim() === 'Save' && e.getBoundingClientRect().width > 0);
  const e = all.sort((a, b) => b.querySelectorAll('*').length - a.querySelectorAll('*').length).pop(); const b = e.getBoundingClientRect();
  return [b.x + b.width / 2, b.y + b.height / 2, e.tagName, e.parentElement.tagName]; }""")
print("save control", spot)
dx, dy = spot[0], spot[1]
r.shot("download-target", cursor=(dx, dy))
with pg.expect_download(timeout=120000) as dl:
    pg.mouse.click(dx, dy)
path = save_download(dl.value, "husky-cut.mp4")
r.mark("download-bytes", path.stat().st_size)
time.sleep(1)
r.shot("downloaded", click=True, cursor=(dx, dy))
print(pg.evaluate("() => document.body.innerText").replace("\n", " | ")[:700])
r.close()
