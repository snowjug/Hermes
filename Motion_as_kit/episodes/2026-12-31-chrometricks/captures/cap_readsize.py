"""Item 2, extra: reading mode's text-size popup, "+" pressed twice so the letters visibly grow."""
from common import *  # noqa: F401,F403

URL = "https://www.allrecipes.com/recipe/10813/best-chocolate-chip-cookies/"


def prompt_here(d):
    r, g, b = d.grab().getpixel((774, 380))
    return b > 235 and r < 225


with session("readsize", url=URL, settle=9) as d:
    d.move(1885, 700)
    for _ in range(30):
        if prompt_here(d):
            break
        time.sleep(1)
    d.click(413, 111, wait=1.2)
    page = d.page("allrecipes")
    ox, oy = d.origin(page)
    bb = page.get_by_text("Jump to Recipe").first.bounding_box()
    d.click(ox + bb["x"] + bb["width"] / 2, oy + bb["y"] + bb["height"] / 2, wait=3.5)
    d.right_click(1700, 600, wait=1.2)
    d.click(1664, 854, wait=5)
    for _ in range(30):
        d.scroll(-4, 960, 700)
    time.sleep(1.5)
    d.move(1885, 1000)
    d.shot("size:view", wait=1.0, show_cursor=False)
    d.click(1813, 121, tag="size:open", wait=1.5)
    d.click(1732, 162, tag="size:plus", wait=1.8)
    d.click(1732, 162, tag="size:plus2", wait=1.8)
