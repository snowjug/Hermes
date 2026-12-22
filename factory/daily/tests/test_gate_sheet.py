"""The QA sheet shows each frame under its own time (MISTAKES M62: a cell showed a frame about 0.75 s later than its label)."""
import os, shutil, subprocess, tempfile, unittest
from pathlib import Path

HOME = Path.home() / "hermes-run"
VENV_PY = HOME / "venv-media/bin/python"
GATE_REPORT = Path(os.environ.get("DAILY_TEST_GATE_REPORT") or HOME / "bin/gate_report.py")


@unittest.skipUnless(VENV_PY.exists() and shutil.which("ffmpeg"), "gate_report.py needs the venv-media packages and ffmpeg")
class SheetTimeTests(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
