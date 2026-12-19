"""Enumerate local font families without installing fonts or a TeX distribution."""

import shutil
import subprocess
import sys


def _windows_families() -> set[str]:
    import ctypes
    from ctypes import wintypes

    class LogFont(ctypes.Structure):
        # LOGFONTW: font metrics, styling/options, and the family name.
        _fields_ = [
            ("metrics", wintypes.LONG * 5),
            ("style", wintypes.BYTE * 3),
            ("charset", wintypes.BYTE),
            ("options", wintypes.BYTE * 4),
            ("face", wintypes.WCHAR * 32),
        ]

    callback_type = ctypes.WINFUNCTYPE(
        ctypes.c_int, ctypes.POINTER(LogFont), ctypes.c_void_p, wintypes.DWORD, wintypes.LPARAM
    )
    user = ctypes.WinDLL("user32", use_last_error=True)
    gdi = ctypes.WinDLL("gdi32", use_last_error=True)
    user.GetDC.argtypes = [wintypes.HWND]
    user.GetDC.restype = wintypes.HDC
    user.ReleaseDC.argtypes = [wintypes.HWND, wintypes.HDC]
    user.ReleaseDC.restype = ctypes.c_int
    gdi.EnumFontFamiliesExW.argtypes = [
        wintypes.HDC, ctypes.POINTER(LogFont), callback_type, wintypes.LPARAM, wintypes.DWORD
    ]
    gdi.EnumFontFamiliesExW.restype = ctypes.c_int
    families: set[str] = set()

    @callback_type
    def collect(font, _metrics, font_type, _context):
        if not font_type & 1:  # Skip bitmap-only RASTER_FONTTYPE entries.
            families.add(font.contents.face)
        return 1

    dc = user.GetDC(None)
    if not dc:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        query = LogFont(charset=1)  # DEFAULT_CHARSET, with no family filter.
        gdi.EnumFontFamiliesExW(dc, ctypes.byref(query), collect, 0, 0)
    finally:
        user.ReleaseDC(None, dc)
    return families


def system_font_families() -> list[str] | None:
    """Return detected system families, or None when discovery is unavailable."""
    try:
        if sys.platform == "win32":
            families = _windows_families()
            if not families:
                return None
        else:
            executable = shutil.which("fc-list")
            if not executable:
                return None
            result = subprocess.run(
                [executable, "--format=%{family}\n"], check=True, capture_output=True,
                encoding="utf-8", timeout=8,
            )
            families = {name.strip() for line in result.stdout.splitlines() for name in line.split(",")}
    except (OSError, UnicodeError, subprocess.SubprocessError):
        return None
    return sorted({name for name in families if name and not name.startswith("@")}, key=str.casefold)
