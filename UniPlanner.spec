# -*- mode: python ; coding: utf-8 -*-
import os
import re
import sysconfig
from pathlib import Path

import retex_data
from PyInstaller.utils.hooks import collect_all, copy_metadata

ROOT = Path(SPECPATH).resolve()
SOURCE = ROOT / "src" / "uniplanner"

TECTONIC_NAME = "tectonic.exe" if os.name == "nt" else "tectonic"
TECTONIC = Path(sysconfig.get_path("scripts")) / TECTONIC_NAME
TEX_ARCHIVE = Path(retex_data.archive()).resolve()
TEX_SHA256 = retex_data.sha256().lower()
if not re.fullmatch(r"[0-9a-f]{64}", TEX_SHA256):
    raise SystemExit("Invalid retex-data archive checksum.")

for required in (
    SOURCE / "main.py",
    SOURCE / "latex_compiler.py",
    SOURCE / "latex_bundle.py",
    SOURCE / "tex" / "tex-text.tec",
    TECTONIC,
    TEX_ARCHIVE,
):
    if not required.is_file():
        raise SystemExit(f"Missing build resource: {required}. Check the source tree and uv sync --locked.")

datas = [
    (str(ROOT / "assets"), "assets"),
    (str(SOURCE / "main.py"), "src/uniplanner"),
    (str(SOURCE / "tex"), "tex"),
    (str(TEX_ARCHIVE), f"tex/retex/{TEX_SHA256}"),
]
binaries = [(str(TECTONIC), "bin")]
hiddenimports = ["latex_compiler", "latex_bundle", "retex_data"]

datas += copy_metadata("streamlit", recursive=True)
datas += copy_metadata("retex-data")
datas += copy_metadata("tecto")

for package in ("streamlit", "retex_data"):
    package_datas, package_binaries, package_imports = collect_all(package)
    # The archive is already included explicitly above, regardless of wheel layout.
    datas += [
        (source, destination) for source, destination in package_datas
        if Path(source).resolve() != TEX_ARCHIVE
    ]
    binaries += package_binaries
    hiddenimports += package_imports


a = Analysis(
    [str(ROOT / 'launcher.py')],
    pathex=[str(SOURCE)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='UniPlanner',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[TECTONIC_NAME],
    name='UniPlanner',
)
