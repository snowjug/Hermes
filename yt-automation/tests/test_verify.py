"""`ytauto verify` decisions, with a fake Studio instead of Chrome (tests/test_verify_mock.py drives Chrome)."""

import json
from argparse import Namespace
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from test_pipeline import Clock, make

from ytauto import cli, studio, verify
from ytauto import uploader as uploader_mod
from ytauto.pipeline import UPLOAD_KEY, VERIFY_KEY, lock_path, single_instance

IST = ZoneInfo("Asia/Kolkata")
TITLE = "Fast Anything: A Free Tool That Speeds Up Slow Code"
NOW = datetime(2026, 12, 18, 17, 0, tzinfo=IST).astimezone(timezone.utc)
SLOT = datetime(2026, 12, 19, 18, 55, tzinfo=IST).astimezone(timezone.utc)  # 25 h away: Studio can schedule it


def new(tmp_path, clock=None):
    p, calls = make(tmp_path, clock or Clock(NOW))
    return p


@pytest.fixture(autouse=True)
def no_real_oembed(monkeypatch):
    monkeypatch.setattr(verify, "oembed_status", lambda vid: pytest.fail(f"a real oEmbed request for {vid}"))


def no_studio(_pipeline):
    pytest.fail("no Studio session")


def job_in(p, *, title=TITLE, status="done", slot=SLOT, hints=None, name="clip.mp4"):
    video = p.cfg.root / name
    video.write_bytes(b"\x00" * 10)
    job = p.add(video, metadata={"title": title, "description": "d", "tags": []}, publish_at=slot, hints=hints or {})
    return p.store.update(job.id, status=status)


def row(title=TITLE, state="Public", date_cell="Dec 18, 2026\nPublished", *, tab="short", vid="vid00000001"):
    return studio.build_row(
        {"title": title, "href": f"/video/{vid}/edit", "visibility": state, "date": date_cell,
         "text": f"0:30\n{title}\nA description.\n—\n{state}\n{date_cell}"},
        tab=tab, page=1, index=0, today=NOW.astimezone(IST).date())


def scheduled(date_cell="Dec 19, 2026, 6:55 PM\nScheduled", **kw):
    return row(state="Scheduled", date_cell=date_cell, **kw)


class FakeSession:
    """Studio's Content list as a list of rows; `finish` flips a draft the way Studio would."""

    def __init__(self, rows, *, finish_to=None, confirms=True, gaps=()):
        self.rows, self.finish_to, self.confirms, self.gaps = list(rows), finish_to, confirms, list(gaps)
        self.finished, self.scans = [], 0

    def factory(self, _pipeline):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return None

    def scan(self):
        self.scans += 1
        return verify.Scan(list(self.rows), list(self.gaps))

    def finish(self, found, visibility, schedule_at, shots):
        self.finished.append((found, visibility, schedule_at))
        if not self.confirms:
            raise uploader_mod.UploadUnconfirmed("Studio showed no confirmation")
        if self.finish_to:
            new_row = self.finish_to(found, visibility, schedule_at)
            self.rows = [new_row if r is found else r for r in self.rows]
        return "Studio says 'Video published'"


def to_scheduled(found, visibility, schedule_at):
    when = schedule_at.astimezone(IST)
    return row(state="Scheduled", date_cell=f"{when.strftime('%b')} {when.day}, {when.year}, 6:55 PM\nScheduled")


def to_public(found, visibility, schedule_at):
    return row(state="Public", date_cell="Dec 18, 2026\nPublished")


def run(p, session, **kw):
    return verify.run(p, session_factory=session.factory, **kw)


def events(p, job, status="verify"):
    return [e["message"] for e in p.store.events(job.id) if e["status"] == status]


# ---- rows that are fine ------------------------------------------------------------------------


