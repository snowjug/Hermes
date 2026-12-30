"""Make the sample PDFs used in the PDF24 capture (all names and details are made up)."""
import base64

from common import ASSETS, RUN  # also puts playwright on the path
from playwright.sync_api import sync_playwright

OUT = RUN / "work/pdfs"
OUT.mkdir(parents=True, exist_ok=True)

STYLE = """<style>
@page { size: A4; margin: 0 } body { margin: 0; font-family: Arial, sans-serif; color: #1d2330; }
.page { width: 210mm; height: 297mm; box-sizing: border-box; padding: 22mm 20mm; position: relative; }
h1 { font-size: 30pt; margin: 0 0 6mm; } h2 { font-size: 16pt; margin: 8mm 0 3mm; } p, li, td { font-size: 13pt; line-height: 1.5; }
.tag { display: inline-block; background: #ffd166; padding: 2mm 4mm; border-radius: 3mm; font-weight: bold; font-size: 11pt; }
.field { border-bottom: 1.5px solid #333; display: inline-block; min-width: 70mm; }
table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #aab; padding: 2.5mm 3mm; text-align: left; font-size: 12pt; }
.sign { position: absolute; left: 20mm; bottom: 40mm; width: 110mm; } .line { border-bottom: 2px solid #111; height: 18mm; }
.band { height: 10mm; background: linear-gradient(90deg, #118ab2, #06d6a0); margin: -22mm -20mm 12mm; }
</style>"""

FORM = STYLE + """<div class="page"><div class="band"></div><span class="tag">SAMPLE</span>
<h1>School Trip Permission Form</h1><p>Riverside School &middot; Year 7 visit to the Science Museum</p>
<p>Date of trip: <b>Friday 15 January</b> &middot; Leave 8:30, back 15:45</p>
<p>Student name: <span class="field">Maya Taylor</span></p><p>Class: <span class="field">7B</span></p>
<h2>What to bring</h2><ul><li>A packed lunch and a water bottle</li><li>A warm coat</li><li>No more than 5 pounds pocket money</li></ul>
<p>I give permission for my child to join this trip.</p>
<div class="sign"><div class="line"></div><p>Parent or guardian signature</p></div></div>"""

LIST = STYLE + """<div class="page"><div class="band"></div><span class="tag">SAMPLE</span><h1>Packing List</h1>
<table><tr><th>Item</th><th>Packed?</th></tr><tr><td>Lunch box</td><td></td></tr><tr><td>Water bottle</td><td></td></tr>
<tr><td>Warm coat</td><td></td></tr><tr><td>Rain jacket</td><td></td></tr><tr><td>Notebook and pencil</td><td></td></tr>
<tr><td>Permission form, signed</td><td></td></tr></table></div>"""

BUS = STYLE + """<div class="page"><div class="band"></div><span class="tag">SAMPLE</span><h1>Bus Times</h1>
<table><tr><th>Stop</th><th>Out</th><th>Back</th></tr><tr><td>Riverside School</td><td>08:30</td><td>15:45</td></tr>
<tr><td>Market Street</td><td>08:42</td><td>15:31</td></tr><tr><td>City Bridge</td><td>08:55</td><td>15:18</td></tr>
<tr><td>Science Museum</td><td>09:15</td><td>15:00</td></tr></table><h2>Meeting point</h2><p>Front gate, 8:15. Please be early.</p></div>"""


def photos_html() -> str:
    pages = []
    for name, title in (("juniper.jpg", "Our walk"), ("wave_surfer.jpg", "The big wave"), ("beach_surfers.jpg", "Sunset")):
        data = base64.b64encode((ASSETS / name).read_bytes()).decode()
        pages.append(f'<div class="page"><h1>{title}</h1><img src="data:image/jpeg;base64,{data}" style="width:170mm"></div>')
    return STYLE + "".join(pages)


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    pg = b.new_page()
    for name, html in (("trip-form", FORM), ("packing-list", LIST), ("bus-times", BUS), ("holiday-photos", photos_html())):
        pg.set_content(html, wait_until="load")
        pg.pdf(path=str(OUT / f"{name}.pdf"), format="A4", print_background=True)
        print(name, (OUT / f"{name}.pdf").stat().st_size)
    b.close()
