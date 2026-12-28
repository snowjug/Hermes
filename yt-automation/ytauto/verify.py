"""`ytauto verify`: check in YouTube Studio that every uploaded video is what its job asked for.

The robot's own "done" proved nothing once: a final click that Studio never confirmed left a Draft behind
while the job said "scheduled". This module reads Studio's Content list (read-only), finds each job's row by
its exact title and compares the row with what the job intended. The only thing it ever changes is a Draft,
which it finishes through Review and publish. A wrong time, a wrong visibility, a missing row or two rows with
the same title are reported for a human and left alone (unless the job already knows its own video id: it is then
judged on the row that carries it). It never uploads and never deletes. The one look after a video's slot does not
open Studio: YouTube's public oEmbed endpoint answers it.

The decisions (`judge`, `plan_finish`, `intent_for`) are plain functions; the browser sits behind `Session`,
so most of this is tested without Chrome. With `upload_method: api` the rows come from the YouTube Data API
(youtube_api.VerifySession) instead of Studio.
"""

from __future__ import annotations

import json
import logging
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Callable, Protocol
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import urlopen
from zoneinfo import ZoneInfo

from . import scheduling, studio, uploader as uploader_mod, youtube_api
from .config import Config
from .db import Job, from_iso, to_iso
from .notify import notify
from .pipeline import UPLOAD_KEY, VERIFY_KEY, Pipeline, possibly_uploaded, upload_info

log = logging.getLogger(__name__)

REPORT_NAME = "verify_last.json"  # in the logs folder: what the last run saw and did, per job


@dataclass(frozen=True)
class Settings:
    list_timeout_ms: int
    max_pages: int
    max_fix_attempts: int
    tolerance: timedelta  # how far a Scheduled time may be from the job's slot
    slot_grace: timedelta  # a row still Scheduled this long after its slot is a problem
    recheck_after: timedelta  # this long after its slot, a right Scheduled one is checked on the public oEmbed
    budget: timedelta

    @classmethod
    def from_config(cls, cfg: Config) -> "Settings":
        raw = cfg.raw["verify"]
        return cls(
            list_timeout_ms=int(float(raw["list_timeout_seconds"]) * 1000),
            max_pages=int(raw["max_pages"]),
            max_fix_attempts=int(raw["max_fix_attempts"]),
            tolerance=timedelta(minutes=float(raw["time_tolerance_minutes"])),
            slot_grace=timedelta(minutes=float(raw["slot_grace_minutes"])),
            recheck_after=timedelta(minutes=float(raw["recheck_after_slot_minutes"])),
            budget=timedelta(minutes=float(raw["max_minutes"])),
        )


# ---- what a job intended ------------------------------------------------------------------


@dataclass(frozen=True)
class Intent:
    visibility: str  # what the video should be once it is out: public | unlisted | private
    schedule_at: datetime | None  # UTC: until then a public video should read Scheduled
    slot: datetime | None  # the job's publish time: where a draft finished by verify is scheduled to

    def describe(self, fmt: Callable[[datetime | None], str]) -> str:
        if self.visibility != "public":
            return self.visibility
        return f"public, scheduled for {fmt(self.schedule_at)}" if self.schedule_at else "public"


def intent_for(job: Job, cfg: Config) -> Intent:
    """What the upload asked Studio for (recorded when it started), else what config and hints imply."""
    info = upload_info(job)
    if "visibility" in info:
        visibility = str(info["visibility"]).lower()
        schedule_at = from_iso(info.get("schedule_at"))
    else:
        visibility = str(job.hints.get("visibility") or cfg.publish["visibility"]).lower()
        schedule_at = job.publish_at if visibility == "public" else None
    return Intent(visibility, schedule_at, job.publish_at if visibility == "public" else None)


def plan_finish(intent: Intent, now: datetime) -> tuple[str, datetime | None]:
    """How to finish a Draft: (visibility, schedule_at). A public video whose slot is at least 20 minutes away
    is scheduled for it (the shortest lead Studio accepts); otherwise it goes public now."""
    if intent.visibility != "public":
        return intent.visibility, None
    if intent.slot is not None and intent.slot - now >= scheduling.MIN_SCHEDULE_LEAD:
        return "public", intent.slot
    return "public", None


