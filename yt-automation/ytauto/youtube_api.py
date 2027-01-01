"""Uploads and follow-ups through the official YouTube Data API: the alternative to the Studio robot.

One module for the three pipelines (ytauto for Tool Man, Legacy Storia's publish.py, the Ramayan studio.py). Which way
a channel goes is `upload_method: browser | api` in config.yaml (upload_switch.py; default browser). Each channel has its
own OAuth token (`ytauto api-login --channel toolman|legacy`), checked against the channel id before anything is
written. The OAuth client and the tokens live in api.secrets_dir, outside the repo, mode 600.

Errors are the uploader's (NeedsLogin, WrongChannel, UploadError, UploadUnconfirmed), so callers treat both ways alike.
LimitReached (the daily upload limit or the day's API quota) also matches uploader.LIMIT_PATTERNS.

Google's client libraries are imported only when a call needs them: browser mode does not use them.
"""

from __future__ import annotations

import contextlib
import json
import logging
import os
import re
import subprocess
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
from pathlib import Path
from typing import Callable, Iterable

from . import studio, uploader
from .config import Config
from .upload_switch import method_for

log = logging.getLogger(__name__)

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/yt-analytics.readonly",
]
STOP_FILE = "YOUTUBE-STOPPED"  # in the home folder: nothing is sent to YouTube while it exists
CHUNK = 8 * 1024 * 1024  # of the resumable upload (a multiple of 256 KiB)
UPLOAD_RETRIES = 8  # after a network error or a 5xx; each try resumes where YouTube got to
SCAN_PAGES = 4  # pages of the 50 newest uploads searched for a title, so nothing goes up twice
SHORT_MAX_S = 180
PROCESSING_WAIT_S = 900
PROCESSING_POLL_S = 20
READ_LAG_S = (2, 4, 8, 16, 30)  # waits for videos.list to show what videos.update changed
TAGS_MAX_CHARS = 500
TRANSIENT_STATUS = {429, 500, 502, 503, 504}
RATE_REASONS = {"rateLimitExceeded", "userRateLimitExceeded"}
LIMIT_REASONS = {"uploadLimitExceeded", "quotaExceeded", "dailyLimitExceeded"}
OWNER_REASONS = {"authenticatedUserAccountClosed", "authenticatedUserAccountSuspended", "channelClosed",
                 "channelSuspended", "youtubeSignupRequired"}


class LimitReached(uploader.UploadError):
    """The daily upload limit or the day's API quota; both reset at midnight Pacific."""


class AlreadyOnChannel(uploader.UploadUnconfirmed):
    """A video with this exact title is already on the channel: nothing was uploaded."""


# ---- the switch and the settings -------------------------------------------------------------


@dataclass(frozen=True)
class ChannelSettings:
    channel_id: str
    category_id: str | None
    policy_hold: Path | None  # while this file exists, no replacement uploads
    create_playlists: bool = True  # False: an upload naming a playlist the channel lacks warns instead of creating it
    language: str | None = None  # the language spoken and written (defaultLanguage, defaultAudioLanguage): automatic dubbing and captions start from it


def channel_settings(cfg: Config, name: str) -> ChannelSettings:
    raw = (cfg.raw["api"]["channels"] or {}).get(name) or {}
    if not raw.get("channel_id"):
        raise uploader.UploadError(f"api.channels.{name}.channel_id is not set in config.yaml")
    category, hold = raw.get("category_id"), raw.get("policy_hold")
    return ChannelSettings(str(raw["channel_id"]), str(category) if category else None,
                           Path(str(hold)).expanduser() if hold else None, raw.get("create_playlists", True) is not False,
                           str(raw["language"]) if raw.get("language") else None)


def pipeline_channel(cfg: Config) -> str:
    """The api.channels name of this ytauto pipeline's channel (the one whose id is uploader.channel_id)."""
    want = str(cfg.uploader.get("channel_id") or "")
    for name, raw in (cfg.raw["api"]["channels"] or {}).items():
        if want and str((raw or {}).get("channel_id") or "") == want:
            return name
    return "toolman"


def method(cfg: Config, channel: str | None = None) -> str:
    return method_for(cfg.raw, channel or pipeline_channel(cfg))


def login_command(channel: str) -> str:
    return f"ytauto api-login --channel {channel}"


def secrets_dir(cfg: Config) -> Path:
    return Path(str(cfg.raw["api"]["secrets_dir"])).expanduser()


def client_file(cfg: Config) -> Path:
    return secrets_dir(cfg) / "youtube-client.json"


def token_file(cfg: Config, channel: str) -> Path:
    return secrets_dir(cfg) / f"youtube-token-{channel}.json"


# ---- sign-in ---------------------------------------------------------------------------------


def _not_stopped() -> None:
    stop = Path.home() / STOP_FILE
    if stop.exists():
        raise uploader.UploadError(f"{stop}: YouTube uploads are stopped; nothing was done. Do not retry or remove it.")


