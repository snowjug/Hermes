"""The pipeline: ingest -> transcribe -> write metadata -> upload, one idempotent `tick` at a time.

A job flagged for Instagram is also posted there as a Reel at its publish time (Instagram's web
composer cannot schedule, so this happens in the first tick after the slot).

Anything can trigger `tick` (Hermes cron, Windows Task Scheduler, a person). A lock file keeps
ticks from overlapping, and all state lives in SQLite, so a crashed or skipped tick loses nothing.
"""

from __future__ import annotations

import json
import logging
import os
import shutil
import signal
import sys
import threading
from contextlib import contextmanager, suppress
from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from typing import Callable, Iterator
from zoneinfo import ZoneInfo

import yaml

from . import instagram as instagram_mod
from . import metadata as metadata_mod
from . import scheduling, transcribe as transcribe_mod, uploader as uploader_mod
from . import youtube_api as api_mod
from .config import VIDEO_EXTENSIONS, Config
from .db import Job, Reel, Store, to_iso, utcnow
from .notify import notify

log = logging.getLogger(__name__)

STABLE_AFTER = timedelta(seconds=30)  # ignore inbox files modified more recently (still copying)
LATE_GRACE = timedelta(hours=3)  # a slot missed by more than this is moved to the next free slot
PREPARE_PER_TICK = 2
REEL_CAPTION = "instagram_caption.txt"  # in the job folder; edit it before the Reel posts

# Bookkeeping the pipeline keeps in a job's hints (the underscore marks them as not the user's):
#   _upload: what the upload asked Studio for ("visibility", "schedule_at", "draft") and, once the video may
#            already be in Studio but the job is not done, "possibly_uploaded": "unconfirmed" (the final click
#            was never confirmed; the draft is complete) or "interrupted" (the tick died mid-upload).
#   _verify: what the last `ytauto verify` saw (see verify.py).
UPLOAD_KEY = "_upload"
VERIFY_KEY = "_verify"


def upload_info(job: Job) -> dict:
    return dict(job.hints.get(UPLOAD_KEY) or {})


def possibly_uploaded(job: Job) -> str | None:
    """Why this job may already be in Studio although it is not done ('unconfirmed' / 'interrupted')."""
    return upload_info(job).get("possibly_uploaded")


def with_upload_info(job: Job, **changes) -> dict:
    """The job's hints with `changes` merged into the _upload bookkeeping; a None value removes the key."""
    info = {**upload_info(job), **changes}
    return {**job.hints, UPLOAD_KEY: {k: v for k, v in info.items() if v is not None}}


class AlreadyRunning(RuntimeError):
    pass


def _flock(fh, wait_s: float) -> None:
    """Exclusive flock. With wait_s > 0, queue like any other blocked caller and give up after wait_s (main thread only):
    a try-and-skip is starved for hours while another job's callers are blocked waiting for the same lock."""
    import fcntl

    try:
        fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        return
    except BlockingIOError:
        if wait_s <= 0 or threading.current_thread() is not threading.main_thread():
            raise

    def give_up(signum, frame):
        raise BlockingIOError("the lock stayed busy")

    old = signal.signal(signal.SIGALRM, give_up)
    signal.setitimer(signal.ITIMER_REAL, wait_s)
    try:
        fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, old)


@contextmanager
def single_instance(lock_path: Path, wait_s: float | None = None) -> Iterator[None]:
    """The robot's lock. Busy raises AlreadyRunning, at once or after waiting wait_s (default: $YTAUTO_LOCK_WAIT_S, else 0)."""
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    fh = open(lock_path, "a+")
    try:
        if sys.platform == "win32":
            import msvcrt

            try:
                fh.seek(0)
                msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as exc:
                raise AlreadyRunning("another ytauto tick is running") from exc
        else:
            try:
                _flock(fh, float(os.environ.get("YTAUTO_LOCK_WAIT_S") or 0) if wait_s is None else wait_s)
            except OSError as exc:
                raise AlreadyRunning("another ytauto tick is running") from exc
        yield
    finally:
        fh.close()  # closing the handle releases the lock on both platforms


