"""The parts of Studio's Content list that need no browser: dates, visibility words, rows, exact titles."""

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest

from ytauto import studio

IST = ZoneInfo("Asia/Kolkata")
TODAY = date(2026, 12, 18)


@pytest.mark.parametrize("text, day, clock", [
    ("Dec 18, 2026", date(2026, 12, 18), None),
    ("Dec 19, 2026, 6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("Dec 19, 2026 6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("Dec 19, 2026 at 6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("Dec 19, 2026 6:55\u202fPM", date(2026, 12, 19), time(18, 55)),  # Chrome prints a narrow no-break space
    ("Dec\u00a019,\u00a02026,\u00a06:55\u00a0pm", date(2026, 12, 19), time(18, 55)),
    ("December 19, 2026 6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("Sept 5, 2026 12:05 AM", date(2026, 9, 5), time(0, 5)),
    ("Dec 19, 2026, 12:00 PM", date(2026, 12, 19), time(12, 0)),
    ("Dec 19, 2026, 6 PM", date(2026, 12, 19), time(18, 0)),
    ("19 Dec 2026, 18:55", date(2026, 12, 19), time(18, 55)),
    ("2026-12-19 18:55", date(2026, 12, 19), time(18, 55)),
    ("Scheduled\nDec 19, 2026\n6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("Dec 19, 2026 / Scheduled", date(2026, 12, 19), None),
    ("6:55 PM, Dec 19, 2026", date(2026, 12, 19), time(18, 55)),
    ("Fri, Dec 19, 2026, 6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("Dec 19, 6:55 PM", date(2026, 12, 19), time(18, 55)),  # no year printed
    ("Dec 19 6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("Jan 3", date(2027, 1, 3), None),  # a date months back means next year
    ("Tomorrow, 6:55 PM", date(2026, 12, 19), time(18, 55)),
    ("12/19/2026", date(2026, 12, 19), None),
    ("19/12/2026", date(2026, 12, 19), None),
])
def test_parse_seen_formats(text, day, clock):
    seen = studio.parse_seen(text, TODAY)
    assert seen is not None and (seen.day, seen.clock) == (day, clock)


@pytest.mark.parametrize("text", ["", None, "Published", "Public", "0:34", "garbage", "May 5:30 PM"])
def test_parse_seen_finds_no_date(text):
    assert studio.parse_seen(text, TODAY) is None


def test_time_zone_words_are_honoured():
    seen = studio.parse_seen("Dec 19, 2026 1:25 PM UTC", TODAY)
    assert seen.instant(IST) == datetime(2026, 12, 19, 13, 25, tzinfo=timezone.utc)
    seen = studio.parse_seen("GMT+5:30 Dec 19, 2026 18:55", TODAY)  # the offset must not be read as a time
    assert seen.clock == time(18, 55) and seen.offset == timedelta(hours=5, minutes=30)
    assert studio.parse_seen("Dec 19, 2026 6:55 PM", TODAY).instant(IST) == datetime(2026, 12, 19, 18, 55, tzinfo=IST)


def test_seen_matches_time_date_only_and_tolerance():
    slot = datetime(2026, 12, 19, 18, 55, tzinfo=IST).astimezone(timezone.utc)
    one = timedelta(minutes=1)
    assert studio.seen_matches(studio.parse_seen("Dec 19, 2026, 6:55 PM", TODAY), slot, IST, one)
    assert studio.seen_matches(studio.parse_seen("Dec 19, 2026, 6:56 PM", TODAY), slot, IST, one)
    assert not studio.seen_matches(studio.parse_seen("Dec 19, 2026, 7:00 PM", TODAY), slot, IST, one)
    assert not studio.seen_matches(studio.parse_seen("Dec 20, 2026, 6:55 PM", TODAY), slot, IST, one)
    assert studio.seen_matches(studio.parse_seen("Dec 19, 2026", TODAY), slot, IST, one)  # only the day is shown
    assert not studio.seen_matches(studio.parse_seen("Dec 20, 2026", TODAY), slot, IST, one)
    # 18:55 IST is 13:25 UTC: a date printed in UTC next to the time is converted, not compared as written
    assert studio.seen_matches(studio.parse_seen("Dec 19, 2026 1:25 PM UTC", TODAY), slot, IST, one)


def test_titles_compare_exactly_apart_from_whitespace():
    title = "Fast Anything: A Free Tool That Speeds Up Slow Code"
    rows = [studio.build_row({"title": t, "href": f"/video/id{i:09d}/edit", "visibility": "Public",
                              "date": "Dec 18, 2026", "text": t}, tab="short", page=1, index=i, today=TODAY)
            for i, t in enumerate([
                f"\n   {title}\n  ",  # Studio's markup pads the title
                title.replace(" ", "\u00a0"),  # no-break spaces
                title.replace("Fast", "fast"),  # another case: another title
                f"{title} (copy)",  # longer: another title
                title[:-5],  # shorter: another title
            ])]
    assert [r.index for r in studio.rows_titled(rows, title)] == [0, 1]
    assert studio.rows_titled(rows, f"  {title}  ") == studio.rows_titled(rows, title)
    assert studio.rows_titled(rows, "Fast") == []


def test_parse_state_reads_the_visibility_cell_only():
    assert studio.parse_state("Public") == "Public"
    assert studio.parse_state("  Draft ") == "Draft"
    assert studio.parse_state("Scheduled") == "Scheduled"
    assert studio.parse_state("Private\nScheduled") == "Scheduled"  # a scheduled video is private until its time
    assert studio.parse_state("Unlisted") == "Unlisted"
    assert studio.parse_state("Public", note="Dec 19, 2026 Scheduled") == "Scheduled"  # the date cell is explicit
    assert studio.parse_state("Draft", note="Scheduled") == "Draft"
    assert studio.parse_state("") == "Unknown" and studio.parse_state(None) == "Unknown"
    # without a Visibility cell only a line of its own counts: a description that says "public" never does
    lines = ["A public tool for private notes", "Draft", "Edit draft"]
    assert studio.parse_state(None, None, lines) == "Draft"
    assert studio.parse_state(None, None, ["A public tool, scheduled for later", "—"]) == "Unknown"
    assert studio.parse_state(None, None, ["Scheduled Dec 19, 2026, 6:55 PM"]) == "Scheduled"


def dump(title, visibility, date_cell, **extra):
    row = {"title": title, "href": "/video/pNhiJMrgMqk/edit", "visibility": visibility, "date": date_cell,
           "text": f"0:30\n{title}\nA description that mentions public and private.\n—\n{visibility}\n{date_cell}"}
    return {**row, **extra}


def test_build_row_from_what_studio_serves():
    row = studio.build_row(dump("Fast Anything", "Public", "Dec 18, 2026\nPublished"), tab="short", page=2, index=4,
                           today=TODAY)
    assert (row.state, row.video_id, row.tab, row.page, row.index) == ("Public", "pNhiJMrgMqk", "short", 2, 4)
    assert row.seen.day == date(2026, 12, 18) and row.seen.clock is None and row.date_text == "Dec 18, 2026 / Published"

    row = studio.build_row(dump("Fast Anything", "Draft", ""), tab="upload", page=1, index=0, today=TODAY)
    assert row.state == "Draft" and row.seen is None and row.label() == "Draft"

    row = studio.build_row(dump("Fast Anything", "Scheduled", "Dec 19, 2026, 6:55 PM\nScheduled"), tab="short", page=1,
                           index=0, today=TODAY)
    assert row.state == "Scheduled" and row.seen.clock == time(18, 55) and "2026-12-19 18:55" in row.label()


def test_build_row_without_cells_uses_the_text_after_the_title():
    # no .tablecell-* elements at all: the duration (0:30) must not be taken for a time, nor the description for a state
    text = "0:30\nBlack Friday Nov 27 Deals\nA public offer.\n—\nScheduled\nDec 19, 2026\n6:55 PM"
    row = studio.build_row({"title": "Black Friday Nov 27 Deals", "href": "", "visibility": None, "date": None,
                            "text": text}, tab="short", page=1, index=0, today=TODAY)
    assert row.state == "Scheduled"
    assert row.seen == studio.Seen(date(2026, 12, 19), time(18, 55))