def test_public_row_is_ok_and_not_looked_at_again(tmp_path):
    p = new(tmp_path)
    job = job_in(p, slot=NOW - timedelta(hours=1))  # the slot has passed: Public is what Studio should say
    session = FakeSession([row()])
    report = run(p, session)
    assert report.exit_code == 0 and [c.result for c in report.checks] == ["ok"]
    assert events(p, job) == ["checked in Studio: Public Dec 18, 2026 / Published, as intended"]
    assert p.store.get(job.id).hints[VERIFY_KEY]["ok"] is True

    def no_browser(_p):
        raise AssertionError("a job that verified fine needs no browser")

    again = verify.run(p, session_factory=no_browser)
    assert again.exit_code == 0 and again.checks == [] and again.lines == []  # cron stays quiet
    forced = run(p, FakeSession([row()]), check_all=True)
    assert [c.result for c in forced.checks] == ["ok"] and len(events(p, job)) == 1  # same news adds no event


def test_report_file_says_what_was_seen(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    run(p, FakeSession([row()]))
    data = json.loads((p.cfg.path("logs") / "verify_last.json").read_text())
    assert data["exit_code"] == 0 and data["dry_run"] is False and data["timezone"] == "Asia/Kolkata"
    assert data["checked"] == [job.id]
    entry = data["jobs"][job.id]
    assert entry["title"] == TITLE and entry["state"] == "Public" and entry["ok"] is True
    assert entry["seen"] == "Dec 18, 2026 / Published" and entry["action"] == "none"
    assert entry["video_id"] == "vid00000001"
    assert entry["checked_at"] == NOW.isoformat()


def test_a_run_that_checks_nothing_keeps_what_was_last_seen_of_each_job(tmp_path):
    p = new(tmp_path)
    job = job_in(p, slot=NOW - timedelta(hours=1))
    run(p, FakeSession([row()]))
    again = verify.run(p, session_factory=lambda _p: pytest.fail("nothing is due"))  # cron's usual run
    data = json.loads((p.cfg.path("logs") / "verify_last.json").read_text())
    assert again.checks == [] and data["checked"] == [] and "nothing to verify" in data["skipped"]
    assert data["jobs"][job.id]["state"] == "Public"  # the last observation stays
    p.store.update(job.id, status="cancelled")
    verify.run(p, session_factory=lambda _p: pytest.fail("nothing is due"))
    assert json.loads((p.cfg.path("logs") / "verify_last.json").read_text())["jobs"] == {}


def test_scheduled_at_the_right_time_is_ok_and_asked_about_after_the_slot_without_studio(tmp_path):
    clock = Clock(NOW)
    p = new(tmp_path, clock)
    job = job_in(p)
    p.store.update(job.id, video_url="https://youtu.be/vid00000001")  # what the upload records
    report = run(p, FakeSession([scheduled()]))
    assert report.exit_code == 0 and report.checks[0].verdict.recheck_after == SLOT + timedelta(minutes=10)

    asked = []
    verify.run(p, session_factory=no_studio, oembed=asked.append)  # before the slot: nothing is due
    assert asked == []
    clock.dt = SLOT + timedelta(minutes=11)
    after = verify.run(p, session_factory=no_studio, oembed=lambda v: asked.append(v) or 200)
    assert asked == ["vid00000001"] and after.exit_code == 0 and [c.result for c in after.checks] == ["ok"]
    assert p.store.get(job.id).hints[VERIFY_KEY]["state"] == "Public"
    assert events(p, job)[-1] == "public after its slot (oEmbed), as intended"
    assert verify.run(p, session_factory=no_studio, oembed=lambda v: pytest.fail("verified: nothing to ask")).checks == []


def test_not_public_after_the_slot_is_a_problem_for_the_daily_read_and_never_opens_studio(tmp_path, capsys):
    p = new(tmp_path, Clock(SLOT + timedelta(minutes=11)))
    marker = {"ok": True, "state": "Scheduled", "recheck_after": (SLOT + timedelta(minutes=10)).isoformat()}
    job = job_in(p, hints={VERIFY_KEY: marker})
    p.store.update(job.id, video_url="https://youtube.com/shorts/vid00000001")

    assert verify.run(p, session_factory=no_studio, oembed=lambda v: None).exit_code == 0  # no answer: ask again
    assert p.store.get(job.id).hints[VERIFY_KEY] == marker
    report = verify.run(p, session_factory=no_studio, oembed=lambda v: 403)
    assert report.exit_code == 1 and "daily read" in report.checks[0].verdict.problem
    seen = p.store.get(job.id).hints[VERIFY_KEY]
    assert (seen["ok"], seen["state"], seen["via"]) == (False, "NotPublic", "oembed")
    cli.cmd_status(p.cfg, Namespace(all=False))
    assert "is not public after its slot" in capsys.readouterr().out
    assert run(p, FakeSession([]), job_id=job.id).exit_code == 1  # a named look may open Studio
    assert p.store.get(job.id).hints[VERIFY_KEY]["via"] == "oembed"  # and a problem there keeps it out of Studio
    assert verify.run(p, session_factory=no_studio, oembed=lambda v: 200).exit_code == 0  # it went public late
    assert p.store.get(job.id).hints[VERIFY_KEY]["ok"] is True


@pytest.mark.parametrize("date_cell, ok", [("Dec 19, 2026\nScheduled", True), ("Dec 20, 2026\nScheduled", False)])
def test_date_only_row_is_checked_by_day(tmp_path, date_cell, ok):
    p = new(tmp_path)
    job_in(p)
    report = run(p, FakeSession([scheduled(date_cell)]))
    assert report.exit_code == (0 if ok else 1)
    if ok:
        assert "only the date" in report.checks[0].verdict.note


@pytest.mark.parametrize("hints, state, ok", [
    ({"visibility": "unlisted"}, "Unlisted", True),
    ({"visibility": "unlisted"}, "Public", False),  # a video meant to be unlisted must not be public
    ({"visibility": "private"}, "Private", True),
    ({}, "Private", False),
    ({}, "Unlisted", False),
])
def test_visibility_must_match_the_job(tmp_path, hints, state, ok):
    p = new(tmp_path)
    job_in(p, hints=hints)
    report = run(p, FakeSession([row(state=state)]))
    assert report.exit_code == (0 if ok else 1)


def test_a_private_test_upload_is_not_a_problem(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    p.store.update(job.id, hints={**job.hints, UPLOAD_KEY: {"visibility": "private", "draft": True}})
    assert run(p, FakeSession([row(state="Private")])).exit_code == 0


# ---- rows that are not ---------------------------------------------------------------------------


def test_wrong_scheduled_time_is_reported_and_nothing_is_touched(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    session = FakeSession([scheduled("Dec 19, 2026, 7:30 PM\nScheduled")])
    report = run(p, session)
    assert report.exit_code == 1 and session.finished == []
    assert events(p, job)[0].startswith("needs a human: scheduled for 2026-12-19 19:30")
    assert any("PROBLEM" in line for line in report.lines)
    assert p.store.get(job.id).hints[VERIFY_KEY]["ok"] is False  # looked at again on the next run


def test_scheduled_long_after_its_slot_is_a_problem(tmp_path):
    p = new(tmp_path, Clock(SLOT + timedelta(minutes=40)))
    job_in(p)
    report = run(p, FakeSession([scheduled()]))
    assert report.exit_code == 1 and "minutes after its slot" in report.checks[0].verdict.problem


def test_missing_row_is_reported(tmp_path):
    p = new(tmp_path)
    job_in(p)
    session = FakeSession([row("Another video")])
    report = run(p, session)
    assert report.exit_code == 1 and report.checks[0].verdict.state == "NotFound" and session.finished == []


def test_similar_titles_are_not_matches(tmp_path):
    p = new(tmp_path)
    job_in(p)
    rows = [row(TITLE + " (old)", "Draft", ""), row(TITLE.lower(), "Draft", ""), row(TITLE[:-4], "Draft", "")]
    session = FakeSession(rows)
    report = run(p, session)
    assert report.checks[0].verdict.state == "NotFound" and session.finished == []


def test_duplicate_titles_are_ambiguous_and_neither_is_touched(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    rows = [row(state="Public", vid="vid00000001"), row(state="Draft", date_cell="", vid="vid00000002", tab="upload")]
    session = FakeSession(rows)
    report = run(p, session)
    verdict = report.checks[0].verdict
    assert report.exit_code == 1 and verdict.state == "Ambiguous" and session.finished == []
    assert "2 rows share this exact title" in verdict.problem
    assert events(p, job)[0].startswith("needs a human: 2 rows share")


def test_a_job_that_knows_its_video_id_is_judged_on_its_own_row_among_same_titled_ones(tmp_path):
    # a replaced upload: the Private original keeps the title next to the new, scheduled video
    p = new(tmp_path)
    job = job_in(p)
    p.store.update(job.id, video_url="https://youtu.be/vid00000002")
    session = FakeSession([row(state="Private", date_cell="", vid="vid00000001", tab="upload"), scheduled(vid="vid00000002", tab="upload")])
    report = run(p, session)
    verdict = report.checks[0].verdict
    assert report.exit_code == 0 and verdict.ok and verdict.state == "Scheduled" and verdict.row.video_id == "vid00000002"
    assert session.finished == []


def test_a_same_titled_draft_is_not_touched_when_the_job_has_its_own_row(tmp_path):
    p = new(tmp_path)
    job = job_in(p, slot=NOW - timedelta(hours=1))  # the slot has passed: the job's own row says Public
    p.store.update(job.id, video_url="https://youtube.com/shorts/vid00000002")
    session = FakeSession([row(state="Draft", date_cell="", vid="vid00000001", tab="upload"), row(state="Public", vid="vid00000002")])
    report = run(p, session)
    assert report.exit_code == 0 and report.checks[0].verdict.state == "Public"
    assert session.finished == []  # the stray draft is nobody's business


def test_a_video_listed_by_both_tabs_is_one_row(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    p.store.update(job.id, video_url="https://youtube.com/shorts/vid00000001")
    report = run(p, FakeSession([scheduled(vid="vid00000001"), scheduled(vid="vid00000001", tab="upload")]))
    assert report.exit_code == 0 and report.checks[0].verdict.state == "Scheduled"


@pytest.mark.parametrize("url", ["https://youtu.be/vid00000009", "not a url", ""])
def test_a_job_whose_video_id_is_in_none_of_the_same_titled_rows_stays_ambiguous(tmp_path, url):
    p = new(tmp_path)
    job = job_in(p)
    p.store.update(job.id, video_url=url)
    session = FakeSession([row(state="Public", vid="vid00000001"), row(state="Public", vid="vid00000002")])
    report = run(p, session)
    assert report.exit_code == 1 and report.checks[0].verdict.state == "Ambiguous" and session.finished == []


def test_unreadable_state_is_reported(tmp_path):
    p = new(tmp_path)
    job_in(p)
    report = run(p, FakeSession([row(state="", date_cell="")]))
    assert report.exit_code == 1 and report.checks[0].verdict.state == "Unknown"


def test_the_title_comes_from_the_history_when_the_job_folder_is_gone(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    (job.work_dir / "metadata.json").unlink()  # finished jobs' folders get deleted to save space
    report = run(p, FakeSession([row()]))
    assert report.exit_code == 0 and report.checks[0].title == TITLE


# ---- drafts -----------------------------------------------------------------------------------------


def test_a_draft_is_scheduled_when_the_slot_is_20_minutes_or_more_away(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=to_scheduled)
    report = run(p, session)
    (found, visibility, schedule_at), = session.finished
    assert (visibility, schedule_at) == ("public", SLOT) and found.state == "Draft"
    assert report.exit_code == 0 and [c.result for c in report.checks] == ["fixed"]
    assert events(p, job)[0].startswith("finished the draft in Studio as Scheduled for Sat 19 Dec 2026 18:55 IST")
    assert session.scans == 2  # read again after the fix, to see that it took
    assert p.store.get(job.id).status == "done"


@pytest.mark.parametrize("minutes_away, scheduled_for", [(19, None), (20, "slot"), (-90, None)])
def test_a_draft_goes_public_when_the_slot_is_close_or_past(tmp_path, minutes_away, scheduled_for):
    p = new(tmp_path)
    job_in(p, slot=NOW + timedelta(minutes=minutes_away))
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=to_public)
    report = run(p, session)
    (_, visibility, schedule_at), = session.finished
    assert visibility == "public" and (schedule_at is not None) == (scheduled_for == "slot")


def test_a_draft_of_a_private_job_is_finished_as_private(tmp_path):
    p = new(tmp_path)
    job_in(p, hints={"visibility": "private"})
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=lambda *a: row(state="Private"))
    report = run(p, session)
    assert [(v, s) for _, v, s in session.finished] == [("private", None)] and report.exit_code == 0


def test_a_draft_that_stays_a_draft_is_a_problem_and_is_tried_a_limited_number_of_times(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    session = FakeSession([row(state="Draft", date_cell="")], confirms=False)
    for attempt in (1, 2, 3):
        report = run(p, session)
        assert report.exit_code == 1 and len(session.finished) == attempt
        assert p.store.get(job.id).hints[VERIFY_KEY]["fix_attempts"] == attempt
    gave_up = run(p, session)
    assert len(session.finished) == 3 and "gave up finishing the draft after 3 attempts" in gave_up.checks[0].action
    named = run(p, session, job_id=job.id)  # a person naming the job gets another try
    assert len(session.finished) == 4 and "did not confirm" in named.checks[0].action


def test_a_fix_that_lies_is_caught_by_reading_the_list_again(tmp_path):
    p = new(tmp_path)
    job_in(p)
    # the click "worked" as far as the page says, but the row did not change
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=lambda found, *a: found)
    report = run(p, session)
    assert report.exit_code == 1 and report.checks[0].verdict.state == "Draft"


def test_what_verify_finishes_a_draft_as_is_what_it_then_expects(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    # the upload published straight away (no schedule was recorded) but the draft's slot is still far off
    p.store.update(job.id, hints={**job.hints, UPLOAD_KEY: {"visibility": "public"}})
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=to_scheduled)
    report = run(p, session)
    assert report.exit_code == 0 and report.checks[0].result == "fixed"


def test_dry_run_reports_a_draft_and_changes_nothing(tmp_path):
    p = new(tmp_path)
    job = job_in(p)
    before = (p.store.get(job.id).hints, len(p.store.events(job.id)))
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=to_scheduled)
    report = run(p, session, dry_run=True)
    assert report.exit_code == 1 and session.finished == [] and session.scans == 1
    assert "would finish the draft as Scheduled for Sat 19 Dec 2026 18:55 IST" in report.checks[0].action
    assert (p.store.get(job.id).hints, len(p.store.events(job.id))) == before
    data = json.loads((p.cfg.path("logs") / "verify_last.json").read_text())
    assert data["dry_run"] is True and data["jobs"][job.id]["state"] == "Draft"


def test_dry_run_looks_at_jobs_that_already_verified_fine(tmp_path):
    p = new(tmp_path)
    job_in(p, slot=NOW - timedelta(hours=1))
    assert run(p, FakeSession([row()])).exit_code == 0
    session = FakeSession([row(state="Private")])  # somebody changed it since
    report = run(p, session, dry_run=True)
    assert session.scans == 1 and report.exit_code == 1 and report.checks[0].verdict.state == "Private"


# ---- jobs that may be in Studio although they are not done ---------------------------------------------


def flagged(p, how, **kw):
    job = job_in(p, status="failed", **kw)
    return p.store.update(job.id, last_error="upload not confirmed", hints={**job.hints, UPLOAD_KEY: {
        "visibility": "public", "schedule_at": SLOT.isoformat(), "possibly_uploaded": how}})


def test_an_unconfirmed_upload_has_its_draft_finished_and_the_job_becomes_done(tmp_path):
    p = new(tmp_path)
    job = flagged(p, "unconfirmed")
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=to_scheduled)
    report = run(p, session)
    assert report.exit_code == 0 and len(session.finished) == 1
    done = p.store.get(job.id)
    assert done.status == "done" and done.last_error is None
    assert done.video_url == "https://youtube.com/shorts/vid00000001"
    assert "possibly_uploaded" not in done.hints[UPLOAD_KEY]


def test_an_interrupted_uploads_draft_is_reported_but_never_finished(tmp_path):
    p = new(tmp_path)
    job = flagged(p, "interrupted")
    session = FakeSession([row(state="Draft", date_cell="")], finish_to=to_scheduled)
    report = run(p, session)
    assert report.exit_code == 1 and session.finished == []
    assert "details may be incomplete" in report.checks[0].action
    assert p.store.get(job.id).status == "failed"


def test_a_failed_job_that_is_live_in_studio_is_adopted(tmp_path):
    p = new(tmp_path)
    job = flagged(p, "interrupted")
    report = run(p, FakeSession([row()]))
    assert report.exit_code == 0 and [c.result for c in report.checks] == ["adopted"]
    assert p.store.get(job.id).status == "done" and events(p, job)[0].endswith("the job is marked done")


def test_a_failed_job_without_a_flag_is_left_alone_unless_named(tmp_path):
    p = new(tmp_path)
    job = job_in(p, status="failed")
    calls = []
    assert verify.run(p, session_factory=lambda _p: calls.append(1)).checks == [] and calls == []
    report = run(p, FakeSession([row()]), job_id=job.id)  # looked at, reported, but not adopted
    assert report.exit_code == 0 and p.store.get(job.id).status == "failed"


def test_a_job_that_is_not_uploaded_has_nothing_to_verify(tmp_path):
    p = new(tmp_path)
    job = job_in(p, status="ready")
    report = verify.run(p, job_id=job.id, session_factory=lambda _p: pytest.fail("no browser"))
    assert report.exit_code == 0 and "nothing to verify" in report.lines[0]


# ---- signed out, incomplete lists, the lock ----------------------------------------------------------------


def test_signed_out_sets_the_login_flag_and_exits_2(tmp_path):
    p = new(tmp_path)
    job = job_in(p)

    class SignedOut(FakeSession):
        def scan(self):
            raise uploader_mod.NeedsLogin("YouTube is signed out in the automation profile; run `ytauto login`")

    report = run(p, SignedOut([]))
    assert report.exit_code == 2 and p.needs_login_flag.exists()
    assert events(p, job) == [] and p.store.get(job.id).status == "done"
    again = verify.run(p, session_factory=lambda _p: pytest.fail("signed out: no browser"))  # the flag is the gate
    assert again.exit_code == 2


def test_an_incomplete_list_is_said_so(tmp_path):
    p = new(tmp_path)
    job_in(p)
    report = run(p, FakeSession([row("Another video")], gaps=["upload tab: the list showed no rows"]))
    assert report.exit_code == 1 and "may be incomplete" in report.checks[0].verdict.note


def test_a_crash_in_the_browser_is_a_report_not_a_traceback(tmp_path):
    p = new(tmp_path)
    job_in(p)

    class Broken(FakeSession):
        def scan(self):
            raise RuntimeError("Chrome fell over")

    report = run(p, Broken([]))
    assert report.exit_code == 1 and "Chrome fell over" in report.error


def test_verify_waits_its_turn_behind_the_tick_quietly(tmp_path, capsys):
    p = new(tmp_path)
    job_in(p)
    cfg = p.cfg
    with single_instance(lock_path(cfg)):  # a tick (or an upload) is running
        code = cli.cmd_verify(cfg, Namespace(job=None, dry_run=False, all=False))
    assert code == 0 and capsys.readouterr().out == ""
    assert not (cfg.path("logs") / "verify_last.json").exists()


def test_unknown_job_is_an_error_but_not_the_signed_out_code(tmp_path, capsys):
    p = new(tmp_path)
    assert cli.cmd_verify(p.cfg, Namespace(job="nope", dry_run=False, all=False)) == 1
    assert "no unique job" in capsys.readouterr().out