def owner_approved(hold: Path) -> set[str]:
    """Video ids the owner lets us replace while the policy hold stands: OWNER-APPROVED-REPLACE next to it ('#' starts
    a comment)."""
    path = hold.with_name("OWNER-APPROVED-REPLACE")
    if not path.is_file():
        return set()
    return {word for line in path.read_text(encoding="utf-8").splitlines() for word in line.split("#", 1)[0].split()}


def _write_private(path: Path, text: str) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        os.chmod(tmp, 0o600)  # a leftover temp file may be more open
        fh.write(text)
    os.replace(tmp, path)


def _build(credentials):
    from googleapiclient.discovery import build

    return build("youtube", "v3", credentials=credentials, cache_discovery=False)


def load_credentials(cfg: Config, channel: str):
    """The channel's saved token, refreshed when it has expired."""
    path = token_file(cfg, channel)
    again = f"run `{login_command(channel)}`"
    if not path.is_file():
        raise uploader.NeedsLogin(f"no YouTube API token for {channel}: {again}")
    from google.auth.exceptions import RefreshError, TransportError
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials

    try:
        credentials = Credentials.from_authorized_user_file(str(path), SCOPES)
    except (ValueError, KeyError) as exc:
        raise uploader.NeedsLogin(f"the API token for {channel} is unreadable: {again}") from exc
    if not credentials.valid:
        try:
            credentials.refresh(Request())
        except RefreshError as exc:
            raise uploader.NeedsLogin(f"the API token for {channel} was refused (expired or revoked): {again}") from exc
        except TransportError as exc:
            raise uploader.UploadError(f"could not refresh the API token: {exc}") from exc
        _write_private(path, credentials.to_json())
    return credentials


def login(cfg: Config, channel: str, *, port: int | None = None, flow_factory: Callable | None = None,
          build: Callable | None = None) -> str:
    """OAuth for one channel, for an owner who approves through an SSH tunnel: prints the link (never opens a browser),
    waits on localhost, checks that the approved channel is this one and only then saves its token (mode 600). Returns
    the channel's title."""
    _not_stopped()
    settings = channel_settings(cfg, channel)
    client = client_file(cfg)
    if not client.is_file():
        raise uploader.UploadError(f"no OAuth client at {client}: save the 'Desktop app' client JSON of the Google Cloud "
                                   "project there (chmod 600)")
    client.chmod(0o600)
    if flow_factory is None:
        from google_auth_oauthlib.flow import InstalledAppFlow

        flow_factory = InstalledAppFlow.from_client_secrets_file
    # these log the redirect with its one-time code and the token exchange: keep them out of the log files
    for name in ("google_auth_oauthlib", "requests_oauthlib", "oauthlib"):
        logging.getLogger(name).setLevel(logging.WARNING)
    port = int(port or cfg.raw["api"]["login_port"])
    prompt = (f"On your own computer run `ssh -L {port}:localhost:{port} <this VM>` and leave it open. Then open this "
              f"link, sign in, choose the {channel} channel and allow every permission:\n\n{{url}}\n")
    flow = flow_factory(str(client), SCOPES)
    try:
        credentials = flow.run_local_server(
            host="localhost", port=port, open_browser=False, prompt="consent", timeout_seconds=1800,
            authorization_prompt_message=prompt, success_message="Signed in. You can close this tab.")
    except Exception as exc:  # noqa: BLE001 - a denied consent, a busy port, 30 minutes without an answer ...
        raise uploader.UploadError(f"the sign-in did not finish: {type(exc).__name__}: {exc}") from exc
    granted = set(getattr(credentials, "granted_scopes", None) or credentials.scopes or [])
    if not set(SCOPES) <= granted:
        raise uploader.UploadError("not every permission was allowed: run it again and tick them all")
    from googleapiclient.errors import HttpError

    try:
        data = (build or _build)(credentials).channels().list(part="id,snippet", mine=True).execute(num_retries=3)
    except HttpError as exc:
        status, reason, message = _error_of(exc)
        raise uploader.UploadError(f"could not read the signed-in channel: HTTP {status} {reason}: {message}") from exc
    except _network_errors() as exc:
        raise uploader.UploadError(f"could not read the signed-in channel: {type(exc).__name__}: {exc}") from exc
    mine = (data.get("items") or [{}])[0]
    title = (mine.get("snippet") or {}).get("title") or "no channel"
    if mine.get("id") != settings.channel_id:
        raise uploader.WrongChannel(f"you approved {title!r} ({mine.get('id')}), but {channel} is {settings.channel_id}: "
                                    "nothing was saved. Run it again and pick that channel on Google's page")
    _write_private(token_file(cfg, channel), credentials.to_json())
    return title


# ---- small helpers ----------------------------------------------------------------------------


def _network_errors() -> tuple:
    import httplib2
    from google.auth.exceptions import TransportError

    return (OSError, HTTPException, httplib2.HttpLib2Error, TransportError)


def _error_of(exc) -> tuple[int, str, str]:
    """(HTTP status, reason, message) of a googleapiclient HttpError."""
    status = int(getattr(exc.resp, "status", 0) or 0)
    try:
        error = json.loads(exc.content.decode("utf-8"))["error"]
        reason = (error.get("errors") or [{}])[0].get("reason") or error.get("status") or ""
        return status, reason, str(error.get("message") or "")
    except (ValueError, KeyError, AttributeError, TypeError):
        return status, "", str(exc)


