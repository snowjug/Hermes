"""wormhole.app: send the sample photo and press "Show QR code", so the code the narration mentions is on screen."""
import time

from common import ASSETS, recorder

r = recorder("qr", width=1440, height=810)
pg = r.page
r.goto("https://wormhole.app/", wait=6)
pg.set_input_files("input[type=file]", str(ASSETS / "juniper.jpg"))
btn = pg.get_by_text("Show QR code", exact=False).filter(visible=True).first
btn.wait_for(timeout=90000)
time.sleep(2)
b = btn.bounding_box()
r.shot("qr-target", cursor=(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2))
btn.click()
time.sleep(2.5)
r.shot("qr", show_cursor=False)
box = pg.evaluate("""() => { const vis = e => { const r = e.getBoundingClientRect(); return r.width > 120 && r.height > 120 && r.width < 700 };
  const el = [...document.querySelectorAll('svg, canvas, img')].filter(vis).sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
  if (!el) return null; const r = el.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; }""")
if box is None:
    raise SystemExit("no QR code element on screen")
r.mark("qr-box", [round(v, 1) for v in box])
print("qr box", box)
r.close()
