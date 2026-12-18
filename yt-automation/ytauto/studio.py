"""What Studio's Content list shows, as plain data: titles, visibility states and dates.

There is no browser in this module. uploader.py reads the list with Playwright and hands the raw text
of each row to these functions, so the parsing is unit-tested without Studio. The parser is tolerant
on purpose: Studio's date format is not documented and has changed before.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

STATES = ("Draft", "Private", "Unlisted", "Public", "Scheduled")
# A cell that mentions two of these counts as the first one (a scheduled video is private until it goes live).
_STATE_ORDER = ("draft", "scheduled", "private", "unlisted", "public")
_STATE_RE = re.compile(r"\b(draft|scheduled|private|unlisted|public)\b", re.I)

_INVISIBLE = dict.fromkeys(map(ord, "\u200b\u200e\u200f\ufeff"))
_SPACES = re.compile(r"\s+")  # also matches no-break and narrow no-break spaces (Chrome prints "6:55\u202fPM")


def clean(text: str | None) -> str:
    """Collapse every kind of whitespace to single spaces and trim."""
    return _SPACES.sub(" ", (text or "").translate(_INVISIBLE)).strip()


def norm_title(text: str | None) -> str:
    """The form in which two titles are compared: exact, apart from whitespace and Unicode composition."""
    return unicodedata.normalize("NFC", clean(text))


# ---- dates ---------------------------------------------------------------------------------

_MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september",
                "october", "november", "december"]
_MON = r"(?P<mon>[A-Za-z]{3,9})\.?"
_ORD = r"(?:st|nd|rd|th)?"
_DATE_MDY = re.compile(rf"\b{_MON}\s+(?P<day>\d{{1,2}}){_ORD}\s*,?\s+(?P<year>\d{{4}})\b", re.I)  # Dec 18, 2026
_DATE_DMY = re.compile(rf"\b(?P<day>\d{{1,2}}){_ORD}\s+{_MON}(?:\s*,?\s*(?P<year>\d{{4}}))?\b", re.I)  # 18 Dec 2026
_DATE_MD = re.compile(rf"\b{_MON}\s+(?P<day>\d{{1,2}}){_ORD}\b(?![:\d])", re.I)  # Dec 18 (no year)
_DATE_ISO = re.compile(r"\b(?P<year>\d{4})-(?P<m>\d{1,2})-(?P<day>\d{1,2})\b")
_DATE_SLASH = re.compile(r"\b(?P<m>\d{1,2})/(?P<day>\d{1,2})/(?P<year>\d{2,4})\b")  # en-US: month first
_RELATIVE = re.compile(r"\b(today|tomorrow|yesterday)\b", re.I)

_TIME_12H = re.compile(r"(?<![\d:.])(?P<h>\d{1,2})(?::(?P<m>\d{2}))?(?::\d{2})?\s*(?P<ap>[ap])\.?\s?m\b\.?", re.I)
_TIME_24H = re.compile(r"(?<![\d:.])(?P<h>[01]?\d|2[0-3]):(?P<m>[0-5]\d)(?::[0-5]\d)?(?![\d:])")
_OFFSET = re.compile(r"\b(?:GMT|UTC)\s*(?P<sign>[+\-\u2212])\s*(?P<h>\d{1,2})(?::?(?P<m>\d{2}))?(?!\d)", re.I)
_UTC = re.compile(r"\b(?:GMT|UTC)\b(?!\s*[+\-\u2212])", re.I)


def _month(token: str) -> int | None:
    t = token.lower().rstrip(".")
    if len(t) < 3:
        return None
    for number, name in enumerate(_MONTH_NAMES, 1):
        if name.startswith(t):
            return number
    return None


@dataclass(frozen=True)
class Seen:
    """A date, and maybe a time, as Studio printed it."""

    day: date
    clock: time | None = None  # None when Studio showed only the date
    offset: timedelta | None = None  # an explicit UTC offset printed next to the time

    def instant(self, tz: ZoneInfo) -> datetime | None:
        """The moment this is, reading a bare time in `tz` (the browser's zone)."""
        if self.clock is None:
            return None
        naive = datetime.combine(self.day, self.clock)
        return naive.replace(tzinfo=timezone(self.offset) if self.offset is not None else tz)

    def describe(self) -> str:
        return f"{self.day.isoformat()} {self.clock.strftime('%H:%M')}" if self.clock else self.day.isoformat()


def _find_date(text: str, today: date) -> tuple[date, tuple[int, int]] | None:
    for match in _DATE_ISO.finditer(text):
        try:
            return date(int(match["year"]), int(match["m"]), int(match["day"])), match.span()
        except ValueError:
            continue
    for pattern in (_DATE_MDY, _DATE_DMY, _DATE_MD):
        for match in pattern.finditer(text):
            month = _month(match["mon"])
            if month is None:
                continue
            year = match.groupdict().get("year")
            try:
                if year:
                    return date(int(year), month, int(match["day"])), match.span()
                guess = date(today.year, month, int(match["day"]))
            except ValueError:
                continue
            # No year printed: Studio means the next such date for a scheduled video, so a date months
            # in the past belongs to next year.
            if guess < today - timedelta(days=180):
                guess = guess.replace(year=guess.year + 1)
            return guess, match.span()
    for match in _DATE_SLASH.finditer(text):
        year = int(match["year"])
        year += 2000 if year < 100 else 0
        first, second = int(match["m"]), int(match["day"])
        for month, day in ((first, second), (second, first)):  # month first (en-US), else day first
            try:
                return date(year, month, day), match.span()
            except ValueError:
                continue
    relative = _RELATIVE.search(text)
    if relative:
        shift = {"today": 0, "tomorrow": 1, "yesterday": -1}[relative.group(1).lower()]
        return today + timedelta(days=shift), relative.span()
    return None


def _find_time(text: str) -> time | None:
    for match in _TIME_12H.finditer(text):
        hour = int(match["h"])
        minute = int(match["m"] or 0)
        if not (1 <= hour <= 12 and minute < 60):
            continue
        hour = hour % 12 + (12 if match["ap"].lower() == "p" else 0)
        return time(hour, minute)
    match = _TIME_24H.search(text)
    return time(int(match["h"]), int(match["m"])) if match else None


def parse_seen(text: str | None, today: date | None = None) -> Seen | None:
    """Read the date and time out of text such as 'Dec 18, 2026, 6:55 PM' or 'Scheduled / 18 Dec 2026'.

    Returns None when the text holds no date. `today` (in the browser's zone) resolves a missing year and
    words like 'Tomorrow'."""
    text = clean(text)
    if not text:
        return None
    found = _find_date(text, today or date.today())
    if found is None:
        return None
    day, (start, end) = found
    rest = f"{text[:start]} {text[end:]}"  # keep digits of the date itself out of the time search
    offset = None
    match = _OFFSET.search(rest)
    if match:
        offset = timedelta(hours=int(match["h"]), minutes=int(match["m"] or 0))
        if match["sign"] != "+":
            offset = -offset
        rest = f"{rest[:match.start()]} {rest[match.end():]}"
    elif _UTC.search(rest):
        offset = timedelta(0)
    return Seen(day, _find_time(rest), offset)


def seen_matches(seen: Seen, expected: datetime, tz: ZoneInfo, tolerance: timedelta) -> bool:
    """Does what Studio printed agree with the moment we scheduled? A date without a time compares by day."""
    instant = seen.instant(tz)
    if instant is None:
        return seen.day == expected.astimezone(tz).date()
    return abs(instant - expected) <= tolerance


# ---- rows ----------------------------------------------------------------------------------


def parse_state(visibility: str | None, note: str | None = None, lines: list[str] | None = None) -> str:
    """The visibility word of a row: Draft, Scheduled, Private, Unlisted, Public, or Unknown.

    `visibility` is the text of the Visibility cell and `note` the text of the Date cell ('Dec 18, 2026
    Published', 'Dec 19, 2026 Scheduled'). Without a Visibility cell, `lines` (the row's text after its
    title) must hold the word on a line of its own, so a description that merely says "public" never
    counts."""
    found = {m.group(1).lower() for m in _STATE_RE.finditer(clean(visibility))}
    if not found and lines:
        for line in lines:
            low = clean(line).lower()
            if low in _STATE_ORDER:
                found.add(low)
            elif low.startswith("scheduled") and parse_seen(low) is not None:  # "Scheduled Dec 19, 2026, 6:55 PM"
                found.add("scheduled")
    state = next((s for s in _STATE_ORDER if s in found), None)
    if state != "draft" and re.search(r"\bscheduled\b", clean(note), re.I):
        state = "scheduled"  # the date cell is explicit about this, whatever the visibility cell says
    return state.capitalize() if state else "Unknown"


@dataclass(frozen=True)
class Row:
    """One row of Studio's Content list, reduced to what verification needs."""

    tab: str  # "short" (Shorts tab) or "upload" (Videos tab)
    page: int  # 1-based page of the list
    index: int  # position on that page
    title: str  # normalised
    state: str
    video_id: str | None
    date_text: str  # the date cell as printed, lines joined with " / "
    seen: Seen | None
    text: str  # start of the row's text, for reports

    def label(self) -> str:
        return self.state + (f" {self.seen.describe()}" if self.seen else "")


def build_row(dump: dict, *, tab: str, page: int, index: int, today: date) -> Row:
    """Turn what the page script read from one `ytcp-video-row` into a Row.

    dump: title, href, visibility (text of .tablecell-visibility or None), date (text of .tablecell-date
    or None) and text (the whole row's inner text)."""
    title = norm_title(dump.get("title"))
    lines = [clean(line) for line in (dump.get("text") or "").splitlines() if clean(line)]
    titles = [norm_title(line) for line in lines]
    after_title = lines[titles.index(title) + 1:] if title in titles else lines

    date_cell = dump.get("date")
    if date_cell is not None:
        date_lines = [clean(line) for line in date_cell.splitlines() if clean(line)]
        seen = parse_seen(" ".join(date_lines), today)
        note = " ".join(date_lines)
    else:
        date_lines, note, seen = [], None, None
        for i, line in enumerate(after_title):  # no date cell: the first line with a date, plus the two after it
            if parse_seen(line, today) is not None:
                date_lines = after_title[i:i + 3]
                seen = parse_seen(" ".join(date_lines), today)
                break

    if dump.get("visibility") is not None:
        state = parse_state(dump["visibility"], note)
    else:
        state = parse_state(None, note, after_title)
    match = re.search(r"/video/([\w-]+)", dump.get("href") or "")
    return Row(tab=tab, page=page, index=index, title=title, state=state,
               video_id=match.group(1) if match else None, date_text=" / ".join(date_lines), seen=seen,
               text=" | ".join(lines)[:240])


def rows_titled(rows: list[Row], title: str) -> list[Row]:
    """The rows whose title is exactly `title` (never a substring or a different case)."""
    want = norm_title(title)
    return [row for row in rows if row.title == want]
