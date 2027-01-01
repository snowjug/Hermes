"""bin/delete_superseded.py (owner, 1 Jan): only a superseded private upload is deleted, and only once its replacement is verified."""
import importlib.util, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

spec = importlib.util.spec_from_file_location("delete_superseded_under_test", Path.home() / "hermes-run/bin/delete_superseded.py")
D = importlib.util.module_from_spec(spec)
spec.loader.exec_module(D)

NOW = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)
AHEAD = (NOW + timedelta(hours=4)).isoformat().replace("+00:00", "Z")


class FakeApi:
    def __init__(self, **videos):
        self.videos_by_id = {k: dict(v) for k, v in videos.items()}
        self.deleted = []

    def videos(self, ids, parts="status"):
        return [{"id": i, "status": dict(self.videos_by_id[i])} for i in ids if i in self.videos_by_id]

    def set_visibility(self, vid, visibility):
        self.videos_by_id[vid] = {"privacyStatus": visibility}

    def delete_video(self, vid):
        self.deleted.append(vid)
        del self.videos_by_id[vid]


class DeleteSupersededTests(unittest.TestCase):
    def run_tool(self, api, unschedule=False):
        with tempfile.TemporaryDirectory() as tmp:
            return D.run(api, "old", "new", unschedule, now=NOW, say=lambda *_: None, log=Path(tmp) / "log", pause=0)

    def test_a_private_upload_goes_once_the_replacement_is_scheduled_or_public(self):
        for new in ({"privacyStatus": "private", "publishAt": AHEAD}, {"privacyStatus": "public"}):
            api = FakeApi(old={"privacyStatus": "private"}, new=new)
            self.assertEqual((self.run_tool(api), api.deleted), (0, ["old"]))

    def test_nothing_goes_without_a_verified_replacement(self):
        for new in ({"privacyStatus": "private"}, {"privacyStatus": "private", "publishAt": "2026-12-31T00:00:00Z"}, None):
            api = FakeApi(old={"privacyStatus": "private"}, **({"new": new} if new else {}))
            self.assertEqual((self.run_tool(api), api.deleted), (2, []), new)

    def test_public_and_scheduled_videos_are_never_deleted(self):
        replacement = {"privacyStatus": "private", "publishAt": AHEAD}
        for old in ({"privacyStatus": "public"}, {"privacyStatus": "unlisted"}, {"privacyStatus": "private", "publishAt": AHEAD}):
            api = FakeApi(old=old, new=replacement)
            self.assertEqual((self.run_tool(api), api.deleted), (2, []), old)
        api = FakeApi(old={"privacyStatus": "private", "publishAt": AHEAD}, new=replacement)  # asked to drop the schedule first
        self.assertEqual((self.run_tool(api, unschedule=True), api.deleted), (0, ["old"]))


if __name__ == "__main__":
    unittest.main()
