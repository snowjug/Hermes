"""Item 2: the Allrecipes cookie page (banner, adverts, a notification prompt), Jump to Recipe, then Chrome's reading
mode: the clean view, scrolling, its text-size and settings buttons, and back."""
from common import *  # noqa: F401,F403

URL = "https://www.allrecipes.com/recipe/10813/best-chocolate-chip-cookies/"


def prompt_here(d):
    r, g, b = d.grab().getpixel((774, 380))
    return b > 235 and r < 225


with session("reading", url=URL, settle=9) as d:
    d.move(1885, 700)
    d.shot("page:early", wait=0.5)
    for _ in range(30):
        if prompt_here(d):
            break
        time.sleep(1)
    d.shot("page:prompt", wait=0.8)
    d.click(413, 111, tag="prompt:close", wait=1.2)
    d.move(1885, 700)
    d.shot("page:clean-top", wait=0.8)
    page = d.page("allrecipes")
    ox, oy = d.origin(page)
    bb = page.get_by_text("Jump to Recipe").first.bounding_box()
    d.click(ox + bb["x"] + bb["width"] / 2, oy + bb["y"] + bb["height"] / 2, tag="jump", wait=3.5)
    d.move(1885, 700)
    d.shot("jump:settled", wait=1.5)
    d.right_click(1700, 600, tag="read:menu", wait=1.2)
    d.click(1664, 854, tag="read:pick", wait=5)
    d.move(1885, 1000)
    d.shot("read:view", wait=1.5)
    for k in range(6):
        d.scroll(3, 960, 700)
        d.shot("read:scroll", wait=0.9)
    for k in range(4):
        d.scroll(7, 960, 700)
        d.shot("read:recipe", wait=1.0)
    for k in range(30):
        d.scroll(-4, 960, 700)
    time.sleep(1.5)
    d.shot("read:top", wait=0.5)
    d.click(1813, 121, tag="read:size", wait=1.5)
    d.press("esc")
    time.sleep(0.8)
    d.click(1849, 121, tag="read:settings", wait=1.5)
    d.click(1757, 159, tag="read:themes", wait=1.5)
    d.click(1350, 234, tag="read:dark", wait=2.0)
    d.press("esc")
    time.sleep(0.8)
    d.shot("read:dark-view", wait=0.8)
    d.click(1849, 121, wait=1.2)
    d.click(1757, 159, wait=1.2)
    d.click(1350, 165, wait=1.5)
    d.press("esc")
    time.sleep(0.8)
    d.move(1669, 121)
    d.shot("read:play", wait=0.6)
    d.click(1885, 121, tag="read:close", wait=2.5)
