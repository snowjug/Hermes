"""Remove a person (or a leftover) from a photo in the real photopea.com: select with a polygon (through File > Script,
because a synthetic lasso drag is read as a click), Edit > Fill > Content Aware, File > Export as > JPG.

    python3 ~/hermes-run/bin/runslot -- ~/hermes-run/venv-media/bin/python heal_person.py IN OUT POLY.json [key]

POLY.json: {"size": [w, h], "<key>": [[x, y], ...]} (key defaults to "man"); the selection is scaled to IN and grown by 14 px.
"""
import json
import re
import sys
import time
from pathlib import Path

from PIL import Image

sys.path.append(str(Path.home() / "hermes-run/Hermes/yt-automation/.venv/lib/python3.12/site-packages"))  # playwright
from playwright.sync_api import sync_playwright  # noqa: E402


def main(src: Path, out: Path, spec: Path, key: str = "man") -> None:
    poly = json.loads(spec.read_text())
    w, h = Image.open(src).size
    pts = [[round(x * w / poly["size"][0]), round(y * h / poly["size"][1])] for x, y in poly[key]]
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True, args=["--force-color-profile=srgb", "--hide-scrollbars"])
        ctx = browser.new_context(viewport={"width": 1440, "height": 810}, locale="en-US", accept_downloads=True)
        ctx.add_init_script("delete window.showOpenFilePicker; delete window.showSaveFilePicker;")
        pg = ctx.new_page()

        def click(text, wait=1.5, last=False):
            hit = pg.get_by_text(text, exact=True) if isinstance(text, str) else pg.get_by_text(text)
            (hit.last if last else hit.first).click()
            time.sleep(wait)

        pg.goto("https://www.photopea.com/", wait_until="load", timeout=90000)
        time.sleep(5)
        pg.get_by_role("button", name="Start using Photopea").first.click()
        time.sleep(5)
        click("Open From Computer", 1)
        pg.set_input_files("input[type=file]", str(src))
        time.sleep(12)
        click("File")
        click(re.compile(r"^Script", re.I), 2)
        pg.locator("textarea:visible").first.fill(f"var s = app.activeDocument.selection; s.select({pts}); s.expand(14);")
        click(re.compile(r"^(Run|OK)$", re.I), 4, last=True)
        close = pg.locator(".window:visible .close, .window:visible [title=Close]")
        if close.count():
            close.first.click()
            time.sleep(1)
        pg.keyboard.press("Shift+F5")
        time.sleep(2)
        selects = pg.locator("select:visible")
        for i in range(selects.count()):
            options = selects.nth(i).evaluate("e => Array.from(e.options).map(o => o.text)")
            aware = next((o for o in options if re.search("content", o, re.I)), None)
            if aware:
                selects.nth(i).select_option(label=aware)
                break
        else:
            raise SystemExit("no Content Aware option in the Fill dialog")
        click("OK", 15, last=True)
        pg.keyboard.press("Control+d")
        time.sleep(2)
        click("File", 1.2)
        pg.get_by_text(re.compile(r"^Export as", re.I)).first.hover()
        time.sleep(1.2)
        click("JPG", 3)
        with pg.expect_download(timeout=60000) as dl:
            click("Save", 0, last=True)
        dl.value.save_as(str(out))
        browser.close()
    print("saved", out, Image.open(out).size)


if __name__ == "__main__":
    a = sys.argv[1:]
    main(Path(a[0]), Path(a[1]), Path(a[2]), *a[3:4])