# ---- what Studio shows, judged --------------------------------------------------------------


@dataclass
class Verdict:
    state: str  # Draft | Private | Unlisted | Public | Scheduled | NotFound | Ambiguous | Unknown
    ok: bool = False
    problem: str = ""
    note: str = ""
    row: studio.Row | None = None
    finishable: bool = False  # a lone Draft row: finishing it is possible (the job decides if it is allowed)
    recheck_after: datetime | None = None  # a right Scheduled row: look again once its slot has passed

    @property
    def seen(self) -> str:
        return self.row.date_text if self.row else ""


def judge(matches: list[studio.Row], intent: Intent, now: datetime, tz: ZoneInfo, st: Settings,
          fmt: Callable[[datetime | None], str]) -> Verdict:
    """Compare the rows that carry the job's exact title with what the job intended."""
    if not matches:
        return Verdict("NotFound", problem="no row with this exact title in Studio's Content list")
    if len(matches) > 1:
        shown = "; ".join(f"{m.tab} tab: {m.label()}" for m in matches)
        return Verdict("Ambiguous", problem=f"{len(matches)} rows share this exact title ({shown}); touching none of "
                                            "them. Delete or rename the extra ones in Studio")
    row = matches[0]
    verdict = Verdict(row.state, row=row)
    if row.state == "Draft":
        verdict.problem, verdict.finishable = "still a draft: it never went live", True
    elif row.state == "Unknown":
        verdict.problem = f"could not tell the state from the row: {row.text!r}"
    elif row.state == "Scheduled":
        _judge_scheduled(verdict, row, intent, now, tz, st, fmt)
    elif row.state.lower() == intent.visibility:
        verdict.ok = True
        if row.state == "Public" and intent.schedule_at and now < intent.schedule_at - st.tolerance:
            verdict.note = f"already public, ahead of its slot ({fmt(intent.schedule_at)})"
    else:
        verdict.problem = f"shows {row.state} but the job wants {intent.describe(fmt)}"
    return verdict


def _judge_scheduled(verdict: Verdict, row: studio.Row, intent: Intent, now: datetime, tz: ZoneInfo, st: Settings,
                     fmt: Callable[[datetime | None], str]) -> None:
    expected = intent.schedule_at
    if intent.visibility != "public" or expected is None:
        verdict.problem = f"shows Scheduled but the job wants {intent.describe(fmt)}"
    elif row.seen is None:
        verdict.problem = f"shows Scheduled but no date could be read from {row.date_text!r}"
    elif not studio.seen_matches(row.seen, expected, tz, st.tolerance):
        verdict.problem = f"scheduled for {row.seen.describe()} but the job's slot is {fmt(expected)}"
    elif now > expected + st.slot_grace:
        verdict.problem = f"still Scheduled {int((now - expected).total_seconds() // 60)} minutes after its slot"
    else:
        verdict.ok = True
        verdict.recheck_after = expected + st.recheck_after
        if row.seen.clock is None:
            verdict.note = "the list shows only the date, so the time was not checked"


# ---- the browser, behind a small interface ----------------------------------------------------


@dataclass
class Scan:
    rows: list[studio.Row]
    gaps: list[str] = field(default_factory=list)  # why the list may be incomplete


class Session(Protocol):
    def __enter__(self) -> "Session": ...

    def __exit__(self, *exc) -> None: ...

    def scan(self) -> Scan: ...

    def finish(self, row: studio.Row, visibility: str, schedule_at: datetime | None, shots: Path) -> str: ...


