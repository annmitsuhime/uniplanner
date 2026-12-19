"""Loopback-only single-file LaTeX compilation for UniPlanner."""

import atexit
import codecs
import json
import os
import re
import secrets
import subprocess
import sys
import sysconfig
import tarfile
import tempfile
import threading
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

if __package__:
    from .latex_bundle import CJK_FALLBACK, prepare_bundle
    from .latex_fonts import system_font_families
else:
    from latex_bundle import CJK_FALLBACK, prepare_bundle
    from latex_fonts import system_font_families


MAX_SOURCE_BYTES = 512 * 1024
MAX_PDF_BYTES = 20 * 1024 * 1024
COMPILE_LOCK = threading.Lock()
CATALOG_SUFFIXES = {"/packages": (".sty", ".cls"), "/fonts": (".otf", ".ttf", ".ttc", ".otc")}
GLYPH_WARNING = re.compile(rb"(?:Missing character:|could not represent character)")
GLYPH_CODE = re.compile(rb"\((?:U\+|0x)([\da-fA-F]{4,6})\)")


class CompilationError(Exception):
    """A diagnostic suitable for display in the editor."""


def _executable() -> Path:
    name = "tectonic.exe" if os.name == "nt" else "tectonic"

    if getattr(sys, "frozen", False):
        executable = Path(sys._MEIPASS) / "bin" / name
        if not executable.is_file():
            raise CompilationError(
                "Tectonic is missing from this UniPlanner distribution. "
                "Reinstall or extract the complete application folder."
            )
        return executable

    executable = Path(sysconfig.get_path("scripts")) / name
    if not executable.is_file():
        raise CompilationError("Tectonic is missing. Run uv sync --locked and restart UniPlanner.")
    return executable


def _diagnostic(output: str) -> str:
    missing = re.search(r"File [`']([^'\n]+)' not found", output)
    if missing:
        return (
            f"Cannot find {missing[1]} in this single-file document or the offline "
            "TeX bundle. No packages were downloaded.\n\n" + output
        )
    return output or "Tectonic did not produce a PDF."


def _run_tectonic(data: bytes, command: list[str], env: dict[str, str], timeout: float) -> tuple[bytes, set[int | None]]:
    with tempfile.TemporaryDirectory(prefix="uniplanner-latex-") as directory:
        root = Path(directory)
        (root / "main.tex").write_bytes(data)
        # Keep diagnostics outside the document tree. Tectonic handles reruns.
        with tempfile.TemporaryFile() as log:
            try:
                result = subprocess.run(
                    command, cwd=root, env=env, stdin=subprocess.DEVNULL,
                    stdout=log, stderr=subprocess.STDOUT, timeout=timeout,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                )
            except subprocess.TimeoutExpired as exc:
                raise CompilationError(f"Tectonic timed out after {timeout:g} seconds.") from exc
            except OSError as exc:
                raise CompilationError(f"Could not start Tectonic. {exc}") from exc

            pdf = root / "main.pdf"
            if result.returncode or not pdf.is_file() or pdf.is_symlink():
                log.seek(max(0, log.tell() - 24000))
                diagnostics = log.read().decode("utf-8", errors="replace").strip()
                raise CompilationError(_diagnostic(diagnostics))

            log.seek(0)
            missing: set[int | None] = set()
            for line in log:
                if warning := GLYPH_WARNING.search(line):
                    match = GLYPH_CODE.search(line, warning.end())
                    missing.add(int(match[1], 16) if match else None)

        if pdf.stat().st_size > MAX_PDF_BYTES:
            raise CompilationError("Compiled PDF exceeds 20 MiB.")
        content = pdf.read_bytes()
        if not content.startswith(b"%PDF-"):
            raise CompilationError("Tectonic did not return a valid PDF.")
        return content, missing


