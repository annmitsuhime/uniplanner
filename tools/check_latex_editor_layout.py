"""Regression checks for the LaTeX editor's bounded scroll layout."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "assets" / "styles" / "latex_studio.css").read_text(encoding="utf-8")
HTML = (ROOT / "assets" / "components" / "latex_studio.html").read_text(encoding="utf-8")
JS = (ROOT / "assets" / "scripts" / "latex_studio.js").read_text(encoding="utf-8")
MAIN = (ROOT / "src" / "uniplanner" / "main.py").read_text(encoding="utf-8")


def declarations_for(selector):
    match = re.search(re.escape(selector) + r"\s*\{([^}]*)\}", CSS)
    if not match:
        raise AssertionError(f"Missing CSS rule for {selector}")
    return dict(re.findall(r"([\w-]+)\s*:\s*([^;]+);", match.group(1)))


class LatexEditorLayoutTests(unittest.TestCase):
    def test_module_name_is_consistent_across_dom_styles_and_script(self):
        for content in (HTML, CSS, JS, MAIN):
            self.assertNotIn("latex-studio", content)
            self.assertNotIn("LaTeX Studio", content)
        self.assertIn('class="latex-editor" id="latex-editor"', HTML)
        self.assertIn('class="latex-editor__source"', HTML)
        self.assertIn("dashboard-latex-editor", MAIN)
        self.assertIn('getElementById("dashboard-latex-editor")', JS)

    def test_desktop_workspace_has_a_bounded_grid_track(self):
        workspace = declarations_for(".latex-editor__workspace")
        self.assertEqual(workspace.get("height"), "min(65vh, 720px)")
        self.assertEqual(workspace.get("grid-template-rows"), "minmax(0, 1fr)")

    def test_mobile_source_panel_keeps_a_fixed_height(self):
        mobile_rule = re.search(
            r"@media\s*\(max-width:\s*850px\)\s*\{(.*?)(?=\n\})", CSS, re.S
        )
        self.assertIsNotNone(mobile_rule, "Missing the mobile workspace rules")
        mobile_css = mobile_rule.group(1)
        self.assertRegex(mobile_css, r"\.latex-editor__workspace\s*\{[^}]*height:\s*auto;")
        self.assertRegex(
            mobile_css,
            r"\.latex-editor__workspace\s*\{[^}]*grid-template-rows:\s*420px auto;",
        )

    def test_textarea_scrolls_inside_the_editor_frame(self):
        self.assertRegex(
            CSS,
            re.compile(
                r"\.latex-editor__input,\s*\.latex-editor__highlight\s*\{"
                r"[^}]*overflow:\s*scroll;",
                re.S,
            ),
        )
        editor_input = declarations_for(".latex-editor__input")
        self.assertEqual(editor_input.get("resize"), "none")


if __name__ == "__main__":
    unittest.main(verbosity=2)