class BrowserSession:
    """Studio in the automation profile's Chrome, launched exactly like an upload's."""

    def __init__(self, pipeline: Pipeline, deadline: float | None = None):
        self.cfg = pipeline.cfg
        self.st = Settings.from_config(self.cfg)
        self.deadline = deadline
        self.channel: str | None = None

    def __enter__(self) -> "BrowserSession":
        from playwright.sync_api import sync_playwright

        self._pw = sync_playwright().start()
        try:
            self.ctx = uploader_mod._launch(self._pw, self.cfg.uploader, self.cfg.path("browser_profile"), self.cfg.tz)
        except BaseException:
            self._pw.stop()
            raise
        self.ctx.set_default_timeout(int(self.cfg.uploader["step_timeout_seconds"]) * 1000)
        self.page = self.ctx.pages[0] if self.ctx.pages else self.ctx.new_page()
        return self

    def __exit__(self, *exc) -> None:
        for close in (self.ctx.close, self._pw.stop):
            try:
                close()
            except Exception:  # noqa: BLE001 - never mask the real error
                pass

    def _today(self):
        return datetime.now(self.cfg.tz).date()

    def scan(self) -> Scan:
        try:
            # the channel first: on the wrong one, the list is another channel's and nothing in it is ours to judge
            self.channel = (self.channel or uploader_mod.ensure_channel(self.page, self.cfg.uploader)
                            or uploader_mod.studio_channel_id(self.page))
            rows: list[studio.Row] = []
            gaps: list[str] = []
            for tab in uploader_mod.CONTENT_TABS:
                got, why = uploader_mod.scan_content_tab(
                    self.page, self.channel, tab, today=self._today(), timeout_ms=self.st.list_timeout_ms,
                    max_pages=self.st.max_pages, shots=self.cfg.path("logs"), deadline=self.deadline)
                rows += got
                if why:
                    gaps.append(f"{tab} tab: {why}")
            return Scan(rows, gaps)
        except uploader_mod.NeedsLogin:
            raise
        except Exception:
            uploader_mod._shot(self.page, self.cfg.path("logs"), "verify-failed")
            raise

    def finish(self, row: studio.Row, visibility: str, schedule_at: datetime | None, shots: Path) -> str:
        row_loc = uploader_mod.locate_row(self.page, self.channel, row, today=self._today(),
                                          timeout_ms=self.st.list_timeout_ms)
        return uploader_mod.finish_draft(self.page, row_loc, shots=shots, cfg=self.cfg.uploader, tz=self.cfg.tz,
                                         visibility=visibility, schedule_at=schedule_at)


# ---- one run ------------------------------------------------------------------------------------


@dataclass
class Check:
    job: Job
    title: str | None
    intent: Intent
    explicit: bool  # named with --job: the fix-attempt cap does not apply
    can_finish: bool  # a Draft may be finished: the robot clicked the final button (done / unconfirmed)
    can_adopt: bool  # the job is not done only because the upload was cut short or unconfirmed
    attempts: int = 0  # fix attempts made so far (this run included)
    tried: bool = False  # a fix was attempted in this run
    via: str = "studio"  # "oembed": the look after the slot, answered without Studio
    verdict: Verdict = field(default_factory=lambda: Verdict("NotChecked"))
    action: str = "none"
    fix_error: str = ""
    result: str = "skipped"  # ok | fixed | adopted | problem | skipped (never reached Studio)


@dataclass
class Report:
    started: datetime
    dry_run: bool
    tz: str
    checks: list[Check] = field(default_factory=list)
    gaps: list[str] = field(default_factory=list)
    signed_out: bool = False
    error: str = ""
    skipped: str = ""
    lines: list[str] = field(default_factory=list)

    @property
    def exit_code(self) -> int:
        if self.signed_out:
            return 2
        if self.error or any(c.result == "problem" for c in self.checks):
            return 1
        return 0


def _title_of(job: Job, store=None) -> str | None:
    """The title the upload typed: metadata.json, or (when the job folder is gone) what the history recorded."""
    try:
        return str(json.loads((job.work_dir / "metadata.json").read_text(encoding="utf-8"))["title"])
    except (OSError, ValueError, KeyError):
        pass
    if store is not None:
        for event in reversed(store.events(job.id)):
            for prefix in ("metadata supplied: ", "metadata ready: "):
                if event["message"].startswith(prefix):
                    return event["message"][len(prefix):]
    return None


def _after_slot(job: Job, now: datetime) -> bool:
    """Only the look after its slot is due: the public oEmbed answers it, never a Studio session."""
    marker = job.hints.get(VERIFY_KEY) or {}
    if marker.get("via") == "oembed":
        return not marker.get("ok")  # not public at the last look: ask again, it costs nothing
    if not (marker.get("ok") and marker.get("state") == "Scheduled"):
        return False
    after = from_iso(marker.get("recheck_after"))
    return (after is None or now >= after) and (job.publish_at is None or now >= job.publish_at)


