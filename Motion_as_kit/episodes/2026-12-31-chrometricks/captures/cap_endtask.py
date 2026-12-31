"""Item 8's End task check (and its shot): type into the GOV.UK form, Task manager > End task, reload: the box is empty."""
from common import *  # noqa: F401,F403

with session("endtask", url="https://www.gov.uk/contact/govuk", settle=8) as d:
    page = d.page("gov.uk")
    dismiss_banners(page)
    page.evaluate("() => { const t = document.querySelector('textarea'); window.scrollBy(0, t.getBoundingClientRect().top - 430); }")
    time.sleep(1.2)
    x, y = d.center(page, "textarea")
    d.click(x - 150, y - 45, wait=0.5)
    d.type("Please keep this text.", delay=0.01)
    d.shot("typed", wait=0.8, show_cursor=False)
    d.press("shift+esc")
    time.sleep(3.0)
    d.click(1217, 664, wait=2.0)  # End task (the current tab's row is preselected)
    d.press("esc")
    time.sleep(1.0)
    d.shot("ended", wait=1.0, show_cursor=False)
    d.press("f5")
    time.sleep(6)
    d.shot("reloaded-top", wait=0.5, show_cursor=False)
    for _ in range(3):
        d.scroll(3, 960, 540)
        time.sleep(0.8)
        d.shot("reloaded", wait=0.3, show_cursor=False)