def rfc3339(when: datetime) -> str:
    return when.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_time(text: str | None) -> datetime | None:
    return datetime.fromisoformat(text) if text else None


def duration_seconds(iso: str | None) -> int:
    """contentDetails.duration (ISO 8601, e.g. PT1M5S) in seconds; 0 when unknown."""
    match = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", iso or "")
    if not match:
        return 0
    days, hours, minutes, seconds = (int(x or 0) for x in match.groups())
    return days * 86400 + hours * 3600 + minutes * 60 + seconds


def is_short(video: Path) -> bool:
    """Vertical or square and at most three minutes (what YouTube treats as a Short), read with ffprobe."""
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                              "stream=width,height:format=duration", "-of", "json", str(video)],
                             capture_output=True, text=True, timeout=60, check=True).stdout
        data = json.loads(out)
        stream = data["streams"][0]
        return int(stream["height"]) >= int(stream["width"]) and float(data["format"]["duration"]) <= SHORT_MAX_S
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, IndexError):
        return False


def video_url(video_id: str, short: bool) -> str:
    return f"https://youtube.com/shorts/{video_id}" if short else f"https://youtu.be/{video_id}"


def caption_language(path: Path) -> str:
    """The language of captions.<code>.srt: en when the name does not say; hg is Hinglish (Hindi in Latin script)."""
    match = re.search(r"\.([a-z]{2,3}(?:-[A-Za-z0-9]+)?)\.srt$", path.name)
    code = match.group(1) if match else "en"
    return "hi-Latn" if code == "hg" else code


def state_of(status: dict) -> str:
    """Studio's word for a videos.list status."""
    upload = status.get("uploadStatus")
    if upload in ("rejected", "failed", "deleted"):
        return upload.capitalize()
    privacy = str(status.get("privacyStatus") or "")
    if privacy == "private" and status.get("publishAt"):
        return "Scheduled"
    return privacy.capitalize() or "Unknown"


def problems(info: dict, *, slot: datetime | None, tz, title: str | None = None, made_for_kids: bool = False) -> list[str]:
    """What keeps a read-back from being a correctly scheduled video (empty: all as asked)."""
    if not info.get("found"):
        return ["the video is not on the channel"]
    out = []
    if info.get("state") != "Scheduled":
        rejection = f" ({info['rejection']})" if info.get("rejection") else ""
        out.append(f"state is {info.get('state')}, not Scheduled{rejection}")
    elif slot is not None and info.get("publish_at") != slot.astimezone(tz).strftime("%Y-%m-%d %H:%M"):
        out.append(f"scheduled for {info.get('publish_at')}, not {slot.astimezone(tz):%Y-%m-%d %H:%M}")
    if title is not None and studio.norm_title(info.get("title")) != studio.norm_title(title):
        out.append("the title differs")
    if info.get("made_for_kids") is not None and info["made_for_kids"] != made_for_kids:
        out.append("marked made for kids" if info["made_for_kids"] else "not marked made for kids")
    if info.get("synthetic_media") is False:
        out.append("altered/AI content is not marked Yes")
    return out


def _tags_length(tags: list[str]) -> int:
    """How YouTube counts the tags against its 500 characters (a tag with a space is quoted; commas between)."""
    return sum(len(t) + (2 if " " in t else 0) for t in tags) + max(len(tags) - 1, 0)


def _read_journal(path: Path | None) -> dict:
    if path is None:
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _write_journal(path: Path | None, data: dict) -> None:
    if path is not None:
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, path)


def _maybe_complete(request, size: int) -> bool:
    """Could the last byte of a resumable upload have reached YouTube (so that the video may exist)?"""
    return bool(getattr(request, "resumable_uri", None)) and getattr(request, "resumable_progress", 0) + CHUNK >= size


# ---- one channel -------------------------------------------------------------------------------


