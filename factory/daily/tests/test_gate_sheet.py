"""The QA sheet shows each frame under its own time (MISTAKES M62: a cell showed a frame about 0.75 s later than its label)."""
import json, os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

HOME = Path.home() / "hermes-run"
VENV_PY = HOME / "venv-media/bin/python"
GATE_REPORT = Path(os.environ.get("DAILY_TEST_GATE_REPORT") or HOME / "bin/gate_report.py")
CHECK_VIDEO = Path(os.environ.get("DAILY_TEST_CHECK_VIDEO") or HOME / "Hermes/Motion_as_kit/analysis/check_video.py")
FINAL_GATE = Path(os.environ.get("DAILY_TEST_FINAL_GATE") or HOME / "bin/final_gate.sh")


@unittest.skipUnless(VENV_PY.exists() and shutil.which("ffmpeg"), "gate_report.py needs the venv-media packages and ffmpeg")
class SheetTimeTests(unittest.TestCase):
    def test_a_long_video_gets_a_frame_every_5_seconds(self):
        with tempfile.TemporaryDirectory() as tmp:
            film, sheet = Path(tmp) / "film.mp4", Path(tmp) / "sheet.jpg"
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=201", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", str(film)],
                           check=True, timeout=300)
            r = subprocess.run([str(VENV_PY), str(GATE_REPORT), "sheet", str(film), str(sheet)], capture_output=True, text=True, timeout=300)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("41 frames", r.stdout)  # 0, 5, ... 200 s

    def test_each_cell_is_the_frame_at_its_label(self):
        with tempfile.TemporaryDirectory() as tmp:
            film, sheet = Path(tmp) / "film.mp4", Path(tmp) / "sheet.jpg"
            # 30 fps, the grey level is twice the frame number: 0 at 0.0 s, 90 at 1.5 s, 180 at 3.0 s
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=4", "-vf", "geq=lum='min(2*N,255)':cb=128:cr=128,format=yuv420p",
                            "-c:v", "libx264", "-qp", "0", str(film)], check=True, timeout=120)
            r = subprocess.run([str(VENV_PY), str(GATE_REPORT), "sheet", str(film), str(sheet)], capture_output=True, text=True, timeout=300)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            # 6 columns of 320x180 cells, 3 px apart, under a header and each under its own 18 px label (see cmd_sheet)
            probe = "from PIL import Image; im = Image.open(%r).convert('L'); print(*[im.getpixel((3 + i * 323 + 160, 23 + 3 + 18 + 90)) for i in range(3)])" % str(sheet)
            px = subprocess.run([str(VENV_PY), "-c", probe], capture_output=True, text=True, timeout=60, check=True).stdout.split()
            for got, want in zip(map(int, px), (0, 90, 180)):  # video range 16-235 after the yuv round trip: allow a margin
                self.assertLess(abs(got - want), 25, px)


