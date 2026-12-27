#!/usr/bin/env python3
"""Make the small font file for the site title.

Only the title in the header uses Roboto Flex. The full file has 947 glyphs and
13 axes, 772 kB in all. This script keeps the Latin letters of the title and its
one weight, and writes public/fonts/RobotoFlex-title.woff2.

This is not a part of the build. Run it by hand from the root of the repository
when the title needs other characters or another weight:

    python3 -m venv /tmp/heading-font
    /tmp/heading-font/bin/pip install fonttools brotli
    /tmp/heading-font/bin/python scripts/subset-heading-font.py

Then keep `font-weight` and `unicode-range` in styles/global.scss the same as
WEIGHT and CHARACTERS below.
"""

from copy import deepcopy
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FONTS = Path(__file__).resolve().parent.parent / "public" / "fonts"
SOURCE = FONTS / (
    "RobotoFlex[GRAD,XOPQ,XTRA,YOPQ,YTAS,YTDE,YTFI,YTLC,YTUC,opsz,slnt,wdth,wght].woff2"
)
TARGET = FONTS / "RobotoFlex-title.woff2"

CHARACTERS = [*range(0x20, 0x7F), *range(0xA0, 0x100)]
WEIGHT = 700


def main() -> None:
    font = TTFont(SOURCE)
    # The names hold the copyright and the open font license. The instancer
    # drops the ones that it no longer needs, so all of them come back below.
    names = deepcopy(font["name"])

    # Characters first, then axes: after the instancer the subsetter fails with
    # KeyError: 'uni00AD'.
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.name_legacy = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=CHARACTERS)
    subsetter.subset(font)

    # None fixes an axis at its default. The browser sets opsz from the font
    # size, so that axis stays whole.
    limits = {axis.axisTag: None for axis in font["fvar"].axes}
    limits["wght"] = WEIGHT
    del limits["opsz"]
    font = instancer.instantiateVariableFont(font, limits)

    font["name"] = names
    font.flavor = "woff2"
    font.save(TARGET)
    axes = [(a.axisTag, a.minValue, a.maxValue) for a in font["fvar"].axes]
    print(f"{TARGET.name}: {TARGET.stat().st_size} bytes, "
          f"{len(font.getGlyphOrder())} glyphs, axes {axes}")


if __name__ == "__main__":
    main()
