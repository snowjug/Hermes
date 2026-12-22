"""bin/stills_diff.py: the share of changed pixels between two stills, so that an invisible gesture is found before the first render (MISTAKES M29)."""
import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

import numpy as np
from PIL import Image

BIN = Path(__file__).resolve().parents[2] / "bin"
TOOL = Path(os.environ.get("DAILY_TEST_STILLS_DIFF") or BIN / "stills_diff.py")


class StillsDiffTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def png(self, name, box=None, level=200, base=40, size=(100, 80)):
        arr = np.full((size[1], size[0], 3), base, np.uint8)
        if box:
            x0, y0, x1, y1 = box
            arr[y0:y1, x0:x1] = level
        Image.fromarray(arr).save(self.dir / name)
        return str(self.dir / name)

    def run_tool(self, *args):
        r = subprocess.run([sys.executable, str(TOOL), *args], capture_output=True, text=True, timeout=60)
        return r.returncode, json.loads(r.stdout.strip().splitlines()[-1])

    def test_the_share_of_changed_pixels_decides_whether_a_gesture_is_visible(self):
        still = self.png("a.png")
        rc, out = self.run_tool(still, self.png("same.png"))
        self.assertEqual((rc, out["changed_pct"], out["ok"]), (1, 0.0, False))  # the SolidCraft key sweep: nothing moved, 0 %
        rc, out = self.run_tool(still, self.png("quarter.png", box=(0, 0, 50, 40)))  # a quarter of the picture lights up
        self.assertEqual((rc, out["changed_pct"], out["ok"]), (0, 25.0, True))
        rc, out = self.run_tool(still, self.png("thin.png", box=(0, 0, 10, 8)))  # 1 % of the picture: visible to a pixel counter, not enough for a gesture
        self.assertEqual((rc, out["changed_pct"], out["ok"]), (1, 1.0, False))
        rc, out = self.run_tool(still, self.png("thin2.png", box=(0, 0, 10, 8)), "--min", "0.5")
        self.assertEqual((rc, out["ok"]), (0, True))  # the bar is an option

    def test_a_change_below_the_grey_delta_is_not_a_change_and_a_region_limits_the_measure(self):
        still = self.png("a.png")
        faint = self.png("faint.png", box=(0, 0, 100, 80), level=48)  # +8 grey levels everywhere: below the delta of 10
        rc, out = self.run_tool(still, faint)
        self.assertEqual(out["changed_pct"], 0.0)
        rc, out = self.run_tool(still, faint, "--delta", "5")
        self.assertEqual((rc, out["changed_pct"]), (0, 100.0))
        box = self.png("box.png", box=(60, 40, 80, 60))  # 400 of 8000 pixels
        rc, out = self.run_tool(still, box)
        self.assertEqual(out["changed_pct"], 5.0)
        rc, out = self.run_tool(still, box, "--region", "60,40,80,60")
        self.assertEqual((rc, out["changed_pct"], out["region"]), (0, 100.0, [60, 40, 80, 60]))  # the box where the gesture happens: all of it changed

    def test_unreadable_or_mismatched_stills_are_an_error_not_a_pass(self):
        still = self.png("a.png")
        rc, out = self.run_tool(still, str(self.dir / "missing.png"))
        self.assertEqual(rc, 2)
        self.assertIn("error", out)
        rc, out = self.run_tool(still, self.png("small.png", size=(50, 40)))
        self.assertEqual(rc, 2)
        self.assertIn("differ in size", out["error"])


if __name__ == "__main__":
    unittest.main()
