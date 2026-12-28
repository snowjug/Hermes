"""Channel statistics through the official APIs, for the factory's daily read (bin/api_stats.py, bin/stats_digest.py).

Views come from videos.list and are up to date. Retention, traffic sources and search terms come from the YouTube
Analytics API, whose data runs about three days behind: a piece's days are only reported once the channel has data for
the last of them. Thumbnail impressions and click-through rate come from the YouTube Reporting API's daily reach reports
once that API is enabled for the Cloud project. Days are Pacific Time, as YouTube counts them.

Nothing is changed on the channel; the one write is creating the reporting job that produces the reach reports.
"""

from __future__ import annotations

import csv
import io
from datetime import date, datetime, timedelta
from typing import Callable, Iterable
from zoneinfo import ZoneInfo

from . import uploader, youtube_api
from .config import Config

PACIFIC = ZoneInfo("America/Los_Angeles")
REACH_REPORT = "channel_reach_basic_a1"
TOP_SOURCES, TOP_TERMS = 4, 5
SOURCE_LABELS = {  # insightTrafficSourceType -> Studio's name for it
    "YT_SEARCH": "YouTube search", "SHORTS": "Shorts feed", "SUBSCRIBER": "Browse features",
    "RELATED_VIDEO": "Suggested videos", "YT_OTHER_PAGE": "Other YouTube features", "EXT_URL": "External",
    "NO_LINK_OTHER": "Direct or unknown", "YT_CHANNEL": "Channel pages", "PLAYLIST": "Playlists",
    "NOTIFICATION": "Notifications", "END_SCREEN": "End screens", "HASHTAGS": "Hashtag pages",
    "SOUND_PAGE": "Sound pages", "SHORTS_CONTENT_LINKS": "Shorts links", "VIDEO_REMIXES": "Remixes",
    "ADVERTISING": "Advertising", "NO_LINK_EMBEDDED": "Embedded player", "ANNOTATION": "Cards and annotations",
}


def clients(cfg: Config, channel: str):
    """(data, analytics, reporting) for one channel. The Data API client refuses first: the YOUTUBE-STOPPED marker, a
    missing token or a token of another channel."""
    api = youtube_api.Api(cfg, channel)
    api.service()
    from googleapiclient.discovery import build

    credentials = youtube_api.load_credentials(cfg, channel)
    return (api, build("youtubeAnalytics", "v2", credentials=credentials, cache_discovery=False),
            build("youtubereporting", "v1", credentials=credentials, cache_discovery=False))


def clock(seconds) -> str:
    s = int(round(float(seconds)))
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60}:{s % 60:02d}"


def _share(part: float, total: float) -> float:
    return round(100 * part / total, 1)


def _query(api, analytics, start: date, end: date, **kw) -> list[dict]:
    data = api._run(analytics.reports().query(ids="channel==MINE", startDate=str(start), endDate=str(end), **kw),
                    "reading analytics")
    names = [c["name"] for c in data.get("columnHeaders") or []]
    return [dict(zip(names, row)) for row in data.get("rows") or []]


def data_through(api, analytics, today: date) -> date | None:
    """The newest day the channel has Analytics data for."""
    rows = _query(api, analytics, today - timedelta(days=14), today, metrics="views", dimensions="day")
    return max((date.fromisoformat(r["day"]) for r in rows), default=None)


