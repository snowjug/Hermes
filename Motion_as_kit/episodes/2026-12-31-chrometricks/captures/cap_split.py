"""Item 6: two dog tabs; flicking between them; right-click > Add tab to new split view; pick the other dog; scroll a
side; the split icon menu and Reverse views."""
from common import *  # noqa: F401,F403

GOLDEN = "https://en.wikipedia.org/wiki/Golden_Retriever"
LAB = "https://en.wikipedia.org/wiki/Labrador_Retriever"

with session("split", url=GOLDEN, settle=7) as d:
    go(d, LAB, 4)
    d.move(1885, 700)
    d.shot("lab", wait=0.5)
    d.click(150, 20, tag="flick:golden", wait=1.0)
    d.click(390, 20, tag="flick:lab", wait=1.0)
    d.click(150, 20, tag="flick:golden2", wait=1.0)
    d.right_click(160, 20, tag="menu", wait=1.2)
    d.click(283, 70, tag="split:pick", wait=3)
    d.shot("chooser", wait=0.5)
    d.click(1437, 224, tag="choose", wait=3.5)
    d.move(1885, 700)
    d.shot("side", wait=1.0)
    for k in range(3):
        d.scroll(3, 1440, 700)
        d.shot("scroll:right", wait=0.9)
    for k in range(2):
        d.scroll(3, 480, 700)
        d.shot("scroll:left", wait=0.9)
    d.click(1440, 500, tag="focus:right", wait=1.2)
    d.click(137, 63, tag="icon", wait=1.5)
    d.click(209, 258, tag="reverse", wait=2.0)
    d.move(1885, 700)
    d.shot("reversed", wait=1.0)
    d.click(137, 63, tag="icon2", wait=1.5)
    d.click(209, 227, tag="stack", wait=2.0)
    d.move(1885, 700)
    d.shot("stacked", wait=1.0)
