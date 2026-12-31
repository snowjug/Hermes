"""Item 3: a real website notification sliding in while another tab is in use (tests.peter.sh, a public notification
test page). Chrome hands notifications to the desktop by default; this headless desktop has none, so Chrome is told to
draw its own popup."""
from common import *  # noqa: F401,F403

DEMO = "https://tests.peter.sh/notification-generator/"

with session("toast", url="https://en.wikipedia.org/wiki/Golden_Retriever", settle=7,
             args=["--disable-features=SystemNotifications"]) as d:
    ctx = d.browser().contexts[0]
    ctx.grant_permissions(["notifications"], origin="https://tests.peter.sh")
    demo = ctx.new_page()
    demo.goto(DEMO, wait_until="domcontentloaded")
    time.sleep(2)
    ctx.pages[0].bring_to_front()
    time.sleep(1.5)
    d.move(1885, 700)
    d.shot("before", wait=0.5)
    demo.evaluate("""() => setTimeout(() => new Notification('Flash sale ends tonight!',
        {body: 'Tap to see today\\'s deals before they are gone.', requireInteraction: true}), 800)""")
    for k in range(6):
        d.shot("alert", wait=0.25, show_cursor=False)
    time.sleep(2)
    d.shot("alert:settled", wait=0.5, show_cursor=False)
