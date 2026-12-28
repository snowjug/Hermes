"""MISTAKES M89: a plate used a name that does not exist (ease.inOutSine) and only a still showed the error card. `rq add` type-checks the
episode's scene code (bin/typecheck_episode.py, real tsc on a throw-away kit that borrows the app) and refuses missing names."""
import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
RQ = Path(os.environ.get("DAILY_TEST_RQ") or BIN / "rq")  # DAILY_TEST_RQ: a working copy of rq before it replaces the live file
APP = Path.home() / "hermes-run/Hermes/Motion_as_kit/app"


@unittest.skipUnless((APP / "node_modules/.bin/tsc").exists(), "no tsc")
class TypecheckGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.kit = self.home / "hermes-run/Hermes/Motion_as_kit"
        (self.kit / "episodes").mkdir(parents=True)
        (self.kit / "app").symlink_to(APP)
        for name, line in (("ep-bad", "export const x = ease.inOutSine;"), ("ep-good", "export const x = ease.inOutQuad;"), ("ep-broken", "export const x = (;")):
            (self.kit / "episodes" / name / "scenes").mkdir(parents=True)
            (self.kit / "episodes" / name / "episode.json").write_text("{}", encoding="utf-8")
            (self.kit / "episodes" / name / "scenes/main.ts").write_text(f"import {{ ease }} from '@engine/util';\n{line}\n", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def rq(self, *args, run=None):
        env = {k: v for k, v in os.environ.items() if k not in ("PAIR_RUNID", "PAIR_LANE")}
        env.update({"HOME": str(self.home), **({"PAIR_RUNID": run} if run else {})})
        return subprocess.run([sys.executable, str(RQ), *args], capture_output=True, text=True, env=env, timeout=300)

    def queued(self, ep):
        return (self.home / f"hermes-run/queue/jobs/{ep}.json").exists()

    def test_a_plate_with_a_name_that_does_not_exist_is_not_queued(self):
        r = self.rq("add", "ep-bad")
        self.assertNotEqual(r.returncode, 0, r.stdout)
        self.assertIn("inOutSine", r.stderr)
        self.assertFalse(self.queued("ep-bad"))
        self.assertEqual(self.rq("add", "ep-bad", "--no-typecheck").returncode, 0)
        self.assertTrue(self.queued("ep-bad"))

    def test_a_plate_with_a_syntax_error_is_not_queued_and_says_why(self):
        r = self.rq("add", "ep-broken")
        self.assertNotEqual(r.returncode, 0, r.stdout)
        self.assertIn("error TS1", r.stderr)
        self.assertFalse(self.queued("ep-broken"))

    def test_a_builders_first_video_render_waits_for_the_fact_check(self):
        for name in ("2026-12-30-gizmo", "2026-12-30-gizmo-short"):
            (self.kit / "episodes" / name).mkdir(parents=True)
            (self.kit / "episodes" / name / "episode.json").write_text("{}", encoding="utf-8")
        r = self.rq("add", "2026-12-30-gizmo", run="r1")
        self.assertIn("no round-1 fact check", r.stderr)
        self.assertFalse(self.queued("2026-12-30-gizmo"))
        self.assertEqual(self.rq("add", "2026-12-30-gizmo-short", run="r1").returncode, 0)  # Shorts have no fact check of their own
        report = self.home / "hermes-run/batch/gizmo/reviews/r1-video-fact_checker.md"
        report.parent.mkdir(parents=True)
        report.write_text("ok\n", encoding="utf-8")
        self.assertEqual(self.rq("add", "2026-12-30-gizmo", run="r1").returncode, 0)
        report.unlink()
        (self.kit / "episodes/2026-12-30-gizmo/out/picture_parts").mkdir(parents=True)  # a re-render after fixes
        self.assertEqual(self.rq("add", "2026-12-30-gizmo", "--adopt", run="r1").returncode, 0)

    def test_a_short_of_its_own_waits_for_its_fact_check_too(self):
        ep = self.kit / "episodes/2026-12-31-doodad-short"
        ep.mkdir(parents=True)
        (ep / "episode.json").write_text('{"standalone": true}', encoding="utf-8")
        r = self.rq("add", ep.name, run="r1")
        self.assertIn("no round-1 fact check of this short", r.stderr)
        report = self.home / "hermes-run/batch/doodad/reviews/r1-short-fact_checker.md"
        report.parent.mkdir(parents=True)
        report.write_text("ok\n", encoding="utf-8")
        self.assertEqual(self.rq("add", ep.name, run="r1").returncode, 0)

    def test_a_clean_plate_is_queued(self):
        r = self.rq("add", "ep-good")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(self.queued("ep-good"))


if __name__ == "__main__":
    unittest.main()
