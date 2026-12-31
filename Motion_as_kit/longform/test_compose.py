"""python test_compose.py: the pure parts of compose.py (camera, keys, cursor, wrapping, shot coverage)."""
import pathlib
import tempfile
import unittest

import compose as c


class Camera(unittest.TestCase):
    def test_interp_holds_outside_and_eases_between(self):
        keys = [[0.2, [0.0, 100.0]], [0.6, [10.0, 200.0]]]
        self.assertEqual(c.interp(keys, 0.0), [0.0, 100.0])
        self.assertEqual(c.interp(keys, 1.0), [10.0, 200.0])
        mid = c.interp(keys, 0.4)
        self.assertAlmostEqual(mid[0], 5.0)
        self.assertLess(c.interp(keys, 0.25)[0], 10 * 0.125)  # eased: slow at the start
        self.assertAlmostEqual(c.interp(keys, 0.6 - 5e-10)[0], 10.0)  # a frame time a hair before the last key

    def test_drift_never_holds_still_and_keeps_the_centre(self):
        view = (0.0, 0.0, 1440.0, 810.0)
        steps = [c.drift(view, k / 30) for k in range(31)]
        self.assertEqual(steps[0], view)
        self.assertTrue(all(a != b for a, b in zip(steps, steps[1:])))
        x0, y0, x1, y1 = steps[-1]
        self.assertAlmostEqual((x0 + x1) / 2, 720.0)
        self.assertGreaterEqual(x0, 0.0)

    def test_view_rect_keeps_aspect_and_stays_inside(self):
        x0, y0, x1, y1 = c.view_rect([1430, 800, 640], 16 / 9, (1440, 810))
        self.assertAlmostEqual((x1 - x0) / (y1 - y0), 16 / 9)
        self.assertLessEqual(x1, 1440 + 1e-9)
        self.assertLessEqual(y1, 810 + 1e-9)
        # a view wider than the source shrinks to fit it (a 16:10 page shown 16:9)
        x0, y0, x1, y1 = c.view_rect([640, 400, 2000], 16 / 9, (1280, 800))
        self.assertAlmostEqual(x1 - x0, 1280)
        self.assertGreaterEqual(y0, 0)

    def test_to_out_maps_view_corners(self):
        view = (100, 50, 300, 162.5)
        self.assertEqual(c.to_out((100, 50), view, (1600, 900)), (0, 0))
        self.assertEqual(c.to_out((300, 162.5), view, (1600, 900)), (1600, 900))


class Frames(unittest.TestCase):
    def test_a_click_ripple_plays_before_the_screen_it_leads_to(self):
        events = [{"cursor": [20, 20]}, {"click": True, "cursor": [10, 10]}]  # flagged on the screen the click leads to
        keys = [[0.0, 0], [0.1, 1]]  # the result 0.4 s into a 4 s shot
        self.assertEqual([at for _, at in c.ripples(keys, events, 0.05, 0.2, 4.0)], [[10, 10]])
        self.assertEqual(c.ripples(keys, events, 0.105, 0.42, 4.0), [])

    def test_key_at_picks_the_last_started_key(self):
        keys = [[0.0, 5], [0.5, 9]]
        self.assertEqual(c.key_at(keys, 0.49), 0)
        self.assertEqual(c.key_at(keys, 0.5), 1)
        self.assertEqual(c.key_at(keys, -1), 0)

    def test_spread_gives_equal_slots(self):
        self.assertEqual(c.spread([3, 4], 0.2, 0.6), [[0.2, 3], [0.4, 4]])

    def test_a_frame_key_can_move_the_pointer_over_a_cleaner_picture(self):
        events = [{"cursor": [0, 0]}, {"cursor": [100, 0], "click": True}]
        keys = [[0.0, 0, [40, 0]], [0.5, 1]]  # the same pointer path, the first position given by the key
        self.assertEqual(c.cursor_at(keys, events, 0.25), [70.0, 0.0])
        self.assertEqual([at for _, at in c.ripples(keys, events, 0.45, 1.8, 4.0)], [[100, 0]])

    def test_cursor_moves_towards_the_next_frame_and_hides(self):
        events = [{"cursor": [0, 0]}, {"cursor": [100, 0]}, {"cursor": None}]
        keys = [[0.0, 0], [0.5, 1], [0.8, 2]]
        self.assertEqual(c.cursor_at(keys, events, 0.25), [50.0, 0.0])
        self.assertEqual(c.cursor_at(keys, events, 0.6), [100, 0])  # the next frame hides it: stay put
        self.assertIsNone(c.cursor_at(keys, events, 0.9))


