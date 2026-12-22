"""The channel guard against the mock Studio in headless Chrome: the browser is on another channel, the guard picks ours in
YouTube's channel switcher, and nothing is written when it cannot. Opt-in: set YTAUTO_BROWSER_TESTS=1."""

import os
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from studio_mock import MockStudio, video
from test_uploader_mock import META, browser_cfg, quick_polls, stored  # noqa: F401 - quick_polls is a fixture
from test_verify_mock import NOW, TITLE, job_in, mock_studio, pipeline, quick  # noqa: F401 - fixtures

from ytauto import uploader, verify
from ytauto.pipeline import VERIFY_KEY

pytestmark = pytest.mark.skipif(os.environ.get("YTAUTO_BROWSER_TESTS") != "1", reason="set YTAUTO_BROWSER_TESTS=1")

IST = ZoneInfo("Asia/Kolkata")
OURS = MockStudio.CHANNEL
THEIRS = "UCtheirs"
OTHERS = ({"id": "UClookalike", "name": "Mock Channel", "handle": "@mockchannel2"},
          {"id": THEIRS, "name": "Legacy", "handle": "@legacy"})
GUARD = {"channel_id": OURS, "channel_handle": "@mockchannel"}


@pytest.fixture(autouse=True)
def short_switch_pause(monkeypatch):
    monkeypatch.setattr(uploader, "SWITCH_PAUSE_MS", 500)  # the mock's redirect takes 1.5 s: the guard must wait it out


def guarded(tmp_path, **kw):
    cfg = browser_cfg(**GUARD, **kw)
    cfg["step_timeout_seconds"] = 15
    return cfg


def browse(tmp_path, fn, cfg):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        ctx = uploader._launch(pw, cfg, tmp_path / "profile", IST)
        try:
            return fn(ctx.pages[0] if ctx.pages else ctx.new_page())
        finally:
            ctx.close()


def test_our_channel_is_recognised_without_opening_the_switcher(tmp_path, mock_studio):
    mock = mock_studio()
    cfg = guarded(tmp_path)
    assert browse(tmp_path, lambda page: uploader.ensure_channel(page, cfg), cfg) == OURS
    assert mock.switches == [] and "/channel_switcher" not in mock.youtube_visits


def test_the_browser_is_switched_back_to_our_channel(tmp_path, mock_studio):
    mock = mock_studio(other_channels=OTHERS, active=THEIRS)
    cfg = guarded(tmp_path)
    assert browse(tmp_path, lambda page: uploader.ensure_channel(page, cfg), cfg) == OURS
    assert mock.switches == [OURS] and mock.active == OURS  # ours by exact handle, not the look-alike listed first


@pytest.mark.parametrize("switcher", ["stuck", "absent", "empty"])
def test_a_switcher_that_cannot_bring_us_back_writes_nothing(tmp_path, mock_studio, monkeypatch, switcher):
    monkeypatch.setattr(uploader, "SWITCH_TIMEOUT_MS", 3000)
    mock = mock_studio(other_channels=OTHERS, active=THEIRS, switcher=switcher)
    cfg = guarded(tmp_path)
    with pytest.raises(uploader.WrongChannel, match="nothing was written"):
        browse(tmp_path, lambda page: uploader.ensure_channel(page, cfg), cfg)
    assert mock.active == THEIRS and mock.finished == []


def test_a_draft_is_finished_only_after_switching_back(tmp_path, mock_studio):
    p = pipeline(tmp_path)
    p.cfg.raw["uploader"].update(GUARD)
    job = job_in(p)
    mock = mock_studio(video(TITLE, state="Draft"), other_channels=OTHERS, active=THEIRS)
    report = verify.run(p)
    assert report.exit_code == 0, report.lines
    assert mock.switches == [OURS] and len(mock.finished) == 1 and mock.titled(TITLE)[0]["visibility"] == "Scheduled"
    assert p.store.get(job.id).hints[VERIFY_KEY]["state"] == "Scheduled"


def test_a_draft_is_left_alone_when_the_channel_cannot_be_switched(tmp_path, mock_studio, monkeypatch):
    monkeypatch.setattr(uploader, "SWITCH_TIMEOUT_MS", 3000)
    p = pipeline(tmp_path)
    p.cfg.raw["uploader"].update(GUARD)
    job = job_in(p)
    mock = mock_studio(video(TITLE, state="Draft"), other_channels=OTHERS, active=THEIRS, switcher="stuck")
    report = verify.run(p)
    assert report.exit_code == 1 and "WrongChannel" in report.error
    assert mock.finished == [] and mock.titled(TITLE)[0]["visibility"] == "Draft"
    assert VERIFY_KEY not in p.store.get(job.id).hints


def upload(tmp_path, cfg):
    clip = tmp_path / "clip.mp4"
    clip.write_bytes(b"\x00" * 100)
    return uploader.upload(clip, META, cfg=cfg, profile_dir=tmp_path / "profile", tz=IST, shots_dir=tmp_path,
                           visibility="private", made_for_kids=False, schedule_at=None)


def test_an_upload_switches_back_first(tmp_path, mock_studio):
    mock = mock_studio(other_channels=OTHERS, active=THEIRS)
    cfg = guarded(tmp_path)
    url = upload(tmp_path, cfg)
    assert url and mock.switches == [OURS]
    assert stored(tmp_path, cfg) is not None  # the upload mock recorded the video


def test_an_upload_on_a_channel_that_stays_wrong_uploads_nothing(tmp_path, mock_studio, monkeypatch):
    monkeypatch.setattr(uploader, "SWITCH_TIMEOUT_MS", 3000)
    mock_studio(other_channels=OTHERS, active=THEIRS, switcher="stuck")
    cfg = guarded(tmp_path)
    with pytest.raises(uploader.WrongChannel):
        upload(tmp_path, cfg)
    assert stored(tmp_path, cfg) is None
