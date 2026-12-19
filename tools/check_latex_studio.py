"""Offline smoke checks. Run from the project root with uv run tools/check_latex_studio.py."""

import json
import os
import re
import sys
import tempfile
import unittest
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src" / "uniplanner"))

from latex_bundle import prepare_bundle
from latex_compiler import MAX_SOURCE_BYTES, start_compiler


class StudioTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # No global TeX binaries or existing Tectonic format cache.
        cache = tempfile.TemporaryDirectory(prefix="uniplanner test ")
        cls.addClassCleanup(cache.cleanup)
        cls.cache = Path(cache.name)
        environment = patch.dict(os.environ, {"PATH": ""})
        environment.start()
        cls.addClassCleanup(environment.stop)
        directory = patch("latex_bundle.cache_directory", return_value=cls.cache)
        directory.start()
        cls.addClassCleanup(directory.stop)
        url, cls.token = start_compiler()
        cls.endpoint = urlsplit(url)

    def post(self, source, *, origin="http://localhost:8501", token=None, **options):
        connection = HTTPConnection(self.endpoint.hostname, self.endpoint.port, timeout=210)
        try:
            connection.request(
                "POST", self.endpoint.path,
                json.dumps({"source": source, **options}).encode(),
                {
                    "Content-Type": "application/json",
                    "Origin": origin,
                    "X-UniPlanner-Token": self.token if token is None else token,
                },
            )
            response = connection.getresponse()
            return response.status, response.headers, response.read()
        finally:
            connection.close()

    def test_01_template_and_cache(self):
        script = (ROOT / "assets/scripts/latex_studio.js").read_text(encoding="utf-8")
        source, = re.findall(r"const TEMPLATE = String\.raw`(.*?)`;", script, re.S)
        self.assertEqual(re.findall(r"\\usepackage(?:\[[^\]]*\])?\{([^}]+)\}", source), ["xeCJK"])
        self.assertNotRegex(source, r"\\(?:definecolor|newcommand|renewcommand|setlength)\b")
        status, headers, data = self.post(source)
        self.assertEqual(status, 200, data[:500])
        self.assertEqual(headers["Content-Type"], "application/pdf")
        self.assertTrue(data.startswith(b"%PDF-"))
        self.assertIsNone(headers.get("X-UniPlanner-Warning"))
        bundle = prepare_bundle()
        stamp = bundle.stat().st_mtime_ns
        self.assertEqual(bundle.parent, self.cache)
        self.assertEqual(prepare_bundle().stat().st_mtime_ns, stamp)

    def test_template_compiles_chinese_with_or_without_yahei(self):
        script = (ROOT / "assets/scripts/latex_studio.js").read_text(encoding="utf-8")
        source, = re.findall(r"const TEMPLATE = String\.raw`(.*?)`;", script, re.S)
        body = r"Grüße aus Köln / 中文 \textbf{物理量} \textit{周期}"
        self.assertIn("% 在这里写正文", source)
        font_check = r"\IfFontExistsTF{Microsoft YaHei}"
        self.assertIn(font_check, source)

        source = source.replace("% 在这里写正文", body)
        for name, variant in (
            ("normal", source),
            ("without YaHei", source.replace(font_check, r"\IfFontExistsTF{UniPlannerMissingFont}")),
        ):
            with self.subTest(name=name):
                status, headers, data = self.post(variant)
                self.assertEqual(status, 200, data[:1200])
                self.assertTrue(data.startswith(b"%PDF-"))
                self.assertIsNone(headers.get("X-UniPlanner-Warning"))

    def test_math_and_references(self):
        source = r"""\documentclass{article}
\usepackage{amsmath,amssymb,amsthm,geometry,booktabs,tikz,hyperref}
\begin{document}
\section{Results}\label{result}
\[\mathbb{E}[X]=\sum_i x_i p_i.\]
\begin{tikzpicture}\draw (0,0) circle (1cm);\end{tikzpicture}
\newpage See Section~\ref{result}.
\end{document}
"""
        status, _, data = self.post(source)
        self.assertEqual(status, 200, data[:500])
        self.assertTrue(data.startswith(b"%PDF-"))

    def test_package_catalog_matches_offline_bundle(self):
        origin = "http://localhost:8501"
        token = {"X-UniPlanner-Token": self.token}
        connection = HTTPConnection(self.endpoint.hostname, self.endpoint.port, timeout=30)
        try:
            for method, headers, expected in (
                ("OPTIONS", {"Origin": origin, "Access-Control-Request-Method": "GET"}, 204),
                ("GET", {"Origin": origin}, 403),
                ("GET", {"Origin": "https://example.org", **token}, 403),
                ("GET", {"Origin": origin, **token}, 200),
            ):
                connection.request(method, "/packages", headers=headers)
                response = connection.getresponse()
                data = response.read()
                self.assertEqual(response.status, expected, data[:500])
                if expected == 204:
                    self.assertIn("GET", response.headers["Access-Control-Allow-Methods"])
                if expected == 200:
                    self.assertEqual(response.headers["Access-Control-Allow-Origin"], origin)
        finally:
            connection.close()
        catalog = json.loads(data)["files"]
        with ZipFile(prepare_bundle()) as bundle:
            expected_files = {name for name in bundle.namelist() if name.endswith((".sty", ".cls"))}
        self.assertEqual(catalog, sorted(expected_files, key=str.casefold))
        self.assertIn("colortbl.sty", catalog)
        self.assertIn("article.cls", catalog)

    def test_font_catalog_lists_system_and_bundled_fonts(self):
        origin = "http://localhost:8501"
        token = {"X-UniPlanner-Token": self.token}
        connection = HTTPConnection(self.endpoint.hostname, self.endpoint.port, timeout=30)
        try:
            for method, headers, expected in (
                ("OPTIONS", {"Origin": origin, "Access-Control-Request-Method": "GET"}, 204),
                ("GET", {"Origin": origin}, 403),
                ("GET", {"Origin": "https://example.org", **token}, 403),
                ("GET", {"Origin": origin, **token}, 200),
            ):
                connection.request(method, "/fonts", headers=headers)
                response = connection.getresponse()
                data = response.read()
                self.assertEqual(response.status, expected, data[:500])
        finally:
            connection.close()
        catalog = json.loads(data)
        with ZipFile(prepare_bundle()) as bundle:
            expected_files = {name for name in bundle.namelist() if name.lower().endswith((".otf", ".ttf", ".ttc", ".otc"))}
        self.assertEqual(catalog["bundled"], sorted(expected_files, key=str.casefold))
        self.assertIn("lmroman10-regular.otf", catalog["bundled"])
        if sys.platform == "win32":
            self.assertIn("Arial", catalog["system"])
        if catalog["system"] is not None:
            names = catalog["system"]
            self.assertEqual(names, sorted(set(names), key=str.casefold))
            self.assertTrue(all(name and not name.startswith("@") for name in names))

    def test_additional_offline_packages(self):
        samples = {
            "math and units": (
                "mathtools,cancel,siunitx",
                r"\[\coloneqq\cancel{x}\qquad\qty{12}{\metre\per\second}\]",
            ),
            "figures and tables": (
                "subcaption,multirow",
                r"\begin{figure}\begin{subfigure}{3cm}\rule{1cm}{1cm}\caption{Example}"
                r"\end{subfigure}\end{figure}"
                r"\begin{tabular}{ll}\multirow{2}{*}{A}&1\\&2\\\end{tabular}",
            ),
            "algorithms and spacing": (
                "algpseudocode,setspace",
                r"\onehalfspacing\begin{algorithmic}\State Work\end{algorithmic}",
            ),
            "long links": ("hyperref,xurl", r"\url{https://example.com/a/very/long/path}"),
        }
        for name, (packages, body) in samples.items():
            with self.subTest(name=name):
                source = (
                    rf"\documentclass{{article}}\usepackage{{{packages}}}"
                    rf"\begin{{document}}{body}\end{{document}}"
                )
                status, headers, data = self.post(source)
                self.assertEqual(status, 200, data[:600])
                self.assertTrue(data.startswith(b"%PDF-"))
                self.assertIsNone(headers.get("X-UniPlanner-Warning"))

    def test_xcolor_table_option(self):
        source = r"""\documentclass{article}
\usepackage[table]{xcolor}
\usepackage{booktabs,tabularx}
\begin{document}
\rowcolors{2}{blue!10}{white}
\begin{tabularx}{\linewidth}{lX}
\toprule
\rowcolor{blue!25} Item & Description \\
\midrule
1 & Colored table \\
2 & \cellcolor{yellow!30}Highlighted cell \\
\bottomrule
\end{tabularx}
\end{document}
"""
        status, headers, data = self.post(source)
        self.assertEqual(status, 200, data[:600])
        self.assertTrue(data.startswith(b"%PDF-"))
        self.assertIsNone(headers.get("X-UniPlanner-Warning"))

    def test_diagnostics(self):
        start = r"\documentclass{article}\begin{document}"
        status, _, data = self.post(start + r"\InvalidCommandXYZ\end{document}")
        self.assertEqual(status, 422)
        self.assertIn("Undefined control sequence", json.loads(data)["error"])
        status, _, data = self.post(r"\documentclass{article}\usepackage{missingexamplepkg}")
        self.assertEqual(status, 422)
        self.assertIn("missingexamplepkg.sty", json.loads(data)["error"])
        status, headers, _ = self.post(start + r"Text 🫠\end{document}")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("X-UniPlanner-Warning"), "missing-glyphs")

    def test_chinese_in_headings_and_styled_tables_without_a_system_font(self):
        source = r"""\documentclass{article}
\usepackage{fontspec}
\setmainfont{lmroman10-regular.otf}[ItalicFont=lmroman10-italic.otf,BoldFont=lmroman10-bold.otf]
\usepackage{babel}
\babelprovide[main,import]{german}
\usepackage{booktabs,tabularx,hyperref}
\begin{document}
\section{Grundgrößen und Kinematik (基本物理量与运动学)}
\begin{tabularx}{\linewidth}{lX}
\toprule
\textbf{Größe / 物理量} & \textbf{Formel / 公式} \\
\midrule
Umlaufdauer \textit{(周期)} & $T=1/f$ \\
\bottomrule
\end{tabularx}
\textsf{圆周运动} \texttt{加速度}
\end{document}
"""
        status, headers, data = self.post(source)
        self.assertEqual(status, 200, data[:1500])
        self.assertTrue(data.startswith(b"%PDF-"))
        self.assertIsNone(headers.get("X-UniPlanner-Warning"))

    def test_request_limits(self):
        self.assertEqual(self.post(" ", token="invalid")[0], 403)
        self.assertEqual(self.post(" ", origin="https://example.org")[0], 403)
        self.assertEqual(self.post(" ", engine="custom")[0], 400)
        self.assertEqual(self.post(" ")[0], 422)
        self.assertEqual(self.post("a" * (MAX_SOURCE_BYTES + 1))[0], 422)

    def test_xecjk_without_explicit_font(self):
        status, headers, data = self.post(
            r"\documentclass{article}\usepackage{xeCJK}\begin{document}中文\end{document}"
        )
        self.assertEqual(status, 200, data[:1200])
        self.assertTrue(data.startswith(b"%PDF-"))
        self.assertIsNone(headers.get("X-UniPlanner-Warning"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
