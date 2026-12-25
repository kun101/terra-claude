#!/usr/bin/env bash
# Regenerates the committed WOFF2 files in src/fonts/. Needs Python with fonttools and brotli:
#   pip install fonttools brotli && bash tools/generate-fonts.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=src/fonts
FA=node_modules/@fortawesome/fontawesome-free/webfonts
TEXT='U+20-7E,U+A0,U+A9,U+B7,U+D7,U+E1,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026,U+2212'
# What the headings, prices and quotes use. Any other character makes the browser fetch the complete font, so extend
# this list (here and in src/fonts.css, with the ranges of the complete fonts) when new content needs it; tests/e2e/fonts.spec.js notices.
HEADINGS='U+20,U+24,U+26,U+2C-2E,U+30-39,U+3B,U+41-50,U+52-54,U+56,U+57,U+61-7A,U+2014,U+2026'
FEATURES='kern,liga,clig,calt,ccmp,locl,mark,mkmk,rlig'
COMMON=(--layout-features="$FEATURES" --name-IDs= --no-hinting --flavor=woff2)
mkdir -p "$OUT"
for pair in "Inter-Regular:inter-regular:$TEXT" "Lora-Bold:lora-bold:$HEADINGS"; do
  IFS=: read -r master name unicodes <<<"$pair"
  source="public/fonts/$master.ttf"
  pyftsubset "$source" --unicodes="$unicodes" "${COMMON[@]}" --output-file="$OUT/$name.woff2"
  pyftsubset "$source" --unicodes='*' "${COMMON[@]}" --output-file="$OUT/$name-full.woff2"
done
# Icons. The Font Awesome package is not a dependency any more:
#   npm install --no-save @fortawesome/fontawesome-free@7.3.1
if [ -d "$FA" ]; then
  python3 tools/build-icon-font.py "$FA" "$OUT/icons.woff2"
fi
ls -l "$OUT"
