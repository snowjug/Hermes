"""Tests for bin/start-pair.sh, the launcher of every pair builder: it is run with a FAKE `copilot` (a script that records its arguments) in a throw-away HOME, so no session starts.
What must hold: (1) the prompt still begins with the exact sentence the supervisor matches builders by (MISTAKES M10: a launcher change once made live builders invisible), the learning-loop
sentence comes AFTER it; (2) the deny rules keep the owner's projects, the supervisor, the gates and the owner's token file out of reach (MISTAKES M8).
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, re, subprocess, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
START = Path(os.environ.get("DAILY_TEST_START_PAIR") or (BIN / "start-pair.sh"))  # DAILY_TEST_START_PAIR: a working copy instead of the live launcher
SUP = BIN / "daily_supervisor.py"
RUNID = "r20261221-1500-1"


def run_launcher(home: Path, **env):
    (home / ".local/bin").mkdir(parents=True, exist_ok=True)
    fake = home / ".local/bin/copilot"  # the launcher puts $HOME/.local/bin first in PATH
    fake.write_text("#!/usr/bin/env python3\nimport json, os, sys\nopen(os.path.expanduser('~/argv.json'), 'w').write(json.dumps(sys.argv[1:]))\n")
    fake.chmod(0o755)
    (home / "hermes-run/Hermes").mkdir(parents=True, exist_ok=True)
    e = {**os.environ, "HOME": str(home), **env}
    r = subprocess.run(["bash", str(START), RUNID], capture_output=True, text=True, env=e, timeout=60)
    assert r.returncode == 0, r.stderr
    return json.loads((home / "argv.json").read_text())


class LauncherTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_the_prompt_keeps_the_strings_the_supervisor_matches_on(self):
        argv = run_launcher(self.home, PAIR_ATTEMPT="2")
        prompt = argv[argv.index("-i") + 1]
        self.assertTrue(prompt.startswith(f"You are pair builder {RUNID} for the Tool Man channel (attempt 2). Read ~/hermes-run/daily/DAILY-SPEC.md"))
        self.assertIn(f"pair builder {RUNID} for the Tool Man", prompt)
        spec = importlib.util.spec_from_file_location("supervisor_for_pattern", SUP)  # the supervisor's own pattern, not a copy of it
        sup = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(sup)
        m = sup.BUILDER_PROMPT.search(prompt.encode())
        self.assertEqual(m.group(1).decode(), RUNID)  # old_builder_sessions() finds the transcript by it
        sentence_end = prompt.index("Never ask questions.")
        self.assertLess(sentence_end, prompt.index("PLAYBOOK.md"))  # what the learning loop adds comes after the monitored sentence
        self.assertIn("deviating from a SUPPORTED rule needs a one-line reason in LOG.md", prompt)
        self.assertIn("mistakes.py (RUNBOOK section 12)", prompt)

    def test_a_short_only_run_is_told_to_build_no_video(self):
        argv = run_launcher(self.home, PAIR_LANE="short")
        self.assertIn("LANE: short. Build ONE Short of its own and NO video", argv[argv.index("-i") + 1])

    def test_a_rework_run_is_told_to_follow_its_brief_instead_of_the_lane(self):
        argv = run_launcher(self.home, PAIR_LANE="long", PAIR_BRIEF="daily/REWORK-30DEC.md")
        prompt = argv[argv.index("-i") + 1]
        self.assertIn("Read ~/hermes-run/daily/REWORK-30DEC.md first", prompt)
        self.assertNotIn("build ONE 8.5-11 minute video", prompt)
        self.assertIn(f"pair builder {RUNID} for the Tool Man", prompt)

    def test_the_spec_names_the_launchers_model(self):
        argv = run_launcher(self.home)
        self.assertIn(argv[argv.index("--model") + 1], (BIN.parent / "daily/DAILY-SPEC.md").read_text(encoding="utf-8"))  # M219

    def test_the_breaking_lane_sentence_is_still_appended(self):
        argv = run_launcher(self.home, PAIR_LANE="breaking", PAIR_PRIORITY_ENTRY="P3")
        prompt = argv[argv.index("-i") + 1]
        self.assertIn("LANE: breaking. Your topic is priority entry P3", prompt)
        self.assertLess(prompt.index("PLAYBOOK.md"), prompt.index("LANE: breaking"))

    def test_the_launcher_denies_the_token_file_and_protects_the_gates(self):
        argv = run_launcher(self.home)
        denied = {a.split("=", 1)[1] for a in argv if a.startswith("--deny-tool=")}
        for rule in ("read(~/.copilot/config.json)",  # the owner's OAuth token (MISTAKES M8)
                     "read(~/hermes-run/secrets/**)", "shell(cat ~/hermes-run/secrets/*)", "write(~/hermes-run/secrets/**)",  # the owner's vidIQ key: builders call bin/vidiq.py and never open it (addendum 5b)
                     "write(~/hermes-run/bin/vidiq.py)", "write(~/hermes-run/bin/vidiq_digest.py)", "write(~/hermes-run/daily/vidiq/**)",  # the budget guard and its output are not a builder's to change
                     "write(~/hermes-run/bin/lint_publish.py)", "write(~/hermes-run/bin/lint_format.py)", "write(~/hermes-run/bin/final_gate.sh)",  # the gates
                     "write(~/hermes-run/daily/PLAYBOOK.md)", "write(~/hermes-run/daily/MISTAKES.md)",  # rows go in through bin/mistakes.py, rules through the review
                     "write(~/hermes-run/daily/NO-CHORES)", "write(~/hermes-run/daily/NO-ANALYTICS)",  # a builder never sets the owner's kill switches
                     # SOUND (RUNBOOK section 18): the sparse profile, its gates, the SOUND-READY marker and the replacement tools of the main agent are not a builder's to change or run
                     "write(~/hermes-run/daily/SOUND-READY)", "write(~/hermes-run/daily/NO-REPLACE)", "write(~/hermes-run/daily/replace.json)", "write(~/hermes-run/daily/retire.json)",
                     "write(~/hermes-run/bin/upload_piece.py)", "write(~/hermes-run/bin/studio_retire.py)", "write(~/hermes-run/bin/sound_replace.py)",
                     "write(~/hermes-run/bin/ytid.py)", "write(~/hermes-run/bin/bed_compare.py)", "write(~/hermes-run/bin/studio_schedule.py)", "write(~/hermes-run/bin/studio_read.py)", "write(~/hermes-run/bin/rq)",
                     "shell(python3 ~/hermes-run/bin/studio_retire.py:*)", "shell(python3 ~/hermes-run/bin/sound_replace.py:*)",
                     "write(~/hermes-run/Hermes/Motion_as_kit/analysis/sfx_sparse.py)", "write(~/hermes-run/Hermes/Motion_as_kit/analysis/sfx_mix.py)", "write(~/hermes-run/Hermes/Motion_as_kit/analysis/qa_audio.py)",
                     "write(~/hermes-run/Hermes/Motion_as_kit/analysis/music_policy.py)",
                     # the rules that were there before must all still be there
                     "shell(git push)", "shell(git push:*)", "shell(pkill:*)", "shell(crontab:*)", "write(~/Tailgate/**)", "write(~/.tailgate/**)", "read(~/.tailgate/**)",
                     "write(~/Beekeeper/**)", "read(~/beekeeper-run/**)", "read(~/.ssh/**)", "write(~/hermes-run/bin/daily_supervisor.py)", "write(~/hermes-run/bin/start-pair.sh)",
                     "write(~/hermes-run/daily/PRIORITY-TOPICS.md)", "write(~/hermes-run/Hermes/yt-automation/state.db)"):
            self.assertIn(rule, denied, rule)
        self.assertEqual(argv[argv.index("--model") + 1], "claude-sonnet-5.6")  # the owner's model since 22 Dec; autopilot, max effort and long context as before
        self.assertEqual(argv[argv.index("--reasoning-effort") + 1], "max")
        self.assertEqual(argv[argv.index("--context") + 1], "long_context")
        self.assertIn("--autopilot", argv)


if __name__ == "__main__":
    unittest.main()
