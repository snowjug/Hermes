"""The channel guard of the factory's own Studio tools (studio_retire, studio_chores, studio_reschedule, studio_schedule, studio_read, studio_stats):
each runs as written against a fake `ytauto` under a throw-away HOME and a fake playwright. Before any Studio page is opened the guard is asked; on a
wrong channel nothing is opened, the browser is closed, the lock released and the tool says to try again. (The guard itself is tested in yt-automation.)"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from unittest import mock

BIN = Path(os.environ.get("DAILY_TEST_CHANNEL_BIN") or Path(__file__).resolve().parents[2] / "bin")

WRONG = "the browser is on channel UCother, not UCours, and could not be switched back; nothing was written; try again in a minute"

FAKES = {
    "ytauto/__init__.py": "",
    "ytauto/uploader.py": """
        import contextlib, os
        def log(*a):
            with open(os.environ["FAKE_LOG"], "a") as f:
                f.write(" ".join(map(str, a)) + "\\n")
        class NeedsLogin(RuntimeError): pass
        class WrongChannel(RuntimeError): pass
        SEL = {"title": ["t"], "description": ["d"], "time_input": []}
        class Reached(Exception): pass
        class Page:
            url = "about:blank"
            def goto(self, url, **kw):
                log("goto", url)
                raise Reached(url)
            def on(self, *a): pass
        class Ctx:
            def __init__(self): self.pages = [Page()]
            def set_default_timeout(self, ms): pass
            def new_page(self): return Page()
            def close(self): log("ctx.close")
        def _launch(pw, cfg, profile_dir, tz):
            log("launch")
            return Ctx()
        def ensure_channel(page, cfg):
            log("ensure_channel", cfg.get("channel_id"))
            mode = os.environ.get("FAKE_CHANNEL", "ok")
            if mode == "wrong":
                raise WrongChannel(os.environ["FAKE_WRONG"])
            if mode == "signedout":
                raise NeedsLogin("YouTube is signed out")
        def _check_signed_in(page): pass
        def video_id(url): return url[-11:]
        def _studio_date(when): return "Dec 30, 2026"
        def _studio_time(when): return "2:00 PM"
        def _step(page, shots, name): return contextlib.nullcontext()
    """,
    "ytauto/config.py": """
        import os
        from pathlib import Path
        from zoneinfo import ZoneInfo
        class Cfg:
            uploader = {"channel_id": "UCours", "channel_handle": "@ours", "step_timeout_seconds": 5}
            tz = ZoneInfo("Asia/Kolkata")
            def path(self, name): return Path(os.environ["HOME"]) / name
        def load_config(path): return Cfg()
    """,
    "ytauto/pipeline.py": """
        from ytauto.uploader import log
        import os
        VERIFY_KEY = "_verify"
        class AlreadyRunning(RuntimeError): pass
        def lock_path(cfg): return "lock"
        class single_instance:
            def __init__(self, path): pass
            def __enter__(self):
                log("lock")
                with open(os.environ["FAKE_LOG"] + ".wait", "w") as f:
                    f.write(os.environ.get("YTAUTO_LOCK_WAIT_S", "0"))  # what the real single_instance waits with
            def __exit__(self, *a): log("unlock")
        def upload_info(job): return job.hints.get("_upload", {})
        def with_upload_info(job, **changes): return {}
    """,
    "ytauto/scheduling.py": """
        from datetime import datetime
        def parse_when(text, tz): return datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=tz)
    """,
    "ytauto/db.py": """
        from datetime import datetime, timezone
        def from_iso(text): return datetime.fromisoformat(text) if text else None
        def to_iso(when): return when.isoformat()
        def utcnow(): return datetime.now(timezone.utc)
    """,
    "ytauto/cli.py": """
        from datetime import datetime, timedelta, timezone
        from pathlib import Path
        class Job:
            id, status, video_url = "20261222-abcdef", "done", "https://youtu.be/AAAAAAAAAAA"
            hints = {"_upload": {"visibility": "public", "schedule_at": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()}}
            work_dir = Path(".")
        class Store:
            def get(self, job_id): return Job()
        class P:
            store = Store()
        def _pipeline(cfg): return P()
    """,
}
PLAYWRIGHT = """
    class _PW:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def start(self): return self
        def stop(self): pass
    def sync_playwright(): return _PW()
