"""capture.py: real captures of https://anvaka.github.io/city-roads/ for this Short (no account, nothing edited on the page).

Frames go to the run folder (never into git). Typing, taps and colours are done by this script on the real site; colours are set
through the site's own colour picker; full-frame maps are the site's own "As an image (.png)" export (canvas = window x 2 =
1080x1920).

    bin/runslot -- yt-automation/.venv/bin/python Motion_as_kit/episodes/2027-01-01-cityroads-short/tools/capture.py [demo|cities] [City ...]
"""
import json
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

OUT = pathlib.Path.home() / "hermes-run/daily/runs/r20270101-0000-1/assets/cap"
OUT.mkdir(parents=True, exist_ok=True)
URL = "https://anvaka.github.io/city-roads/"
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]

PALETTES = {
    "gold": {"lines": "F2C14E", "background": "0B1230", "labels": "F4EBD6"},
    "teal": {"lines": "DDF5EA", "background": "0E3B3A", "labels": "DDF5EA"},
    "coral": {"lines": "FF8A65", "background": "121216", "labels": "F4EBD6"},
    "sand": {"lines": "24243C", "background": "EAD9B5", "labels": "24243C"},
}
# (city to type, palette); each load picks the first "(administrative)" or "(city)" result
CITIES = [("Paris", "gold"), ("Barcelona", "gold"), ("Amsterdam", "teal"), ("Chandigarh", "sand"), ("London", "coral"),
          ("Rome", "sand"), ("San Francisco", "teal"), ("Manhattan", "coral"), ("Jaipur", "gold")]

RECT_JS = """(sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }"""


def box_of(loc):
    b = loc.bounding_box()
    return [b["x"], b["y"], b["width"], b["height"]] if b else None


def open_home(ctx):
    pg = ctx.new_page()
    pg.goto(URL, wait_until="load", timeout=60000)
    pg.wait_for_selector("input", timeout=30000)
    pg.wait_for_timeout(800)
    return pg


def result_link(pg):
    pg.wait_for_selector("text=/\\((administrative|city)\\)/", timeout=45000)
    return pg.locator("a", has_text="(administrative)").first if pg.locator("a", has_text="(administrative)").count() else pg.locator("a", has_text="(city)").first


def wait_map(pg):
    pg.wait_for_selector("a.print-button", timeout=120000)
    pg.wait_for_timeout(1500)


def set_colour(pg, name, hexv, shot=None):
    """open the swatch named `name` in the Customize panel and type `hexv` into the picker's hex box"""
    box = pg.locator(".color-container", has=pg.locator(".color-label", has_text=name))
    box.locator(".vue-colorpicker-btn").click()
    inp = box.locator("input.vc-input__input").first
    inp.wait_for(state="visible", timeout=10000)
    if shot:
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / f"{shot}_open.png"))
    inp.fill("#" + hexv)
    inp.press("Enter")
    pg.wait_for_timeout(500)
    if shot:
        pg.screenshot(path=str(OUT / f"{shot}_set.png"))
    pg.locator(".row .col", has_text="Colors").first.click()   # closes the picker
    pg.wait_for_timeout(250)


def set_palette(pg, pal, shot=None):
    pg.click("a.print-button")
    pg.wait_for_timeout(500)
    for name in ("lines", "background", "labels"):
        set_colour(pg, name, PALETTES[pal][name], f"{shot}_{name}" if shot else None)
    pg.click("a.print-button")
    pg.wait_for_timeout(700)


def export_png(pg, path):
    pg.click("a.print-button")
    pg.wait_for_timeout(400)
    with pg.expect_download(timeout=30000) as dl:
        pg.click("text=As an image (.png)")
    dl.value.save_as(str(path))
    pg.click("a.print-button")
    pg.wait_for_timeout(400)


def bridge_points(pg):
    """the Atal Setu (OpenStreetMap geometry) projected through the app's own camera, in CSS px"""
    pts = json.loads((OUT.parent / "bridge.json").read_text())
    return pg.evaluate("""(pts) => {
        const s = window.scene.getRenderer(), g = window.scene.queryLayer().grid;
        return pts.map(([lon, lat]) => { const q = g.projector([lon, lat]); const c = s.getClientCoordinate(q[0], -q[1]); return [c.x, c.y]; });
    }""", pts)