def oembed_status(vid: str) -> int | None:
    """The HTTP status of YouTube's public oEmbed endpoint for a video (no sign-in, no Studio); None without an answer."""
    url = "https://www.youtube.com/oembed?format=json&url=" + quote(f"https://www.youtube.com/watch?v={vid}", safe="")
    try:
        with urlopen(url, timeout=20) as resp:
            return resp.status
    except HTTPError as exc:
        return exc.code
    except OSError:  # no network, a timeout, a reset connection
        return None


def _check_public(pipeline: Pipeline, job: Job, ask: Callable[[str], int | None]) -> Check | None:
    """200 = public; another client-error answer = not public, a problem for the daily read; no real answer
    (network, 408, 429, 5xx) = None, and the next run asks again."""
    try:
        status = ask(uploader_mod.video_id(job.video_url or ""))
    except ValueError:
        status = 0  # no video id to ask about: that needs a person too
    if status is None or status in (408, 429) or status >= 500:
        log.warning("verify %s: no answer from oEmbed (%s); the next run asks again", job.id, status)
        return None
    c = Check(job=job, title=_title_of(job, pipeline.store), intent=intent_for(job, pipeline.cfg), explicit=False,
              can_finish=False, can_adopt=False, via="oembed")
    if status == 200:
        c.verdict = Verdict("Public", ok=True)
    else:
        why = f"oEmbed answered {status}" if status else "the job has no video URL"
        c.verdict = Verdict("NotPublic", problem=f"not public after its slot ({why}): look at it in Studio at the "
                                                 "daily read")
    return c


def _due(job: Job, now: datetime) -> bool:
    """Whether an automatic run must look at the job in Studio: until it has verified fine. The look after a
    Scheduled one's slot is not a Studio look (see _after_slot)."""
    marker = job.hints.get(VERIFY_KEY) or {}
    return not marker.get("ok") and marker.get("via") != "oembed"


def _select(pipeline: Pipeline, job_id: str | None, check_all: bool, now: datetime) -> tuple[list[Check], str]:
    """The jobs to look at, and (when none) why. Done jobs, plus failed or interrupted ones that may already be
    in Studio. A named job is always looked at; otherwise only jobs not yet verified fine (or `check_all`)."""
    store, cfg = pipeline.store, pipeline.cfg
    if job_id:
        jobs = [store.get(job_id)]
        if jobs[0].status not in ("done", "uploading", "failed"):
            return [], f"job {jobs[0].id} is {jobs[0].status}: not uploaded, nothing to verify"
    else:
        jobs = store.list(("done",)) + [j for j in store.list(("uploading", "failed"))
                                        if possibly_uploaded(j) or j.status == "uploading"]
    checks = []
    for job in jobs:
        if not job_id and not check_all and not _due(job, now):
            continue
        checks.append(Check(
            job=job, title=_title_of(job, store), intent=intent_for(job, cfg), explicit=bool(job_id),
            can_finish=job.status == "done" or possibly_uploaded(job) == "unconfirmed",
            can_adopt=job.status != "done" and (bool(possibly_uploaded(job)) or job.status == "uploading"),
            attempts=int((job.hints.get(VERIFY_KEY) or {}).get("fix_attempts") or 0)))
    return checks, "" if checks else "nothing to verify: every uploaded job has already verified fine"


def own_rows(matches: list[studio.Row], job: Job) -> list[studio.Row]:
    """Rows that carry the job's exact title: when several do (a same-titled sibling, e.g. the Private original of a
    replaced upload) and the job already knows its own video id, its row is the one with that id; the others are
    not its business. Without an id (or when the id is in none of the rows) every row stays a match. A video listed
    twice (both tabs) is one row."""
    listed: set[str] = set()
    unique: list[studio.Row] = []
    for m in matches:
        if not (m.video_id and m.video_id in listed):
            unique.append(m)
            listed.add(m.video_id)
    matches = unique
    if len(matches) < 2 or not job.video_url:
        return matches
    try:
        vid = uploader_mod.video_id(job.video_url)
    except ValueError:
        return matches
    own = [m for m in matches if m.video_id == vid]
    return own if len(own) == 1 else matches