def piece_stats(api, analytics, video_id: str, start: date, end: date, short: bool) -> dict:
    """Retention, sources and search terms of one video from `start` to `end`, in the daily read's field names. For a
    Short, "stayed to watch" is the Shorts feed's engagedViews/views (within a few points of Studio's figure) and
    "average percentage viewed" the feed's."""
    one = f"video=={video_id}"
    core = (_query(api, analytics, start, end, filters=one,
                   metrics="views,engagedViews,averageViewDuration,averageViewPercentage") or [{}])[0]
    by_source = _query(api, analytics, start, end, filters=one, dimensions="insightTrafficSourceType",
                       metrics="views,engagedViews,averageViewPercentage", sort="-views")
    total = sum(r["views"] for r in by_source)
    out = {"window_views": core.get("views") or 0, "avd": clock(core["averageViewDuration"]) if core.get("views") else None,
           "sources": [], "search_share": None, "search_total": None, "search_terms": [],
           "stayed_to_watch": None, "avg_pct_viewed": None}
    if total:
        ranked = sorted((r for r in by_source if r["views"]), key=lambda r: -r["views"])
        out["sources"] = [[SOURCE_LABELS.get(r["insightTrafficSourceType"], r["insightTrafficSourceType"]),
                           _share(r["views"], total)] for r in ranked[:TOP_SOURCES]]
        if rest := sum(r["views"] for r in ranked[TOP_SOURCES:]):
            out["sources"].append(["Other", _share(rest, total)])
        searched = sum(r["views"] for r in by_source if r["insightTrafficSourceType"] == "YT_SEARCH")
        out["search_share"] = out["search_total"] = _share(searched, total)
        if searched:
            terms = _query(api, analytics, start, end, filters=f"{one};insightTrafficSourceType==YT_SEARCH",
                           dimensions="insightTrafficSourceDetail", metrics="views", sort="-views", maxResults=10)
            out["search_terms"] = [[t["insightTrafficSourceDetail"], _share(t["views"], searched)]
                                   for t in terms[:TOP_TERMS] if t["views"]]
    if short:
        feed = next((r for r in by_source if r["insightTrafficSourceType"] == "SHORTS" and r["views"]), None)
        if feed:
            out["stayed_to_watch"] = _share(feed["engagedViews"], feed["views"])
        percent = (feed or core).get("averageViewPercentage")
        out["avg_pct_viewed"] = round(percent, 1) if percent else None
    return out


def _pages(api, request: Callable, key: str, doing: str) -> list[dict]:
    out, token = [], None
    while True:
        data = api._run(request(**({"pageToken": token} if token else {})), doing)
        out += data.get(key) or []
        token = data.get("nextPageToken")
        if not token:
            return out


def _download(reporting, url: str) -> str:
    from googleapiclient.http import MediaIoBaseDownload

    request = reporting.media().download(resourceName="")
    request.uri = url
    buffer = io.BytesIO()
    downloader = MediaIoBaseDownload(buffer, request, chunksize=8 * 1024 * 1024)
    done = False
    while not done:
        _, done = downloader.next_chunk(num_retries=3)
    return buffer.getvalue().decode("utf-8")


def _days(start: date, end: date) -> list[date]:
    return [start + timedelta(days=n) for n in range((end - start).days + 1)]


