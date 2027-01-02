"""Tests for the title and text guards of bin/lint_publish.py (DAILY-ADDENDUM-learning.md section 4): the tool's name within the first 4 words of a title, no "POV:", at most 70
characters, no < or > in the title / description / tags, the 4,900 byte description limit. They run the real script on a throw-away episode folder that holds only publish/metadata.json
(the FILE gate fails on the missing final.mp4 as it should; the assertions look at the one line each rule prints, or at the summary JSON).
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
LINT = Path(os.environ.get("DAILY_TEST_LINT") or (BIN / "lint_publish.py"))  # DAILY_TEST_LINT: a working copy (or a deliberately broken one) instead of the live file


class TitleLintTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "daily").mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def episode(self, title, desc="A free tool.\nSource: https://github.com/o/r\n#a #b #c", tags=("a", "b", "c", "d", "e", "f"), slug="2026-12-21-gizmo", pinned=None):
        ep = self.home / "episodes" / slug
        (ep / "publish").mkdir(parents=True, exist_ok=True)
        (ep / "publish/metadata.json").write_text(json.dumps({"title": title, "description": desc, "tags": list(tags)}))
        if pinned is not None:
            (ep / "publish/pinned_comment.txt").write_text(pinned)
        return ep

    def lint(self, ep, *args, **env):
        e = {k: v for k, v in os.environ.items() if k != "PAIR_RUNID"}
        e.update({"DAILY_HOME": str(self.home), **{k: str(v) for k, v in env.items()}})
        r = subprocess.run([sys.executable, str(LINT), str(ep), *args], capture_output=True, text=True, env=e, timeout=60)
        summary = json.loads(r.stdout.strip().splitlines()[-1])
        return r, summary

    def fails(self, summary, prefix):
        return [f for f in summary["fails"] if f.startswith(prefix)]

    def test_words_that_go_stale_are_warned_about(self):
        ep = self.episode("Gizmo: A Free Tool, Live Today")
        (ep / "publish/thumb_text.txt").write_text("TONIGHT ONLY\n")
        _, s = self.lint(ep, "--name", "Gizmo")
        (w,) = [w for w in s["warns"] if w.startswith("dated words")]
        self.assertIn("'today' in the title", w)
        self.assertIn("'tonight' in the thumbnail words", w)
        _, s = self.lint(self.episode("Gizmo: A Free Tool", slug="2026-12-21-other"), "--name", "Gizmo")
        self.assertEqual([w for w in s["warns"] if w.startswith("dated words")], [])

    def test_the_tool_name_must_be_within_the_first_four_words(self):
        r, s = self.lint(self.episode("DeskDive: The Free 17 MB AI Agent"), "--name", "DeskDive")
        self.assertEqual(self.fails(s, "title name"), [])
        self.assertIn("PASS    title name", r.stdout)
        r, s = self.lint(self.episode("The Free 17 MB AI Agent DeskDive Controls Your Desktop"), "--name", "DeskDive")  # the name is the 6th word
        (f,) = self.fails(s, "title name")
        self.assertIn("within its first 4 words", f)
        self.assertEqual(r.returncode, 1)  # a FAIL: upload_piece.py stops before `ytauto add`
        r, s = self.lint(self.episode("The Free Tool Rattle: Out of Bounds?"), "--name", "Rattle")  # the 4th word counts
        self.assertEqual(self.fails(s, "title name"), [])
        r, s = self.lint(self.episode("Liquid Glass UI: Free React Buttons That Bend Light"), "--name", "Liquid Glass UI")  # a name of several words
        self.assertEqual(self.fails(s, "title name"), [])
        r, s = self.lint(self.episode("Anthropic's Rattle Language: This Function Checks Itself"), "--name", "Rattle (Anthropic)", "--name", "Rattle")  # punctuation and an aka do not matter
        self.assertEqual(self.fails(s, "title name"), [])
        r, s = self.lint(self.episode("Meshtastic® Radios That Text With No Cell Service"), "--name", "Meshtastic")  # a ® does not hide the name
        self.assertEqual(self.fails(s, "title name"), [])

    def test_an_aka_counts_and_a_very_short_name_must_be_a_whole_word(self):
        r, s = self.lint(self.episode("TTBeamer: Turn Any Table Into A Game Board"), "--name", "TableTop Beamer", "--name", "TTBeamer")
        self.assertEqual(self.fails(s, "title name"), [])
        r, s = self.lint(self.episode("Go: A Free Language For Fast Servers"), "--name", "Go")
        self.assertEqual(self.fails(s, "title name"), [])
        r, s = self.lint(self.episode("Gopher Tricks: A Free Language For Servers"), "--name", "Go")  # "go" is inside "Gopher" but is not the name
        self.assertEqual(len(self.fails(s, "title name")), 1)

    def test_the_name_comes_from_the_topic_claim_of_the_run(self):
        (self.home / "daily/topics.jsonl").write_text("".join(json.dumps(d) + "\n" for d in (
            {"op": "claim", "run": "r1", "name": "Rattle (Anthropic)", "names": ["anthropicrattle", "rattle", "rattleanthropic"]},
            {"op": "claim", "run": "r2", "name": "SolidCraft", "names": ["solidcraft"]})))
        good = self.episode("Anthropic's Rattle: Out of Bounds? This Free Language Checks It")
        r, s = self.lint(good, "--run", "r1")
        self.assertEqual(self.fails(s, "title name"), [])
        self.assertIn("source: claim", "".join(self.lint(self.episode("Out of Bounds? This Free Language Checks Its Own Code"), "--run", "r1")[1]["fails"]))  # no name in the first 4 words: FAIL, naming the claim
        r, s = self.lint(self.episode("Out of Bounds? This Free Language Checks Itself"), PAIR_RUNID="r1")  # $PAIR_RUNID does the same as --run
        self.assertEqual(len(self.fails(s, "title name")), 1)
        (self.home / "daily/topics.jsonl").write_text((self.home / "daily/topics.jsonl").read_text() + json.dumps({"op": "release", "run": "r1"}) + "\n")
        r, s = self.lint(self.episode("Out of Bounds? This Free Language Checks Itself"), "--run", "r1")  # a released claim names nobody: back to the folder guess, which only warns
        self.assertEqual(self.fails(s, "title name"), [])

    def test_a_name_that_is_only_guessed_from_the_folder_is_a_warning_not_a_fail(self):
        r, s = self.lint(self.episode("Which Program Froze Your PC Yesterday? A Free Task Manager", slug="2026-12-20-gizmo-short"))
        self.assertEqual(self.fails(s, "title name"), [])
        self.assertTrue([w for w in s["warns"] if w.startswith("title name") and "guessed from the folder" in w])
        r, s = self.lint(self.episode("Gizmo: A Free Tool That Does Things", slug="2026-12-20-gizmo"))
        self.assertIn("PASS    title name", r.stdout)  # the folder slug names the tool and the title starts with it

    def test_new_format_titles_are_plain_words_up_to_60_characters(self):
        """daily/NEW-FORMAT.md (29 Dec): pieces dated 30 Dec or later take a benefit title (no name-first rule), at most 60 characters"""
        r, s = self.lint(self.episode("How to Remove Ads From Google TV Home Screen (Free)", slug="2027-01-02-tv-ads"), "--name", "Free My TV")
        self.assertEqual([x for x in s["fails"] + s["warns"] if x.startswith("title")], [])
        long = "How to Remove Every Advert From Your Google TV Home Screen Free"  # 63 characters
        r, s = self.lint(self.episode(long, slug="2027-01-02-tv-ads"))
        self.assertTrue(self.fails(s, "title:"))
        r, s = self.lint(self.episode(long, slug="2026-12-21-tv-ads"))  # an older piece keeps the 70 limit
        self.assertEqual(self.fails(s, "title:"), [])

    def test_new_format_accepts_screen_recordings_as_the_disclosure(self):
        desc = "Real screen recordings. AI voice and AI music. Not affiliated.\nSources:\nhttps://example.org/\n#a #b #c"
        r, s = self.lint(self.episode("Free Tools You Should Know", desc=desc, slug="2027-01-02-free"))
        self.assertEqual(self.fails(s, "disclosure"), [])
        r, s = self.lint(self.episode("Free: Tools You Should Know", desc=desc, slug="2026-12-21-free"), "--name", "Free")
        self.assertIn("illustration", self.fails(s, "disclosure")[0])

    @unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
    def test_the_duration_limits_follow_the_format(self):
        ep = self.episode("Gizmo: A Free Tool", slug="2026-12-21-gizmo")
        (ep / "out").mkdir()
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=1920x1080:r=30:d=1", "-f", "lavfi", "-i", "sine=d=1",
                        "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(ep / "out/final.mp4")], check=True, timeout=120)
        self.assertIn("outside 70-110 s", " ".join(self.lint(ep)[1]["fails"]))
        (ep / "episode.json").write_text('{"fmt": "long"}')
        self.assertIn("outside 510-660 s", " ".join(self.lint(ep)[1]["fails"]))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=1080x1920:r=30:d=1", "-f", "lavfi", "-i", "sine=d=1",
                        "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(ep / "out/final.mp4")], check=True, timeout=120)
        (ep / "episode.json").write_text('{"fmt": "short"}')
        self.assertIn("outside 25-40 s", " ".join(self.lint(ep)[1]["fails"]))
        (ep / "episode.json").write_text('{"fmt": "short", "dilemma": true}')
        self.assertIn("outside 60-100 s", " ".join(self.lint(ep)[1]["fails"]))

    def test_pov_and_a_long_title_fail_whatever_the_name(self):
        r, s = self.lint(self.episode("POV: Gizmo changes everything"), "--name", "Gizmo")
        self.assertTrue(self.fails(s, "title POV"))
        r, s = self.lint(self.episode("Gizmo: " + "a free tool that does a surprising number of things for you " * 2), "--name", "Gizmo")
        self.assertTrue(self.fails(s, "title:"))

    def test_a_hashtag_that_starts_with_a_digit_fails_the_hashtag_line(self):
        r, s = self.lint(self.episode("Gizmo: a free tool", desc="A free tool.\nSource: https://github.com/o/r\n#a #3Dmodeling #c"), "--name", "Gizmo")
        self.assertTrue(self.fails(s, "hashtags"), s)

    def test_a_description_over_4900_bytes_fails(self):
        body = "Gizmo is a free tool.\nSource: https://github.com/o/gizmo\n"
        long_ok = body + "x" * (4890 - len(body.encode())) + "\n#a #b #c"
        self.assertLessEqual(len(long_ok.encode()), 4900)
        r, s = self.lint(self.episode("Gizmo: A Free Tool", desc=long_ok), "--name", "Gizmo")
        self.assertEqual(self.fails(s, "description"), [])
        too_long = body + "x" * 4930 + "\n#a #b #c"
        r, s = self.lint(self.episode("Gizmo: A Free Tool", desc=too_long), "--name", "Gizmo")
        (f,) = self.fails(s, "description")
        self.assertIn("UTF-8 bytes", f)
        wide = body + "é" * 2450 + "\n#a #b #c"  # under 5,000 characters but over 4,900 BYTES (2 bytes each)
        self.assertLess(len(wide), 5000)
        self.assertGreater(len(wide.encode()), 4900)
        r, s = self.lint(self.episode("Gizmo: A Free Tool", desc=wide), "--name", "Gizmo")
        self.assertEqual(len(self.fails(s, "description")), 1)

    def test_more_than_fifteen_tags_fail(self):
        r, s = self.lint(self.episode("Gizmo: A Free Tool", tags=[f"gizmo {i}" for i in range(16)]), "--name", "Gizmo")
        self.assertTrue(self.fails(s, "tag count"))
        r, s = self.lint(self.episode("Gizmo: A Free Tool", tags=[f"gizmo {i}" for i in range(15)]), "--name", "Gizmo")
        self.assertEqual(self.fails(s, "tag count"), [])

    def test_angle_brackets_in_the_title_the_description_or_a_tag_fail(self):
        r, s = self.lint(self.episode("Gizmo: needs index < length"), "--name", "Gizmo")
        self.assertTrue(self.fails(s, "title <>"))
        r, s = self.lint(self.episode("Gizmo: A Free Tool", desc="requires { index < length }\nSource: https://github.com/o/gizmo\n#a #b #c"), "--name", "Gizmo")
        self.assertTrue(self.fails(s, "description <>"))
        r, s = self.lint(self.episode("Gizmo: A Free Tool", tags=("a", "b", "c", "d", "e", "x>y")), "--name", "Gizmo")
        self.assertTrue(self.fails(s, "tags"))  # the older tag rule is still there
        r, s = self.lint(self.episode("Gizmo: A Free Tool", pinned="the index must be < the length"), "--name", "Gizmo")  # YouTube keeps it in a comment: a warning only
        self.assertEqual(self.fails(s, "pinned"), [])
        self.assertTrue([w for w in s["warns"] if w.startswith("pinned comment <>")])
        r, s = self.lint(self.episode("Gizmo: A Free Tool", desc="the index must be less than the length\nSource: https://github.com/o/gizmo\n#a #b #c"), "--name", "Gizmo")
        self.assertEqual(self.fails(s, "description <>") + self.fails(s, "title <>"), [])

    def test_the_pinned_comment_the_factory_posts_is_checked_for_a_missing_file_an_at_sign_and_its_length(self):
        """the factory posts publish/pinned_comment.txt itself (studio_chores.py): a comment it cannot post is a WARN that says why, never a FAIL"""
        warns = lambda s: [w for w in s["warns"] if w.startswith("pinned comment")]
        ep = self.episode("Gizmo: A Free Tool")
        r, s = self.lint(ep, "--name", "Gizmo")
        self.assertIn("publish/pinned_comment.txt is missing or empty", warns(s)[0])
        self.assertEqual(self.fails(s, "pinned comment"), [])
        pc = ep / "publish/pinned_comment.txt"
        pc.write_text("Which part of your code would you prove first?\n\nMade by Jane Doe (@janedoe): github.com/jane/gizmo\n")
        self.assertIn("contains an @mention", warns(self.lint(ep, "--name", "Gizmo")[1])[0])
        pc.write_text("Which part of your code would you prove first? " + "x" * 9600)
        self.assertIn("is 9647 characters", warns(self.lint(ep, "--name", "Gizmo")[1])[0])
        pc.write_text("y" * 9500)  # the limit itself is fine, one more is not
        self.assertEqual(warns(self.lint(ep, "--name", "Gizmo")[1]), [])
        pc.write_text("y" * 9501)
        self.assertIn("is 9501 characters", warns(self.lint(ep, "--name", "Gizmo")[1])[0])
        pc.write_text("Which part of your code would you prove first?\n\nMade by Jane Doe (janedoe, github.com/jane/gizmo); contact: jane at example.org\n")
        r, s = self.lint(ep, "--name", "Gizmo")
        self.assertEqual(warns(s), [])
        self.assertIn("PASS    pinned comment", r.stdout)

    def test_a_short_of_its_own_links_no_video(self):
        ep = self.episode("Gizmo: One Thing, Fast", slug="2026-12-31-gizmo-short")
        self.assertTrue(self.fails(self.lint(ep, "--name", "Gizmo")[1], "full breakdown"))  # a paired Short must link its video
        (ep / "episode.json").write_text(json.dumps({"fmt": "short", "standalone": True}))
        self.assertEqual(self.fails(self.lint(ep, "--name", "Gizmo")[1], "full breakdown"), [])
        self.episode("Gizmo: One Thing, Fast", desc="A free tool.\n\nFull breakdown: {{VIDEO_URL}}\n#a #b #Shorts", slug="2026-12-31-gizmo-short")
        self.assertTrue(self.fails(self.lint(ep, "--name", "Gizmo")[1], "full breakdown"))

    def test_a_missing_thumbnail_text_or_hook_is_only_a_warning_and_a_short_needs_no_thumbnail_text(self):
        """what bin/retro.py needs (MISTAKES M18): publish/thumb_text.txt for a video, publish/hook.txt (or a Short's short_craft hook) for every piece; missing = WARN, never a FAIL"""
        warns = lambda s, prefix: [w for w in s["warns"] if w.startswith(prefix)]
        ep = self.episode("Gizmo: A Free Tool")
        r, s = self.lint(ep, "--name", "Gizmo")
        self.assertTrue(warns(s, "thumb text: publish/thumb_text.txt is missing or empty"))
        self.assertTrue(warns(s, "hook record: publish/hook.txt is missing or empty"))
        self.assertEqual(self.fails(s, "thumb text") + self.fails(s, "hook record"), [])  # nothing a builder must fix before the upload
        (ep / "publish/thumb_text.txt").write_text("  \n")  # blank is as good as missing
        self.assertTrue(warns(self.lint(ep, "--name", "Gizmo")[1], "thumb text"))
        (ep / "publish/thumb_text.txt").write_text("WHO'S CLICKING? / 17 MB / DeskDive\n")
        (ep / "publish/hook.txt").write_text("question: Who is clicking?\n")
        self.assertTrue(warns(self.lint(ep, "--name", "Gizmo")[1], "date hook"))  # the news / anniversary record (or 'none')
        (ep / "publish/date_hook.txt").write_text("none\n")
        r, s = self.lint(ep, "--name", "Gizmo")
        self.assertIn("PASS    thumb text", r.stdout)
        self.assertIn("PASS    hook record", r.stdout)
        self.assertIn("PASS    date hook", r.stdout)
        self.assertEqual(warns(s, "thumb text") + warns(s, "hook record") + warns(s, "date hook"), [])
        video = self.episode("Gizmo: A Free Tool", slug="2026-12-22-gizmo")
        (video / "publish/format.json").write_text(json.dumps({"short_craft": {"hook": {"kind": "both", "text": "x"}}}))  # a Short's plan is no hook record for a VIDEO
        self.assertTrue(warns(self.lint(video, "--name", "Gizmo")[1], "hook record"))
        short = self.episode("Gizmo: One Thing, Fast", slug="2026-12-21-gizmo-short")
        r, s = self.lint(short, "--name", "Gizmo")
        self.assertEqual(warns(s, "thumb text"), [])  # a Short has no custom thumbnail
        self.assertTrue(warns(s, "hook record"))
        (short / "publish/format.json").write_text(json.dumps({"short_craft": {"hook": {"kind": "both", "text": "WHERE DID THE CHECK GO?"}}}))
        r, s = self.lint(short, "--name", "Gizmo")
        self.assertEqual(warns(s, "hook record"), [])  # its short_craft plan is the record
        self.assertIn("short_craft hook in publish/format.json", r.stdout)
        (short / "publish/format.json").write_text("{not json")
        self.assertTrue(warns(self.lint(short, "--name", "Gizmo")[1], "hook record"))  # an unreadable plan is no record and no crash


if __name__ == "__main__":
    unittest.main()
