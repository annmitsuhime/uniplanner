"""Build a local Tectonic bundle from the data wheel installed by uv."""

import hashlib
import os
import re
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path


# Increment when the layout or the generated entries change.
BUNDLE_VERSION = b"uniplanner-tex-v3"
TEX_ROOT = (
    Path(sys._MEIPASS) / "tex"
    if getattr(sys, "frozen", False)
    else Path(__file__).with_name("tex")
)
TEXT_MAPPING = TEX_ROOT / "tex-text.tec"


def cache_directory() -> Path:
    if sys.platform == "win32":
        parent = os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
    elif sys.platform == "darwin":
        parent = Path.home() / "Library" / "Caches"
    else:
        parent = os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache"
    return Path(parent).absolute() / "uniplanner" / "tectonic"


def _write_bundle(archive: Path, output: Path, digest: str, mapping: bytes) -> None:
    # Tectonic's ZIP reader looks up bare filenames. Do not extract any archive
    # paths to disk. The TeX Live tree has duplicate Lua and driver map names.
    with tarfile.open(archive, "r|xz") as tree, zipfile.ZipFile(output, "w") as bundle:
        for entry in tree:
            if not entry.isfile():
                continue
            path = entry.name
            if "/texmf-dist/" not in path and not path.endswith("/pdftex.map"):
                continue
            name = path.rsplit("/", 1)[-1]
            if name in {"language.dat", "ls-R"} or name.endswith(".lua"):
                continue
            if "/fonts/map/dvipdfm/" in path:
                continue

            content = tree.extractfile(entry).read()
            # hyperref's XeTeX driver requests a 1sp invisible pzdr space
            # for link rectangles. Use the data wheel's blank space font.
            if name == "dummy-space.tfm":
                bundle.writestr("pzdr.tfm", content)
            if name == "pdftex.map":
                content += b"\npzdr <dummy-space.pfb\n"
            bundle.writestr(name, content)
            if name == "glyphtounicode.tex":
                # Reuse the wheel's Adobe/TeX glyph mappings for searchable PDFs.
                pairs = re.findall(rb"\\pdfglyphtounicode\{([A-Za-z0-9_.-]+)\}\{([A-Fa-f0-9 ]+)\}", content)
                glyphs = b"".join(key + b";" + value + b"\n" for key, value in pairs)
                bundle.writestr("glyphlist.txt", glyphs)
                bundle.writestr("pdfglyphlist.txt", b"")

        # Use XeLaTeX initialization and only the installed hyphenation patterns.
        bundle.writestr("tectonic-format-latex.tex", b"\\input xelatex.ini\n")
        bundle.writestr("language.dat", b"english hyphen.tex\n")
        bundle.writestr("tex-text.tec", mapping)
        # This distribution has no separate CJK legacy font maps.
        bundle.writestr("ckx.map", b"")
        bundle.writestr("kanjix.map", b"")
        bundle.writestr("SHA256SUM", digest + "\n")
        for required in ("xelatex.ini", "latex.ltx", "article.cls", "amsmath.sty",
                         "pdftex.map", "lmroman10-regular.otf", "glyphlist.txt",
                         "pzdr.tfm", "dummy-space.pfb"):
            if required not in bundle.namelist():
                raise ValueError(f"Missing offline TeX resource: {required}")


def _offline_archive() -> tuple[Path, str]:
    if getattr(sys, "frozen", False):
        archives = [
            path for path in (TEX_ROOT / "retex").glob("*/*")
            if path.is_file() and re.fullmatch(r"[0-9a-f]{64}", path.parent.name)
        ]
        if len(archives) != 1:
            raise ValueError("Missing or ambiguous bundled TeX resource archive.")
        archive = archives[0]
        return archive, archive.parent.name

    import retex_data

    return Path(retex_data.archive()), retex_data.sha256()


def prepare_bundle() -> Path:
    """Cache a content-addressed ZIP, publishing it only once fully written."""
    archive, expected = _offline_archive()
    mapping = TEXT_MAPPING.read_bytes()
    key = hashlib.sha256(BUNDLE_VERSION + bytes.fromhex(expected) + mapping).hexdigest()
    root = cache_directory()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    target = root / f"{key}.zip"
    if target.is_file() and zipfile.is_zipfile(target):
        return target

    with archive.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
            raise ValueError("Checksum mismatch for the installed TeX resources.")

    with tempfile.TemporaryDirectory(dir=root) as staging:
        temporary = Path(staging) / "resources.zip"
        _write_bundle(archive, temporary, key, mapping)
        # Multiple UniPlanner instances can finish a cold start together.
        if not target.is_file() or not zipfile.is_zipfile(target):
            temporary.replace(target)
    return target