def read_sidecar(video: Path) -> tuple[dict, Path | None]:
    for candidate in (video.with_suffix(".yaml"), video.with_suffix(".yml"), Path(f"{video}.yaml")):
        if candidate.exists():
            data = yaml.safe_load(candidate.read_text(encoding="utf-8")) or {}
            if not isinstance(data, dict):
                raise ValueError(f"{candidate.name} must be a mapping")
            return data, candidate
    return {}, None


class Pipeline:
    def __init__(
        self,
        cfg: Config,
        store: Store,
        *,
        now: Callable[[], datetime] = utcnow,
        transcriber: Callable = transcribe_mod.transcribe,
        writer: Callable = metadata_mod.generate,
        uploader: Callable = uploader_mod.upload,
        api_uploader: Callable = api_mod.upload_for_pipeline,
        reel_poster: Callable = instagram_mod.post_reel,
    ):
        self.cfg = cfg
        self.store = store
        self.now = now
        self.transcriber = transcriber
        self.writer = writer
        self.uploader = uploader
        self.api_uploader = api_uploader
        self.reel_poster = reel_poster

    # ---- flags -----------------------------------------------------------------------------

    @property
    def uses_api(self) -> bool:
        return api_mod.method(self.cfg) == "api"

    @property
    def login_command(self) -> str:
        return api_mod.login_command(api_mod.pipeline_channel(self.cfg)) if self.uses_api else "ytauto login"

    @property
    def needs_login_flag(self) -> Path:
        return self.cfg.root / "NEEDS_LOGIN"

    def set_needs_login(self, reason: str) -> None:
        first = not self.needs_login_flag.exists()
        self.needs_login_flag.write_text(reason, encoding="utf-8")
        if first:
            notify(self.cfg.notify, "YouTube needs you", f"{reason}\nUploads are paused. Run: {self.login_command}")

    def clear_needs_login(self) -> None:
        self.needs_login_flag.unlink(missing_ok=True)

    @property
    def needs_ig_login_flag(self) -> Path:
        return self.cfg.root / "NEEDS_IG_LOGIN"

    def set_needs_ig_login(self, reason: str) -> None:
        first = not self.needs_ig_login_flag.exists()
        self.needs_ig_login_flag.write_text(reason, encoding="utf-8")
        if first:
            notify(self.cfg.notify, "Instagram needs you", f"{reason}\nReels are paused. Run: ytauto ig-login")

    def clear_needs_ig_login(self) -> None:
        self.needs_ig_login_flag.unlink(missing_ok=True)

    # ---- ingest ----------------------------------------------------------------------------

    def add(self, video: Path, *, publish_at: datetime | None = None, hints: dict | None = None,
            move: bool = False, metadata: dict | None = None, thumbnail: Path | None = None,
            hold: bool = False, instagram: bool = False, captions: list[Path] | None = None) -> Job:
        """Queue a video. With `metadata` (already written elsewhere, e.g. by tech-daily) the job skips
        transcription and describing and is ready to upload at its slot."""
        video = Path(video).resolve()
        if video.suffix.lower() not in VIDEO_EXTENSIONS:
            raise ValueError(f"not a supported video file: {video.name}")
        hints = dict(hints or {})
        sidecar_hints, sidecar = read_sidecar(video)
        hints = {**sidecar_hints, **hints}

        sidecar_when = hints.pop("publish_at", None)
        when = publish_at or sidecar_when
        if isinstance(when, datetime):
            when = (when if when.tzinfo else when.replace(tzinfo=self.cfg.tz)).astimezone(timezone.utc)
        elif when:
            when = scheduling.parse_when(str(when), self.cfg.tz)
        else:
            when = scheduling.next_free_slot(self.now(), self.cfg.publish, self.cfg.tz, self.store.taken_slots())

        job_id = Store.new_id(self.now())
        job_dir = self.cfg.path("work") / job_id
        job_dir.mkdir(parents=True, exist_ok=False)
        target = job_dir / video.name
        (shutil.move if move else shutil.copy2)(str(video), str(target))
        if sidecar is not None and move:
            shutil.move(str(sidecar), str(job_dir / sidecar.name))
        if thumbnail is not None:
            thumb = Path(thumbnail)
            shutil.copy2(str(thumb), str(job_dir / f"thumbnail{thumb.suffix.lower()}"))
            hints["thumbnail"] = f"thumbnail{thumb.suffix.lower()}"
        for srt in captions or []:  # uploaded with the video by API uploads
            shutil.copy2(str(srt), str(job_dir / Path(srt).name))
            hints.setdefault("captions", []).append(
                {"file": Path(srt).name, "language": api_mod.caption_language(Path(srt))})
        if metadata is not None:
            meta = metadata_mod.fit_limits(metadata)
            (job_dir / "metadata.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

        approved = not (hold or self.cfg.publish.get("require_approval", False))
        job = self.store.insert(job_id, video.name, str(target), when, hints, approved)
        if metadata is not None:
            job = self.store.update(job.id, status="ready", log=f"metadata supplied: {metadata['title']}")
        if instagram:
            self.queue_reel(job)
        log.info("job %s: %s, publish at %s", job.id, video.name, self.fmt(when))
        return job

    def ingest(self) -> list[Job]:
        inbox = self.cfg.path("inbox")
        jobs = []
        cutoff = datetime.now().timestamp() - STABLE_AFTER.total_seconds()
        for f in sorted(inbox.iterdir()):
            if not f.is_file() or f.suffix.lower() not in VIDEO_EXTENSIONS:
                continue
            if f.stat().st_mtime > cutoff:
                continue  # probably still being copied in
            try:
                jobs.append(self.add(f, move=True))
            except Exception as exc:  # noqa: BLE001 - one bad file must not block the rest
                log.error("could not ingest %s: %s", f.name, exc)
        return jobs

    # ---- stages ----------------------------------------------------------------------------

    def _retry_or_fail(self, job: Job, stage: str, exc: Exception, permanent: bool = False) -> Job:
        attempts = job.attempts + 1
        max_attempts = int(self.cfg.retry["max_attempts"])
        msg = f"{stage} failed (attempt {attempts}/{max_attempts}): {exc}"
        log.error("job %s: %s", job.id, msg)
        if permanent or attempts >= max_attempts:
            job = self.store.update(job.id, status="failed", attempts=attempts, last_error=msg, log=msg)
            notify(self.cfg.notify, "YouTube upload failed",
                   f"{job.source_name}\n{msg}\nFix it, then run: ytauto retry {job.id}")
            return job
        backoff = self.cfg.retry["backoff_minutes"]
        wait = timedelta(minutes=float(backoff[min(attempts - 1, len(backoff) - 1)]))
        return self.store.update(job.id, attempts=attempts, last_error=msg,
                                 next_attempt_at=self.now() + wait, log=msg)

    def _due(self, job: Job) -> bool:
        return job.next_attempt_at is None or job.next_attempt_at <= self.now()

    def transcript_for(self, job: Job) -> dict | None:
        path = job.work_dir / "transcript.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

    def prepare(self, job: Job) -> Job:
        """Run whichever of transcription and metadata writing this job still needs."""
        if job.status == "queued":
            if self.cfg.transcription.get("enabled", True):
                try:
                    self.transcriber(Path(job.video_path), job.work_dir, self.cfg.transcription)
                except transcribe_mod.TranscriptionUnavailable as exc:
                    return self._retry_or_fail(job, "transcription", exc, permanent=True)
                except Exception as exc:  # noqa: BLE001
                    return self._retry_or_fail(job, "transcription", exc)
            job = self.store.update(job.id, status="transcribed", attempts=0, next_attempt_at=None,
                                    last_error=None, log="transcribed")

        if job.status == "transcribed":
            try:
                meta = self.writer(job.source_name, job.hints, self.transcript_for(job), self.cfg.metadata,
                                   job.work_dir)
            except Exception as exc:  # noqa: BLE001
                return self._retry_or_fail(job, "metadata", exc)
            job = self.store.update(job.id, status="ready", attempts=0, next_attempt_at=None, last_error=None,
                                    log=f"metadata ready: {meta['title']}")
            if not job.approved:
                notify(self.cfg.notify, "Video waiting for approval",
                       f"{meta['title']}\nPublishes {self.fmt(job.publish_at)}\nApprove: ytauto approve {job.id}")
        return job

    def _reslot_if_missed(self, job: Job) -> Job:
        now = self.now()
        if job.publish_at and now - job.publish_at > LATE_GRACE:
            taken = self.store.taken_slots() - {job.publish_at}
            new_at = scheduling.next_free_slot(now, self.cfg.publish, self.cfg.tz, taken)
            msg = f"missed slot {self.fmt(job.publish_at)}; moved to {self.fmt(new_at)}"
            job = self.store.update(job.id, publish_at=new_at, log=msg)
            notify(self.cfg.notify, "YouTube slot moved", f"{job.source_name}\n{msg}")
        return job

    def upload_job(self, job: Job, *, draft: bool = False, resume_draft: bool = False) -> Job:
        meta_path = job.work_dir / "metadata.json"
        if not meta_path.exists():
            raise RuntimeError(f"job {job.id} has no metadata.json yet")
        meta = json.loads(meta_path.read_text(encoding="utf-8"))  # re-read: you may have edited it

        now = self.now()
        visibility = str(job.hints.get("visibility") or self.cfg.publish["visibility"]).lower()
        made_for_kids = bool(job.hints.get("made_for_kids", self.cfg.publish["made_for_kids"]))
        schedule_at = None
        if draft:
            visibility = "private"
        elif visibility == "public" and scheduling.schedule_on_youtube(now, job.publish_at, self.cfg.publish):
            schedule_at = job.publish_at

        job = self.store.update(job.id, status="uploading", hints=with_upload_info(
            job, visibility=visibility, schedule_at=to_iso(schedule_at), draft=draft or None, possibly_uploaded=None),
            log=("uploading as private draft" if draft else
                 f"uploading, scheduled for {self.fmt(schedule_at)}" if schedule_at else f"uploading as {visibility}"))
        thumb = job.hints.get("thumbnail")
        warnings: list[str] = []
        try:
            if self.uses_api:
                url = self._api_upload(job, meta, visibility, made_for_kids, schedule_at, warnings)
            else:
                url = self.uploader(
                    Path(job.video_path), meta,
                    cfg=self.cfg.uploader, profile_dir=self.cfg.path("browser_profile"), tz=self.cfg.tz,
                    visibility=visibility, made_for_kids=made_for_kids, schedule_at=schedule_at,
                    shots_dir=job.work_dir,
                    thumbnail=(job.work_dir / thumb) if thumb else None,
                    altered_content=bool(job.hints.get("altered_content")),
                    warnings=warnings,
                    **({"draft_title": meta["title"]} if resume_draft else {}),
                )
        except uploader_mod.NeedsLogin as exc:
            self.set_needs_login(str(exc))
            return self.store.update(job.id, status="ready", log=f"upload paused: {exc}")
        except uploader_mod.WrongChannel as exc:
            return self._await_channel(job, exc)
        except uploader_mod.UploadUnconfirmed as exc:
            return self._unconfirmed(job, exc)
        except api_mod.LimitReached as exc:
            return self._await_limit(job, exc)
        except Exception as exc:  # noqa: BLE001
            job = self.store.update(job.id, status="ready")
            return self._retry_or_fail(job, "upload", exc)

        when = "as a private draft" if draft else (
            f"scheduled for {self.fmt(schedule_at)}" if schedule_at else f"published ({visibility})")
        job = self.store.update(job.id, status="done", video_url=url, attempts=0, last_error=None,
                                next_attempt_at=None, log=f"uploaded {when}: {url}")
        for warning in warnings:
            self.store.log(job.id, "done", f"warning: {warning}")
        notify(self.cfg.notify, "YouTube upload done", "\n".join(
            [meta["title"], when, url] + [f"Check in Studio: {w}" for w in warnings]))
        return job

    def _api_upload(self, job: Job, meta: dict, visibility: str, made_for_kids: bool,
                    schedule_at: datetime | None, warnings: list[str]) -> str:
        """The same upload through the YouTube Data API (upload_method: api), captions included."""
        thumb = job.hints.get("thumbnail")
        retired = set()  # a cancelled job's video may share the title: it was replaced
        for other in self.store.list(("cancelled",)):
            if other.video_url:
                with suppress(ValueError):
                    retired.add(uploader_mod.video_id(other.video_url))
        return self.api_uploader(
            Path(job.video_path), meta, cfg=self.cfg, visibility=visibility, made_for_kids=made_for_kids,
            schedule_at=schedule_at, thumbnail=(job.work_dir / thumb) if thumb else None,
            altered_content=bool(job.hints.get("altered_content")),
            captions=[(job.work_dir / c["file"], c["language"]) for c in job.hints.get("captions") or []],
            journal=job.work_dir / "api-upload.json", ignore=retired, replaces=job.hints.get("replaces"),
            warnings=warnings)

    def _await_limit(self, job: Job, exc: Exception) -> Job:
        """The daily upload limit or the day's API quota: try again after it resets at midnight Pacific. No attempt is
        used up, the job is not at fault."""
        pacific = self.now().astimezone(ZoneInfo("America/Los_Angeles"))
        retry = datetime.combine(pacific.date() + timedelta(days=1), time(0, 5), pacific.tzinfo)
        first = not str(job.last_error or "").startswith("upload limit")
        msg = f"upload limit, trying again {self.fmt(retry)}: {exc}"
        log.warning("job %s: %s", job.id, msg)
        job = self.store.update(job.id, status="ready", next_attempt_at=retry.astimezone(timezone.utc),
                                last_error=msg, log=msg)
        if first:
            notify(self.cfg.notify, "YouTube upload limit", f"{job.source_name}\n{msg}")
        return job

    def _await_channel(self, job: Job, exc: Exception) -> Job:
        """The browser was on another channel and could not be switched back, so nothing was written: try again shortly.
        No attempt is used up, the job is not at fault."""
        wait = timedelta(minutes=float(self.cfg.retry.get("wrong_channel_minutes", 10)))
        msg = f"upload postponed: {exc}"
        log.warning("job %s: %s", job.id, msg)
        first = not str(job.last_error or "").startswith("upload postponed")
        job = self.store.update(job.id, status="ready", next_attempt_at=self.now() + wait, last_error=msg, log=msg)
        if first:  # once per episode, not every ten minutes
            notify(self.cfg.notify, "YouTube channel guard", f"{job.source_name}\n{msg}")
        return job

    def _unconfirmed(self, job: Job, exc: Exception) -> Job:
        """The final click was made (or the API upload's last part went out) but nothing confirmed it. The video may
        already be on the channel (as a complete draft, scheduled or live), so the job is not retried on its own:
        `ytauto verify` finishes or adopts it."""
        where = "the API" if self.uses_api else "Studio"
        msg = (f"upload not confirmed by {where}: {exc}. The video may already be in Studio (a draft, scheduled "
               f"or live): run `ytauto verify --job {job.id}`, which finishes a draft or marks the job done. "
               f"Do not run `ytauto retry` before that: it would upload the video twice.")
        job = self.store.update(job.id, status="failed", attempts=job.attempts + 1, last_error=msg,
                                next_attempt_at=None, hints=with_upload_info(job, possibly_uploaded="unconfirmed"),
                                log=msg)
        log.error("job %s: %s", job.id, msg)
        happened = ("The API did not confirm the upload. The video may be on the channel." if self.uses_api else
                    "Studio did not confirm the final click. It may be a draft in Studio.")
        notify(self.cfg.notify, "YouTube upload not confirmed",
               f"{job.source_name}\n{happened}\nCheck with: ytauto verify --job {job.id}")
        return job

    def _upload_eligible(self, job: Job) -> bool:
        if job.status != "ready" or not job.approved or not self._due(job) or job.publish_at is None:
            return False
        publish_cfg = dict(self.cfg.publish)
        visibility = str(job.hints.get("visibility") or publish_cfg["visibility"]).lower()
        if visibility != "public":
            publish_cfg["mode"] = "at_slot"  # Studio can only schedule public videos
        return scheduling.upload_window_open(self.now(), job.publish_at, publish_cfg)

    # ---- Instagram -------------------------------------------------------------------------

    def queue_reel(self, job: Job, caption: str | None = None) -> Reel:
        """Flag a job for Instagram: its video goes out as a Reel at the job's publish time.

        The caption lives in the job folder (instagram_caption.txt) so it can be edited. Without one it
        is built from metadata.json when the Reel posts."""
        if caption is not None:
            self.set_reel_caption(job, caption)
        return self.store.set_reel(job.id, status="pending", attempts=0, next_attempt_at=None, last_error=None,
                                   log=f"Reel queued for {self.fmt(job.publish_at)}")

    def set_reel_caption(self, job: Job, caption: str) -> None:
        (job.work_dir / REEL_CAPTION).write_text(caption.strip() + "\n", encoding="utf-8")

    def reel_caption(self, job: Job) -> str:
        path = job.work_dir / REEL_CAPTION
        if path.exists():
            return path.read_text(encoding="utf-8").strip()
        meta = json.loads((job.work_dir / "metadata.json").read_text(encoding="utf-8"))
        caption = instagram_mod.build_caption(meta)
        path.write_text(caption + "\n", encoding="utf-8")
        return caption

    def _reel_due(self, reel: Reel, job: Job) -> bool:
        if reel.status != "pending" or job.status == "cancelled" or job.publish_at is None:
            return False
        if reel.next_attempt_at is not None:
            return reel.next_attempt_at <= self.now()
        return job.publish_at <= self.now()

    def post_reel(self, job: Job, *, dry_run: bool = False) -> Reel | None:
        """Post the job's Reel now. dry_run stops before Share and changes nothing in the store."""
        caption = self.reel_caption(job)
        if not dry_run:
            self.store.set_reel(job.id, status="posting", log="posting the Reel")
        warnings: list[str] = []
        try:
            url = self.reel_poster(
                Path(job.video_path), caption,
                cfg=self.cfg.uploader, ig_cfg=self.cfg.instagram, profile_dir=self.cfg.path("browser_profile"),
                tz=self.cfg.tz, shots_dir=job.work_dir,
                ai_label=bool(self.cfg.instagram.get("ai_label")) and bool(job.hints.get("altered_content")),
                dry_run=dry_run, warnings=warnings,
            )
        except uploader_mod.NeedsLogin as exc:
            self.set_needs_ig_login(str(exc))
            if dry_run:
                raise
            return self.store.set_reel(job.id, status="pending", log=f"Reel paused: {exc}")
        except Exception as exc:  # noqa: BLE001
            if dry_run:
                raise
            return self._reel_retry_or_fail(self.store.reel(job.id), exc)
        if dry_run:
            return self.store.reel(job.id)
        reel = self.store.set_reel(job.id, status="done", url=url, attempts=0, last_error=None,
                                   next_attempt_at=None, log=f"Reel posted: {url}")
        for warning in warnings:
            self.store.log(job.id, "instagram", f"warning: {warning}")
        notify(self.cfg.notify, "Instagram Reel posted", "\n".join(
            [caption.split("\n")[0], url] + [f"Check on Instagram: {w}" for w in warnings]))
        return reel

    def _reel_retry_or_fail(self, reel: Reel, exc: Exception) -> Reel:
        attempts = reel.attempts + 1
        max_attempts = int(self.cfg.retry["max_attempts"])
        msg = f"Reel failed (attempt {attempts}/{max_attempts}): {exc}"
        log.error("job %s: %s", reel.job_id, msg)
        if attempts >= max_attempts:
            reel = self.store.set_reel(reel.job_id, status="failed", attempts=attempts, last_error=msg, log=msg)
            notify(self.cfg.notify, "Instagram Reel failed",
                   f"{msg}\nCheck Instagram for a half-finished post, then run: ytauto instagram {reel.job_id}")
            return reel
        backoff = self.cfg.retry["backoff_minutes"]
        wait = timedelta(minutes=float(backoff[min(attempts - 1, len(backoff) - 1)]))
        return self.store.set_reel(reel.job_id, status="pending", attempts=attempts, last_error=msg,
                                   next_attempt_at=self.now() + wait, log=msg)

    # ---- tick ------------------------------------------------------------------------------

    def recover_interrupted(self) -> None:
        for job in self.store.list(("uploading",)):
            msg = ("previous upload was interrupted; check YouTube Studio for a leftover draft "
                   f"(`ytauto verify --job {job.id}` looks for it), delete it, then run `ytauto retry`")
            self.store.update(job.id, status="failed", last_error=msg,
                              hints=with_upload_info(job, possibly_uploaded="interrupted"), log=msg)
            notify(self.cfg.notify, "YouTube upload interrupted", f"{job.source_name}\n{msg} {job.id}")
        for reel in self.store.reels(("posting",)):
            # Never re-post blindly: the Reel may have gone out before the tick died.
            msg = "Reel posting was interrupted; check Instagram, then run `ytauto instagram <id>` if it is not there"
            self.store.set_reel(reel.job_id, status="failed", last_error=msg, log=msg)
            notify(self.cfg.notify, "Instagram Reel interrupted", f"{msg} ({reel.job_id})")

    def tick(self) -> list[str]:
        """One pass: ingest new files, prepare the soonest jobs, upload at most one due video."""
        summary: list[str] = []
        self.recover_interrupted()

        for job in self.ingest():
            summary.append(f"queued {job.source_name} for {self.fmt(job.publish_at)} [{job.id}]")

        pending = [j for j in self.store.list(("queued", "transcribed")) if self._due(j)]
        for job in pending[:PREPARE_PER_TICK]:
            job = self.prepare(job)
            summary.append(f"{job.status}: {job.source_name} [{job.id}]")

        if self.needs_login_flag.exists():
            summary.append(f"uploads paused: run `{self.login_command}`")
        else:
            for job in self.store.list(("ready",)):
                job = self._reslot_if_missed(job)
                if self._upload_eligible(job):
                    job = self.upload_job(job)
                    summary.append(f"{job.status}: {job.source_name} {job.video_url or job.last_error or ''}".strip())
                    break  # one browser session per tick keeps ticks short and predictable

        # Instagram has its own sign-in, so a signed-out Instagram never holds up YouTube (and vice versa).
        if self.needs_ig_login_flag.exists():
            summary.append("Reels paused: run `ytauto ig-login`")
        else:
            for reel in self.store.reels(("pending",)):
                job = self.store.get(reel.job_id)
                if self._reel_due(reel, job):
                    reel = self.post_reel(job)
                    summary.append(f"reel {reel.status}: {job.source_name} {reel.url or reel.last_error or ''}".strip())
                    break  # at most one Reel per tick, like uploads
        return summary

    # ---- display ---------------------------------------------------------------------------

    def fmt(self, dt: datetime | None) -> str:
        return dt.astimezone(self.cfg.tz).strftime("%a %d %b %Y %H:%M %Z") if dt else "-"


def lock_path(cfg: Config) -> Path:
    return cfg.root / ".ytauto.lock"
