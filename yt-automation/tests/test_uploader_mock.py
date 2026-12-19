"""Drive the real uploader against tests/fixtures/mock_studio.html in headless Chrome.

Opt-in because it needs a browser: set YTAUTO_BROWSER_TESTS=1.
"""

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
import yaml

from ytauto import uploader
from ytauto.config import load_config
from ytauto.db import Store
from ytauto.pipeline import Pipeline, possibly_uploaded

pytestmark = pytest.mark.skipif(os.environ.get("YTAUTO_BROWSER_TESTS") != "1", reason="set YTAUTO_BROWSER_TESTS=1")

MOCK = Path(__file__).parent / "fixtures" / "mock_studio.html"
IST = ZoneInfo("Asia/Kolkata")
META = {
    "title": "Automate YouTube uploads from your PC",
    "description": "Hook one. Hook two.\n\nChapters\n0:00 Intro\n0:20 Setup\n\n#Automation",
    "tags": ["youtube automation", "claude code"],
}


def browser_cfg(query: str = "", **extra) -> dict:
    return {"studio_url": MOCK.as_uri() + query, "browser_channel": os.environ.get("YTAUTO_BROWSER_CHANNEL", "chrome"),
            "headless": True, "slow_mo_ms": 0, "step_timeout_seconds": 15, "upload_timeout_minutes": 1,
            "confirm_timeout_seconds": 3, **extra}


@pytest.fixture(autouse=True)
def quick_polls(monkeypatch):
    monkeypatch.setattr(uploader, "UPLOAD_POLL_S", 0.5)  # the mock's upload "finishes" after 4 s


