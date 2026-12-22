"""A stand-in for studio.youtube.com for the browser tests.

Chrome loads https://studio.youtube.com/... for real URLs, but Playwright's request routing answers every
request from here: tests/fixtures/mock_studio_content.html for pages, a few /__mock/ endpoints for data, a stub
sign-in page for accounts.google.com, and nothing at all for any other host. The videos and the switches that make
Studio misbehave (no confirmation, a click that changes nothing, signed out) live in Python, so a test reads the
outcome straight from this object.
"""

from __future__ import annotations

import itertools
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PAGE = (Path(__file__).parent / "fixtures" / "mock_studio_content.html").read_text(encoding="utf-8")
_ids = itertools.count(1)


def video(title: str, *, tab: str = "short", state: str = "Public", date: str = "Dec 18, 2026", note: str | None = None,
          description: str = "What the video is about.") -> dict:
    """One row of the Content list. A draft has no date, a Public row says Published, a Scheduled one Scheduled."""
    if note is None:
        note = {"Public": "Published", "Scheduled": "Scheduled"}.get(state, "")
    return {"id": f"mock{next(_ids):07d}", "tab": tab, "title": title, "description": description, "duration": "0:30",
            "visibility": state, "date": "" if state == "Draft" else date, "note": "" if state == "Draft" else note}