class Api:
    """The YouTube Data API for one channel ('toolman' or 'legacy')."""

    def __init__(self, cfg: Config, channel: str, *, service=None, sleep: Callable[[float], None] = time.sleep,
                 now: Callable[[], datetime] = lambda: datetime.now(timezone.utc)):
        self.cfg = cfg
        self.name = channel
        self.channel = channel_settings(cfg, channel)
        self.tz = cfg.tz
        self.sleep = sleep
        self.now = now
        self._service = service
        self._uploads: str | None = None  # the uploads playlist, known once the channel has been checked

    def service(self):
        """The API client, after the checks: uploads not stopped, a usable token, and the token is this channel's."""
        _not_stopped()
        if self._uploads is None:
            client = self._service or _build(load_credentials(self.cfg, self.name))
            self._uploads = self._check_channel(client)
            self._service = client
        return self._service

    def _check_channel(self, client) -> str:
        data = self._run(client.channels().list(part="id,snippet,contentDetails", mine=True), "reading the channel")
        mine = (data.get("items") or [{}])[0]
        if mine.get("id") != self.channel.channel_id:
            title = (mine.get("snippet") or {}).get("title")
            raise uploader.WrongChannel(f"the API token for {self.name} is for {title!r} ({mine.get('id')}), not "
                                        f"{self.channel.channel_id}: run `{login_command(self.name)}` and pick that one")
        return mine["contentDetails"]["relatedPlaylists"]["uploads"]

    def _translate(self, exc, doing: str) -> Exception:
        status, reason, message = _error_of(exc)
        text = f"{doing}: HTTP {status} {reason}: {message[:300]}"
        if reason in LIMIT_REASONS:
            return LimitReached(f"daily upload limit reached ({text}); it resets at midnight Pacific")
        if status == 401 or reason == "insufficientPermissions":
            return uploader.NeedsLogin(f"YouTube refused the API token ({text}): run `{login_command(self.name)}`")
        if reason in OWNER_REASONS:
            return uploader.NeedsLogin(f"the owner is needed: {text}")
        return uploader.UploadError(text)

    def _run(self, request, doing: str) -> dict:
        from google.auth.exceptions import RefreshError
        from googleapiclient.errors import HttpError

        try:
            return request.execute(num_retries=3) or {}
        except HttpError as exc:
            raise self._translate(exc, doing) from exc
        except RefreshError as exc:
            raise uploader.NeedsLogin(f"the API token stopped working: run `{login_command(self.name)}`") from exc
        except _network_errors() as exc:
            raise uploader.UploadError(f"{doing}: {type(exc).__name__}: {str(exc)[:300]}") from exc

    # ---- reads -----------------------------------------------------------------------------

    def videos(self, ids: Iterable[str], parts: str = "snippet,status,contentDetails") -> list[dict]:
        ids = [i for i in dict.fromkeys(ids) if i]
        out: list[dict] = []
        for n in range(0, len(ids), 50):
            data = self._run(self.service().videos().list(part=parts, id=",".join(ids[n:n + 50])), "reading videos")
            out += data.get("items") or []
        return out

    def recent_uploads(self) -> list[tuple[str, str]]:
        """(id, title) of the newest uploads, private ones included."""
        service = self.service()
        out: list[tuple[str, str]] = []
        token = None
        for _ in range(SCAN_PAGES):
            page = {"pageToken": token} if token else {}
            data = self._run(service.playlistItems().list(part="snippet", playlistId=self._uploads, maxResults=50,
                                                          **page), "listing the uploads")
            out += [(i["snippet"]["resourceId"]["videoId"], i["snippet"].get("title", ""))
                    for i in data.get("items") or []]
            token = data.get("nextPageToken")
            if not token:
                break
        return out

    def find_by_title(self, title: str, *, ignore: Iterable[str] = ()) -> list[str]:
        want, skip = studio.norm_title(title), set(ignore)
        return [vid for vid, name in self.recent_uploads() if vid not in skip and studio.norm_title(name) == want]

    def info(self, item: dict) -> dict:
        """One videos.list item as the pipelines use it (times in the config time zone)."""
        snippet, status = item.get("snippet") or {}, item.get("status") or {}

        def local(text):
            return parse_time(text).astimezone(self.tz).strftime("%Y-%m-%d %H:%M") if text else None

        return {
            "found": True, "via": "api", "video_id": item["id"], "title": snippet.get("title"),
            "state": state_of(status), "publish_at": local(status.get("publishAt")),
            "published_at": local(snippet.get("publishedAt")),
            "made_for_kids": status.get("selfDeclaredMadeForKids", status.get("madeForKids")),
            "rejection": status.get("rejectionReason") or status.get("failureReason"),
            "processing": (item.get("processingDetails") or {}).get("processingStatus"),
            "paid_promotion": (item.get("paidProductPlacementDetails") or {}).get("hasPaidProductPlacement"),
            "category_id": snippet.get("categoryId"), "tags": list(snippet.get("tags") or []),
            "description": snippet.get("description"),
        }

    def read_back(self, video_id: str) -> dict:
        items = self.videos([video_id], "snippet,status,contentDetails,processingDetails,paidProductPlacementDetails")
        return self.info(items[0]) if items else {"found": False, "via": "api", "video_id": video_id}

    def read_back_when(self, video_id: str, ready: Callable[[dict], bool]) -> dict:
        """read_back until ready(info), for up to a minute: videos.list can lag a few seconds behind a videos.update."""
        info = self.read_back(video_id)
        for delay in READ_LAG_S:
            if ready(info):
                break
            self.sleep(delay)
            info = self.read_back(video_id)
        return info

    # ---- upload ----------------------------------------------------------------------------

    def upload(self, video: Path, meta: dict, *, visibility: str = "public", publish_at: datetime | None = None,
               made_for_kids: bool = False, altered_content: bool = True, thumbnail: Path | None = None,
               captions: Iterable[tuple[Path, str]] = (), playlist: str | None = None, short: bool | None = None,
               ignore: Iterable[str] = (), replaces: str | None = None, journal: Path | None = None,
               warnings: list[str] | None = None) -> str:
        """Upload `video` (videos.insert, resumable) and return its URL; then set the thumbnail, add the captions and
        the playlist (a failure there is a warning: the video is up).

        publish_at: private until then, when YouTube makes it public. Never twice: what an earlier attempt of this same
        upload left on the channel (the journal file) is adopted, and another video with this exact title (outside
        `ignore`) stops it (AlreadyOnChannel). replaces: the video this one takes over from (refused on a POLICY-HOLD,
        unless the owner listed it in OWNER-APPROVED-REPLACE next to the hold)."""
        warnings = [] if warnings is None else warnings
        _not_stopped()
        hold = self.channel.policy_hold
        if replaces and hold and hold.exists() and replaces not in owner_approved(hold):
            raise uploader.UploadError(f"{hold}: no replacement uploads until the owner lifts it")
        if publish_at is not None and publish_at <= self.now():
            raise uploader.UploadError(f"the publish time {publish_at:%d %b %H:%M %Z} is not in the future")
        video = Path(video)
        size = video.stat().st_size
        title = meta["title"].strip()
        ignore = set(ignore) | ({replaces} if replaces else set())
        record = _read_journal(journal)
        response: dict = {}
        vid = self._earlier_attempt(record, video, size, title, ignore)
        if vid:
            warnings.append(f"found on the channel from an earlier attempt ({vid}): not uploaded again")
        else:
            same = self.find_by_title(title, ignore=ignore)
            if same:
                raise AlreadyOnChannel(f"a video titled {title!r} is already on the channel "
                                       f"({video_url(same[0], False)}): not uploading a second one")
            from googleapiclient.http import MediaFileUpload

            body = self._body(meta, visibility, publish_at, made_for_kids, altered_content)
            media = MediaFileUpload(str(video), chunksize=CHUNK, resumable=True)
            request = self.service().videos().insert(part=",".join(body), body=body, media_body=media)
            record = {"file": video.name, "size": size, "title": title, "state": "started",
                      "started_at": rfc3339(self.now())}
            _write_journal(journal, record)
            try:
                response = self._send(request, size)
            except uploader.UploadUnconfirmed:
                _write_journal(journal, {**record, "state": "unconfirmed"})
                raise
            vid = response["id"]
            self._check_response(response, publish_at, altered_content, warnings)
        url = video_url(vid, is_short(video) if short is None else short)
        record = {**record, "state": "done", "video_id": vid, "url": url}
        if response:
            record["synthetic_media"] = (response.get("status") or {}).get("containsSyntheticMedia")
        try:
            _write_journal(journal, record)
        except OSError as exc:
            warnings.append(f"the upload journal was not written ({exc})")
        self._follow_up(vid, thumbnail, captions, playlist, warnings)
        return url

    def _earlier_attempt(self, record: dict, video: Path, size: int, title: str, ignore: set) -> str | None:
        """The video an earlier attempt to upload this same file left on the channel, if any."""
        if record.get("file") != video.name or record.get("size") != size:
            return None
        if record.get("video_id"):
            items = self.videos([record["video_id"]], "status")
            if items and (items[0].get("status") or {}).get("uploadStatus") not in ("deleted", "failed", "rejected"):
                return record["video_id"]
        for wanted in dict.fromkeys(t for t in (record.get("title"), title) if t):
            same = self.find_by_title(wanted, ignore=ignore)
            if same:
                return same[0]
        return None

    def _body(self, meta: dict, visibility: str, publish_at: datetime | None, made_for_kids: bool,
              altered_content: bool) -> dict:
        snippet = {"title": meta["title"].strip(), "description": meta.get("description") or "",
                   "tags": [str(t) for t in meta.get("tags") or []]}
        category = meta.get("category_id") or self.channel.category_id
        if category:
            snippet["categoryId"] = str(category)
        if self.channel.language:
            snippet["defaultLanguage"] = snippet["defaultAudioLanguage"] = self.channel.language
        status = {"privacyStatus": "private" if publish_at else visibility,
                  "selfDeclaredMadeForKids": bool(made_for_kids), "containsSyntheticMedia": bool(altered_content)}
        if publish_at:
            status["publishAt"] = rfc3339(publish_at)
        return {"snippet": snippet, "status": status, "paidProductPlacementDetails": {"hasPaidProductPlacement": False}}

    def _send(self, request, size: int) -> dict:
        """Drive a resumable upload to its end. After a network error or a 5xx, next_chunk first asks YouTube how far it
        got (a finished upload comes back as the video). UploadUnconfirmed when the last chunk went out and YouTube
        never answered: the video may exist."""
        from google.auth.exceptions import RefreshError
        from googleapiclient.errors import HttpError

        failures = 0
        while True:
            try:
                _, response = request.next_chunk(num_retries=3)
                if response is not None:
                    return response
                failures = 0
                continue
            except HttpError as exc:
                status, reason, _ = _error_of(exc)
                if status not in TRANSIENT_STATUS and reason not in RATE_REASONS:
                    if status in (404, 410) and _maybe_complete(request, size):  # the upload session is gone
                        raise uploader.UploadUnconfirmed(f"the upload session ended (HTTP {status}) after the last part"
                                                         " went out: the video may be on the channel") from exc
                    raise self._translate(exc, "uploading") from exc
                error: Exception = exc
            except RefreshError as exc:
                raise uploader.NeedsLogin(f"the API token stopped working: run `{login_command(self.name)}`") from exc
            except _network_errors() as exc:
                error = exc
            failures += 1
            if failures > UPLOAD_RETRIES:
                text = f"the upload stopped after {failures} failures ({type(error).__name__}: {str(error)[:200]})"
                if _maybe_complete(request, size):
                    raise uploader.UploadUnconfirmed(f"{text}: the last part may have arrived, so the video may be on "
                                                     "the channel") from error
                raise uploader.UploadError(f"{text}: no video was created") from error
            wait = min(60, 2 ** failures)
            log.warning("upload interrupted (%s), resuming in %d s", type(error).__name__, wait)
            self.sleep(wait)

    def _check_response(self, response: dict, publish_at: datetime | None, altered_content: bool,
                        warnings: list[str]) -> None:
        """What the insert answered: videos.list never returns the altered-content flag, so this is its only proof."""
        status = response.get("status") or {}
        if altered_content and status.get("containsSyntheticMedia") is not True:
            warnings.append("the response does not confirm the altered-content disclosure: check it in Studio")
        if publish_at is not None and parse_time(status.get("publishAt")) != publish_at.replace(microsecond=0):
            warnings.append(f"YouTube answered publishAt {status.get('publishAt')}, not {rfc3339(publish_at)}")

    def _follow_up(self, vid: str, thumbnail: Path | None, captions: Iterable[tuple[Path, str]], playlist: str | None,
                   warnings: list[str]) -> None:
        steps: list[tuple[str, Callable]] = []
        if thumbnail and Path(thumbnail).is_file():
            steps.append(("thumbnail", lambda: self.set_thumbnail(vid, Path(thumbnail))))
        for path, language in captions:
            if Path(path).is_file():
                steps.append((f"{language} captions",
                              lambda p=Path(path), code=language: self.add_captions(vid, p, code)))
        if playlist:
            steps.append(("playlist", lambda: self.add_to_playlist(vid, playlist)))
        for name, step in steps:
            try:
                step()
            except Exception as exc:  # noqa: BLE001 - the video is up: report it, never fail the upload
                log.warning("%s of %s failed: %s", name, vid, exc)
                reason = (str(exc) or type(exc).__name__).splitlines()[0]
                warnings.append(f"{name} was not set ({reason[:200]})")

    # ---- follow-ups and changes ------------------------------------------------------------

    def set_thumbnail(self, video_id: str, image: Path) -> None:
        """thumbnails.set. A Short takes a custom thumbnail only once YouTube has processed it: then wait and retry."""
        from googleapiclient.http import MediaFileUpload

        mime = "image/png" if Path(image).suffix.lower() == ".png" else "image/jpeg"

        def send():
            media = MediaFileUpload(str(image), mimetype=mime)
            self._run(self.service().thumbnails().set(videoId=video_id, media_body=media), "setting the thumbnail")

        try:
            send()
        except uploader.UploadError as exc:
            if isinstance(exc, LimitReached) or not self._wait_processed(video_id):
                raise
            send()

    def _wait_processed(self, video_id: str) -> bool:
        """Wait while YouTube processes the video; False when there was nothing to wait for."""
        waited = 0
        while True:
            items = self.videos([video_id], "processingDetails")
            status = ((items[0] if items else {}).get("processingDetails") or {}).get("processingStatus")
            if status != "processing":
                return waited > 0
            if waited >= PROCESSING_WAIT_S:
                return False
            self.sleep(PROCESSING_POLL_S)
            waited += PROCESSING_POLL_S

    def add_captions(self, video_id: str, srt: Path, language: str, name: str = "") -> str:
        """captions.insert of a timed subtitle file; when that language and name already have a track, replace it."""
        from googleapiclient.http import MediaFileUpload

        def media():
            return MediaFileUpload(str(srt), mimetype="application/octet-stream")

        body = {"snippet": {"videoId": video_id, "language": language, "name": name, "isDraft": False}}
        try:
            self._run(self.service().captions().insert(part="snippet", body=body, media_body=media()),
                      f"adding {language} captions")
            return "published"
        except uploader.UploadError as exc:
            if "captionExists" not in str(exc):
                raise
            exists = exc
        tracks = self._run(self.service().captions().list(part="snippet", videoId=video_id), "listing captions")
        for track in tracks.get("items") or []:
            snippet = track.get("snippet") or {}
            if (snippet.get("language"), snippet.get("name", "")) == (language, name) and \
                    str(snippet.get("trackKind")).lower() != "asr":
                self._run(self.service().captions().update(part="snippet", media_body=media(),
                                                           body={"id": track["id"], "snippet": {"isDraft": False}}),
                          f"replacing {language} captions")
                return "replaced"
        raise exists

    def playlists(self) -> dict[str, str]:
        """{title: id} of the channel's playlists."""
        found: dict[str, str] = {}
        token = None
        while True:
            page = {"pageToken": token} if token else {}
            data = self._run(self.service().playlists().list(part="snippet", mine=True, maxResults=50, **page),
                             "listing playlists")
            for item in data.get("items") or []:
                found.setdefault(studio.norm_title(item["snippet"]["title"]), item["id"])
            token = data.get("nextPageToken")
            if not token:
                return found

    def ensure_playlist(self, title: str, description: str = "") -> tuple[str, str]:
        """(id, "already there" | "created"): the public playlist of that title."""
        have = self.playlists().get(studio.norm_title(title))
        if have:
            return have, "already there"
        body = {"snippet": {"title": title, "description": description}, "status": {"privacyStatus": "public"}}
        item = self._run(self.service().playlists().insert(part="snippet,status", body=body), "creating a playlist")
        return item["id"], "created"

    def _in_playlist(self, playlist_id: str, video_id: str) -> bool:
        data = self._run(self.service().playlistItems().list(part="id", playlistId=playlist_id, videoId=video_id),
                         "reading a playlist")
        return bool(data.get("items"))

    def in_playlist(self, video_id: str, title: str) -> bool:
        playlist_id = self.playlists().get(studio.norm_title(title))
        return bool(playlist_id) and self._in_playlist(playlist_id, video_id)

    def add_to_playlist(self, video_id: str, title: str, description: str = "") -> str:
        if not self.channel.create_playlists and studio.norm_title(title) not in self.playlists():
            raise uploader.UploadError(f"no playlist {title!r}: {self.name}'s playlists are not created here")
        playlist_id, _ = self.ensure_playlist(title, description)
        if self._in_playlist(playlist_id, video_id):
            return "already there"
        body = {"snippet": {"playlistId": playlist_id, "resourceId": {"kind": "youtube#video", "videoId": video_id}}}
        self._run(self.service().playlistItems().insert(part="snippet", body=body), "adding to the playlist")
        return "added"

    def _set_status(self, video_id: str, changes: dict, altered_content: bool) -> dict:
        items = self.videos([video_id], "status")
        if not items:
            raise uploader.UploadError(f"no video {video_id} on the channel")
        current = items[0].get("status") or {}
        status = {k: current[k] for k in ("privacyStatus", "license", "embeddable", "publicStatsViewable",
                                          "selfDeclaredMadeForKids") if k in current}
        status["containsSyntheticMedia"] = altered_content  # videos.list never returns it; omitting it resets it
        status.update(changes)
        response = self._run(self.service().videos().update(part="status", body={"id": video_id, "status": status}),
                             "changing the status")
        return response.get("status") or {}

    def delete_video(self, video_id: str) -> None:
        """Delete an upload (owner, 1 Jan: superseded private uploads; bin/delete_superseded.py checks what may go)."""
        self._run(self.service().videos().delete(id=video_id), "deleting the video")

    def set_visibility(self, video_id: str, visibility: str, *, altered_content: bool = True) -> str:
        """Make an uploaded video public, unlisted or private now (a schedule is dropped)."""
        new = self._set_status(video_id, {"privacyStatus": visibility}, altered_content)
        if new.get("privacyStatus") != visibility or new.get("publishAt"):
            left = f" with its schedule ({new['publishAt']})" if new.get("publishAt") else ""
            raise uploader.UploadError(f"YouTube still says {new.get('privacyStatus')!r}{left} for {video_id}")
        return visibility.capitalize()

    def move_schedule(self, video_id: str, when: datetime, *, expect: str = "Scheduled", altered_content: bool = True,
                      dry_run: bool = False, min_lead: timedelta = timedelta(minutes=60)) -> dict:
        """Give an uploaded video a new publish time, after checking that it reads as `expect` (Scheduled, or Private to
        schedule a retired one again) and that its own publish time is not about to pass. A dry run only reads."""
        before = self.read_back(video_id)
        if not before["found"]:
            raise uploader.UploadError(f"no video {video_id} on the channel")
        if before["state"] != expect:
            raise uploader.UploadError(f"YouTube shows {before['state']}, not {expect}: not touching it")
        current = before.get("publish_at")
        if current and datetime.strptime(current, "%Y-%m-%d %H:%M").replace(tzinfo=self.tz) <= self.now() + min_lead:
            raise uploader.UploadError(f"it publishes at {current}, less than "
                                       f"{int(min_lead.total_seconds() // 60)} minutes away: not touching it")
        out = {"state_before": before["state"], "publish_at_before": current}
        if not dry_run:
            self.set_schedule(video_id, when, altered_content=altered_content)
            want = f"{when.astimezone(self.tz):%Y-%m-%d %H:%M}"
            after = self.read_back_when(video_id, lambda i: i.get("publish_at") == want)
            out.update(state_after=after.get("state"), publish_at=after.get("publish_at"))
        return out

    def set_schedule(self, video_id: str, when: datetime, *, altered_content: bool = True) -> str:
        """Private until `when`, then public (only for a video that has never been public)."""
        if when <= self.now():
            raise uploader.UploadError(f"{when:%d %b %H:%M %Z} is not in the future")
        new = self._set_status(video_id, {"privacyStatus": "private", "publishAt": rfc3339(when)}, altered_content)
        if parse_time(new.get("publishAt")) != when.replace(microsecond=0):
            raise uploader.UploadError(f"YouTube did not keep the schedule of {video_id} ({new.get('publishAt')})")
        return f"Scheduled for {when.astimezone(self.tz):%d %b %Y %H:%M}"

    def update_details(self, video_id: str, *, title: str | None = None, description: str | None = None,
                       add_tags: Iterable[str] = (), drop_tags: Iterable[str] = ()) -> dict:
        """Change title, description and tags of an uploaded video; the rest of its snippet is kept."""
        items = self.videos([video_id], "snippet")
        if not items:
            raise uploader.UploadError(f"no video {video_id} on the channel")
        current = items[0]["snippet"]
        snippet = {k: current[k] for k in ("title", "description", "tags", "categoryId", "defaultLanguage",
                                           "defaultAudioLanguage") if k in current}
        if title is not None:
            snippet["title"] = title.strip()
        if description is not None:
            snippet["description"] = description
        unwanted = set(drop_tags)
        tags = [t for t in snippet.get("tags") or [] if t not in unwanted]
        for tag in add_tags:
            if tag.lower() not in {t.lower() for t in tags} and _tags_length(tags + [tag]) <= TAGS_MAX_CHARS:
                tags.append(tag)
        snippet["tags"] = tags
        response = self._run(self.service().videos().update(part="snippet", body={"id": video_id, "snippet": snippet}),
                             "changing the details")
        return response.get("snippet") or {}


