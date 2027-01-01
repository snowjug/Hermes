"""The YouTube Data API path, against a fake service (no network, no Google account)."""

import copy
import json
import stat
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import httplib2
import pytest
import yaml
from googleapiclient.errors import HttpError

from ytauto import cli, uploader, verify as verify_mod, youtube_api
from ytauto.config import load_config
from ytauto.db import Store
from ytauto.pipeline import Pipeline, upload_info

IST = ZoneInfo("Asia/Kolkata")
NOW = datetime(2026, 12, 28, 10, 0, tzinfo=IST).astimezone(timezone.utc)
SLOT = datetime(2026, 12, 31, 22, 0, tzinfo=IST).astimezone(timezone.utc)


@pytest.fixture(autouse=True)
def home(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path))  # YOUTUBE-STOPPED and the secrets live under HOME
    return tmp_path


def make_cfg(tmp_path):
    data = {
        "timezone": "Asia/Kolkata", "upload_method": "api",
        "uploader": {"channel_id": "UC-tool"},
        "publish": {"slots": ["22:00"], "upload_ahead_hours": 120},
        "retry": {"max_attempts": 2, "backoff_minutes": [10]},
        "api": {"secrets_dir": str(tmp_path / "secrets"), "channels": {
            "toolman": {"channel_id": "UC-tool", "category_id": "28", "language": "en", "policy_hold": str(tmp_path / "POLICY-HOLD")},
            "legacy": {"channel_id": "UC-legacy", "category_id": "24"}}},
    }
    (tmp_path / "config.yaml").write_text(yaml.safe_dump(data))
    cfg = load_config(tmp_path / "config.yaml")
    cfg.ensure_dirs()
    return cfg


def http_error(status, reason):
    content = json.dumps({"error": {"errors": [{"reason": reason}], "message": f"{reason}!"}}).encode()
    return HttpError(httplib2.Response({"status": status}), content)


class Request:
    def __init__(self, run):
        self.run = run

    def execute(self, num_retries=0):
        return self.run()


class Upload:
    """videos().insert(): raises the queued errors, then creates the video."""

    def __init__(self, fake, body):
        self.fake, self.body = fake, body
        self.resumable_uri, self.resumable_progress = None, 0

    def next_chunk(self, num_retries=0):
        if self.fake.upload_errors:
            self.resumable_uri = self.fake.session_uri
            raise self.fake.upload_errors.pop(0)
        self.resumable_uri = "https://upload/session"
        item = self.fake.add("NEW00000001", self.body["snippet"]["title"], **self.body["status"])
        return None, {"id": item["id"], "snippet": item["snippet"], "status": {**item["status"], **{
            "containsSyntheticMedia": self.body["status"]["containsSyntheticMedia"]}}}


