"""Item 4, extra: the copied link pasted into a notepad, as into an email or a chat (same steps as cap_link.py)."""
from common import *  # noqa: F401,F403

URL = "https://en.wikipedia.org/wiki/Golden_Retriever"
NOTEPAD = "https://www.rapidtables.com/tools/notepad.html"

with session("paste", url=URL, settle=8) as d:
    page = d.page("Golden")
    needle, res = find_sentence(page)
    page.evaluate(f"window.scrollTo(0, {res['doc_y'] - 420:.0f})")
    time.sleep(1.5)
    res = page.evaluate(FIND_SENTENCE, needle)
    ox, oy = d.origin(page)
    (x0, y0), (x1, y1) = res["start"], res["end"]
    drag(d, (ox + x0 + 1, oy + y0), (ox + x1 - 1, oy + y1), steps=12, shots=0)
    d.right_click(ox + x0 + 60, oy + y0, wait=1.5)
    d.click(ox + x0 + 143, oy + y0 + 51, wait=1.2)  # Copy link to highlight
    d.press("ctrl+t")
    time.sleep(1)
    d.type(NOTEPAD + "\n", delay=0.004)
    time.sleep(8)
    d.click(1871, 198, wait=1.0)   # "Dismiss" the storage notice
    d.click(1901, 1035, wait=1.0)  # close the advert strip
    d.reconnect()  # the tab was opened by keystrokes: a fresh connection sees it
    page = shown(d, "rapidtables")
    x, y = d.center(page, "textarea")
    d.click(x - 700, 300, wait=0.8)
    d.move(x - 300, 600)
    d.shot("chat:empty", wait=0.8, show_cursor=False)
    d.type("Here's the bit I meant:\n", delay=0.02)
    d.press("ctrl+v")
    d.shot("chat:pasted", wait=2.0, show_cursor=False)
