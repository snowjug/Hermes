"""Tests for bin/lint_format.py (the format / before-after disclosure gate):  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, io, json, os, subprocess, sys, tempfile, unittest
from contextlib import redirect_stdout
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"

GOOD_DESC = """Ugly diagrams, fixed. Tool X is a free, open-source skill with 49,000 stars.

How it works
- Install it once, ask, get a file.

Before/after: both panels use the same input. BEFORE is a recreated illustration of what the default approach produces; AFTER follows the project's own docs and gallery.

Source: https://github.com/x/tool-x
"""
GOOD_FORMAT = {"format": "transformation", "input": "the same architecture diagram", "before": "recreated",
               "before_source": "what a default agent prompt produces, recreated as an illustration",
               "after_source": "the project's own gallery and examples"}
GOOD_CRAFT = {"hook": {"kind": "moving_number", "at": 0.5, "text": "$20,000+ struck through"}, "proof": {"at": 14.0, "licence": "Apache-2.0", "stars": "23k"},
              "intuition": {"at": 9.0, "what": "a grid where only a few squares light up"}, "captions": {"keyword_pills": True},
              "cta": {"kind": "question", "text": "Would you run it locally?"}}


def load():
    spec = importlib.util.spec_from_file_location("lint_format", BIN / "lint_format.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class FormatLintTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "daily").mkdir()
        self.old_home = os.environ.get("DAILY_HOME")
        os.environ["DAILY_HOME"] = str(self.root)
        self.m = load()

    def tearDown(self):
        if self.old_home is None:
            os.environ.pop("DAILY_HOME", None)
        else:
            os.environ["DAILY_HOME"] = self.old_home
        self.tmp.cleanup()

    def episode(self, name="2026-12-21-toolx", title="AI Diagrams Are Ugly. This Free Skill Fixes Them", desc=GOOD_DESC, fmt=GOOD_FORMAT, scene="// ILLUSTRATION tag\n"):
        ep = self.root / "episodes" / name
        (ep / "publish").mkdir(parents=True)
        (ep / "scenes").mkdir()
        (ep / "publish" / "metadata.json").write_text(json.dumps({"title": title, "description": desc, "tags": ["a"]}))
        if fmt is not None:
            (ep / "publish" / "format.json").write_text(json.dumps(fmt))
        (ep / "scenes" / "main.ts").write_text(scene)
        return ep

    def lint(self, ep, run=None):
        with redirect_stdout(io.StringIO()):
            r, fmt = self.m.lint(ep, run)
        return r, fmt

    def claim(self, run, fmt, lane=None, now=None):
        env = dict(os.environ, DAILY_HOME=str(self.root))
        cats = ["dev-tools", "creative", "games-fun", "education", "maps-geo"]  # the registry refuses a category used by one of the last 4 topics
        self.claims = getattr(self, "claims", 0) + 1
        extra = (["--lane", lane] if lane else []) + (["--now", now] if now else [])
        p = subprocess.run([sys.executable, str(BIN / "topic_claim.py"), "claim", "--run", run, "--name", f"Tool {run}", "--repo", f"o/{run}",
                            "--category", cats[self.claims % len(cats)], "--format", fmt, *extra], capture_output=True, text=True, env=env)
        self.assertEqual(p.returncode, 0, p.stdout)

    def test_complete_transformation_piece_passes(self):
        r, fmt = self.lint(self.episode())
        self.assertEqual((r.fails, fmt), ([], "transformation"))

    def test_missing_disclosure_line_fails(self):
        r, _ = self.lint(self.episode(desc="Ugly diagrams, fixed.\n\nSource: https://github.com/x/tool-x\n"))
        self.assertTrue(any(f.startswith("before/after disclosure") for f in r.fails), r.fails)

    def test_disclosure_must_name_input_origin_of_before_and_source_of_after(self):
        weak = "Hook.\n\nBefore/after: a nicer picture.\n\nSource: https://github.com/x/tool-x\n"
        r, _ = self.lint(self.episode(desc=weak))
        msg = next(f for f in r.fails if f.startswith("before/after disclosure"))
        for needle in ('"same input"', "how BEFORE was made", "where AFTER comes from"):
            self.assertIn(needle, msg)

    def test_recreated_before_needs_the_word_illustration_or_recreated(self):
        desc = "Hook.\n\nBefore/after: both panels use the same input. BEFORE is the default approach; AFTER follows the project's own docs.\n"
        r, _ = self.lint(self.episode(desc=desc))
        self.assertIn("illustration or recreated", " ".join(r.fails))
        fixed = desc.replace("is the default approach", "is a recreated default approach")
        r, _ = self.lint(self.episode(name="2026-12-21-toolx-b", desc=fixed))
        self.assertEqual(r.fails, [])

    def test_format_json_fields_are_required_for_a_transformation(self):
        r, _ = self.lint(self.episode(fmt={"format": "transformation", "before": "guessed"}))
        text = " ".join(r.fails)
        for key in ("input", "before_source", "after_source", "format.json before"):
            self.assertIn(key, text)

    def test_pov_title_fails_whatever_the_format(self):
        r, _ = self.lint(self.episode(title="POV: you asked AI for a diagram", fmt={"format": "walkthrough"}, desc="x"))
        self.assertTrue(any(f.startswith("title POV") for f in r.fails), r.fails)

    def test_unknown_format_fails(self):
        r, _ = self.lint(self.episode(fmt={"format": "cinematic"}, desc="x"))
        self.assertTrue(any(f.startswith("format.json format") for f in r.fails), r.fails)

    def test_piece_without_format_json_only_warns_when_nothing_claims_transformation(self):
        r, fmt = self.lint(self.episode(fmt=None, desc="x"))
        self.assertEqual((r.fails, fmt), ([], "other"))
        self.assertTrue(any("publish/format.json" in w for w in r.warns))

    def test_claim_says_transformation_but_piece_has_no_format_json(self):
        self.claim("r1", "transformation")
        r, fmt = self.lint(self.episode(fmt=None, desc="x"), run="r1")
        self.assertEqual(fmt, "transformation")
        self.assertTrue(any("publish/format.json" in f for f in r.fails), r.fails)

    def test_claim_and_piece_must_agree_about_transformation(self):
        self.claim("r2", "transformation")
        r, _ = self.lint(self.episode(fmt={"format": "walkthrough"}, desc="x"), run="r2")
        msg = next(f for f in r.fails if f.startswith("claim vs piece"))
        self.assertIn("topic_claim.py format --run r2 --format walkthrough", msg)
        self.claim("r3", "other")
        r, _ = self.lint(self.episode(name="2026-12-21-toolx-c", fmt=dict(GOOD_FORMAT), desc=GOOD_DESC), run="r3")
        self.assertTrue(any(f.startswith("claim vs piece") for f in r.fails), r.fails)

    def test_other_format_mismatches_only_warn(self):
        self.claim("r4", "race")
        r, _ = self.lint(self.episode(fmt={"format": "walkthrough"}, desc="x"), run="r4")
        self.assertEqual(r.fails, [])
        self.assertTrue(any(w.startswith("claim vs piece") for w in r.warns), r.warns)

    def test_race_piece_must_say_where_the_numbers_come_from(self):
        r, _ = self.lint(self.episode(fmt={"format": "race"}, desc="x"))
        self.assertTrue(any(f.startswith("format.json numbers_source") for f in r.fails), r.fails)
        r, _ = self.lint(self.episode(name="2026-12-21-toolx-r", fmt={"format": "race", "numbers_source": "the project's own benchmark page"}, desc="x"))
        self.assertEqual(r.fails, [])

    def test_short_of_a_transformation_pair_is_linted_but_has_no_title_shape_rule(self):
        r, fmt = self.lint(self.episode(name="2026-12-21-toolx-short", title="Ugly diagram, fixed", fmt=dict(GOOD_FORMAT, short_craft=GOOD_CRAFT)))
        self.assertEqual((r.fails, fmt), ([], "transformation"))
        self.assertFalse(any(w.startswith("title shape") for w in r.warns))
        r, _ = self.lint(self.episode(name="2026-12-21-toolx2", title="Tool X diagrams"))
        self.assertTrue(any(w.startswith("title shape") for w in r.warns), r.warns)

    def test_a_short_must_carry_its_short_craft_block_when_the_rule_applies_to_its_run(self):
        short = lambda n: self.episode(name=n, title="Ugly diagram, fixed")  # GOOD_FORMAT has no short_craft block
        self.claim("r-new", "other")  # claimed now, after the rule
        r, _ = self.lint(short("2026-12-21-new-short"), run="r-new")
        self.assertTrue(any(f.startswith("short_craft") and "no \"short_craft\" block" in f for f in r.fails), r.fails)
        self.claim("r-old", "other", now="2026-12-19 10:00")  # claimed before the rule: advisory unless the run opts in
        r, _ = self.lint(short("2026-12-21-old-short"), run="r-old")
        self.assertFalse(any(f.startswith("short_craft") for f in r.fails), r.fails)
        self.claim("r-hot", "other", lane="breaking", now="2026-12-19 11:00")  # a breaking-lane run is always held to it
        r, _ = self.lint(short("2026-12-21-hot-short"), run="r-hot")
        self.assertTrue(any(f.startswith("short_craft") for f in r.fails), r.fails)

    def test_recreated_before_without_an_illustration_tag_warns(self):
        r, _ = self.lint(self.episode(scene="// nothing here\n"))
        self.assertEqual(r.fails, [])
        self.assertTrue(any(w.startswith("illustration tag") for w in r.warns), r.warns)

    def test_cli_exit_codes_and_summary_line(self):
        ep = self.episode()
        p = subprocess.run([sys.executable, str(BIN / "lint_format.py"), str(ep)], capture_output=True, text=True, env=dict(os.environ, PAIR_RUNID=""))
        self.assertEqual(p.returncode, 0, p.stdout)
        self.assertTrue(json.loads(p.stdout.strip().splitlines()[-1])["pass"])
        bad = self.episode(name="2026-12-21-bad", desc="no disclosure here")
        p = subprocess.run([sys.executable, str(BIN / "lint_format.py"), str(bad)], capture_output=True, text=True, env=dict(os.environ, PAIR_RUNID=""))
        self.assertEqual(p.returncode, 1)
        self.assertIn("RESULT FAIL", p.stdout)
        p = subprocess.run([sys.executable, str(BIN / "lint_format.py"), str(self.root / "nope")], capture_output=True, text=True)
        self.assertEqual(p.returncode, 2)


if __name__ == "__main__":
    unittest.main()
