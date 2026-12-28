"""The daily read through the Analytics and Reporting APIs, against fake services (no network)."""

from datetime import date

import pytest

from test_youtube_api import FakeYouTube, Request, api, home, http_error, make_cfg  # noqa: F401 (home is autouse)
from ytauto import youtube_stats


class FakeAnalytics:
    """reports.query: the channel's days, one video's totals, its traffic sources and its search terms."""

    def __init__(self, through="2026-12-25"):
        self.through, self.queries = through, []

    def reports(self):
        return self

    def query(self, **kw):
        self.queries.append(kw)
        dimension = kw.get("dimensions")
        if dimension == "day":
            names, rows = ["day", "views"], [["2026-12-24", 3], [self.through, 5]]
        elif dimension == "insightTrafficSourceType":
            names = ["insightTrafficSourceType", "views", "engagedViews", "averageViewPercentage"]
            rows = [["SHORTS", 60, 30, 51.04], ["YT_SEARCH", 30, 20, 40], ["SUBSCRIBER", 6, 1, 10], ["EXT_URL", 2, 1, 10],
                    ["YT_CHANNEL", 1, 0, 5], ["PLAYLIST", 1, 0, 5]]
        elif dimension == "insightTrafficSourceDetail":
            assert kw["filters"].endswith(";insightTrafficSourceType==YT_SEARCH")
            names, rows = ["insightTrafficSourceDetail", "views"], [["deskdive", 15], ["desk dive", 3]]
        else:
            names = ["views", "engagedViews", "averageViewDuration", "averageViewPercentage"]
            rows = [[100, 52, 75, 44.0]]
        return Request(lambda: {"columnHeaders": [{"name": n} for n in names], "rows": rows})


class FakeReporting:
    def __init__(self, days=(), jobs=None, disabled=False):
        self.job_list = jobs if jobs is not None else [{"id": "J1", "reportTypeId": youtube_stats.REACH_REPORT}]
        self.report_list = [{"startTime": f"{d}T08:00:00Z", "createTime": f"{d}T20:00:00Z", "downloadUrl": d}
                            for d in days]
        self.disabled, self.created = disabled, []

    def jobs(self):
        fake = self

        class Jobs:
            def list(self, **kw):
                def run():
                    if fake.disabled:
                        raise http_error(403, "accessNotConfigured")
                    return {"jobs": fake.job_list}
                return Request(run)

            def create(self, body):
                fake.created.append(body)
                return Request(lambda: {"id": "J2"})

            def reports(self):
                class Reports:
                    def list(self, **kw):
                        return Request(lambda: {"reports": fake.report_list})
                return Reports()
        return Jobs()


def csv_of(rows):
    head = "date,channel_id,video_id,video_thumbnail_impressions,video_thumbnail_impressions_ctr"
    return "\n".join([head] + [f"{d},UC,{v},{n},{c}" for d, v, n, c in rows]) + "\n"


def test_a_short_gets_the_feed_numbers_and_named_sources(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    stats = youtube_stats.piece_stats(api(cfg, fake), FakeAnalytics(), "VID", date(2026, 12, 24), date(2026, 12, 25), True)
    assert stats["sources"] == [["Shorts feed", 60.0], ["YouTube search", 30.0], ["Browse features", 6.0],
                                ["External", 2.0], ["Other", 2.0]]
    assert stats["search_share"] == 30.0 and stats["search_terms"] == [["deskdive", 50.0], ["desk dive", 10.0]]
    assert (stats["stayed_to_watch"], stats["avg_pct_viewed"], stats["avd"]) == (50.0, 51.0, "1:15")


@pytest.mark.parametrize("scale", [1, 100])  # CTR as a percentage (the documentation) or a fraction
def test_reach_is_summed_only_for_days_the_reports_cover(tmp_path, scale):
    reporting = FakeReporting(days=["2026-12-24", "2026-12-25"])
    files = {"2026-12-24": csv_of([("20261224", "VID", 100, 5.0 / scale), ("20261224", "OTHER", 10, 50 / scale)]),
             "2026-12-25": csv_of([("20261225", "VID", 300, 3.0 / scale)])}
    wanted = {"a": ("VID", date(2026, 12, 24), date(2026, 12, 25)), "b": ("VID", date(2026, 12, 25), date(2026, 12, 26))}
    found = youtube_stats.reach(api(make_cfg(tmp_path), FakeYouTube()), reporting, wanted, lambda _, url: files[url])
    assert found["working"] and found["pieces"] == {"a": {"impressions": 400, "ctr": 3.5}}


def test_reach_creates_the_job_once_the_api_is_enabled_and_says_why_not_before(tmp_path):
    client = api(make_cfg(tmp_path), FakeYouTube())
    off = youtube_stats.reach(client, FakeReporting(disabled=True), {"a": ("VID", date(2026, 12, 24), date(2026, 12, 24))})
    assert not off["working"] and "not enabled" in off["note"]
    new = FakeReporting(jobs=[])
    first = youtube_stats.reach(client, new, {"a": ("VID", date(2026, 12, 24), date(2026, 12, 24))})
    assert not first["working"] and new.created[0]["reportTypeId"] == youtube_stats.REACH_REPORT


def test_collect_waits_for_the_analytics_days(tmp_path):
    cfg, fake, analytics = make_cfg(tmp_path), FakeYouTube(), FakeAnalytics(through="2026-12-25")
    fake.add("VID00000001", "A title", duration="PT1M26S")["statistics"] = {"viewCount": "1329"}
    out = youtube_stats.collect(cfg, "toolman", [
        {"video": "VID00000001", "start": "2026-12-24", "end": "2026-12-25", "short": False},
        {"video": "VID00000001", "start": "2026-12-27", "end": "2026-12-27", "short": False},
    ], services=(api(cfg, fake), analytics, FakeReporting(disabled=True)), today=date(2026, 12, 28))
    ready, waiting = out["pieces"].values()
    assert (ready["views"], ready["duration"], ready["analytics"]["avd"]) == (1329, "1:26", "1:15")
    assert ready["analytics"]["stayed_to_watch"] is None  # a long video
    assert out["through"] == "2026-12-25" and waiting["analytics"] is None and waiting["views"] == 1329
    assert out["reach"]["working"] is False
