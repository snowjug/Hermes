"""Tests for the SHORT CRAFT check (bin/short_craft.py through bin/lint_format.py):  python3 -m unittest discover -s ~/hermes-run/daily/tests -v
The measured part runs on tiny Shorts generated with ffmpeg, the declared part on dictionaries."""
import importlib.util, io, json, os, shutil, subprocess, sys, tempfile, unittest
from contextlib import redirect_stdout
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
HAVE_FFMPEG = shutil.which("ffmpeg") is not None


def load(name):
    spec = importlib.util.spec_from_file_location(name, BIN / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules.setdefault(name, mod)
    spec.loader.exec_module(mod)
    return mod


SC = load("short_craft")
LF = load("lint_format")
W, H = SC.W, SC.H
GOOD_CRAFT = {"hook": {"kind": "typed_headline", "at": 0.4, "text": "Run huge models on a 16 GB laptop?"},
              "proof": {"at": 14.0, "licence": "Apache-2.0", "stars": "23k"},
              "intuition": {"at": 9.0, "what": "a grid where only a few squares light up per word"},
              "captions": {"keyword_pills": True},
              "cta": {"kind": "question", "text": "Would you run it locally?"}}


def frames(pattern, seconds):
    """one 48x84 grey frame per 0.1 s; pattern(i) -> bytes of one frame"""
    return [pattern(i) for i in range(int(seconds * SC.FPS))]


def block(level):
    return bytes([level]) * (W * H)


class MeasureTests(unittest.TestCase):
    def test_a_still_picture_is_one_long_gap_with_no_hook_motion(self):
        m = SC.analyse(frames(lambda i: block(40), 30), 30.0, [])
        self.assertEqual((m["cuts"], m["max_gap_s"], m["hook_motion"]), (0, 30.0, 0.0))

    def test_a_new_visual_every_3_seconds_passes_and_every_4_seconds_does_not(self):
        swap = lambda every: (lambda i: block(0 if (i // (every * 10)) % 2 == 0 else 200))
        three = SC.analyse(frames(swap(3), 30), 30.0, [])
        self.assertEqual(three["cuts"], 9)
        self.assertLessEqual(three["max_gap_s"], SC.GAP_MAX_S)
        four = SC.analyse(frames(swap(4), 30), 30.0, [])
        self.assertGreater(four["max_gap_s"], SC.GAP_MAX_S)
        self.assertEqual([round(x) for x in four["longest_gap"]][1] - [round(x) for x in four["longest_gap"]][0] >= 4, True)

    def test_small_motion_is_hook_motion_but_never_a_new_visual(self):
        # 6 % of the picture toggles every step: a rolling counter or a typed headline, not a cut
        moving = lambda i: bytes(200 if (p % 17 == 0 and i % 2 == 0) else 0 for p in range(W * H))
        m = SC.analyse(frames(moving, 20), 20.0, [])
        self.assertEqual((m["cuts"], m["hook_motion"]), (0, 1.0))

    def test_silences_are_reported_with_their_longest(self):
        m = SC.analyse(frames(lambda i: block(40), 10), 10.0, [(2.0, 0.5), (7.0, 0.9)])
        self.assertEqual((m["max_silence_s"], len(m["silences"])), (0.9, 2))


class Rep:
    def __init__(self):
        self.fails, self.warns, self.oks = [], [], []

    def ok(self, name, detail=""):
        self.oks.append(name)

    def warn(self, name, detail):
        self.warns.append(f"{name}: {detail}")

    def fail(self, name, detail):
        self.fails.append(f"{name}: {detail}")


GOOD_MEASURED = {"duration_s": 30.0, "cuts": 9, "cut_times": [], "max_gap_s": 3.2, "longest_gap": [4.0, 7.2], "hook_motion": 1.0, "max_silence_s": 0.1, "silences": []}


class DeclaredTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.ep = Path(self.tmp.name) / "2026-12-21-x-short"
        (self.ep / "publish").mkdir(parents=True)
        os.environ["DAILY_HOME"] = self.tmp.name

    def tearDown(self):
        os.environ.pop("DAILY_HOME", None)
        self.tmp.cleanup()

    def run_check(self, craft, measured=GOOD_MEASURED, strict=True, **kw):
        r = Rep()
        SC.check(r, self.ep, craft, measured, strict, **kw)
        return r

    def test_a_complete_block_with_good_measurements_passes(self):
        r = self.run_check(GOOD_CRAFT)
        self.assertEqual((r.fails, r.warns), ([], []))
        self.assertEqual(len(r.oks), 8)  # three measured lines plus the five declared points
        self.assertTrue({"short_craft (b) pace", "short_craft (c) no dead air", "short_craft (g) CTA"} <= set(r.oks))

    def test_pace_hook_motion_and_silence_failures_name_the_stretch(self):
        slow = dict(GOOD_MEASURED, max_gap_s=6.5, longest_gap=[3.0, 9.5], cuts=3, hook_motion=0.0, max_silence_s=0.8, silences=[[12.0, 0.8]])
        r = self.run_check(GOOD_CRAFT, slow)
        text = " | ".join(r.fails)
        self.assertIn("6.5 s without a new visual (3.0-9.5 s", text)
        self.assertIn("a silence of 0.8 s at 12.0 s", text)
        self.assertIn("still card", text)

    def test_the_same_failures_are_only_warnings_for_a_run_that_predates_the_rule(self):
        slow = dict(GOOD_MEASURED, max_gap_s=6.5, longest_gap=[3.0, 9.5], cuts=3)
        r = self.run_check(None, slow, strict=False)
        self.assertEqual(r.fails, [])
        self.assertTrue(any("advisory" in w and "6.5 s" in w for w in r.warns), r.warns)

    def test_missing_block_fails_when_strict(self):
        r = self.run_check(None)
        self.assertTrue(any("no \"short_craft\" block" in f for f in r.fails), r.fails)

    def test_each_declared_point_is_checked(self):
        bad = {"hook": {"kind": "typed_headline", "at": 3.0, "text": "x"}, "proof": {"at": 14.0, "licence": "MIT"}, "intuition": {"at": 9.0, "what": "grid"},
               "captions": {"keyword_pills": False}, "cta": {"kind": "comment_word", "text": "Comment LOCAL", "word": "LOCAL"}}
        r = self.run_check(bad)
        text = " | ".join(r.fails)
        for needle in ("(a) hook: the typed headline or moving number must start within 2 s", "(d) proof beat: stars is empty", "(e) intuition animation", "(f) captions", "pinned_comment.txt is missing"):
            self.assertIn(needle, text)

    def test_stars_may_be_absent_when_the_reason_is_given(self):
        craft = dict(GOOD_CRAFT, proof={"at": 14.0, "licence": "CC-BY-4.0", "stars_na": "a dataset on a university site, no star count"})
        self.assertEqual(self.run_check(craft).fails, [])

    def test_a_comment_word_needs_the_pinned_comment_and_an_owner_action_line(self):
        craft = dict(GOOD_CRAFT, cta={"kind": "comment_word", "text": "Comment LOCAL and tell me why", "word": "LOCAL"})
        (self.ep / "publish" / "pinned_comment.txt").write_text("Comment LOCAL: which model would you run first?")
        runs = Path(self.tmp.name) / "daily" / "runs" / "r1"
        runs.mkdir(parents=True)
        (runs / "LOG.md").write_text("- 2026-12-21T10:00:00+00:00 (metadata) nothing about the comment here\n")
        r = self.run_check(craft, run="r1")
        self.assertTrue(any("OWNER ACTION" in f for f in r.fails), r.fails)
        (runs / "LOG.md").write_text("- 2026-12-21T10:00:00+00:00 (metadata) OWNER ACTION: pin the comment from publish/pinned_comment.txt on the Short\n")
        self.assertEqual(self.run_check(craft, run="r1").fails, [])

    def test_new_format_shorts_need_no_licence_beat_or_mechanism_animation(self):
        craft = {"hook": GOOD_CRAFT["hook"], "captions": {"keyword_pills": True}, "cta": {"kind": "channel", "text": "The full list is on the channel"}}
        r = self.run_check(craft, run="r20261230-0900-1")
        self.assertEqual(r.fails, [])
        self.assertIn("short_craft (d)/(e)", r.oks)
        old = self.run_check(craft, run="r20261229-0000-1")  # the run of the old-format Short built that morning keeps them
        self.assertTrue(any("(d) proof beat" in f for f in old.fails), old.fails)
        self.assertTrue(any("(g) CTA" in f for f in old.fails), old.fails)
        self.assertTrue(SC.new_format(self.ep.with_name("2027-01-02-x-short")))  # and by the folder date
        (self.ep / "episode.json").write_text('{"fmt": "long"}')
        self.assertTrue(SC.new_format(self.ep, "r20261229-0000-1"))

    def test_one_drop_before_the_result_is_allowed_in_a_new_format_short_only(self):
        craft = dict(GOOD_CRAFT, result_at=12.8)

        def silence_fails(silences, run="r20261230-0900-1"):
            measured = dict(GOOD_MEASURED, max_silence_s=max(d for _, d in silences), silences=silences)
            return [f for f in self.run_check(craft, measured, run=run).fails if "(c)" in f]

        self.assertEqual(silence_fails([[12.1, 0.6]]), [])
        self.assertTrue(silence_fails([[12.1, 0.6]], run="r20261229-0000-1"))  # not in the old format
        self.assertTrue(silence_fails([[12.1, 0.6], [20.0, 0.5]]))  # only one
        self.assertTrue(silence_fails([[12.0, 0.8]]))  # too long
        self.assertTrue(silence_fails([[4.0, 0.6]]))  # not before the result

    def test_never_promise_a_dm(self):
        r = self.run_check(GOOD_CRAFT, desc="Comment and I will DM you the link", spoken="")
        self.assertTrue(any("never promise a DM" in f and "description" in f for f in r.fails), r.fails)
        craft = dict(GOOD_CRAFT, cta={"kind": "question", "text": "DM me for the setup guide"})
        self.assertTrue(any("the CTA" in f for f in self.run_check(craft).fails))


@unittest.skipUnless(HAVE_FFMPEG, "ffmpeg is needed to generate the test videos")
class EndToEndTests(unittest.TestCase):
    """real files: a tiny Short is generated, lint_format.py --craft-only measures it and --record writes format.json"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "daily").mkdir()
        self.ep = self.root / "episodes" / "2026-12-21-demo-short"
        (self.ep / "out").mkdir(parents=True)
        (self.ep / "publish").mkdir()
        self.env = dict(os.environ, DAILY_HOME=str(self.root), PAIR_RUNID="")

    def tearDown(self):
        self.tmp.cleanup()

    def make(self, cuts=True, moving=True, silent=None, seconds=20):
        base = "color=c=black:s=108x192:r=30:d=%d" % seconds
        if cuts:
            base += ",drawbox=x=0:y=0:w=iw:h=ih:color=white:t=fill:enable='lt(mod(t,6),3)'"
        box = "color=c=gray:s=20x20:r=30:d=%d" % seconds
        graph = "[0:v][1:v]overlay=x='mod(t*150,80)':y=20[v]" if moving else "[0:v]null[v]"  # a small moving square: motion, but never "a new visual"
        audio = "sine=f=440:d=%d" % seconds + (f",volume=enable='between(t,{silent[0]},{silent[1]})':volume=0" if silent else "")
        p = subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", base, "-f", "lavfi", "-i", box, "-f", "lavfi", "-i", audio, "-filter_complex", graph,
                            "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(self.ep / "out" / "final.mp4")], capture_output=True, text=True)
        self.assertEqual(p.returncode, 0, p.stderr)

    def lint(self, *extra):
        p = subprocess.run([sys.executable, str(BIN / "lint_format.py"), str(self.ep), "--craft-only", *extra], capture_output=True, text=True, env=self.env)
        return p.returncode, p.stdout

    def write_format(self, craft=GOOD_CRAFT):
        (self.ep / "publish" / "format.json").write_text(json.dumps({"format": "other", "short_craft": craft}))

    def test_a_paced_short_passes_and_the_measurements_are_recorded(self):
        self.make()
        self.write_format()
        code, out = self.lint("--record")
        self.assertEqual(code, 0, out)
        rec = json.loads((self.ep / "publish" / "format.json").read_text())["short_craft"]
        self.assertEqual(rec["hook"]["kind"], "typed_headline")  # what the builder wrote stays
        self.assertLessEqual(rec["measured"]["max_gap_s"], 3.5)
        self.assertEqual(rec["measured"]["max_silence_s"], 0.0)
        self.assertEqual(rec["measured"]["file"], "out/final.mp4")

    def test_a_still_short_is_refused_for_pace_and_hook(self):
        self.make(cuts=False, moving=False)
        self.write_format()
        code, out = self.lint()
        self.assertEqual(code, 1)
        self.assertIn("FAIL  short_craft (b) pace", out)
        self.assertIn("FAIL  short_craft (a) hook motion", out)

    def test_dead_air_is_refused(self):
        self.make(silent=(5.0, 6.2))
        self.write_format()
        code, out = self.lint()
        self.assertEqual(code, 1)
        self.assertIn("FAIL  short_craft (c) no dead air", out)

    def test_old_runs_are_advisory_and_new_runs_need_a_format_file(self):
        self.make(cuts=False, moving=False)  # fails (a) and (b) when strict
        env_old, env_new = dict(self.env, PAIR_RUNID="r-old"), dict(self.env, PAIR_RUNID="r-new")
        for run, when in (("r-old", "2026-12-19 10:00"), ("r-new", "2026-12-21 10:00")):
            p = subprocess.run([sys.executable, str(BIN / "topic_claim.py"), "claim", "--run", run, "--name", f"T {run}", "--repo", f"o/{run}", "--category",
                                "creative" if run == "r-old" else "education", "--now", when], capture_output=True, text=True, env=self.env)
            self.assertEqual(p.returncode, 0, p.stdout)
        run = lambda env: subprocess.run([sys.executable, str(BIN / "lint_format.py"), str(self.ep), "--craft-only"], capture_output=True, text=True, env=env)
        old = run(env_old)
        self.assertEqual(old.returncode, 0, old.stdout)
        self.assertIn("WARN  short_craft (b) pace", old.stdout)
        self.assertIn("advisory", old.stdout)
        new = run(env_new)
        self.assertEqual(new.returncode, 1, new.stdout)
        self.assertIn("FAIL  short_craft (b) pace", new.stdout)
        self.assertIn('no "short_craft" block', new.stdout)


if __name__ == "__main__":
    unittest.main()