class FakeYouTube:
    def __init__(self, channel="UC-tool"):
        self.channel = channel
        self.items = {}  # id -> videos.list item, newest first
        self.lists = {}  # playlist title -> (id, set of video ids)
        self.calls = []
        self.upload_errors = []
        self.session_uri = "https://upload/session"
        self.keeps_schedule = False  # videos.update answers with the old publishAt still there
        self.lag, self.stale = 0, {}  # videos.list shows the old item this many times after an update (seen live)

    def add(self, vid, title, privacyStatus="private", publishAt=None, duration="PT50S", **status):
        item = {"id": vid, "snippet": {"title": title, "tags": ["a", "b"], "categoryId": "28",
                                       "description": "d", "publishedAt": "2026-12-28T04:00:00Z"},
                "status": {"privacyStatus": privacyStatus, "uploadStatus": "processed", "embeddable": True,
                           "selfDeclaredMadeForKids": False, "license": "youtube", **status},
                "contentDetails": {"duration": duration}}
        item["status"].pop("containsSyntheticMedia", None)  # videos.list never returns it
        if publishAt:
            item["status"]["publishAt"] = publishAt
        self.items = {vid: item, **self.items}
        return item

    def call(self, name, kw, run):
        self.calls.append((name, kw))
        return Request(run)

    def names(self):
        return [name for name, _ in self.calls]

    def channels(self):
        fake = self

        class R:
            def list(self, **kw):
                return fake.call("channels.list", kw, lambda: {"items": [{
                    "id": fake.channel, "snippet": {"title": "Tool Man"},
                    "contentDetails": {"relatedPlaylists": {"uploads": "UU"}}}]})
        return R()

    def videos(self):
        fake = self

        class R:
            def insert(self, **kw):
                fake.calls.append(("videos.insert", kw))
                return Upload(fake, kw["body"])

            def list(self, **kw):
                return fake.call("videos.list", kw, lambda: {"items": [
                    fake.stale[i].pop() if fake.stale.get(i) else fake.items[i]
                    for i in kw["id"].split(",") if i in fake.items]})

            def update(self, **kw):
                def run():
                    item = fake.items.get(kw["body"]["id"])
                    old = item["status"].get("publishAt") if item else None
                    if item and fake.lag:
                        fake.stale[kw["body"]["id"]] = [copy.deepcopy(item) for _ in range(fake.lag)]
                    if item and "status" in kw["body"]:
                        status = {k: v for k, v in kw["body"]["status"].items() if k != "containsSyntheticMedia"}
                        item["status"] = {"uploadStatus": "processed", **status}
                    if item and "snippet" in kw["body"]:
                        item["snippet"] = {**item["snippet"], **kw["body"]["snippet"]}
                    if fake.keeps_schedule:
                        return {**kw["body"], "status": {**kw["body"]["status"], "publishAt": old}}
                    return {**kw["body"]}
                return fake.call("videos.update", kw, run)
        return R()

    def playlistItems(self):
        fake = self

        class R:
            def list(self, **kw):
                if kw.get("videoId"):
                    held = any(pid == kw["playlistId"] and kw["videoId"] in vids for pid, vids in fake.lists.values())
                    return fake.call("playlistItems.list", kw, lambda: {"items": [{"id": "x"}] if held else []})
                return fake.call("playlistItems.list", kw, lambda: {"items": [
                    {"snippet": {"title": v["snippet"]["title"], "resourceId": {"videoId": k}}}
                    for k, v in fake.items.items()]})

            def insert(self, **kw):
                snippet = kw["body"]["snippet"]

                def run():
                    for pid, vids in fake.lists.values():
                        if pid == snippet["playlistId"]:
                            vids.add(snippet["resourceId"]["videoId"])
                    return {}
                return fake.call("playlistItems.insert", kw, run)
        return R()

    def playlists(self):
        fake = self

        class R:
            def list(self, **kw):
                return fake.call("playlists.list", kw, lambda: {"items": [
                    {"id": pid, "snippet": {"title": t}} for t, (pid, _) in fake.lists.items()]})

            def insert(self, **kw):
                def run():
                    title = kw["body"]["snippet"]["title"]
                    fake.lists[title] = (f"PL{len(fake.lists)}", set())
                    return {"id": fake.lists[title][0]}
                return fake.call("playlists.insert", kw, run)
        return R()

    def thumbnails(self):
        fake = self

        class R:
            def set(self, **kw):
                return fake.call("thumbnails.set", kw, dict)
        return R()

    def captions(self):
        fake = self

        class R:
            def insert(self, **kw):
                return fake.call("captions.insert", kw, dict)
        return R()


def api(cfg, fake, channel="toolman"):
    return youtube_api.Api(cfg, channel, service=fake, sleep=lambda s: None, now=lambda: NOW)


def video_file(tmp_path, name="final.mp4"):
    f = tmp_path / name
    f.write_bytes(b"\x00" * 1000)
    return f


META = {"title": "A title", "description": "Line one", "tags": ["x", "y z"]}


def test_browser_is_the_default(tmp_path):
    (tmp_path / "config.yaml").write_text("timezone: UTC\n")
    cfg = load_config(tmp_path / "config.yaml")
    assert youtube_api.method(cfg) == youtube_api.method(cfg, "legacy") == "browser"
    (tmp_path / "config.yaml").write_text("upload_method: apii\n")
    with pytest.raises(ValueError, match="upload_method"):
        load_config(tmp_path / "config.yaml")