def stored(tmp_path, cfg, key="mockStudioResult"):
    """What the mock page kept in localStorage, read in a second browser session on the same profile."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        ctx = uploader._launch(pw, cfg, tmp_path / "profile", IST)
        page = ctx.new_page()
        page.goto(MOCK.as_uri())
        raw = page.evaluate(f"localStorage.getItem('{key}')")
        ctx.close()
    return json.loads(raw) if raw else None


def run(tmp_path, query: str = "", **kw):
    cfg = browser_cfg(query)
    video = tmp_path / "clip.mp4"
    video.write_bytes(b"\x00" * 100)
    url = uploader.upload(video, META, cfg=cfg, profile_dir=tmp_path / "profile", tz=IST,
                          shots_dir=tmp_path, **kw)
    return url, stored(tmp_path, cfg)


def upload_kw(**kw):
    return {"visibility": "public", "made_for_kids": False, "schedule_at": None, **kw}


def test_scheduled_upload(tmp_path):
    when = datetime(2026, 9, 28, 18, 0, tzinfo=IST).astimezone(timezone.utc)
    thumb = tmp_path / "thumb.png"
    thumb.write_bytes(b"\x89PNG\r\n\x1a\n")
    warnings: list[str] = []
    url, r = run(tmp_path, visibility="public", made_for_kids=False, schedule_at=when, thumbnail=thumb,
                 altered_content=True, warnings=warnings)
    assert warnings == []
    assert r["thumbnail"] == "thumb.png" and r["altered"] is True
    assert url == "https://youtu.be/MOCK123"
    assert r["title"] == META["title"]
    assert [line for line in r["description"].split("\n") if line] == [l for l in META["description"].split("\n") if l]
    assert r["tags"] == "youtube automation,claude code,"
    assert r["kids"] == "VIDEO_MADE_FOR_KIDS_NOT_MFK"
    assert r["scheduled"] is True and r["date"] == "Sep 28, 2026" and r["time"] == "6:00 PM"
    # Studio's share dialog confirmed the click. The two screenshots around the final click are always kept;
    # the page dump only exists when nothing confirmed it, and per-step shots only with YTAUTO_DEBUG_SHOTS=1.
    assert len(list(tmp_path.glob("final-1-after-click-*.png"))) == 1
    assert len(list(tmp_path.glob("final-2-after-wait-*.png"))) == 1
    assert not list(tmp_path.glob("final-evidence-*.txt")) and not list(tmp_path.glob("step-*.png"))
    assert stored(tmp_path, browser_cfg(), "mockStudioXClicked") is None  # the wizard's own X is never clicked


def test_private_draft_and_the_old_still_processing_dialog(tmp_path):
    url, r = run(tmp_path, "?confirm=processing", visibility="private", made_for_kids=True, schedule_at=None)
    assert url == "https://youtu.be/MOCK123"
    assert r["visibility"] == "PRIVATE" and r["scheduled"] is False and r["kids"] == "VIDEO_MADE_FOR_KIDS_MFK"


def test_the_final_click_waits_until_studio_has_finished_its_content_checks(tmp_path):
    """A click made while Studio still shows 'Processing ...' only gets the 'still checking' notice, not a schedule."""
    url, r = run(tmp_path, **upload_kw())
    assert url == "https://youtu.be/MOCK123"
    assert r["checksDone"] is True and r["clicks"] == 1


def test_a_still_checking_notice_is_dismissed_and_the_click_is_repeated(tmp_path):
    """Studio's first answer is the 'We're still checking your content ... Got it' notice and nothing is scheduled."""
    cfg = browser_cfg("?confirm=checking")
    url, r = run(tmp_path, "?confirm=checking",
                 **upload_kw(schedule_at=datetime(2026, 9, 28, 18, 0, tzinfo=IST).astimezone(timezone.utc)))
    assert url == "https://youtu.be/MOCK123"
    assert r["clicks"] == 2 and r["scheduled"] is True  # the second click was the one that scheduled it
    assert stored(tmp_path, cfg, "mockStudioFirstClickChecksDone") == 1  # and it waited for the checks first
    assert stored(tmp_path, cfg, "mockStudioXClicked") is None


def test_a_wizard_that_just_closes_counts_as_confirmed_and_debug_shots_cover_every_step(tmp_path, monkeypatch):
    monkeypatch.setenv("YTAUTO_DEBUG_SHOTS", "1")
    url, r = run(tmp_path, "?confirm=closes", **upload_kw())
    assert url == "https://youtu.be/MOCK123" and r["visibility"] == "PUBLIC"
    steps = {p.name.split("-", 2)[2][:-4] for p in tmp_path.glob("step-*.png")}
    assert {"open-studio", "select-file", "title", "description", "audience", "to-visibility", "visibility",
            "wait-upload", "video-link", "save"} <= steps
    assert list(tmp_path.glob("final-0-before-click-*.png"))


def test_no_confirmation_raises_unconfirmed_with_the_evidence(tmp_path):
    cfg = browser_cfg("?confirm=none")
    video = tmp_path / "clip.mp4"
    video.write_bytes(b"\x00" * 100)
    with pytest.raises(uploader.UploadUnconfirmed) as caught:
        uploader.upload(video, META, cfg=cfg, profile_dir=tmp_path / "profile", tz=IST, shots_dir=tmp_path,
                        **upload_kw())
    exc = caught.value
    assert isinstance(exc, uploader.UploadError) and "no confirmation within 3s" in str(exc)
    assert len(exc.evidence) == 3 and all(Path(p).exists() for p in exc.evidence)
    assert all(p in str(exc) for p in exc.evidence)  # the message names every file
    dump = next(Path(p) for p in exc.evidence if p.endswith(".txt")).read_text()
    assert "final button: text='Publish'" in dump and "dialog ytcp-uploads-dialog" in dump
    # the click did happen (that is why the job must not be uploaded again) ...
    assert stored(tmp_path, cfg)["visibility"] == "PUBLIC"
    # ... and nothing else was clicked: the wizard's X would have thrown the draft away
    assert stored(tmp_path, cfg, "mockStudioXClicked") is None


def test_a_job_whose_final_click_is_not_confirmed_is_not_done(tmp_path):
    """The whole chain: the real uploader against a Studio that swallows the click, driven by the pipeline."""
    clock = lambda: datetime(2026, 9, 28, 10, 0, tzinfo=IST).astimezone(timezone.utc)  # noqa: E731
    (tmp_path / "config.yaml").write_text(yaml.safe_dump({
        "timezone": "Asia/Kolkata", "publish": {"slots": ["18:00"]}, "uploader": browser_cfg("?confirm=none")}))
    cfg = load_config(tmp_path / "config.yaml")
    cfg.ensure_dirs()
    p = Pipeline(cfg, Store(cfg.db_path), now=clock)  # the default uploader is the real one
    video = tmp_path / "clip.mp4"
    video.write_bytes(b"\x00" * 100)
    job = p.upload_job(p.add(video, metadata=META))
    assert job.status == "failed" and job.video_url is None and job.next_attempt_at is None
    assert possibly_uploaded(job) == "unconfirmed"
    assert f"ytauto verify --job {job.id}" in job.last_error and "final-evidence-" in job.last_error
    assert list(job.work_dir.glob("final-evidence-*.txt")) and list(job.work_dir.glob("final-2-after-wait-*.png"))
    assert p.tick() == []  # a later tick leaves it alone: nothing uploads it again by itself


def test_a_misleading_final_button_is_not_clicked(tmp_path):
    cfg = browser_cfg("?label=Publish")  # Studio says Publish although a schedule was asked for
    video = tmp_path / "clip.mp4"
    video.write_bytes(b"\x00" * 100)
    when = datetime(2026, 9, 28, 18, 0, tzinfo=IST).astimezone(timezone.utc)
    with pytest.raises(uploader.UploadError, match="not clicking it") as caught:
        uploader.upload(video, META, cfg=cfg, profile_dir=tmp_path / "profile", tz=IST, shots_dir=tmp_path,
                        **upload_kw(schedule_at=when))
    assert not isinstance(caught.value, uploader.UploadUnconfirmed)  # nothing was clicked, so a retry is safe
    assert stored(tmp_path, cfg) is None


def test_a_failed_step_saves_its_screenshot_without_the_debug_switch(tmp_path, monkeypatch):
    monkeypatch.setitem(uploader.SEL, "tags_input", ["#no-such-tags-box"])
    cfg = browser_cfg(step_timeout_seconds=3)
    video = tmp_path / "clip.mp4"
    video.write_bytes(b"\x00" * 100)
    with pytest.raises(uploader.UploadError, match="step 'tags' failed"):
        uploader.upload(video, META, cfg=cfg, profile_dir=tmp_path / "profile", tz=IST, shots_dir=tmp_path,
                        **upload_kw())
    assert (tmp_path / "failed-tags.png").exists() and not list(tmp_path.glob("step-*.png"))
