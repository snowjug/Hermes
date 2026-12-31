"""Item 9: a photo of a cafe's hand-written opening hours (CC0): dragging across it selects nothing; right-click >
Search this image with Google Lens; a box round the hours; Copy text; paste into an online notepad."""
from common import *  # noqa: F401,F403

import shutil

PHOTO = pathlib.Path("/tmp/sam/Pictures/cafe-hours.jpg")
PHOTO.parent.mkdir(parents=True, exist_ok=True)
shutil.copy(RUN / "assets/kitokito.jpg", PHOTO)
NOTEPAD = "https://www.rapidtables.com/tools/notepad.html"

with session("lens", url=f"file://{PHOTO}", settle=6) as d:
    d.move(1500, 700)
    d.shot("photo", wait=1)
    for x, y in ((800, 630), (900, 700), (1000, 770), (1100, 840), (1180, 900)):
        d.move(x, y)
        d.shot("try:move", wait=0.15)
    d.right_click(962, 545, tag="menu", wait=1.5)
    d.click(1123, 688, tag="lens:pick", wait=4)
    d.shot("lens:consent", wait=0.5)
    d.click(1126, 408, tag="lens:go", wait=10)
    d.shot("lens:overlay", wait=1)
    drag(d, (800, 200), (900, 260))
    time.sleep(6)
    d.shot("lens:panel", wait=0.5)
    drag(d, (1045, 598), (1370, 840), tag="box", steps=12, shots=4)
    time.sleep(4)
    d.shot("box:popup", wait=1.0)
    d.click(1123, 878, tag="copy", wait=2.5)
    d.press("ctrl+t")
    time.sleep(1)
    d.type(NOTEPAD + "\n", delay=0.004)
    time.sleep(8)
    d.click(1871, 198, wait=1.0)   # "Dismiss" the storage notice
    d.click(1901, 1035, wait=1.0)  # close the advert strip
    page = shown(d, "rapidtables")
    x, y = d.center(page, "textarea")
    d.move(x - 400, 420)
    d.shot("note:empty", wait=0.8)
    d.click(x - 700, 300, tag="note:click", wait=0.6)
    d.press("ctrl+v")
    d.shot("note:pasted", wait=2.0)
