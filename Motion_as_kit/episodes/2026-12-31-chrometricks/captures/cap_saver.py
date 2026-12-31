"""Item 8: Settings > Performance > Memory Saver (on, Balanced), add a site to "Always keep these sites active", then
tabs asleep (dotted ring, hover card), waking one, and Chrome's task manager.

Chrome only puts a tab to sleep once it has been unused for a while, and never while DevTools is attached, so this
session never connects over CDP: the tabs wait ~11 minutes, then chrome://discards (off camera, opened and clicked like
a person) asks Chrome to proactively discard two of them, exactly as Memory Saver does."""
from common import *  # noqa: F401,F403

WAIT_S = int(sys.argv[1]) if len(sys.argv) > 1 else 660
NAME = sys.argv[2] if len(sys.argv) > 2 else "saver"

with session(NAME, url="https://en.wikipedia.org/wiki/Golden_Retriever", settle=7,
             local_state={"internal_only_uis_enabled": True}) as d:
    for u in ("https://en.wikipedia.org/wiki/K2", "https://en.wikipedia.org/wiki/Coffee", "https://www.nasa.gov/"):
        go(d, u, 4)
    d.move(1885, 700)
    print(f"waiting {WAIT_S} s so that the background tabs may be put to sleep", flush=True)
    time.sleep(WAIT_S)
    d.shot("tabs:before", wait=0.5)
    d.click(1892, 63, tag="menu:open", wait=1.5)
    d.click(1617, 769, tag="menu:settings", wait=3)
    d.click(108, 290, tag="nav:performance", wait=2.5)
    d.move(1885, 700)
    d.shot("perf:page", wait=1)
    d.click(1259, 649, tag="saver:on", wait=2.0)
    d.move(1885, 700)
    d.shot("saver:balanced", wait=1)
    d.click(1238, 453, tag="keep:add", wait=2)
    d.click(1083, 447, tag="keep:manual", wait=1.5)
    d.click(900, 590, tag="keep:field", wait=1.0)
    d.type("mail.google.com", tag="keep:type", every=5, delay=0.04)
    d.shot("keep:typed", wait=0.8)
    d.press("enter")
    d.shot("keep:added", wait=2.0)
    d.press("ctrl+w")
    time.sleep(1.5)
    go(d, "chrome://discards", 4)
    d.shot("debug:discards", wait=0.5, show_cursor=False)
    for _ in range(2):  # "Proactive Discard" = what Memory Saver does, so the tab gets the dotted ring
        link = proactive_link(d.grab(), d.dsf)
        print("proactive discard at", link, flush=True)
        if link:
            d.click(*link, wait=4)
    d.shot("debug:discarded", wait=1.5, show_cursor=False)
    d.press("ctrl+w")
    time.sleep(2)
    d.move(1885, 700)
    d.shot("asleep:tabs", wait=1.5)
    d.move(380, 20)
    d.shot("asleep:hover", wait=2.8)
    d.move(1885, 700)
    time.sleep(1)
    d.click(380, 20, tag="wake", wait=3.5)
    d.move(1885, 700)
    d.shot("awake", wait=1.5)
    d.press("shift+esc")
    d.shot("tasks:open", wait=3.5)
    d.shot("tasks:settled", wait=4)