class MockStudio:
    ORIGIN = "https://studio.youtube.com"
    CHANNEL = "UCmockchannel"

    def __init__(self, videos=(), *, page_size: int = 30, confirm: str = "share", apply_finish: bool = True,
                 signed_in: bool = True, scheduled_style: str = "date_time", legacy_wizard: bool = False,
                 force_label: str | None = None, today_text: str = "Dec 18, 2026", other_channels: tuple = (),
                 active: str | None = None, switcher: str = "ok", tab_jumps: int = 0, tab_switch_ms: int = 0,
                 dead_tabs: bool = False):
        """confirm: share (a 'Video published' dialog) | closes (the wizard just closes) | none (nothing happens).
        apply_finish: False = the final click changes nothing in Studio.
        scheduled_style: date_time ('Dec 19, 2026, 6:55 PM') | date_only ('Dec 19, 2026') for a row scheduled here.
        tab_jumps: how often the Videos list jumps back to the Shorts tab after loading (-1 always), as Studio does;
        dead_tabs: clicking a tab does nothing; tab_switch_ms: how long the old rows stay after a tab click."""
        self.videos = [dict(v) for v in videos]
        self.config = {"page_size": page_size, "confirm": confirm, "legacy_wizard": legacy_wizard,
                       "force_label": force_label, "channel": self.CHANNEL, "signed_in": signed_in,
                       "tab_switch_ms": tab_switch_ms, "dead_tabs": dead_tabs, "jump_path": None}
        self.tab_jumps = tab_jumps
        self.apply_finish = apply_finish
        self.signed_in = signed_in
        self.scheduled_style = scheduled_style
        self.today_text = today_text
        self.finished: list[dict] = []  # every final click the wizard reported
        self.x_clicks = 0  # clicks on the wizard's own X (a robot must never make one)
        self.visited: list[str] = []  # paths of the pages that were loaded
        # The account's channels: ours (CHANNEL, @mockchannel, the primary one) and others. Two selections, as seen on the
        # real site: `identity` (what youtube.com is switched to: uploads go there) and Studio's front page, which shows
        # the primary channel whatever the identity is. switcher: ok | stuck (picking an entry changes nothing) | absent
        # (ours is not listed) | empty (no entries)
        self.channels = [{"id": self.CHANNEL, "name": "Mock Channel", "handle": "@mockchannel"}, *other_channels]
        self.switcher = switcher
        self.switches: list[str] = []  # ids picked in the channel switcher
        self.youtube_visits: list[str] = []  # youtube.com paths that were loaded
        self.config["identity"] = active or self.CHANNEL

    @property
    def active(self) -> str:
        return self.config["identity"]

    # ---- test helpers ----------------------------------------------------------------------

    def row(self, video_id: str) -> dict:
        return next(v for v in self.videos if v["id"] == video_id)

    def titled(self, title: str) -> list[dict]:
        return [v for v in self.videos if v["title"] == title]

    def install(self, ctx) -> None:
        ctx.route("**/*", self._handle)

    # ---- the "server" ----------------------------------------------------------------------

    def _handle(self, route, request) -> None:
        try:
            self._answer(route, request)
        except Exception:  # noqa: BLE001 - a handler that raises would leave the page waiting forever
            route.abort()

    def _answer(self, route, request) -> None:
        url = urlparse(request.url)
        if url.netloc == "accounts.google.com":
            return route.fulfill(status=200, content_type="text/html", body="<title>Sign in</title>Sign in")
        if url.scheme == "file":
            return route.continue_()  # the upload mock is a local file
        if url.netloc == "www.youtube.com":
            return self._youtube(route, url)
        if url.netloc != "studio.youtube.com":
            return route.abort()
        path = url.path
        if path.startswith("/__mock/"):
            return self._api(route, request, path)
        if path == "/favicon.ico":
            return route.fulfill(status=204, body="")
        if self.signed_in:
            self.visited.append(path)  # the page itself sends a signed-out browser on to the sign-in page
        jump = self.tab_jumps != 0 and path.endswith("/videos/upload")
        if jump and self.tab_jumps > 0:
            self.tab_jumps -= 1
        self.config["jump_path"] = path if jump else None
        route.fulfill(status=200, content_type="text/html", body=PAGE)

    def _youtube(self, route, url) -> None:
        """youtube.com/upload lands on the Studio page of the identity; the channel switcher has one entry per channel, and
        picking one passes through /signin, as YouTube does."""
        self.youtube_visits.append(url.path)
        html = "<title>YouTube</title>home"
        if url.path == "/upload":
            html = (f"<title>Upload</title><script>location.replace("
                    f"'{self.ORIGIN}/channel/{self.config['identity']}/videos/upload?d=ud')</script>")
        elif url.path == "/channel_switcher":
            entries = [] if self.switcher == "empty" else [c for c in self.channels
                                                           if not (self.switcher == "absent" and c["id"] == self.CHANNEL)]
            html = "<title>Channel switcher</title><h1>All channels</h1>" + "".join(
                f'<ytd-account-item-renderer style="display:block;cursor:pointer" '
                f'onclick="location.href=\'/signin?pageid={c["id"]}\'"><div>{c["name"]}</div><div>{c["handle"]}</div>'
                f"<div>12 subscribers</div></ytd-account-item-renderer>" for c in entries)
        elif url.path == "/signin":
            picked = parse_qs(url.query).get("pageid", [""])[0]
            # the switch takes effect only when this page's own redirect is allowed to finish (leaving early aborts it)
            html = f"<title>Switching</title><script>setTimeout(() => location.replace('/?switched={picked}'), 1500)</script>"
        elif parse_qs(url.query).get("switched"):
            picked = parse_qs(url.query)["switched"][0]
            self.switches.append(picked)
            if self.switcher != "stuck":
                self.config["identity"] = picked
        route.fulfill(status=200, content_type="text/html", body=html)

    def _api(self, route, request, path: str) -> None:
        body = json.loads(request.post_data or "{}") if request.method == "POST" else {}
        if path == "/__mock/state":
            out = {"videos": self.videos, "config": self.config}
        elif path == "/__mock/finish":
            self.finished.append(body)
            self._apply(body)
            out = {"ok": True}
        elif path == "/__mock/x-clicked":
            self.x_clicks += 1
            out = {"ok": True}
        else:
            return route.fulfill(status=404, body="")
        route.fulfill(status=200, content_type="application/json", body=json.dumps(out))

    def _apply(self, body: dict) -> None:
        """What Studio does with the wizard's final click."""
        if not self.apply_finish:
            return
        row = self.row(body["id"])
        if body.get("scheduled"):
            when = f"{body['date']}, {body['time']}" if self.scheduled_style == "date_time" else body["date"]
            row.update(visibility="Scheduled", date=when, note="Scheduled")
        elif body.get("visibility") == "PUBLIC":
            row.update(visibility="Public", date=self.today_text, note="Published")
        else:
            row.update(visibility=str(body.get("visibility")).capitalize(), date=self.today_text, note="")