def compile_latex(source: str, *, warnings: list[str] | None = None) -> bytes:
    data = source.encode("utf-8")
    if not data.strip() or len(data) > MAX_SOURCE_BYTES:
        raise CompilationError("Source must be nonempty and at most 512 KiB.")

    executable = _executable()
    try:
        bundle = prepare_bundle()
    except (ImportError, OSError, ValueError, tarfile.TarError, zipfile.BadZipFile) as exc:
        hint = (
            "Check local cache permissions and the complete application folder."
            if getattr(sys, "frozen", False)
            else "Check local cache permissions and run uv sync --locked."
        )
        raise CompilationError(
            f"Could not prepare the offline TeX files. {hint}\n{exc}"
        ) from exc

    # The first invocation creates the LaTeX format. Later runs reuse it.
    cached = any((bundle.parent / "formats").glob(f"{bundle.stem}-latex-*.fmt"))
    timeout = 35 if cached else 180
    command = [
        str(executable), "--untrusted", "--only-cached", "--bundle", bundle.resolve().as_uri(),
        "--color", "never", "main.tex",
    ]
    env = {**os.environ, "TECTONIC_CACHE_DIR": str(bundle.parent)}
    deadline = time.monotonic() + timeout
    pdf, missing = _run_tectonic(data, command, env, timeout)
    missing_han = any(
        code is not None and (0x3400 <= code <= 0x4DBF or 0x4E00 <= code <= 0x9FFF
                              or 0xF900 <= code <= 0xFAFF or 0x20000 <= code <= 0x323AF)
        for code in missing
    )
    remaining = deadline - time.monotonic()
    if missing_han and remaining > 0:
        # Retry only after actual Han glyph loss; honor fonts in documents that work as-is.
        # Keep the draft and its line numbers unchanged, and retain the original PDF on error.
        start = len(codecs.BOM_UTF8) if data.startswith(codecs.BOM_UTF8) else 0
        setup = rf"\input{{{CJK_FALLBACK}}}".encode("ascii")
        try:
            repaired, remaining_glyphs = _run_tectonic(data[:start] + setup + data[start:], command, env, remaining)
        except (CompilationError, OSError):
            pass
        else:
            if remaining_glyphs < missing:
                pdf, missing = repaired, remaining_glyphs

    if warnings is not None and missing:
        warnings.append("missing-glyphs")
    return pdf


def start_compiler() -> tuple[str, str]:
    token = secrets.token_urlsafe(32)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def allowed_origin(self):
            origin = self.headers.get("Origin", "")
            try:
                parsed = urlsplit(origin)
                if (
                    parsed.scheme == "http"
                    and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
                    and not (parsed.path or parsed.query or parsed.fragment)
                    and parsed.username is None and parsed.password is None
                ):
                    return origin
            except ValueError:
                pass
            return None

        def respond(self, status, data=b"", content_type="application/json", warnings=()):
            self.send_response(status)
            if origin := self.allowed_origin():
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, X-UniPlanner-Token")
                self.send_header("Access-Control-Allow-Private-Network", "true")
            if warnings:
                self.send_header("Access-Control-Expose-Headers", "X-UniPlanner-Warning")
                self.send_header("X-UniPlanner-Warning", ", ".join(warnings))
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def fail(self, status, message):
            self.respond(status, json.dumps({"error": message}).encode("utf-8"))

        def do_OPTIONS(self):
            if (self.path != "/compile" and self.path not in CATALOG_SUFFIXES) or not self.allowed_origin():
                return self.fail(403, "Forbidden.")
            self.respond(204)

        def authorized(self):
            supplied = self.headers.get("X-UniPlanner-Token", "")
            return self.allowed_origin() and supplied.isascii() and secrets.compare_digest(supplied, token)

        def do_GET(self):
            suffixes = CATALOG_SUFFIXES.get(self.path)
            if not suffixes or not self.authorized():
                return self.fail(403, "Forbidden.")
            try:
                with zipfile.ZipFile(prepare_bundle()) as bundle:
                    files = {name for name in bundle.namelist() if name.lower().endswith(suffixes)}
            except (ImportError, OSError, ValueError, tarfile.TarError, zipfile.BadZipFile):
                return self.fail(500, "Could not read the offline TeX bundle.")
            bundled = sorted(files, key=str.casefold)
            if self.path == "/fonts":
                catalog = {"bundled": bundled, "system": system_font_families()}
            else:
                catalog = {"files": bundled}
            self.respond(200, json.dumps(catalog).encode("utf-8"))

        def do_POST(self):
            if self.path != "/compile" or not self.authorized():
                return self.fail(403, "Forbidden.")
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= MAX_SOURCE_BYTES * 6 + 1024:
                    return self.fail(413, "Request too large or empty.")
                self.connection.settimeout(10)
                payload = json.loads(self.rfile.read(length))
                source = payload["source"]
                if not isinstance(source, str) or payload.get("engine", "tectonic") != "tectonic":
                    raise ValueError
            except (ValueError, KeyError, TypeError, OSError):
                return self.fail(400, "Invalid compilation request.")

            if not COMPILE_LOCK.acquire(blocking=False):
                return self.fail(429, "Compiler busy. Try again shortly.")
            try:
                warnings = []
                pdf = compile_latex(source, warnings=warnings)
            except CompilationError as error:
                return self.fail(422, str(error))
            except (OSError, UnicodeError):
                return self.fail(500, "Could not process the LaTeX document.")
            finally:
                COMPILE_LOCK.release()
            try:
                self.respond(200, pdf, "application/pdf", warnings=warnings)
            except (BrokenPipeError, ConnectionResetError):
                pass  # The editor closed while Tectonic was running.

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    atexit.register(server.server_close)
    atexit.register(server.shutdown)
    return f"http://127.0.0.1:{server.server_port}/compile", token
