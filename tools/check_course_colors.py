"""Regression checks for preset colors in the My Courses list."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "assets" / "components" / "course_schedule.html").read_text(encoding="utf-8")
JS = (ROOT / "assets" / "scripts" / "course_schedule.js").read_text(encoding="utf-8")
CSS = (ROOT / "assets" / "styles" / "course_schedule.css").read_text(encoding="utf-8")


class CourseColorTests(unittest.TestCase):
    def test_my_courses_has_a_preset_palette_per_course(self):
        palette = re.search(r"const COLORS = \[(.*?)\];", JS, re.S)
        self.assertIsNotNone(palette, "Missing the course preset palette")
        colors = re.findall(r"['\"](#[0-9a-fA-F]{6})['\"]", palette.group(1))
        self.assertGreaterEqual(len(colors), 5)
        self.assertEqual(len(colors), len(set(color.lower() for color in colors)))
        self.assertIn('id="course-list-items"', HTML)
        self.assertIn('course-list__color-options', JS)
        self.assertIn('course-list__color-option', JS)

    def test_selected_course_color_is_saved_and_reflected_everywhere(self):
        self.assertIn('colorButton.setAttribute(\n                    "aria-pressed"', JS)
        self.assertRegex(JS, r"course\.color\s*=\s*presetColor;")
        self.assertRegex(JS, r"course\.color\s*=\s*presetColor;[\s\S]{0,180}persist\(\);[\s\S]{0,180}render\(\);")

    def test_editing_course_keeps_its_custom_color(self):
        self.assertRegex(JS, r"color:\s*existing\?\.color\s*\|\|\s*getCourseColor\(")

    def test_selected_color_has_visible_and_keyboard_states(self):
        self.assertIn(".course-list__color-option[aria-pressed=\"true\"]", CSS)
        self.assertIn(".course-list__color-option:focus-visible", CSS)


if __name__ == "__main__":
    unittest.main(verbosity=2)