def _judge_all(pipeline: Pipeline, checks: list[Check], scan: Scan, st: Settings) -> None:
    now, tz = pipeline.now(), pipeline.cfg.tz
    for c in checks:
        if c.title is None:
            c.verdict = Verdict("NotFound", problem="the job has no metadata.json title to match against")
            continue
        c.verdict = judge(own_rows(studio.rows_titled(scan.rows, c.title), c.job), c.intent, now, tz, st, pipeline.fmt)
        if scan.gaps:
            c.verdict.note = "; ".join(filter(None, [c.verdict.note,
                                                     f"the list may be incomplete ({'; '.join(scan.gaps)})"]))


def _plan_text(pipeline: Pipeline, plan: tuple[str, datetime | None]) -> str:
    visibility, schedule_at = plan
    return f"Scheduled for {pipeline.fmt(schedule_at)}" if schedule_at else f"{visibility.capitalize()} now"


def _finish_draft(pipeline: Pipeline, session: Session, c: Check) -> None:
    plan = plan_finish(c.intent, pipeline.now())
    what = _plan_text(pipeline, plan)
    c.attempts += 1
    c.tried = True
    if plan[0] == "public":
        c.intent = Intent("public", plan[1], c.intent.slot)  # what the draft is now finished as is what to expect
    log.info("job %s: finishing its draft in Studio (%s)", c.job.id, what)
    try:
        confirmed = session.finish(c.verdict.row, plan[0], plan[1], c.job.work_dir)
        c.action = f"finished the draft in Studio as {what} ({confirmed})"
    except uploader_mod.NeedsLogin:
        raise
    except uploader_mod.UploadUnconfirmed as exc:
        c.action = f"tried to finish the draft as {what}; Studio did not confirm the click"
        c.fix_error = str(exc)
    except Exception as exc:  # noqa: BLE001 - a failed fix is a report, not a crash
        c.action = f"tried to finish the draft as {what}; it failed"
        c.fix_error = str(exc)
    if c.fix_error:
        log.warning("job %s: %s: %s", c.job.id, c.action, c.fix_error)


def _check_studio(pipeline: Pipeline, session: Session, checks: list[Check], st: Settings, dry_run: bool,
                  report: Report, deadline: float) -> None:
    scan = session.scan()
    report.gaps = scan.gaps
    if getattr(session, "name", "") == "api":
        for c in checks:
            c.via = "api"
    _judge_all(pipeline, checks, scan, st)
    for c in checks:
        if not c.verdict.finishable:
            continue
        if not c.can_finish:
            c.action = ("a draft left by an interrupted upload: its details may be incomplete, so it is not "
                        "finished automatically. Finish or delete it in Studio, then `ytauto retry`")
        elif dry_run:
            plan = plan_finish(c.intent, pipeline.now())
            c.action = f"dry run: would finish the draft as {_plan_text(pipeline, plan)}"
        elif c.attempts >= st.max_fix_attempts and not c.explicit:
            c.action = (f"gave up finishing the draft after {c.attempts} attempts; look at it in Studio, or run "
                        f"`ytauto verify --job {c.job.id}` to try again")
        else:
            if time.monotonic() > deadline:
                raise TimeoutError("verify ran out of its time budget")
            _finish_draft(pipeline, session, c)
            scan = session.scan()  # the list moved: read it again, and judge every job against the fresh rows
            report.gaps = scan.gaps
            _judge_all(pipeline, checks, scan, st)


def _settle(c: Check) -> None:
    if not c.verdict.ok:
        c.result = "problem"
    elif c.tried:
        c.result = "fixed"
    else:
        c.result = "adopted" if c.can_adopt else "ok"


def _message(c: Check) -> str:
    v = c.verdict
    if c.via == "oembed" and v.ok:
        return "public after its slot (oEmbed), as intended"
    seen = f" {v.seen}" if v.seen else ""
    note = f" ({v.note})" if v.note else ""
    where = "on the API" if c.via == "api" else "in Studio"
    if c.result == "fixed":
        return f"{c.action}; Studio now shows {v.state}{seen}{note}"
    if c.result == "adopted":
        return f"found {where} as {v.state}{seen}{note}; the job is marked done"
    if c.result == "ok":
        return f"checked {where}: {v.state}{seen}, as intended{note}"
    extra = f"; {c.action}" if c.action != "none" else ""
    return f"needs a human: {v.problem}{extra}"


