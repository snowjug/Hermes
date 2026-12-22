"""The channel guard: every upload and every other Studio write goes to OUR channel only. No browser here (test_channel_guard_mock.py
drives the real switcher in one)."""

from datetime import timedelta
from pathlib import Path

import pytest
from test_pipeline import Clock, make
from test_verify import NOW, FakeSession, job_in, run

from ytauto import uploader, verify
from ytauto.config import load_config
from ytauto.pipeline import VERIFY_KEY

OURS, THEIRS = "UCours", "UCtheirs"
CFG = {"channel_id": OURS, "channel_handle": "@ourhandle"}
AWAY = f"the browser is on channel {THEIRS}, not {OURS}; nothing was written; try again in a minute"


@pytest.fixture
def channels(monkeypatch):
    """The active channel is answered from a list; picking in the switcher is recorded (and may fail)."""
    state = {"answers": [], "switched": [], "switch_error": None}

    def switch(page, handle):
        state["switched"].append(handle)
        if state["switch_error"]:
            raise state["switch_error"]

    monkeypatch.setattr(uploader, "_active_channel", lambda page: state["answers"].pop(0))
    monkeypatch.setattr(uploader, "_switch_channel", switch)
    return state


def test_our_channel_needs_no_switch(channels):
    channels["answers"] = [OURS]
    assert uploader.ensure_channel(object(), CFG) == OURS and channels["switched"] == []


def test_another_channel_is_switched_back_by_handle(channels):
    channels["answers"] = [THEIRS, OURS]
    assert uploader.ensure_channel(object(), CFG) == OURS and channels["switched"] == ["@ourhandle"]


@pytest.mark.parametrize("error", [None, uploader.UploadError("the channel switcher shows 0 entries for @ourhandle")])
def test_a_channel_that_cannot_be_switched_back_raises_and_says_why(channels, error):
    channels["answers"], channels["switch_error"] = [THEIRS, THEIRS], error
    with pytest.raises(uploader.WrongChannel) as exc:
        uploader.ensure_channel(object(), CFG)
    message = str(exc.value)
    assert THEIRS in message and OURS in message and "nothing was written; try again in a minute" in message
    assert ("switching failed" in message and "0 entries" in message) == bool(error)


def test_a_switch_that_errors_but_worked_is_accepted(channels):
    channels["answers"], channels["switch_error"] = [THEIRS, OURS], uploader.UploadError("a late timeout")
    assert uploader.ensure_channel(object(), CFG) == OURS


def test_signed_out_is_reported_as_such(channels):
    channels["answers"], channels["switch_error"] = [THEIRS], uploader.NeedsLogin("signed out")
    with pytest.raises(uploader.NeedsLogin):
        uploader.ensure_channel(object(), CFG)


def test_without_a_configured_channel_nothing_is_checked(channels):
    assert uploader.ensure_channel(object(), {}) is None and uploader.ensure_channel(object(), {"channel_id": " "}) is None
    assert channels["switched"] == []


class Nav:
    """A page that ends up at `url` after a goto (or cannot navigate at all)."""

    def __init__(self, url="", error=None):
        self.url, self.final, self.error, self.visited = "about:blank", url, error, []

    def goto(self, url, **kw):
        self.visited.append(url)
        if self.error:
            raise self.error
        self.url = self.final

    def wait_for_timeout(self, ms):
        pass


def test_the_active_channel_is_where_the_upload_page_leads():
    page = Nav("https://studio.youtube.com/channel/UCabc_def-1/videos/upload?d=ud")
    assert uploader._active_channel(page) == "UCabc_def-1"
    assert page.visited == [uploader.UPLOAD_URL, "about:blank"]  # left before the caller opens its own page


@pytest.mark.parametrize("page", [Nav("https://www.youtube.com/upload"), Nav("https://www.youtube.com/"),
                                  Nav(error=RuntimeError("net::ERR_ABORTED"))], ids=["stuck", "home", "no-load"])
