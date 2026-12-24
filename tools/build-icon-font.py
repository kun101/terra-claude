"""Builds src/fonts/icons.woff2: the few Font Awesome 7 glyphs the site uses, in one font.

Usage: python3 tools/build-icon-font.py <fontawesome webfonts directory> <output>
The outline star lives in Font Awesome's "regular" font under the same code point as the solid one, so it is moved to
U+F006. All other code points are Font Awesome's own.
"""
import sys

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.ttLib import TTFont

SOLID = [0xF002, 0xF005, 0xF00D, 0xF060, 0xF061, 0xF290, 0xF5C0]
OUTLINE_STAR = 0xF006

directory, output = sys.argv[1:]
solid = TTFont(f"{directory}/fa-solid-900.woff2")
regular = TTFont(f"{directory}/fa-regular-400.woff2")

glyphs = [(".notdef", None, None)]
glyphs += [(f"u{code:04X}", solid, solid.getBestCmap()[code]) for code in SOLID]
glyphs += [(f"u{OUTLINE_STAR:04X}", regular, regular.getBestCmap()[0xF005])]

char_strings, metrics = {}, {}
for name, font, source in glyphs:
    width = font["hmtx"][source][0] if font else solid["head"].unitsPerEm
    pen = T2CharStringPen(width, None)
    if font:
        font.getGlyphSet()[source].draw(pen)
    char_strings[name] = pen.getCharString()
    metrics[name] = (width, font["hmtx"][source][1] if font else 0)

builder = FontBuilder(solid["head"].unitsPerEm, isTTF=False)
builder.setupGlyphOrder([name for name, _, _ in glyphs])
builder.setupCharacterMap({int(name[1:], 16): name for name, _, _ in glyphs[1:]})
builder.setupCFF("I", {}, char_strings, {})
builder.setupHorizontalMetrics(metrics)
hhea, os2 = solid["hhea"], solid["OS/2"]
builder.setupHorizontalHeader(ascent=hhea.ascent, descent=hhea.descent, lineGap=hhea.lineGap)
builder.setupNameTable({"familyName": "I", "styleName": "R"})
builder.setupOS2(
    version=4,
    sTypoAscender=os2.sTypoAscender,
    sTypoDescender=os2.sTypoDescender,
    sTypoLineGap=os2.sTypoLineGap,
    usWinAscent=os2.usWinAscent,
    usWinDescent=os2.usWinDescent,
    fsSelection=os2.fsSelection,
    usWeightClass=900,
)
builder.setupPost(keepGlyphNames=False)
builder.font.flavor = "woff2"
builder.save(output)
