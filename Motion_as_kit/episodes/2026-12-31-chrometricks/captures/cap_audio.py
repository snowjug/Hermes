"""Item 8: a tab that is playing music shows a speaker icon (Chrome keeps it awake): a recording of Satie's
Gymnopédie No. 1 on archive.org playing in Chrome's own player, then the Golden Retriever tab in front."""
from common import *  # noqa: F401,F403

MP3 = "https://archive.org/download/GymnopedieNo.1/Gymnopedie%20No.1.mp3"

with session("audio", url="https://www.gov.uk/", settle=7, args=["--autoplay-policy=no-user-gesture-required"]) as d:
    go(d, MP3, 8)
    d.press("ctrl+1")
    time.sleep(2.5)
    d.move(1885, 700)
    d.shot("playing", wait=1.0, show_cursor=False)
    d.move(500, 20)  # hover the music tab: its card says it is playing audio
    d.shot("hover", wait=2.5)