def _record(pipeline: Pipeline, c: Check, now: datetime) -> None:
    """Write what the run found into the job: its marker, its event log and, for a job that was only
    failed or interrupted, done."""
    store, job, v = pipeline.store, c.job, c.verdict
    message = _message(c)
    marker = {"ok": v.ok, "state": v.state, "at": to_iso(now), "fix_attempts": c.attempts,
              "recheck_after": to_iso(v.recheck_after)}
    # once oEmbed has answered for a job, automatic runs stay out of Studio for it until a named look finds it fine
    if c.via == "oembed" or (not v.ok and (job.hints.get(VERIFY_KEY) or {}).get("via") == "oembed"):
        marker["via"] = "oembed"
    hints = {**job.hints, VERIFY_KEY: {k: x for k, x in marker.items() if x is not None}}
    changes: dict = {}
    if v.ok and job.status != "done" and c.can_adopt:
        row = v.row
        url = job.video_url
        if row and row.video_id:
            url = (f"https://youtube.com/shorts/{row.video_id}" if row.tab == "short"
                   else f"https://youtu.be/{row.video_id}")
        hints[UPLOAD_KEY] = {k: x for k, x in upload_info(job).items() if k != "possibly_uploaded"}
        changes = dict(status="done", video_url=url, attempts=0, last_error=None, next_attempt_at=None)
    store.update(job.id, hints=hints, **changes)
    last = [ev["message"] for ev in store.events(job.id) if ev["status"] == "verify"][-1:]
    if last != [message]:  # a run that finds nothing new adds nothing to the history
        store.log(job.id, "verify", message)
        if c.result in ("fixed", "problem", "adopted"):
            notify(pipeline.cfg.notify, "YouTube verify", f"{c.title or job.source_name}\n{message}")


def _line(c: Check) -> list[str]:
    v = c.verdict
    tag = {"ok": "OK", "fixed": "FIXED", "adopted": "ADOPTED", "problem": "PROBLEM", "skipped": "SKIPPED"}[c.result]
    shown = f"{v.state}{' ' + v.seen if v.seen else ''}"
    lines = [f"{c.job.id}  {tag:<8} {shown:<34} {c.title or c.job.source_name}"]
    if c.result == "problem":
        lines.append(f"{'':>19}{v.problem}")
    if c.action != "none":
        lines.append(f"{'':>19}{c.action}")
    if c.fix_error:
        lines.append(f"{'':>19}{c.fix_error[:300]}")
    if v.note and c.result != "problem":
        lines.append(f"{'':>19}note: {v.note}")
    return lines


def _job_report(pipeline: Pipeline, c: Check, checked_at: datetime) -> dict:
    v = c.verdict
    return {
        "title": c.title,
        "job_status": c.job.status,
        "state": v.state,
        "seen": v.seen or None,
        "seen_parsed": v.row.seen.describe() if v.row and v.row.seen else None,
        "tab": v.row.tab if v.row else None,
        "video_id": v.row.video_id if v.row else None,
        "expected": c.intent.describe(pipeline.fmt),
        "ok": v.ok,
        "result": c.result,
        "problem": v.problem or None,
        "note": v.note or None,
        "action": c.action,
        "fix_error": c.fix_error or None,
        "checked_at": to_iso(checked_at),
    }


def _previous_jobs(pipeline: Pipeline, path: Path) -> dict:
    """What the last run knew about each job that still exists: a run that checks nothing keeps it."""
    try:
        previous = json.loads(path.read_text(encoding="utf-8"))["jobs"]
    except (OSError, ValueError, KeyError, TypeError):
        return {}
    kept = {}
    for job_id, entry in previous.items():
        try:
            if pipeline.store.get(job_id).status in ("done", "uploading", "failed"):
                kept[job_id] = entry
        except KeyError:
            continue
    return kept