"""
# enter the tool's real browser driver, say how it went
ENTER = """
import importlib.util, sys
spec = importlib.util.spec_from_file_location("tool", sys.argv[1])
tool = importlib.util.module_from_spec(spec)
sys.path.insert(0, str(__import__("pathlib").Path(sys.argv[1]).parent))
sys.modules["tool"] = tool
spec.loader.exec_module(tool)
try:
    with tool.StudioDriver() as drv:
        print("ENTERED")
except Exception as exc:
    print("RAISED", type(exc).__name__, exc)
"""


class ChannelToolTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.yt = self.home / "hermes-run/Hermes/yt-automation"
        for name, code in FAKES.items():
            (self.yt / name).parent.mkdir(parents=True, exist_ok=True)
            (self.yt / name).write_text(textwrap.dedent(code), encoding="utf-8")
        (self.home / "pw/playwright").mkdir(parents=True)
        (self.home / "pw/playwright/__init__.py").write_text("", encoding="utf-8")
        (self.home / "pw/playwright/sync_api.py").write_text(textwrap.dedent(PLAYWRIGHT), encoding="utf-8")
        self.log = self.home / "calls.log"

    def tearDown(self):
        self.tmp.cleanup()

    def run_py(self, argv, channel="ok"):
        self.log.unlink(missing_ok=True)
        env = {**os.environ, "HOME": str(self.home), "DAILY_HOME": str(self.home / "hermes-run"), "PYTHONPATH": str(self.home / "pw"),
               "FAKE_LOG": str(self.log), "FAKE_CHANNEL": channel, "FAKE_WRONG": WRONG}
        return subprocess.run([sys.executable, *argv], capture_output=True, text=True, env=env, timeout=60)

    def calls(self):
        return self.log.read_text(encoding="utf-8").splitlines() if self.log.exists() else []

    SCRIPTS = {"studio_schedule.py": ["AAAAAAAAAAA"], "studio_read.py": ["AAAAAAAAAAA"], "studio_stats.py": ["AAAAAAAAAAA"],
               "studio_reschedule.py": ["20261222-abcdef", "2027-01-05 14:00"]}

    def test_the_studio_tools_of_an_upload_queue_for_the_robot_lock(self):
        """MISTAKES M199: studio_reschedule gave up at once while other callers queued, and a breaking pair slipped three days."""
        with mock.patch.dict(os.environ):
            os.environ.pop("YTAUTO_LOCK_WAIT_S", None)
            for tool in ("studio_reschedule.py", "studio_schedule.py", "studio_read.py"):
                with self.subTest(tool):
                    self.run_py([str(BIN / tool), *self.SCRIPTS[tool]])
                    self.assertGreater(float(Path(str(self.log) + ".wait").read_text()), 0)
                    Path(str(self.log) + ".wait").unlink()

    def test_the_scripts_open_no_studio_page_on_another_channel(self):
        for tool, args in self.SCRIPTS.items():
            with self.subTest(tool):
                r = self.run_py([str(BIN / tool), *args], channel="wrong")
                self.assertNotEqual(r.returncode, 0, r.stdout)
                self.assertIn("try again in a minute", r.stdout + r.stderr)
                calls = self.calls()
                self.assertIn("ensure_channel UCours", calls)
                self.assertFalse([c for c in calls if c.startswith("goto")], calls)
                self.assertIn("ctx.close", calls)

    def test_the_scripts_ask_for_the_channel_before_the_first_page(self):
        for tool, args in self.SCRIPTS.items():
            with self.subTest(tool):
                self.run_py([str(BIN / tool), *args])
                calls = self.calls()
                gotos = [i for i, c in enumerate(calls) if c.startswith("goto")]
                self.assertTrue(gotos and calls.index("ensure_channel UCours") < gotos[0], calls)

    def test_stats_reads_the_engagement_tab_of_a_short_only(self):
        with open(self.yt / "ytauto/uploader.py", "a", encoding="utf-8") as f:
            f.write(textwrap.dedent("""
                class Locator:
                    def __init__(self, page): self.page, self.first, self.want = page, self, None
                    def inner_text(self, **kw):
                        if self.page.tab == "Engagement":
                            return "36.9%\\nStayed to watch\\n119%\\nAverage percentage viewed"
                        kind = "Short" if "SSSSSSSSSSS" in self.page.url else "video"
                        return "Views\\n10\\nHow viewers found this " + kind
                    def filter(self, has_text):
                        self.want = has_text
                        return self
                    def locator(self, sel): return self
                    def click(self, **kw):
                        log("click", self.want)
                        self.page.tab = self.want
                class Page:
                    url, tab = "about:blank", None
                    def goto(self, url, **kw):
                        log("goto", url)
                        self.url, self.tab = url, "Reach"
                    def wait_for_timeout(self, ms): pass
                    def locator(self, sel): return Locator(self)
                def _dismiss_interstitials(page): pass
                """))
        r = self.run_py([str(BIN / "studio_stats.py"), "SSSSSSSSSSS", "VVVVVVVVVVV"])
        self.assertEqual(r.returncode, 0, r.stderr)
        short, video = [json.loads(line) for line in r.stdout.strip().splitlines()]
        self.assertEqual(short["engagement"], "36.9% | Stayed to watch | 119% | Average percentage viewed")
        self.assertIn("How viewers found this Short", short["text"])
        self.assertNotIn("engagement", video)
        self.assertEqual([c.split("/")[-2] if c.startswith("goto") else c for c in self.calls() if c.startswith(("goto", "click"))], ["tab-reach_viewers", "click Engagement", "tab-reach_viewers"])

    def test_the_drivers_that_write_stop_on_another_channel_and_release_everything(self):
        for tool in ("studio_retire.py", "studio_chores.py"):
            with self.subTest(tool):
                r = self.run_py(["-c", ENTER, str(BIN / tool)], channel="wrong")
                self.assertIn("RAISED Busy", r.stdout, r.stdout + r.stderr)
                self.assertIn("nothing was written", r.stdout)
                calls = self.calls()
                self.assertEqual(calls[:3], ["lock", "launch", "ensure_channel UCours"])
                self.assertIn("ctx.close", calls)
                self.assertIn("unlock", calls)
                signed_out = self.run_py(["-c", ENTER, str(BIN / tool)], channel="signedout")
                self.assertIn("RAISED SignedOut", signed_out.stdout, signed_out.stdout + signed_out.stderr)
                self.assertIn("unlock", self.calls())
                ours = self.run_py(["-c", ENTER, str(BIN / tool)])
                self.assertIn("ENTERED", ours.stdout, ours.stdout + ours.stderr)
                self.assertEqual(self.calls()[:3], ["lock", "launch", "ensure_channel UCours"])

    def test_retire_answers_75_on_another_channel_and_4_when_signed_out(self):
        for channel, code, text in (("wrong", 75, "try again in a minute"), ("signedout", 4, "signed out")):
            with self.subTest(channel):
                r = self.run_py([str(BIN / "studio_retire.py"), "--dry-run", "AAAAAAAAAAA"], channel=channel)
                self.assertEqual(r.returncode, code, r.stdout + r.stderr)
                self.assertIn(text, json.loads(r.stdout.strip().splitlines()[-1])["note"])
                self.assertFalse([c for c in self.calls() if c.startswith("goto")])


if __name__ == "__main__":
    unittest.main()
