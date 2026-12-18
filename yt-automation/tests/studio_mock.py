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
from urllib.parse import urlparse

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
                 force_label: str | None = None, today_text: str = "Dec 18, 2026"):
        """confirm: share (a 'Video published' dialog) | closes (the wizard just closes) | none (nothing happens).
        apply_finish: False = the final click changes nothing in Studio.
        scheduled_style: date_time ('Dec 19, 2026, 6:55 PM') | date_only ('Dec 19, 2026') for a row scheduled here."""
        self.videos = [dict(v) for v in videos]
        self.config = {"page_size": page_size, "confirm": confirm, "legacy_wizard": legacy_wizard,
                       "force_label": force_label, "channel": self.CHANNEL, "signed_in": signed_in}
        self.apply_finish = apply_finish
        self.signed_in = signed_in
        self.scheduled_style = scheduled_style
        self.today_text = today_text
        self.finished: list[dict] = []  # every final click the wizard reported
        self.x_clicks = 0  # clicks on the wizard's own X (a robot must never make one)
        self.visited: list[str] = []  # paths of the pages that were loaded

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
        if url.netloc != "studio.youtube.com":
            return route.abort()
        path = url.path
        if path.startswith("/__mock/"):
            return self._api(route, request, path)
        if path == "/favicon.ico":
            return route.fulfill(status=204, body="")
        if self.signed_in:
            self.visited.append(path)  # the page itself sends a signed-out browser on to the sign-in page
        route.fulfill(status=200, content_type="text/html", body=PAGE)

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
