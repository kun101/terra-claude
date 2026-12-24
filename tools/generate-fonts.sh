#!/usr/bin/env bash
# Regenerates the committed WOFF2 files in src/fonts/. Needs Python with fonttools and brotli:
#   pip install fonttools brotli && bash tools/generate-fonts.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=src/fonts
FA=node_modules/@fortawesome/fontawesome-free/webfonts
TEXT='U+20-7E,U+A0,U+A9,U+B7,U+D7,U+E1,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026,U+2212'
FEATURES='kern,liga,clig,calt,ccmp,locl,mark,mkmk,rlig'
mkdir -p "$OUT"
for pair in Inter-Regular:inter-regular Lora-Bold:lora-bold; do
  source="public/fonts/${pair%%:*}.ttf"
  name="${pair##*:}"
  pyftsubset "$source" --unicodes="$TEXT" --layout-features="$FEATURES" --flavor=woff2 --output-file="$OUT/$name.woff2"
  pyftsubset "$source" --unicodes='*' --layout-features="$FEATURES" --flavor=woff2 --output-file="$OUT/$name-full.woff2"
done
# Icons in use: magnifying-glass, star, xmark, arrow-left, arrow-right, bag-shopping, star-half-stroke.
# The Font Awesome package is not a dependency any more:
#   npm install --no-save @fortawesome/fontawesome-free@7.3.1
if [ -d "$FA" ]; then
  pyftsubset "$FA/fa-solid-900.woff2" --unicodes=f002,f005,f00d,f060,f061,f290,f5c0 --flavor=woff2 --output-file="$OUT/fa-solid.woff2"
  pyftsubset "$FA/fa-regular-400.woff2" --unicodes=f005 --flavor=woff2 --output-file="$OUT/fa-regular.woff2"
fi
ls -l "$OUT"