def demo(ctx, meta):
    pg = open_home(ctx)
    meta["home_input"] = box_of(pg.locator("input").first)
    pg.screenshot(path=str(OUT / "home.png"))
    pg.locator("input").first.click()
    typed = ""
    for i, ch in enumerate("Mumbai"):
        typed += ch
        pg.keyboard.type(ch)
        pg.wait_for_timeout(120)
        pg.screenshot(path=str(OUT / f"type_{i}.png"))
    pg.keyboard.press("Enter")
    link = result_link(pg)
    pg.wait_for_timeout(600)
    meta["result_row"] = box_of(link)
    meta["warning"] = box_of(pg.locator("text=large cities may require").first)
    meta["list_box"] = pg.evaluate(RECT_JS, "input")
    pg.screenshot(path=str(OUT / "list.png"))
    cdp = ctx.new_cdp_session(pg)                                       # a slower connection, so the site's own "Loaded N%" shows
    cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 100, "downloadThroughput": 500_000, "uploadThroughput": 500_000})
    link.click()
    loads, t0 = [], time.time()
    while time.time() - t0 < 90:
        txt = pg.evaluate("() => document.body.innerText.slice(0, 300)")
        if "Loaded" in txt:
            n = len(loads)
            pg.screenshot(path=str(OUT / f"load_{n}.png"))
            loads.append(next((ln for ln in txt.split("\n") if "Loaded" in ln), "")[:80])
        if pg.locator("a.print-button").count():
            break
        pg.wait_for_timeout(150)
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 0, "downloadThroughput": -1, "uploadThroughput": -1})
    meta["loads"] = loads
    wait_map(pg)
    pg.screenshot(path=str(OUT / "mumbai_plain_screen.png"))
    meta["bridge"] = bridge_points(pg)
    export_png(pg, OUT / "mumbai_plain.png")
    pg.click("a.print-button")
    pg.wait_for_timeout(600)
    pg.screenshot(path=str(OUT / "customize.png"))
    meta["swatches"] = {n: box_of(pg.locator(".color-container", has=pg.locator(".color-label", has_text=n)).locator(".vue-colorpicker-btn"))
                        for n in ("lines", "background", "labels")}
    meta["customize_btn"] = box_of(pg.locator("a.print-button"))
    meta["png_link"] = box_of(pg.locator("a", has_text="As an image (.png)"))
    meta["png_row"] = box_of(pg.locator(".row", has_text="As an image (.png)"))
    for name in ("lines", "background", "labels"):
        set_colour(pg, name, PALETTES["gold"][name], f"pick_{name}")
    pg.screenshot(path=str(OUT / "customize_gold.png"))
    pg.click("a.print-button")
    pg.wait_for_timeout(800)
    pg.screenshot(path=str(OUT / "mumbai_gold_screen.png"))
    export_png(pg, OUT / "mumbai_gold.png")
    pg.close()


def cities(ctx, meta, only=()):
    for city, pal in CITIES:
        if only and city not in only:
            continue
        pg = open_home(ctx)
        try:
            pg.fill("input", city)
            pg.keyboard.press("Enter")
            link = result_link(pg)
            label = link.inner_text().replace("\n", " ")
            link.click()
            t0 = time.time()
            wait_map(pg)
            took = round(time.time() - t0, 1)
            set_palette(pg, pal)
            export_png(pg, OUT / f"city_{city.replace(' ', '')}.png")
            meta.setdefault("cities", {})[city] = {"palette": pal, "result": label, "seconds": took}
            print(city, pal, took, label, flush=True)
        except Exception as e:                                             # a missing city must not stop the rest
            print(city, "FAILED", type(e).__name__, str(e)[:200], flush=True)
        pg.close()


def zooms(ctx, meta, only=()):
    """close-ups rendered by the app's own camera (wheel toward a point, then drag to centre it), so they stay sharp; `lines` =
    only the line colour changed (the state between the two picks)"""
    specs = (
        {"name": "zoom_Barcelona", "city": "Barcelona", "pal": "gold", "at": (312, 430), "notches": 3, "drag": ((390, 550), (270, 440))},
        {"name": "zoom_Amsterdam", "city": "Amsterdam", "pal": "teal", "at": (272, 430), "notches": 3, "drag": ((280, 400), (270, 440))},
        {"name": "mumbai_harbour", "city": "Mumbai", "pal": None, "at": (330, 760), "notches": 3},
        {"name": "mumbai_south", "city": "Mumbai", "pal": None, "at": (150, 760), "notches": 4},
        {"name": "mumbai_goldlines", "city": "Mumbai", "pal": None, "lines": "F2C14E", "at": (270, 480), "notches": 0},
        {"name": "paris_wide", "city": "Paris", "pal": "gold", "at": (270, 470), "notches": -2},
    )
    for s in specs:
        name, city = s["name"], s["city"]
        if only and name not in only:
            continue
        pg = open_home(ctx)
        pg.fill("input", city)
        pg.keyboard.press("Enter")
        result_link(pg).click()
        wait_map(pg)
        if s["pal"]:
            set_palette(pg, s["pal"])
        if s.get("lines"):
            pg.click("a.print-button")
            pg.wait_for_timeout(500)
            set_colour(pg, "lines", s["lines"])
            pg.click("a.print-button")
            pg.wait_for_timeout(700)
        pg.mouse.move(*s["at"])
        for _ in range(abs(s["notches"])):
            pg.mouse.wheel(0, -120 if s["notches"] > 0 else 120)
            pg.wait_for_timeout(700)
        if s.get("drag"):
            a, b = s["drag"]
            pg.mouse.move(*a)
            pg.mouse.down()
            pg.mouse.move(*b, steps=12)
            pg.mouse.up()
            pg.wait_for_timeout(900)
        pg.wait_for_timeout(1200)
        if name == "mumbai_harbour":
            meta["bridge_harbour"] = bridge_points(pg)
        export_png(pg, OUT / f"{name}.png")
        pg.close()
        print(name, "ok", flush=True)


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    mpath = OUT / "meta.json"
    meta = json.loads(mpath.read_text()) if mpath.exists() else {}
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=ARGS)
        ctx = b.new_context(viewport={"width": 540, "height": 960}, device_scale_factor=2, accept_downloads=True)
        if what in ("demo", "all"):
            demo(ctx, meta)
        if what in ("cities", "all"):
            cities(ctx, meta, tuple(sys.argv[2:]))
        if what in ("zooms", "all"):
            zooms(ctx, meta, tuple(sys.argv[2:]))
        b.close()
    mpath.write_text(json.dumps(meta, indent=1))
    print("ok")


if __name__ == "__main__":
    main()
