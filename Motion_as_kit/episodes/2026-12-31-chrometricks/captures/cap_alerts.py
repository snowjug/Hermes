"""Item 3: say Allow to the recipe site's notification prompt, then find it under Settings > Privacy and security >
Site settings > Notifications, block it from the three-dot menu, and the "Don't allow" switch."""
from common import *  # noqa: F401,F403

URL = "https://www.allrecipes.com/recipe/10813/best-chocolate-chip-cookies/"


def prompt_here(d):
    r, g, b = d.grab().getpixel((774, 380))
    return b > 235 and r < 225


with session("alerts", url=URL, settle=9) as d:
    d.move(1885, 700)
    for _ in range(30):
        if prompt_here(d):
            break
        time.sleep(1)
    d.shot("ask:prompt", wait=0.8)
    d.click(387, 197, tag="ask:allow", wait=2)
    d.move(1885, 700)
    d.shot("ask:allowed", wait=1)
    d.click(1892, 63, tag="menu:open", wait=1.5)
    d.click(1617, 769, tag="menu:settings", wait=3)
    d.shot("settings:home", wait=1)
    d.click(130, 250, tag="settings:privacy", wait=2.5)
    d.shot("settings:privacy-page", wait=0.5)
    page = d.page("chrome://settings")
    ox, oy = d.origin(page)
    bb = page.get_by_text("Site settings", exact=True).first.bounding_box()
    d.click(952, oy + bb["y"] + bb["height"] / 2, tag="settings:site", wait=2.5)
    d.shot("settings:site-page", wait=0.5)
    d.click(952, 633, tag="settings:notif", wait=2.5)
    d.move(1885, 700)
    d.shot("notif:top", wait=0.8)
    d.scroll(8, 960, 700)
    d.move(1885, 700)
    d.shot("notif:list", wait=1.5)
    d.click(1252, 838, tag="notif:dots", wait=1.5)
    d.click(1180, 848, tag="notif:block", wait=2)
    d.shot("notif:blocked", wait=1)
    d.scroll(-8, 960, 700)
    d.shot("notif:scrolled-up", wait=1.2)
    d.click(640, 370, tag="notif:dontallow", wait=2)
    d.shot("notif:done", wait=1)
