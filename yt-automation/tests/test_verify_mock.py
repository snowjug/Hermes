"""Drive `ytauto verify` and `upload --resume-draft` in headless Chrome against tests/fixtures/mock_studio_content.html.

Opt-in because it needs a browser: set YTAUTO_BROWSER_TESTS=1. Everything that clicks Publish or Schedule is tested
here and nowhere else; the real Studio is only ever read.
"""

import json
import os
from datetime import timedelta

import pytest
import yaml
from studio_mock import MockStudio, video
from test_verify import NOW, SLOT, TITLE, job_in

from ytauto import uploader, verify
from ytauto.config import load_config
from ytauto.db import Store
from ytauto.pipeline import UPLOAD_KEY, VERIFY_KEY, Pipeline, possibly_uploaded

pytestmark = pytest.mark.skipif(os.environ.get("YTAUTO_BROWSER_TESTS") != "1", reason="set YTAUTO_BROWSER_TESTS=1")

DESCRIPTION = "Hook one. Hook two.\n\nChapters\n0:00 Intro\n0:20 Setup\n\n#Shorts"


class Clock:
    def __init__(self, dt):
        self.dt = dt

    def __call__(self):
        return self.dt


@pytest.fixture(autouse=True)
def quick(monkeypatch):
    monkeypatch.setattr(uploader, "LIST_PAUSE_MS", 100)
    monkeypatch.setattr(uploader, "LIST_STEADY_S", 0.3)
    monkeypatch.setattr(uploader, "DRAFT_IDLE_S", 1)
    monkeypatch.setattr(uploader, "STEP_PAUSE_MS", 100)
    monkeypatch.setattr(uploader, "CLOSE_PAUSE_MS", 200)


@pytest.fixture
def mock_studio(monkeypatch):
    """A MockStudio that every browser the code under test launches is routed to; nothing reaches the internet."""
    def make(*videos, **kw) -> MockStudio:
        mock = MockStudio(videos, **kw)
        real_launch = uploader._launch

        def routed(*a, **k):
            ctx = real_launch(*a, **k)
            mock.install(ctx)
            return ctx

        monkeypatch.setattr(uploader, "_launch", routed)
        return mock

    return make


def pipeline(tmp_path, clock=None, **verify_cfg) -> Pipeline:
    (tmp_path / "config.yaml").write_text(yaml.safe_dump({
        "timezone": "Asia/Kolkata",
        "publish": {"slots": ["18:00"], "min_lead_minutes": 60, "upload_ahead_hours": 24},
        "uploader": {"browser_channel": os.environ.get("YTAUTO_BROWSER_CHANNEL", "chrome"), "headless": True,
                     "slow_mo_ms": 0, "step_timeout_seconds": 15, "confirm_timeout_seconds": 3,
                     "upload_timeout_minutes": 1},
        "verify": {"list_timeout_seconds": 10, **verify_cfg},
    }))
    cfg = load_config(tmp_path / "config.yaml")
    cfg.ensure_dirs()
    return Pipeline(cfg, Store(cfg.db_path), now=clock or Clock(NOW))


def opened_a_video_page(mock: MockStudio) -> bool:
    return any(path.startswith("/video/") for path in mock.visited)


# ---- Studio jumping back to the last-used tab ----------------------------------------------------------------


@pytest.mark.parametrize("switch_ms", [0, 900], ids=["new-rows-at-once", "old-rows-first"])
def test_a_videos_tab_that_jumps_back_to_shorts_is_opened_by_its_tab(tmp_path, mock_studio, switch_ms):
    p = pipeline(tmp_path)
    job_in(p)
    mock = mock_studio(video(TITLE, state="Scheduled", date="Dec 19, 2026"), video("A long video", tab="upload"),
                       tab_jumps=-1, tab_switch_ms=switch_ms)
    session_rows = []
    with verify.BrowserSession(p) as session:
        session_rows = session.scan().rows
    assert sorted((r.title, r.tab) for r in session_rows) == [("A long video", "upload"), (TITLE, "short")]
    assert verify.run(p).exit_code == 0  # the Short is not ambiguous: listed once


