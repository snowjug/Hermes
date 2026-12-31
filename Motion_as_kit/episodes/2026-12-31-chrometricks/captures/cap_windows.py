"""Item 6's head fake: drag one tab out into its own window, then arrange the two windows side by side by hand.
Tear-off is Chrome's own; with no window manager on this display, the edge drags are applied to the real windows with
X ConfigureWindow while the pointer follows the edge."""
from common import *  # noqa: F401,F403


def windows(d):
    out = []
    for w in d.x.screen().root.query_tree().children:
        g = w.get_geometry()
        if w.get_attributes().map_state and g.width > 400:
            out.append(w)
    return out


def place(d, w, x, y, width, height):
    w.configure(x=int(x * d.dsf), y=int(y * d.dsf), width=int(width * d.dsf), height=int(height * d.dsf))
    d.x.sync()
    time.sleep(0.6)


with session("windows", url="https://en.wikipedia.org/wiki/Golden_Retriever", settle=7) as d:
    go(d, "https://en.wikipedia.org/wiki/Labrador_Retriever", 5)
    d.move(1885, 700)
    d.shot("tabs", wait=0.5)
    drag(d, (400, 20), (1100, 260), tag="tear", steps=12, shots=4, after=2.0)
    first, torn = windows(d)[:2]
    for k, (x, y, width, height) in enumerate(((900, 180, 1900, 1060), (940, 60, 980, 1080), (960, 0, 960, 1080))):
        d.move(x + 500, y + 18)
        place(d, torn, x, y, width, height)
        d.shot("arrange", wait=0.4)
    for width in (1700, 1300, 960):
        d.move(width - 2, 540)
        place(d, first, 0, 0, width, 1080)
        d.shot("resize", wait=0.4)
    d.move(1885, 1000)
    d.shot("two:windows", wait=1.5)