# ---- ytauto's own pipeline ---------------------------------------------------------------------


def upload_for_pipeline(video: Path, meta: dict, *, cfg: Config, visibility: str, made_for_kids: bool,
                        schedule_at: datetime | None, thumbnail: Path | None, altered_content: bool,
                        captions: list[tuple[Path, str]], journal: Path, ignore: Iterable[str],
                        replaces: str | None, warnings: list[str]) -> str:
    """Pipeline.upload_job's upload in api mode (the counterpart of uploader.upload)."""
    return Api(cfg, pipeline_channel(cfg)).upload(
        video, meta, visibility=visibility, publish_at=schedule_at, made_for_kids=made_for_kids,
        altered_content=altered_content, thumbnail=thumbnail, captions=captions, playlist=meta.get("playlist"),
        ignore=ignore, replaces=replaces, journal=journal, warnings=warnings)


class VerifySession:
    """verify.py's Session through the API: rows built from videos.list. There are no drafts to finish."""

    name = "api"

    def __init__(self, pipeline, api: Api | None = None):
        self.pipeline = pipeline
        self.api = api

    def __enter__(self) -> "VerifySession":
        self.api = self.api or Api(self.pipeline.cfg, pipeline_channel(self.pipeline.cfg))
        self.api.service()
        return self

    def __exit__(self, *exc) -> None:
        return None

    def scan(self):
        from .verify import Scan

        ids = [vid for vid, _ in self.api.recent_uploads()]
        for job in self.pipeline.store.list(("done", "uploading", "failed")):
            if job.video_url:
                with contextlib.suppress(ValueError):
                    ids.append(uploader.video_id(job.video_url))
        return Scan([self._row(item, n) for n, item in enumerate(self.api.videos(ids))])

    def _row(self, item: dict, index: int) -> studio.Row:
        info = self.api.info(item)
        stamp = info["publish_at"] if info["state"] == "Scheduled" else info["published_at"]
        seen = None
        if stamp:
            when = datetime.strptime(stamp, "%Y-%m-%d %H:%M")
            seen = studio.Seen(when.date(), when.time())
        short = duration_seconds((item.get("contentDetails") or {}).get("duration")) <= SHORT_MAX_S
        return studio.Row(tab="short" if short else "upload", page=1, index=index,
                          title=studio.norm_title(info["title"]), state=info["state"], video_id=item["id"],
                          date_text=stamp or "", seen=seen,
                          text=f"{info['title']} | {info['state']} {stamp or ''}"[:240])

    def finish(self, row: studio.Row, visibility: str, schedule_at: datetime | None, shots: Path) -> str:
        raise uploader.UploadError("the API has no drafts to finish")


def schedule_readback(cfg: Config, video_id: str, expect: str | None = None, api: Api | None = None) -> dict:
    """bin/studio_schedule.py's answer from the API, in its formats: {video, state, date, time, tz, ok}."""
    api = api or Api(cfg, pipeline_channel(cfg))
    info = api.read_back(video_id)
    out = {"video": video_id, "state": info.get("state") if info["found"] else "NotFound", "date": None, "time": None,
           "tz": cfg.tz.key, "via": "api"}
    when = datetime.strptime(info["publish_at"], "%Y-%m-%d %H:%M") if info.get("publish_at") else None
    if when:
        out["date"] = f"{when:%b} {when.day}, {when.year}"
        out["time"] = f"{when.hour % 12 or 12}:{when.minute:02d} {'AM' if when.hour < 12 else 'PM'}"
    good_when = expect is None or when == datetime.strptime(expect, "%Y-%m-%d %H:%M")
    out["ok"] = out["state"] in ("Scheduled", "Public") and good_when
    return out