def test_a_tab_that_cannot_be_opened_is_reported_as_a_gap_not_judged_from_the_wrong_list(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    mock_studio(video("A Short"), video("A long video", tab="upload"), tab_jumps=-1, dead_tabs=True)
    with verify.BrowserSession(p) as session:
        scan = session.scan()
    assert [(r.title, r.tab) for r in scan.rows] == [("A Short", "short")]  # not the Shorts list a second time
    assert scan.gaps and "upload tab" in scan.gaps[0]


# ---- finishing a draft through Review and publish ------------------------------------------------------------


def test_a_draft_is_finished_through_review_and_publish_and_scheduled(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job = job_in(p)  # its slot is 25 hours away
    mock = mock_studio(video("Another video"), video(TITLE, state="Draft"), video("A third video", state="Draft"))
    report = verify.run(p)
    assert report.exit_code == 0, report.lines
    assert [c.result for c in report.checks] == ["fixed"]

    row = mock.titled(TITLE)[0]
    assert (row["visibility"], row["date"]) == ("Scheduled", "Dec 19, 2026, 6:55 PM")
    (click,) = mock.finished
    assert click["id"] == row["id"] and click["label"] == "Schedule" and click["scheduled"] is True
    assert (click["date"], click["time"]) == ("Dec 19, 2026", "6:55 PM")  # the slot, in the configured zone
    assert mock.x_clicks == 0
    assert mock.titled("A third video")[0]["visibility"] == "Draft"  # somebody else's draft stays as it was
    assert list(job.work_dir.glob("final-1-after-click-*.png")) and list(job.work_dir.glob("final-2-after-wait-*.png"))
    assert (p.cfg.path("logs") / "verify_last.json").exists()
    assert p.store.get(job.id).hints[VERIFY_KEY]["state"] == "Scheduled"
    assert "finished the draft in Studio as Scheduled for Sat 19 Dec 2026 18:55 IST" in (
        p.store.events(job.id)[-1]["message"])


def test_a_draft_whose_slot_is_close_is_published(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job_in(p, slot=NOW + timedelta(minutes=10))
    mock = mock_studio(video(TITLE, state="Draft"))
    report = verify.run(p)
    assert report.exit_code == 0, report.lines
    (click,) = mock.finished
    assert click["label"] == "Publish" and click["visibility"] == "PUBLIC" and click["scheduled"] is False
    assert mock.titled(TITLE)[0]["visibility"] == "Public"


def test_a_draft_of_a_private_job_is_saved_as_private(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job_in(p, hints={"visibility": "private"})
    mock = mock_studio(video(TITLE, state="Draft"))
    assert verify.run(p).exit_code == 0
    assert mock.finished[0]["label"] == "Save" and mock.titled(TITLE)[0]["visibility"] == "Private"


def test_older_studio_opens_the_wizard_straight_from_edit_draft(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job_in(p)
    mock = mock_studio(video(TITLE, state="Draft"), legacy_wizard=True)
    assert verify.run(p).exit_code == 0 and mock.titled(TITLE)[0]["visibility"] == "Scheduled"


def test_the_draft_on_a_later_page_of_the_list_is_found_and_finished(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job_in(p)
    videos = [video(f"Video {i}") for i in range(1, 7)] + [video(TITLE, state="Draft")]
    mock = mock_studio(*videos, page_size=3)  # the draft is the 7th row: page 3
    report = verify.run(p)
    assert report.exit_code == 0, report.lines
    assert mock.titled(TITLE)[0]["visibility"] == "Scheduled" and len(mock.finished) == 1


def test_a_click_studio_never_confirms_is_reported_with_evidence(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job = job_in(p)
    mock = mock_studio(video(TITLE, state="Draft"), confirm="none", apply_finish=False)  # the incident
    report = verify.run(p)
    check = report.checks[0]
    assert report.exit_code == 1 and check.verdict.state == "Draft" and len(mock.finished) == 1
    assert "did not confirm the click" in check.action and "no confirmation within 3s" in check.fix_error
    assert len(list(job.work_dir.glob("final-evidence-*.txt"))) == 1 and mock.x_clicks == 0
    assert p.store.get(job.id).hints[VERIFY_KEY]["fix_attempts"] == 1


def test_a_confirmation_that_lies_is_caught_by_reading_the_list_again(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job_in(p)
    mock = mock_studio(video(TITLE, state="Draft"), apply_finish=False)  # "Video scheduled", but nothing was
    report = verify.run(p)
    assert report.exit_code == 1 and report.checks[0].verdict.state == "Draft" and len(mock.finished) == 1


def test_an_unconfirmed_upload_is_finished_and_adopted(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job = job_in(p, status="failed")
    p.store.update(job.id, last_error="upload not confirmed", hints={**job.hints, UPLOAD_KEY: {
        "visibility": "public", "schedule_at": SLOT.isoformat(), "possibly_uploaded": "unconfirmed"}})
    mock = mock_studio(video(TITLE, state="Draft"))
    assert verify.run(p).exit_code == 0
    done = p.store.get(job.id)
    assert done.status == "done" and possibly_uploaded(done) is None
    assert done.video_url == f"https://youtube.com/shorts/{mock.titled(TITLE)[0]['id']}"


# ---- rows that are reported, not touched -----------------------------------------------------------------------


def test_wrong_times_duplicates_and_look_alikes_are_reported_and_left_alone(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    wrong = job_in(p, title="Job A wrong time", name="a.mp4")
    twin = job_in(p, title="Job B twice", name="b.mp4")
    near = job_in(p, title="Job C near miss", name="c.mp4")
    fine = job_in(p, title="Job D fine", slot=NOW - timedelta(hours=1), name="d.mp4")
    mock = mock_studio(
        video("Job A wrong time", state="Scheduled", date="Dec 19, 2026, 7:30 PM"),
        video("Job B twice"), video("Job B twice", state="Draft", tab="upload"),  # a Public row and a stray draft
        video("Job C near miss (old)", state="Draft"),
        video("Job D fine"))
    report = verify.run(p)
    by_job = {c.job.id: c for c in report.checks}
    assert report.exit_code == 1
    assert by_job[wrong.id].verdict.state == "Scheduled" and "19:30" in by_job[wrong.id].verdict.problem
    assert by_job[twin.id].verdict.state == "Ambiguous" and by_job[twin.id].result == "problem"
    assert by_job[near.id].verdict.state == "NotFound"
    assert by_job[fine.id].result == "ok"
    assert mock.finished == [] and mock.x_clicks == 0 and not opened_a_video_page(mock)  # no draft was even opened
    assert [v["visibility"] for v in mock.videos] == ["Scheduled", "Public", "Draft", "Draft", "Public"]


def test_dry_run_looks_but_never_opens_a_draft_or_writes(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job = job_in(p)
    before = (p.store.get(job.id).hints, len(p.store.events(job.id)))
    mock = mock_studio(video(TITLE, state="Draft"))
    report = verify.run(p, dry_run=True)
    assert report.exit_code == 1 and "would finish the draft" in report.checks[0].action
    assert mock.finished == [] and not opened_a_video_page(mock)
    assert (p.store.get(job.id).hints, len(p.store.events(job.id))) == before


def test_signed_out_stops_everything_and_asks_for_the_login(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job = job_in(p)
    mock = mock_studio(video(TITLE, state="Draft"), signed_in=False)
    report = verify.run(p)
    assert report.exit_code == 2 and p.needs_login_flag.exists()
    assert mock.finished == [] and mock.visited == [] and p.store.get(job.id).status == "done"


# ---- upload --resume-draft ------------------------------------------------------------------------------------------


def resume(p, job):
    return p.upload_job(p.store.get(job.id), resume_draft=True)


def test_resume_draft_finishes_the_draft_through_review_and_publish(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    job = job_in(p, status="ready", hints={"altered_content": True})
    (job.work_dir / "metadata.json").write_text(
        json.dumps({"title": TITLE, "description": DESCRIPTION, "tags": ["fast", "tools"]}))
    mock = mock_studio(video("Another video"), video(TITLE, state="Draft", description="an old description"))
    done = resume(p, job)
    assert done.status == "done", done.last_error
    (click,) = mock.finished
    # everything went into the wizard's own fields, not the page behind it
    assert click["title"] == TITLE and click["tags"] == "fast,tools," and click["altered"] is True
    assert [ln for ln in click["description"].split("\n") if ln] == [ln for ln in DESCRIPTION.split("\n") if ln]
    assert click["kids"] == "VIDEO_MADE_FOR_KIDS_NOT_MFK" and click["label"] == "Schedule" and click["scheduled"]
    assert mock.titled(TITLE)[0]["visibility"] == "Scheduled" and done.video_url.endswith(mock.titled(TITLE)[0]["id"])
    assert mock.x_clicks == 0 and done.hints[UPLOAD_KEY]["visibility"] == "public"


@pytest.mark.parametrize("videos, message", [
    ([video("Other")], "no draft titled"),
    ([video(TITLE, state="Draft"), video(TITLE, state="Draft", tab="upload")], "2 rows in Studio are titled"),
    ([video(TITLE)], "exists but is not a draft"),
    ([video(TITLE + " (old)", state="Draft")], "no draft titled"),
])
def test_resume_draft_refuses_anything_but_one_exact_draft(tmp_path, mock_studio, videos, message):
    p = pipeline(tmp_path)
    job = job_in(p, status="ready")
    mock = mock_studio(*videos)
    after = resume(p, job)
    assert message in after.last_error and mock.finished == [] and not opened_a_video_page(mock)
    assert after.status == "ready" and after.attempts == 1  # an ordinary failure: nothing was clicked
