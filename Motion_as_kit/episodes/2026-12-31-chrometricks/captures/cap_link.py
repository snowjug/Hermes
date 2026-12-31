"""Item 4: select a sentence far down a long article, Copy link to highlight, paste it into a new tab: the page jumps
to that sentence and colours it in."""
from common import *  # noqa: F401,F403

URL = "https://en.wikipedia.org/wiki/Golden_Retriever"

with session("link", url=URL, settle=8) as d:
    page = d.page("Golden")
    needle, res = find_sentence(page)
    print("sentence:", res["text"], res["doc_y"])
    d.mark("sentence", res["text"])
    d.move(1885, 700)
    d.shot("top", wait=0.5)
    target = res["doc_y"] - 420
    for k in (0.3, 0.62, 0.86, 1.0):
        page.evaluate(f"window.scrollTo(0, {target * k:.0f})")
        d.shot("scroll", wait=0.7)
    res = page.evaluate(FIND_SENTENCE, needle)
    ox, oy = d.origin(page)
    (x0, y0), (x1, y1) = res["start"], res["end"]
    box_mark(d, "sentence-box", [ox + res["box"][0], oy + res["box"][1], ox + res["box"][2], oy + res["box"][3]])
    drag(d, (ox + x0 + 1, oy + y0), (ox + x1 - 1, oy + y1), tag="select", steps=12, shots=4)
    rx, ry = ox + x0 + 60, oy + y0
    d.right_click(rx, ry, tag="menu", wait=1.5)
    d.click(rx + 83, ry + 51, tag="copy", wait=1.2)
    d.press("ctrl+t")
    time.sleep(1.8)
    d.shot("newtab", wait=0.3, show_cursor=False)
    d.press("ctrl+v")
    time.sleep(1.5)
    d.shot("pasted", wait=0.3, show_cursor=False)
    d.press("enter")
    d.shot("opening", wait=0.35, show_cursor=False)
    time.sleep(6)
    d.shot("highlight", wait=0.5, show_cursor=False)
    d.reconnect()
    p2 = [p for p in d.pages() if "Golden" in p.url][-1]
    try:
        r2 = p2.evaluate(FIND_SENTENCE, needle)
        ox2, oy2 = d.origin(p2)
        box_mark(d, "highlight-box", [ox2 + r2["box"][0], oy2 + r2["box"][1], ox2 + r2["box"][2], oy2 + r2["box"][3]])
    except Exception as e:
        print("highlight box:", e)
    d.shot("highlight2", wait=1.0, show_cursor=False)