def test_upload_sends_the_studio_answers_and_follows_up(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    thumb, srt = tmp_path / "thumbnail.jpg", tmp_path / "captions.en.srt"
    thumb.write_bytes(b"jpg")
    srt.write_text("1\n00:00:00,000 --> 00:00:01,000\nhi\n")
    warnings = []
    url = api(cfg, fake).upload(video_file(tmp_path), META, publish_at=SLOT, thumbnail=thumb, captions=[(srt, "en")],
                                playlist="Tools", short=True, journal=tmp_path / "api-upload.json", warnings=warnings)
    assert url == "https://youtube.com/shorts/NEW00000001" and warnings == []
    insert = next(kw for name, kw in fake.calls if name == "videos.insert")
    assert insert["part"] == "snippet,status,paidProductPlacementDetails"
    assert insert["body"]["snippet"] == {"title": "A title", "description": "Line one", "tags": ["x", "y z"],
                                         "categoryId": "28", "defaultLanguage": "en", "defaultAudioLanguage": "en"}
    assert insert["body"]["status"] == {"privacyStatus": "private", "publishAt": "2026-12-31T16:30:00Z",
                                        "selfDeclaredMadeForKids": False, "containsSyntheticMedia": True}
    assert insert["body"]["paidProductPlacementDetails"] == {"hasPaidProductPlacement": False}
    assert {"thumbnails.set", "captions.insert", "playlists.insert", "playlistItems.insert"} <= set(fake.names())
    journal = json.loads((tmp_path / "api-upload.json").read_text())
    assert journal["state"] == "done" and journal["url"] == url and journal["synthetic_media"] is True


def test_the_same_title_is_never_uploaded_twice(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    fake.add("OLD00000001", "A title")
    video = video_file(tmp_path)
    with pytest.raises(youtube_api.AlreadyOnChannel) as exc:
        api(cfg, fake).upload(video, META, publish_at=SLOT, short=True)
    assert isinstance(exc.value, uploader.UploadUnconfirmed) and "videos.insert" not in fake.names()
    assert api(cfg, fake).upload(video, META, publish_at=SLOT, short=True, ignore=["OLD00000001"])  # a replaced cut


def test_an_earlier_attempt_is_adopted_not_repeated(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    video = video_file(tmp_path)
    fake.add("EARLIER0001", "A title")
    journal = tmp_path / "api-upload.json"
    journal.write_text(json.dumps({"file": "final.mp4", "size": 1000, "title": "A title", "state": "started"}))
    warnings = []
    url = api(cfg, fake).upload(video, META, publish_at=SLOT, short=False, journal=journal, warnings=warnings)
    assert url == "https://youtu.be/EARLIER0001" and "videos.insert" not in fake.names() and "earlier" in warnings[0]


def test_network_errors_resume_and_a_lost_last_part_is_unconfirmed(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    video = video_file(tmp_path)
    fake.upload_errors = [ConnectionResetError("reset"), http_error(503, "backendError")]
    assert api(cfg, fake).upload(video, META, short=True, journal=tmp_path / "a.json").endswith("NEW00000001")
    fake.items.clear()
    fake.upload_errors = [TimeoutError("timed out")] * 20
    with pytest.raises(uploader.UploadUnconfirmed, match="may be on the channel"):
        api(cfg, fake).upload(video, META, short=True, journal=tmp_path / "b.json")
    assert json.loads((tmp_path / "b.json").read_text())["state"] == "unconfirmed"
    fake.upload_errors, fake.session_uri = [TimeoutError("timed out")] * 20, None  # never got a session
    with pytest.raises(uploader.UploadError, match="no video was created"):
        api(cfg, fake).upload(video, META, short=True, journal=tmp_path / "c.json")


def test_daily_limit_reads_like_studio_limit(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    fake.upload_errors = [http_error(400, "uploadLimitExceeded")]
    with pytest.raises(youtube_api.LimitReached) as exc:
        api(cfg, fake).upload(video_file(tmp_path), META, short=True)
    assert uploader.LIMIT_PATTERNS.search(str(exc.value))


def test_guards(tmp_path, home):
    cfg, video = make_cfg(tmp_path), video_file(tmp_path)
    with pytest.raises(uploader.WrongChannel):
        api(cfg, FakeYouTube("UC-legacy")).upload(video, META, publish_at=SLOT)
    (tmp_path / "POLICY-HOLD").write_text("hold")
    fake = FakeYouTube()
    with pytest.raises(uploader.UploadError, match="no replacement"):
        api(cfg, fake).upload(video, META, publish_at=SLOT, replaces="OLD00000001")
    (tmp_path / "OWNER-APPROVED-REPLACE").write_text("OLD00000002 20261230-180bbb  # OLD00000001 is not listed\n")
    with pytest.raises(uploader.UploadError, match="no replacement"):
        api(cfg, fake).upload(video, META, publish_at=SLOT, replaces="OLD00000001")
    with pytest.raises(uploader.UploadError, match="not in the future"):  # past the hold: only the listed one
        api(cfg, fake).upload(video, META, publish_at=NOW - timedelta(minutes=1), replaces="OLD00000002")
    with pytest.raises(uploader.UploadError, match="not in the future"):
        api(cfg, fake).upload(video, META, publish_at=NOW - timedelta(minutes=1))
    (home / "YOUTUBE-STOPPED").write_text("stop")
    with pytest.raises(uploader.UploadError, match="stopped"):
        api(cfg, fake).upload(video, META, publish_at=SLOT)
    assert fake.calls == []


def test_changes_keep_the_disclosure_and_the_rest(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    fake.add("VID00000001", "A title", publishAt="2026-12-30T16:30:00Z")
    api(cfg, fake).set_visibility("VID00000001", "public")
    api(cfg, fake).set_schedule("VID00000001", SLOT)
    api(cfg, fake).update_details("VID00000001", title="New", drop_tags=["a"], add_tags=["c d"])
    public, scheduled, details = [kw["body"] for name, kw in fake.calls if name == "videos.update"]
    assert public["status"] == {"privacyStatus": "public", "license": "youtube", "embeddable": True,
                                "selfDeclaredMadeForKids": False, "containsSyntheticMedia": True}
    assert scheduled["status"]["publishAt"] == "2026-12-31T16:30:00Z" and scheduled["status"]["embeddable"]
    assert details["snippet"] == {"title": "New", "description": "d", "tags": ["b", "c d"], "categoryId": "28"}


def test_retiring_fails_unless_the_schedule_is_really_cleared(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    fake.add("VID00000001", "A title", publishAt="2026-12-30T16:30:00Z")
    fake.keeps_schedule = True
    with pytest.raises(uploader.UploadError, match="with its schedule"):
        api(cfg, fake).set_visibility("VID00000001", "private")


def test_move_schedule_checks_first_and_a_dry_run_only_reads(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    fake.add("VID00000001", "A title", publishAt="2026-12-30T16:30:00Z")  # 22:00 IST
    fake.add("VID00000002", "Soon", publishAt="2026-12-28T05:00:00Z")  # 10:30 IST, NOW is 10:00
    fake.add("VID00000003", "Retired")

    dry = api(cfg, fake).move_schedule("VID00000001", SLOT, dry_run=True)
    assert dry == {"state_before": "Scheduled", "publish_at_before": "2026-12-30 22:00"}
    assert "videos.update" not in fake.names()

    fake.lag = 2  # videos.list catches up a moment after the update
    moved = api(cfg, fake).move_schedule("VID00000001", SLOT)
    assert (moved["state_after"], moved["publish_at"]) == ("Scheduled", "2026-12-31 22:00")
    fake.lag = 0
    for vid, expect, why in [("VID00000002", "Scheduled", "less than 60 minutes"), ("VID00000003", "Scheduled", "Private"),
                             ("VID00000001", "Private", "Scheduled"), ("NOPE0000001", "Scheduled", "no video")]:
        with pytest.raises(uploader.UploadError, match=why):
            api(cfg, fake).move_schedule(vid, SLOT, expect=expect)
    assert fake.names().count("videos.update") == 1
    api(cfg, fake).move_schedule("VID00000003", SLOT, expect="Private")  # a retired upload is scheduled again
    assert fake.items["VID00000003"]["status"]["publishAt"] == "2026-12-31T16:30:00Z"


def test_kept_playlists_are_added_to_but_never_created(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    cfg.raw["api"]["channels"]["toolman"]["create_playlists"] = False
    fake.add("VID00000001", "A title")
    fake.lists["Kept"] = ("PL0", set())
    client = api(cfg, fake)
    assert client.add_to_playlist("VID00000001", "Kept") == "added"
    with pytest.raises(uploader.UploadError, match="not created"):
        client.add_to_playlist("VID00000001", "A sixth one")
    assert "playlists.insert" not in fake.names()


class Flow:
    def __init__(self, scopes):
        self.granted_scopes = scopes
        self.scopes = scopes

    def run_local_server(self, **kw):
        assert kw["open_browser"] is False and kw["port"] == 8765 and "{url}" in kw["authorization_prompt_message"]
        return self

    def to_json(self):
        return json.dumps({"refresh_token": "secret"})


def test_login_saves_only_the_right_channels_token(tmp_path):
    cfg = make_cfg(tmp_path)
    (tmp_path / "secrets").mkdir()
    (tmp_path / "secrets" / "youtube-client.json").write_text("{}")
    flow = lambda path, scopes: Flow(list(scopes))
    with pytest.raises(uploader.WrongChannel):
        youtube_api.login(cfg, "legacy", flow_factory=flow, build=lambda creds: FakeYouTube("UC-tool"))
    with pytest.raises(uploader.UploadError, match="permission"):
        youtube_api.login(cfg, "toolman", flow_factory=lambda p, s: Flow(list(s)[:1]),
                          build=lambda creds: FakeYouTube())
    token = youtube_api.token_file(cfg, "toolman")
    assert not youtube_api.token_file(cfg, "legacy").exists() and not token.exists()
    assert youtube_api.login(cfg, "toolman", flow_factory=flow, build=lambda creds: FakeYouTube()) == "Tool Man"
    assert stat.S_IMODE(token.stat().st_mode) == 0o600
    with pytest.raises(uploader.NeedsLogin, match="api-login --channel legacy"):
        youtube_api.load_credentials(cfg, "legacy")


def make_pipeline(tmp_path, api_uploader, now=NOW, slot=SLOT):
    cfg = make_cfg(tmp_path)

    def browser(*a, **kw):
        raise AssertionError("the browser uploader must not run in api mode")

    p = Pipeline(cfg, Store(cfg.db_path), now=lambda: now, uploader=browser, api_uploader=api_uploader)
    srt = tmp_path / "captions.en.srt"
    srt.write_text("1\n")
    p.add(video_file(tmp_path, "src.mp4"), publish_at=slot, metadata=META, hints={"altered_content": True},
          captions=[srt])
    return p


def test_pipeline_uploads_through_the_api(tmp_path, monkeypatch):
    fake = FakeYouTube()
    monkeypatch.setattr(youtube_api, "load_credentials", lambda cfg, channel: None)
    monkeypatch.setattr(youtube_api, "_build", lambda credentials: fake)
    slot = datetime(2099, 12, 31, 22, 0, tzinfo=IST).astimezone(timezone.utc)  # the real Api reads the real clock
    p = make_pipeline(tmp_path, youtube_api.upload_for_pipeline, now=slot - timedelta(days=3), slot=slot)
    p.tick()
    job = p.store.list()[0]
    assert job.status == "done" and job.video_url.endswith("NEW00000001"), job.last_error
    status = next(kw for name, kw in fake.calls if name == "videos.insert")["body"]["status"]
    assert status["publishAt"] == "2099-12-31T16:30:00Z" and status["containsSyntheticMedia"]
    assert "captions.insert" in fake.names() and (job.work_dir / "api-upload.json").exists()


def test_pipeline_waits_out_the_daily_limit_without_using_attempts(tmp_path):
    def api_uploader(video, meta, **kw):
        raise youtube_api.LimitReached("daily upload limit reached (test)")

    p = make_pipeline(tmp_path, api_uploader)
    p.tick()
    job = p.store.list()[0]
    assert job.status == "ready" and job.attempts == 0
    assert job.next_attempt_at.astimezone(ZoneInfo("America/Los_Angeles")).strftime("%d %H:%M") == "28 00:05"


def test_verify_reads_the_api(tmp_path):
    p = make_pipeline(tmp_path, lambda *a, **kw: "https://youtube.com/shorts/NEW00000001")
    p.tick()
    fake = FakeYouTube()
    fake.add("NEW00000001", "A title", publishAt="2026-12-31T16:30:00Z")
    session = lambda pipeline: youtube_api.VerifySession(pipeline, api(pipeline.cfg, fake))
    report = verify_mod.run(p, session_factory=session)
    assert report.exit_code == 0 and "checked on the API" in p.store.events(p.store.list()[0].id)[-1]["message"]
    del fake.items["NEW00000001"]["status"]["publishAt"]
    report = verify_mod.run(p, check_all=True, session_factory=session)
    assert report.exit_code == 1 and "shows Private" in "\n".join(report.lines)


def test_add_records_captions_and_the_replaced_video(tmp_path, capsys):
    cfg = make_cfg(tmp_path)
    store = Store(cfg.db_path)
    p = Pipeline(cfg, store, now=lambda: NOW)
    old = p.add(video_file(tmp_path, "old.mp4"), publish_at=SLOT, metadata=META)
    store.update(old.id, status="done", video_url="https://youtube.com/shorts/OLD00000001")
    srt = tmp_path / "captions.hg.srt"
    srt.write_text("1\n")
    assert cli.main(["--config", str(tmp_path / "config.yaml"), "add", str(video_file(tmp_path, "new.mp4")),
                     "--metadata", str(_meta_file(tmp_path)), "--captions", str(srt), "--replaces", old.id]) == 0
    job = store.get(capsys.readouterr().out.split(":")[0])
    assert job.hints["replaces"] == "OLD00000001"
    assert job.hints["captions"] == [{"file": "captions.hg.srt", "language": "hi-Latn"}]
    assert upload_info(job) == {}


def _meta_file(tmp_path: Path) -> Path:
    f = tmp_path / "meta.json"
    f.write_text(json.dumps(META))
    return f


def test_cli_changes_go_through_the_api(tmp_path, monkeypatch):
    fake = FakeYouTube()
    monkeypatch.setattr(youtube_api, "load_credentials", lambda cfg, channel: None)
    monkeypatch.setattr(youtube_api, "_build", lambda credentials: fake)
    cfg = make_cfg(tmp_path)
    p = Pipeline(cfg, Store(cfg.db_path), now=lambda: NOW)
    job = p.add(video_file(tmp_path), publish_at=SLOT, metadata=META)
    p.store.update(job.id, status="done", video_url="https://youtu.be/VID00000001")
    fake.add("VID00000001", "Old title", publishAt="2026-12-31T16:30:00Z")
    (job.work_dir / "thumbnail.jpg").write_bytes(b"jpg")
    for command in (["publish", job.id], ["update-details", job.id]):
        assert cli.main(["--config", str(tmp_path / "config.yaml"), *command]) == 0, command
    assert fake.items["VID00000001"]["snippet"]["title"] == "Old title"  # public: retitled there, maybe
    assert fake.items["VID00000001"]["snippet"]["description"] == "Line one"
    for command in (["update-details", job.id, "--set-title"], ["set-thumbnail", job.id],
                    ["api-check", "https://youtu.be/VID00000001"]):
        assert cli.main(["--config", str(tmp_path / "config.yaml"), *command]) == 0, command
    item = fake.items["VID00000001"]
    assert item["status"]["privacyStatus"] == "public" and item["snippet"]["title"] == "A title"
    assert "thumbnails.set" in fake.names()


def test_schedule_readback_speaks_studio_schedule(tmp_path):
    cfg, fake = make_cfg(tmp_path), FakeYouTube()
    fake.add("VID00000001", "A title", publishAt="2026-12-31T16:30:00Z")
    out = youtube_api.schedule_readback(cfg, "VID00000001", "2026-12-31 22:00", api=api(cfg, fake))
    assert out["ok"] and (out["state"], out["date"], out["time"]) == ("Scheduled", "Dec 31, 2026", "10:00 PM")
    assert not youtube_api.schedule_readback(cfg, "VID00000001", "2026-12-31 20:00", api=api(cfg, fake))["ok"]
