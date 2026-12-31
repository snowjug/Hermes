"""Item 8's last screen: Chrome's task manager (Shift+Esc) sorted by memory footprint, the biggest user on top.
The same four tabs as cap_saver.py, no waiting."""
from common import *  # noqa: F401,F403

with session("tasks", url="https://en.wikipedia.org/wiki/Golden_Retriever", settle=7) as d:
    for u in ("https://www.nasa.gov/", "https://en.wikipedia.org/wiki/Coffee", "https://en.wikipedia.org/wiki/K2"):
        go(d, u, 4)
    d.move(1885, 700)
    d.press("shift+esc")
    time.sleep(3.5)
    d.shot("tasks:open", wait=0.5, show_cursor=False)
    d.click(929, 467, tag="tasks:memory", wait=1.0)  # the "Memory footprint" column: sorted, biggest first
    d.scroll(-12, 900, 520)  # the list keeps the selected row in view: back to the top
    d.move(1885, 700)
    d.shot("tasks:sorted", wait=2.5, show_cursor=False)
    d.click(760, 505, wait=1.0)  # select the biggest user (NASA), as for End task
    d.move(1885, 700)
    d.shot("tasks:selected", wait=1.5, show_cursor=False)