class Captions(unittest.TestCase):
    def test_chunks_break_on_punctuation_pauses_and_length(self):
        words = [("A", 0.0, 0.1), ("stranger", 0.12, 0.5), ("ruined", 0.55, 0.8), ("your", 0.82, 0.9), ("photo?", 0.92, 1.3),
                 ("Watch", 2.6, 2.9), ("him", 2.92, 3.0), ("disappear.", 3.02, 3.5)]
        chunks = c.chunk_words(words)
        self.assertEqual([" ".join(w[0] for w in ch["words"]) for ch in chunks], ["A stranger ruined your", "photo?", "Watch him disappear."])
        self.assertEqual(chunks[0]["t1"], round(chunks[1]["words"][0][1] - 0.06, 3))  # stays until the next chunk
        self.assertAlmostEqual(chunks[1]["t1"], 2.3)  # leaves 1 s after its last word in a long pause
        self.assertEqual(chunks[2]["t1"], 4.5)

    def test_dashes_draw_on_and_stay_on_the_outline(self):
        square = [(0, 0), (100, 0), (100, 100), (0, 100)]
        half = c.dashes(square, dash=10, gap=10, upto=0.5)
        full = c.dashes(square, dash=10, gap=10, upto=1.0)
        self.assertEqual(len(full), 20)
        self.assertEqual(len(half), 10)
        self.assertTrue(all(0 <= x <= 100 and 0 <= y <= 100 for seg in full for x, y in seg))


class Layout(unittest.TestCase):
    def test_a_ring_around_a_tiny_thing_is_drawn(self):
        img = c.Image.new("RGB", (200, 120), (0, 0, 0))
        c.draw_ring(img, (80, 50, 127, 66), 1.0, (255, 80, 20), 10)  # 47x16: a smudge seen on a wide shot
        self.assertEqual(img.getpixel((103, 48)), (255, 80, 20))
        self.assertLess(img.getpixel((103, 58))[0], 40)  # the smudge in the middle stays visible

    def test_nine_tiles_fit_the_frame_without_overlap_and_seven_stay_put(self):
        seven, size7 = c.grid_positions(7)
        self.assertEqual((seven[0], seven[4], size7), ((90, 230), (315, 610), (390, 340)))
        nine, (w, h) = c.grid_positions(9)
        self.assertEqual(len(nine), 9)
        for i, (x, y) in enumerate(nine):
            self.assertTrue(0 <= x and x + w <= 1920 and y + h <= 1080)
            self.assertFalse(any(abs(x - x2) < w and abs(y - y2) < h for x2, y2 in nine[i + 1:]))

    def test_keys_are_drawn_and_turn_yellow_when_pressed(self):
        up, down = c.Image.new("RGB", (900, 200)), c.Image.new("RGB", (900, 200))
        c.draw_keys(up, ["Ctrl", "Shift", "T"], (450, 100), 1.0, 5.0, press=2.0)
        c.draw_keys(down, ["Ctrl", "Shift", "T"], (450, 100), 2.5, 5.0, press=2.0)
        yellow = lambda im: sum(1 for p in im.getdata() if p == c.YELLOW)
        self.assertEqual(yellow(up), 0)
        self.assertGreater(yellow(down), 2000)

    def test_wrap_breaks_on_width(self):
        self.assertEqual(c.wrap("one two three four", len, 8), ["one two", "three", "four"])

    def test_timing_problems_finds_backwards_keys_and_unseen_rings(self):
        ok = {"t0": 0, "t1": 4, "frames": [[0.0, 1], [0.5, 2]], "highlights": [{"box": [0, 0, 1, 1], "in": 0.2}]}
        bad = {"t0": 4, "t1": 8, "frames": [[0.0, 1], [0.6, 2], [0.5, 3]], "highlights": [{"box": [0, 0, 1, 1], "in": 0.7, "out": 0.6}],
               "tags": [{"text": "Press ]", "in": 0.1, "out": 0.2}]}
        self.assertEqual(c.timing_problems([ok]), [])
        self.assertEqual(len(c.timing_problems([bad])), 3)

    def test_a_first_shot_tag_is_already_up_on_frame_0(self):
        with tempfile.TemporaryDirectory() as d:
            still = pathlib.Path(d) / "s.png"
            c.Image.new("RGB", (c.W, c.H)).save(still)
            shot = {"t0": 0, "t1": 2, "kind": "screen", "source": "s", "layout": "full", "cursor": False,
                    "camera": [[0, [c.W / 2, c.H / 2, c.W]]], "tags": [{"text": "Copy it.", "pos": [960, 540], "style": "yellow"}]}
            comp = c.Composer({"duration": 2, "sources": {"s": str(still)}, "shots": [shot]})
            first, later = comp.frame(0.0), comp.frame(1.0)
        box = (860, 500, 1060, 580)
        self.assertGreater(len(set(first.crop(box).getdata())), 1)
        self.assertEqual(first.crop(box).getextrema(), later.crop(box).getextrema())

    def test_check_shots_rejects_gaps_overlaps_and_short_end(self):
        ok = [{"t0": 0, "t1": 2}, {"t0": 2, "t1": 5}]
        c.check_shots(ok, 5)
        for bad in ([{"t0": 0, "t1": 2}, {"t0": 2.5, "t1": 5}], [{"t0": 0, "t1": 3}, {"t0": 2, "t1": 5}], [{"t0": 0, "t1": 4}]):
            with self.assertRaises(ValueError):
                c.check_shots(bad, 5)


if __name__ == "__main__":
    unittest.main()
