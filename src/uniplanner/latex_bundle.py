"""Build a local Tectonic bundle from the data wheel and vendored TeX packages."""

import hashlib
import lzma
import os
import re
import sys
import tarfile
import tempfile
import threading
import zipfile
from io import BytesIO
from pathlib import Path


# Increment when the layout or the generated entries change.
BUNDLE_VERSION = b"uniplanner-tex-v5"
TEX_ROOT = (
    Path(sys._MEIPASS) / "tex"
    if getattr(sys, "frozen", False)
    else Path(__file__).with_name("tex")
)
TEXT_MAPPING = TEX_ROOT / "tex-text.tec"
CJK_FALLBACK = "uniplanner-cjk-fallback.tex"
CJK_FONT = "SourceHanSansCN-Regular.otf"
BUNDLE_WRITE_LOCK = threading.Lock()
EXTRA_PACKAGES = (
    "algorithmicx", "cancel", "caption", "colortbl", "ctex", "mathtools", "multirow", "setspace",
    "siunitx", "xecjk", "xurl",
)


def cache_directory() -> Path:
    if sys.platform == "win32":
        parent = os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
    elif sys.platform == "darwin":
        parent = Path.home() / "Library" / "Caches"
    else:
        parent = os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache"
    return Path(parent).absolute() / "uniplanner" / "tectonic"


def _write_bundle(
    archive: Path, output: Path, digest: str, mapping: bytes, extras: dict[str, bytes],
    cjk_setup: bytes, cjk_font: bytes,
) -> None:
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

            resource = tree.extractfile(entry)
            if resource is None:
                raise ValueError(f"Unreadable offline TeX resource: {path}")
            content = resource.read()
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
        names = set(bundle.namelist())
        for package, data in extras.items():
            with tarfile.open(fileobj=BytesIO(data), mode="r:xz") as extra:
                for entry in extra:
                    if not entry.isfile():
                        continue
                    name = entry.name.rsplit("/", 1)[-1]
                    if package == "ctex":
                        # xeCJK needs these helpers, not the entire ctex class/fontset stack.
                        if name not in {"ctexhook.sty", "ctexpatch.sty"}:
                            continue
                    elif not entry.name.startswith(("tex/latex/", "tex/xelatex/xecjk/", "fonts/misc/xetex/fontmapping/xecjk/")):
                        continue
                    if name in names:
                        raise ValueError(f"Duplicate offline TeX resource: {name} ({package})")
                    resource = extra.extractfile(entry)
                    if resource is None:
                        raise ValueError(f"Unreadable offline TeX resource: {entry.name} ({package})")
                    content = resource.read()
                    if name == "xeCJK.cfg":
                        # xeCJK 3.11 calls this default loader only when no CJK
                        # font family was set. The offline bundle ships Source Han, not Yinshui.
                        content += (
                            b"\n\\ExplSyntaxOn\n"
                            b"\\cs_set_protected:Npn \\__xeCJK_load_yinshui:"
                            b" { \\setCJKmainfont[AutoFakeBold]{SourceHanSansCN-Regular.otf} }\n"
                            b"\\ExplSyntaxOff\n"
                        )
                    bundle.writestr(name, content)
                    names.add(name)
        try:
            font = lzma.decompress(cjk_font)
        except lzma.LZMAError as exc:
            raise ValueError(f"Could not unpack offline font: {CJK_FONT}") from exc
        bundle.writestr(CJK_FONT, font, compress_type=zipfile.ZIP_DEFLATED)
        bundle.writestr(CJK_FALLBACK, cjk_setup)
        for required in ("xelatex.ini", "latex.ltx", "article.cls", "amsmath.sty",
                         "pdftex.map", "lmroman10-regular.otf", "glyphlist.txt",
                         "pzdr.tfm", "dummy-space.pfb", "xeCJK.sty", "ctexhook.sty", "ctexpatch.sty"):
            if required not in names:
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
    cjk_setup = (TEX_ROOT / CJK_FALLBACK).read_bytes()
    cjk_font = (TEX_ROOT / "extra" / "runtime" / f"{CJK_FONT}.xz").read_bytes()
    extras = {
        name: (TEX_ROOT / "extra" / "runtime" / f"{name}.tar.xz").read_bytes()
        for name in EXTRA_PACKAGES
    }
    fingerprint = hashlib.sha256(BUNDLE_VERSION + bytes.fromhex(expected) + mapping)
    for data in (*extras.values(), cjk_setup, cjk_font):
        fingerprint.update(hashlib.sha256(data).digest())
    key = fingerprint.hexdigest()
    root = cache_directory()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    target = root / f"{key}.zip"
    if target.is_file() and zipfile.is_zipfile(target):
        return target

    with BUNDLE_WRITE_LOCK:
        if target.is_file() and zipfile.is_zipfile(target):
            return target
        with archive.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
                raise ValueError("Checksum mismatch for the installed TeX resources.")

        with tempfile.TemporaryDirectory(dir=root) as staging:
            temporary = Path(staging) / "resources.zip"
            _write_bundle(archive, temporary, key, mapping, extras, cjk_setup, cjk_font)
            # Multiple UniPlanner instances can finish a cold start together.
            if not target.is_file() or not zipfile.is_zipfile(target):
                temporary.replace(target)
    return target