def write_report(pipeline: Pipeline, report: Report, finished: datetime) -> Path:
    """logs/verify_last.json: how the last run went, and for every job the latest thing seen in Studio."""
    path = pipeline.cfg.path("logs") / REPORT_NAME
    jobs = _previous_jobs(pipeline, path)
    jobs.update({c.job.id: _job_report(pipeline, c, report.started) for c in report.checks if c.result != "skipped"})
    payload = {
        "started_at": to_iso(report.started),
        "finished_at": to_iso(finished),
        "dry_run": report.dry_run,
        "timezone": report.tz,
        "exit_code": report.exit_code,
        "signed_out": report.signed_out,
        "error": report.error or None,
        "skipped": report.skipped or None,
        "list_gaps": report.gaps,
        "checked": [c.job.id for c in report.checks if c.result != "skipped"],
        "jobs": jobs,
    }
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, path)
    return path


def run(pipeline: Pipeline, *, job_id: str | None = None, dry_run: bool = False, check_all: bool = False,
        session_factory: Callable[[Pipeline], Session] | None = None,
        oembed: Callable[[str], int | None] | None = None) -> Report:
    """Verify the uploaded jobs against Studio (after a slot: against the public oEmbed, without Studio). The caller
    holds the lock (the same one the tick takes).

    Exit code of the report: 0 all as intended, 1 something needs a human, 2 signed out.
    `dry_run` reads and reports but never changes Studio or the job database; it looks at every uploaded job,
    verified or not, as that is what asking for one means."""
    cfg, st = pipeline.cfg, Settings.from_config(pipeline.cfg)
    started = pipeline.now()
    report = Report(started=started, dry_run=dry_run, tz=str(cfg.tz.key))
    check_all = check_all or dry_run
    explicit = bool(job_id or check_all)  # a person asked: say so even when there is nothing to do
    public: list[Check] = []  # answered by oEmbed

    def finish() -> Report:
        report.checks += public
        write_report(pipeline, report, pipeline.now())
        report.lines += [line for c in report.checks for line in _line(c)]
        if report.error:
            report.lines.append(f"verify: {report.error}")
        elif report.skipped and explicit:
            report.lines.append(report.skipped)
        return report

    if not explicit:  # the looks after the slots need neither the sign-in nor Studio
        for job in pipeline.store.list(("done",)):
            if _after_slot(job, started) and (c := _check_public(pipeline, job, oembed or oembed_status)):
                _settle(c)
                _record(pipeline, c, pipeline.now())
                log.log(logging.INFO if c.result == "ok" else logging.WARNING, "verify %s: %s", c.job.id, _message(c))
                public.append(c)

    if pipeline.needs_login_flag.exists():
        report.signed_out = True
        report.error = f"YouTube is signed out (NEEDS_LOGIN is set): run `{pipeline.login_command}`"
        log.warning("verify skipped: %s", report.error)
        return finish()

    report.checks, report.skipped = _select(pipeline, job_id, check_all, started)
    if not report.checks:
        log.info("verify: %s", report.skipped)
        return finish()

    deadline = time.monotonic() + st.budget.total_seconds()
    if session_factory:
        factory = session_factory
    elif pipeline.uses_api:
        factory = youtube_api.VerifySession
    else:
        factory = lambda p: BrowserSession(p, deadline)  # noqa: E731
    try:
        with factory(pipeline) as session:
            _check_studio(pipeline, session, report.checks, st, dry_run, report, deadline)
    except uploader_mod.NeedsLogin as exc:
        pipeline.set_needs_login(str(exc))
        report.signed_out = True
        report.error = str(exc)
        log.warning("verify: %s", exc)
        return finish()
    except Exception as exc:  # noqa: BLE001 - report it; the next run tries again
        log.exception("verify failed")
        report.error = f"{type(exc).__name__}: {(str(exc).splitlines() or [''])[0][:300]}"
        return finish()

    now = pipeline.now()
    for c in report.checks:
        _settle(c)
        if not dry_run:
            _record(pipeline, c, now)
        log.log(logging.INFO if c.result != "problem" else logging.WARNING, "verify %s: %s", c.job.id, _message(c))
    log.info("verify finished: %d checked, %d problem(s)%s", len(report.checks),
             sum(c.result == "problem" for c in report.checks), " (dry run)" if dry_run else "")
    return finish()
