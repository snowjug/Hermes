import unittest

import desktop


class DesktopPureParts(unittest.TestCase):
    def test_parse_combo(self):
        self.assertEqual(desktop.parse_combo("ctrl+shift+t"), ["Control_L", "Shift_L", "t"])
        self.assertEqual(desktop.parse_combo("Ctrl+plus"), ["Control_L", "plus"])
        self.assertEqual(desktop.parse_combo("+"), ["plus"])
        self.assertEqual(desktop.parse_combo("alt+f"), ["Alt_L", "f"])
        self.assertEqual(desktop.parse_combo("esc"), ["Escape"])

    def test_content_origin_without_borders(self):
        win = {"screenX": 0, "screenY": 0, "outerWidth": 1920, "outerHeight": 1080, "innerWidth": 1920, "innerHeight": 993}
        self.assertEqual(desktop.content_origin(win), (0, 87))

    def test_content_origin_with_equal_borders(self):
        win = {"screenX": 10, "screenY": 20, "outerWidth": 1000, "outerHeight": 800, "innerWidth": 992, "innerHeight": 706}
        self.assertEqual(desktop.content_origin(win), (14, 110))

    def test_free_display_skips_taken_numbers(self):
        taken = {"/tmp/.X87-lock", "/tmp/.X11-unix/X88"}
        self.assertEqual(desktop.free_display(exists=taken.__contains__), ":89")


if __name__ == "__main__":
    unittest.main()