def test_not_knowing_the_channel_is_a_wrong_channel(monkeypatch, page):
    monkeypatch.setattr(uploader, "CHANNEL_TIMEOUT_S", 0.05)
    with pytest.raises(uploader.WrongChannel, match="could not tell which channel"):
        uploader.ensure_channel(page, CFG)


def test_a_signed_out_upload_page_stays_signed_out(monkeypatch):
    monkeypatch.setattr(uploader, "CHANNEL_TIMEOUT_S", 0.05)
    with pytest.raises(uploader.NeedsLogin):
        uploader.ensure_channel(Nav("https://accounts.google.com/ServiceLogin?continue=upload"), CFG)


class Page:
    def __init__(self, answer):
        self.answer, self.asked = answer, 0

    def evaluate(self, js):
        self.asked += 1
        if isinstance(self.answer, Exception):
            raise self.answer
        return self.answer


def test_a_page_of_another_channel_is_not_written():
    with pytest.raises(uploader.WrongChannel, match=THEIRS):
        uploader.check_page_channel(Page(THEIRS), CFG)
    for answer in (OURS, None, RuntimeError("page closed")):  # ours, or a page that does not say: ensure_channel's answer stands
        uploader.check_page_channel(Page(answer), CFG)
    unguarded = Page(THEIRS)
    uploader.check_page_channel(unguarded, {})
    assert unguarded.asked == 0


def test_a_wrong_channel_keeps_its_type_through_a_studio_step(tmp_path):
    with pytest.raises(uploader.WrongChannel):
        with uploader._step(None, tmp_path, "channel"):
            raise uploader.WrongChannel(AWAY)


def test_a_wrong_channel_postpones_the_upload_and_uses_no_attempt(tmp_path):
    away = {"yes": True}
    uploads = []

    def up(video, meta, **kw):
        if away["yes"]:
            raise uploader.WrongChannel(AWAY)
        uploads.append(meta["title"])
        return "https://youtu.be/abc"

    clock = Clock(NOW)
    p, _ = make(tmp_path, clock, uploader=up)  # max_attempts is 2 here
    job = job_in(p, status="ready", slot=NOW + timedelta(hours=2))
    for _ in range(5):  # far more often than the attempts allowed for a real failure
        job = p.upload_job(p.store.get(job.id))
        assert (job.status, job.attempts, job.video_url) == ("ready", 0, None)
        assert job.next_attempt_at == clock.dt + timedelta(minutes=10) and job.last_error.startswith("upload postponed")
        assert not p._upload_eligible(job)
        clock.dt += timedelta(minutes=11)
        assert p._upload_eligible(p.store.get(job.id))
    away["yes"] = False
    job = p.upload_job(p.store.get(job.id))
    assert (job.status, job.last_error, uploads) == ("done", None, [job_title(job)])


def job_title(job):
    import json

    return json.loads((job.work_dir / "metadata.json").read_text(encoding="utf-8"))["title"]


def test_verify_reads_no_list_on_another_channel(tmp_path, monkeypatch):
    p, _ = make(tmp_path, Clock(NOW))
    scanned = []

    def away(page, cfg):
        raise uploader.WrongChannel(AWAY)

    monkeypatch.setattr(uploader, "ensure_channel", away)
    monkeypatch.setattr(uploader, "scan_content_tab", lambda *a, **k: scanned.append(1))
    session = verify.BrowserSession(p)
    session.page = object()
    with pytest.raises(uploader.WrongChannel):
        session.scan()
    assert scanned == []


def test_verify_on_another_channel_judges_no_job(tmp_path):
    p, _ = make(tmp_path, Clock(NOW))
    job = job_in(p)

    class Away(FakeSession):
        def scan(self):
            raise uploader.WrongChannel(AWAY)

    report = run(p, Away([]))
    assert report.exit_code == 1 and "WrongChannel" in report.error
    assert VERIFY_KEY not in p.store.get(job.id).hints


def test_the_project_config_guards_tool_man():
    cfg = load_config(Path(__file__).resolve().parent.parent / "config.yaml")
    assert (cfg.uploader["channel_id"], cfg.uploader["channel_handle"]) == ("UCh_KvZVzNiyRjwrlBFp-PEA", "@tooladay")
