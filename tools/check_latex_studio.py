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
        source = re.search(r"const TEMPLATE = String\.raw`(.*?)`;", script, re.S)[1]
        status, headers, data = self.post(source)
        self.assertEqual(status, 200, data[:500])
        self.assertEqual(headers["Content-Type"], "application/pdf")
        self.assertTrue(data.startswith(b"%PDF-"))
        self.assertIsNone(headers.get("X-UniPlanner-Warning"))
        bundle = prepare_bundle()
        stamp = bundle.stat().st_mtime_ns
        self.assertEqual(bundle.parent, self.cache)
        self.assertEqual(prepare_bundle().stat().st_mtime_ns, stamp)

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

    def test_diagnostics(self):
        start = r"\documentclass{article}\begin{document}"
        status, _, data = self.post(start + r"\InvalidCommandXYZ\end{document}")
        self.assertEqual(status, 422)
        self.assertIn("Undefined control sequence", json.loads(data)["error"])
        status, _, data = self.post(r"\documentclass{article}\usepackage{missingexamplepkg}")
        self.assertEqual(status, 422)
        self.assertIn("missingexamplepkg.sty", json.loads(data)["error"])
        status, headers, _ = self.post(start + r"Text 中\end{document}")
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("X-UniPlanner-Warning"), "missing-glyphs")

    def test_request_limits(self):
        self.assertEqual(self.post(" ", token="invalid")[0], 403)
        self.assertEqual(self.post(" ", origin="https://example.org")[0], 403)
        self.assertEqual(self.post(" ", engine="custom")[0], 400)
        self.assertEqual(self.post(" ")[0], 422)
        self.assertEqual(self.post("a" * (MAX_SOURCE_BYTES + 1))[0], 422)


if __name__ == "__main__":
    unittest.main(verbosity=2)