def reach(api, reporting, wanted: dict[str, tuple[str, date, date]], fetch: Callable = _download) -> dict:
    """Thumbnail impressions and CTR for {key: (video_id, start, end)} from the daily reach reports:
    {"working": bool, "note": str, "pieces": {key: {"impressions", "ctr"}}}, with a key only once every one of its days
    has a report. "working" is False until the API is enabled and the job has produced a report."""
    out = {"working": False, "note": "", "pieces": {}}
    try:
        jobs = _pages(api, reporting.jobs().list, "jobs", "listing the reporting jobs")
        job = next((j for j in jobs if j.get("reportTypeId") == REACH_REPORT), None)
        if job is None:
            api._run(reporting.jobs().create(body={"reportTypeId": REACH_REPORT, "name": "daily read: reach"}),
                     "creating the reach reporting job")
            out["note"] = "created the reach reporting job; its first reports arrive within 2 days"
            return out
        reports = _pages(api, lambda **page: reporting.jobs().reports().list(jobId=job["id"], **page), "reports",
                         "listing the reach reports")
        by_day: dict[date, dict] = {}
        for report in reports:  # a day can be produced again: the newest report of each day counts
            day = youtube_api.parse_time(report["startTime"]).astimezone(PACIFIC).date()
            if day not in by_day or report.get("createTime", "") > by_day[day].get("createTime", ""):
                by_day[day] = report
        if not by_day:
            out["note"] = "the reach reporting job has no report yet"
            return out
        out["working"] = True
        covered = {key: w for key, w in wanted.items() if all(d in by_day for d in _days(w[1], w[2]))}
        rows = {d: list(csv.DictReader(io.StringIO(fetch(reporting, by_day[d]["downloadUrl"]))))
                for d in sorted({d for _, start, end in covered.values() for d in _days(start, end)})}
    except uploader.NeedsLogin:
        raise
    except Exception as exc:  # noqa: BLE001 - impressions and CTR are optional: the caller reads them in Studio instead
        text = str(exc)
        disabled = "SERVICE_DISABLED" in text or "has not been used" in text or "accessNotConfigured" in text
        out.update(working=False, note="the YouTube Reporting API is not enabled in the Google Cloud project"
                   if disabled else f"{type(exc).__name__}: {text[:300]}")
        return out
    values = [float(r["video_thumbnail_impressions_ctr"] or 0) for day in rows.values() for r in day]
    scale = 1.0 if values and max(values) <= 1 else 0.01  # fractions, or percentages as the documentation says
    for key, (vid, start, end) in covered.items():
        mine = [r for d in _days(start, end) for r in rows[d] if r["video_id"] == vid]
        shown = sum(int(float(r["video_thumbnail_impressions"] or 0)) for r in mine)
        clicks = sum(float(r["video_thumbnail_impressions"] or 0) * float(r["video_thumbnail_impressions_ctr"] or 0)
                     * scale for r in mine)
        out["pieces"][key] = {"impressions": shown, "ctr": _share(clicks, shown) if shown else None}
    return out


def collect(cfg: Config, channel: str, pieces: Iterable[dict], *, services: tuple | None = None,
            today: date | None = None, fetch: Callable = _download) -> dict:
    """The daily read for [{"video", "start", "end", "short"}] (dates as YYYY-MM-DD):
    {"through", "reach": {"working", "note"}, "pieces": {"<video>:<start>:<end>": {...}}}. "analytics" is None until the
    channel has data for the piece's last day."""
    api, analytics, reporting = services or clients(cfg, channel)
    pieces = list(pieces)
    items = {i["id"]: i for i in api.videos([p["video"] for p in pieces], "snippet,statistics,contentDetails")}
    through = data_through(api, analytics, today or datetime.now(PACIFIC).date())
    out: dict = {"through": str(through) if through else None, "pieces": {}}
    wanted: dict[str, tuple[str, date, date]] = {}
    for p in pieces:
        vid, start, end = p["video"], date.fromisoformat(p["start"]), date.fromisoformat(p["end"])
        key = f"{vid}:{start}:{end}"
        item = items.get(vid)
        if item is None:
            out["pieces"][key] = {"video": vid, "error": "not on the channel"}
            continue
        views = (item.get("statistics") or {}).get("viewCount")
        seconds = youtube_api.duration_seconds((item.get("contentDetails") or {}).get("duration"))
        record = {"video": vid, "title": (item.get("snippet") or {}).get("title"), "error": None,
                  "duration": clock(seconds) if seconds else None,
                  "views": int(views) if views is not None else None, "analytics": None}
        if through and through >= end:
            try:
                record["analytics"] = piece_stats(api, analytics, vid, start, end, p["short"])
            except uploader.UploadError as exc:
                record["error"] = str(exc)[:300]
        if not p["short"]:
            wanted[key] = (vid, start, end)
        out["pieces"][key] = record
    found = reach(api, reporting, wanted, fetch) if wanted else {"working": False, "note": "", "pieces": {}}
    for key, numbers in found["pieces"].items():
        out["pieces"][key].update(numbers)
    out["reach"] = {"working": found["working"], "note": found["note"]}
    return out
