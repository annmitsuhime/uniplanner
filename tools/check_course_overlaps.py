"""Regression checks for rendering overlapping courses in separate lanes."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "assets" / "scripts" / "course_schedule.js").read_text(encoding="utf-8")


class CourseOverlapTests(unittest.TestCase):
    def test_timetable_assigns_lane_geometry_to_course_events(self):
        self.assertIn("function getCourseLayouts", JS)
        self.assertIn("const courseLayouts = getCourseLayouts(courses)", JS)
        self.assertIn("function positionInLane", JS)
        self.assertIn("element.style.width", JS)
        self.assertIn("element.style.left", JS)

    def test_form_accepts_overlapping_course_times(self):
        self.assertNotIn("hasConflict(course)", JS)
        self.assertNotIn("function hasConflict", JS)

    def test_overlap_limit_is_three_for_form_and_import(self):
        self.assertIn("const MAX_SIMULTANEOUS_COURSES = 3", JS)
        self.assertGreaterEqual(JS.count("exceedsCourseLimit(course"), 2)

    def test_import_keeps_overlapping_courses_with_different_ids(self):
        import_code = re.search(r"async function importCourses\(file\) \{(.*?)\n\t\}", JS, re.S)
        self.assertIsNotNone(import_code, "Missing importCourses")
        self.assertIn("existing.id !== course.id", import_code.group(1))
        self.assertNotIn("coursesOverlap(existing, course)", import_code.group(1))


if __name__ == "__main__":
    unittest.main(verbosity=2)
