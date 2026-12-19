# Additional offline TeX packages

These unmodified TeX Live archives came from the [University of Washington CTAN mirror](https://ctan.math.washington.edu/tex-archive/systems/texlive/tlnet/archive/). The downloaded archives were checked against the matching SHA-512 entries in the mirror's `tlpkg/texlive.tlpdb.xz`.

| Package | TeX Live revision | CTAN |
| --- | ---: | --- |
| algorithmicx | 78101 | <https://ctan.org/pkg/algorithmicx> |
| cancel | 81450 | <https://ctan.org/pkg/cancel> |
| caption | 79618 | <https://ctan.org/pkg/caption> |
| colortbl | 79618 | <https://ctan.org/pkg/colortbl> |
| ctex (only `ctexhook` and `ctexpatch` are loaded into the bundle) | 81596 | <https://ctan.org/pkg/ctex> |
| mathtools | 81118 | <https://ctan.org/pkg/mathtools> |
| multirow | 77682 | <https://ctan.org/pkg/multirow> |
| setspace | 77682 | <https://ctan.org/pkg/setspace> |
| siunitx | 81391 | <https://ctan.org/pkg/siunitx> |
| xecjk | 81597 | <https://ctan.org/pkg/xecjk> |
| xurl | 77682 | <https://ctan.org/pkg/xurl> |

`runtime/` contains the TeX Live runtime archives. UniPlanner adds the LaTeX package files and xeCJK's XeTeX mappings to Tectonic's offline bundle; it uses only the two ctex helpers that xeCJK requires. `upstream/` contains the corresponding TeX Live documentation and source archives, including upstream README and license notices. Keep those files alongside redistributed runtime archives. The PyInstaller spec collects the whole `tex/` directory.

For automatic Han glyph fallback, `runtime/SourceHanSansCN-Regular.otf.xz` losslessly compresses the unmodified [Adobe Source Han Sans CN Regular OTF](https://github.com/adobe-fonts/source-han-sans/blob/2.005R/SubsetOTF/CN/SourceHanSansCN-Regular.otf), version 2.005R (SIL Open Font License 1.1, see `upstream/SourceHanSans-LICENSE.txt`). The decompressed font's SHA-256 is `e2bc8a2e7f37474b774fff8db758681ece40bb6947a90d571bce9dd60671a8e4`. This regional font targets Simplified Chinese and is not a complete set of Han glyphs.

When updating a package, use the runtime, source (if any) and documentation archives from the same TeX Live revision. Verify the archives against the matching TeX Live package database and run `uv run --no-sync python -B tools/check_latex_studio.py` after the update.
