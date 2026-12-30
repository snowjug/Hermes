"""audiomass.co: load a quiet voice memo, delete the long silent gap, normalize, noise-reduction menu, export MP3."""
import sys
import time

from common import RUN, recorder, save_download

explore = "--explore" in sys.argv
AUDIO = RUN / "work" / ("explore.wav" if explore else "voice-memo.wav")

r = recorder("audiomass_x" if explore else "audiomass", width=1440, height=810)
pg = r.page


def center(loc):
    b = loc.bounding_box(timeout=60000)
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def visible_text(label):
    return pg.get_by_text(label, exact=True).filter(visible=True).first


def click_text(label, tag, wait=1.5):
    loc = visible_text(label)
    x, y = center(loc)
    r.shot(tag + "-target", cursor=(x, y))
    loc.click()
    time.sleep(wait)
    r.shot(tag, click=True, cursor=(x, y))


r.goto("https://audiomass.co/", wait=8)
r.shot("home", cursor=(900, 600))
nb = pg.get_by_text("no backend", exact=False).filter(visible=True)
if nb.count():  # the sentence quoted on screen ("runs entirely in the browser with no backend")
    bx = nb.first.bounding_box()
    r.mark("nobackend-box", [bx["x"] - 8, bx["y"] - 6, bx["x"] + bx["width"] + 8, bx["y"] + bx["height"] + 6])
ok = pg.get_by_text("OK", exact=True).filter(visible=True)
if ok.count():
    x, y = center(ok.first)
    r.shot("welcome-ok-target", cursor=(x, y))
    ok.first.click()
    time.sleep(1.5)
click_text("File", "file-menu")
with pg.expect_file_chooser(timeout=30000) as fc:
    click_text("Load from Computer", "load", wait=0.2)
fc.value.set_files(str(AUDIO))
time.sleep(6)
r.shot("loaded", cursor=(900, 600))
rec = pg.evaluate("""() => { const vis = e => e.getBoundingClientRect().width > 0;
  const els = [...document.querySelectorAll('*')];
  const hit = els.find(e => /record/i.test((e.getAttribute('title') || '') + ' ' + (e.getAttribute('aria-label') || '')) && vis(e))
    || els.find(e => /(^|[\\s_-])(rec|record)($|[\\s_-])/i.test(typeof e.className === 'string' ? e.className : '') && vis(e));
  if (!hit) return null; const b = hit.getBoundingClientRect(); return [b.x, b.y, b.width, b.height, hit.outerHTML.slice(0, 160)]; }""")
print("record button", rec)
if rec:  # the script says "press the record button, or the R key"
    r.mark("record-box", [rec[0] - 4, rec[1] - 4, rec[0] + rec[2] + 4, rec[1] + rec[3] + 4])
if explore:
    r.close()
    raise SystemExit


def quiet_span(path):
    """(start, end) as fractions of the file: the longest stretch under -50 dBFS away from both ends"""
    import numpy as np
    import soundfile as sf
    x, sr = sf.read(path, dtype="float32")
    win = int(sr * 0.05)
    loud = np.array([np.sqrt(np.mean(x[i:i + win] ** 2)) > 10 ** (-50 / 20) for i in range(0, len(x) - win, win)])
    best, i = (0, 0), 0
    while i < len(loud):
        j = i
        while j < len(loud) and not loud[j]:
            j += 1
        if j - i > best[1] - best[0] and i > 5 and j < len(loud) - 5:
            best = (i, j)
        i = j + 1
    return (best[0] * win + win) / len(x), (best[1] * win - win) / len(x)


def wave_box():
    return pg.evaluate("() => [...document.querySelectorAll('canvas')].map(c => c.getBoundingClientRect()).sort((a,b)=>b.width*b.height-a.width*a.height).map(b=>[b.x,b.y,b.width,b.height])[0]")


x, y, w, h = wave_box()
r.mark("wave-box", [x, y, x + w, y + h])
q0, q1 = quiet_span(AUDIO)
print("quiet part", round(q0, 3), round(q1, 3))
xa, xb, ym = x + w * q0, x + w * q1, y + h * 0.5
r.mark("quiet-box", [xa, y + 10, xb, y + h - 10])
pg.mouse.move(xa, ym)
r.shot("select-start", cursor=(xa, ym))
pg.mouse.down()
for i in range(1, 7):
    xx = xa + (xb - xa) * i / 6
    pg.mouse.move(xx, ym, steps=2)
    time.sleep(0.25)
    r.shot("selecting", cursor=(xx, ym))
pg.mouse.up()
time.sleep(1)
r.shot("selected", cursor=(xb, ym))
pg.keyboard.press("Delete")
time.sleep(1.5)
r.shot("deleted", cursor=(xb, ym))
click_text("Effects", "effects")
click_text("Normalize", "normalize-item")
apply_btn = pg.get_by_text("Apply", exact=True).filter(visible=True).first
ax, ay = center(apply_btn)
r.shot("apply-target", cursor=(ax, ay))
apply_btn.click()
time.sleep(3)
r.shot("normalized", click=True, cursor=(ax, ay))
pg.mouse.click(x + w * 0.02, y + h * 0.9)
time.sleep(1)
r.shot("normalized-clear", cursor=(x + w * 0.02, y + h * 0.9))
play = (x + w * 0.02, y + h * 0.9)
pg.keyboard.press("Space")
for i in range(10):
    time.sleep(0.35)
    r.shot("playing", cursor=play)
pg.keyboard.press("Space")
time.sleep(0.5)
pg.keyboard.press("Shift+Z")
time.sleep(1.5)
r.shot("undo", cursor=play)
pg.keyboard.press("Shift+Y")
time.sleep(1.5)
r.shot("redo", cursor=play)
click_text("Effects", "effects2")
nr = pg.get_by_text("Noise Reduction (Voice)", exact=True).filter(visible=True).first
nx, ny = center(nr)
pg.mouse.move(nx, ny)
r.shot("noise-item", cursor=(nx, ny))
pg.keyboard.press("Escape")
time.sleep(0.8)
click_text("File", "file2")
click_text("Export / Download", "export-dialog", wait=2)
ex = pg.get_by_text("Export", exact=True).filter(visible=True).last
ex_x, ex_y = center(ex)
r.shot("export-target", cursor=(ex_x, ex_y))
with pg.expect_download(timeout=90000) as dl:
    ex.click()
path = save_download(dl.value, "voice-memo-fixed.mp3")
r.mark("export-bytes", path.stat().st_size)
time.sleep(1.5)
r.shot("exported", click=True, cursor=(ex_x, ex_y))
r.close()