@unittest.skipUnless(VENV_PY.exists() and shutil.which("ffmpeg"), "check_video.py needs the venv-media packages and ffmpeg")
class WashedFrameTests(unittest.TestCase):
    def run_check(self, tmp, box=None):
        (tmp / "analysis").mkdir()
        (tmp / "out").mkdir()
        shutil.copy2(CHECK_VIDEO, tmp / "analysis/check_video.py")
        vf = "format=yuv420p" if not box else f"drawbox=x=0:y=0:w=iw:h=ih:color={box[0]}:t=fill:enable='between(n,60,{box[1]})',format=yuv420p"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x180:r=30:d=4", "-vf", vf, "-c:v", "libx264", str(tmp / "film.mp4")], check=True, timeout=120)
        return subprocess.run([str(VENV_PY), str(tmp / "analysis/check_video.py"), str(tmp / "film.mp4")], capture_output=True, text=True, timeout=300)

    def test_a_washed_out_flash_fails_and_a_normal_clip_passes(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            r = self.run_check(Path(a), ("gray", 64))
            self.assertEqual(r.returncode, 1, r.stdout)
            self.assertIn("t=2.00s: 5 flat grey frames", r.stdout)
            r = self.run_check(Path(b))
            self.assertEqual(r.returncode, 0, r.stdout)

    def test_an_empty_dark_picture_for_half_a_second_fails(self):
        with tempfile.TemporaryDirectory() as a:
            r = self.run_check(Path(a), ("0x141414", 74))  # a dark ground with nothing on it, not black
            self.assertEqual(r.returncode, 1, r.stdout)
            self.assertIn("t=2.00s: 15 flat dark frames", r.stdout)


class ChangedDuringGateTests(unittest.TestCase):
    def test_a_source_edited_while_the_gate_runs_fails_it(self):
        """MISTAKES M166: a check issued in the same tool block as an edit read the file before the edit was done."""
        for edit, rc in ((True, 1), (False, 0)):
            with tempfile.TemporaryDirectory() as tmp:
                hr = Path(tmp) / "hermes-run"
                ep = hr / "Hermes/Motion_as_kit/episodes/2026-01-01-x"
                for d in (hr / "bin", hr / "venv-media/bin", ep):
                    d.mkdir(parents=True)
                (ep / "script.json").write_text("{}")
                os.symlink(sys.executable, hr / "venv-media/bin/python")
                touch = "import time, pathlib\ntime.sleep(0.1)\npathlib.Path(%r).write_text('{\"v\": 2}')\n" % str(ep / "script.json") if edit else ""
                (hr / "bin/lint_publish.py").write_text(touch)
                (hr / "bin/gate_report.py").write_text("import json, sys\npathlib_out = sys.argv[2] + '/out/gates.json'\njson.dump({'pass': True}, open(pathlib_out, 'w'))\n")
                r = subprocess.run(["bash", str(FINAL_GATE), str(ep)], capture_output=True, text=True, env=dict(os.environ, HOME=tmp), timeout=120)
                self.assertEqual(r.returncode, rc, r.stdout + r.stderr)
                self.assertEqual(json.loads((ep / "out/gates.json").read_text())["pass"], not edit, r.stdout)


@unittest.skipUnless(VENV_PY.exists(), "short_thumb.py needs PIL (venv-media)")
class ShortThumbTests(unittest.TestCase):
    def test_a_headline_over_the_picture_or_too_many_words_is_flagged(self):
        with tempfile.TemporaryDirectory() as tmp:
            ep = Path(tmp)
            (ep / "publish").mkdir()
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=400x400", "-frames:v", "1", str(ep / "a.png")], check=True)
            ok = {"bg": "#ffd400", "top": 440, "lines": [{"text": "STOP", "color": "#000000"}], "images": [{"src": "a.png", "at": [40, 700, 1000, 800]}]}
            bad = dict(ok, lines=[{"text": "ONE TWO THREE FOUR FIVE SIX", "color": "#000000"}], images=[{"src": "a.png", "at": [40, 500, 1000, 1000]}])
            (ep / "publish/thumb_spec.json").write_text(json.dumps({"variants": {"a": ok, "b": bad}}))
            r = subprocess.run([str(VENV_PY), str(HOME / "bin/short_thumb.py"), tmp], capture_output=True, text=True, timeout=60)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            a, b = r.stdout.split("thumbnail_b.jpg")
            self.assertIn("rules OK", a)
            self.assertIn("overlaps a picture", b)
            self.assertIn("6 words", b)


class CriticGroupingTests(unittest.TestCase):
    def test_a_note_in_brackets_is_not_another_piece(self):
        """MISTAKES M264: a sound review with notes in its "piece" field was listed as a piece of its own and could be missed."""
        with tempfile.TemporaryDirectory() as tmp:
            reviews = Path(tmp) / "hermes-run/batch/x/reviews"
            reviews.mkdir(parents=True)
            for role, piece, defects in (("art_director", "x-short", [{"id": "A1", "sev": "P2"}]), ("sound_engineer", "x-short (verified on out/mix.wav)", [])):
                head = {"role": role, "piece": piece, "scores": {"a": 9}, "defects": defects, "pass": True}
                (reviews / f"r1-{role}.md").write_text(f"```json\n{json.dumps(head)}\n```\n")
            (reviews / "closed.json").write_text(json.dumps({"x-short-art_director-A1": "fixed"}))
            r = subprocess.run([sys.executable, str(HOME / "bin/gate.py"), "x"], capture_output=True, text=True, env=dict(os.environ, HOME=tmp), timeout=60)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertEqual((r.stdout.count("=== round 1"), r.stdout.count("SHIP-READY")), (1, 1), r.stdout)


if __name__ == "__main__":
    unittest.main()
