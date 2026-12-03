#!/usr/bin/env python3
"""Regenerate src/assets/icons/materialSymbolsOutlined.glyphMap.json from the font file.

The font ships no glyph map, so the map (glyph name -> Unicode code point) is read from the
font's own cmap. Run it again only when @expo-google-fonts/material-symbols-outlined changes:

  python3 -m venv /tmp/fonttools-venv && /tmp/fonttools-venv/bin/pip install fonttools
  /tmp/fonttools-venv/bin/python scripts/generate-material-symbols-glyphmap.py

Where several code points carry the same glyph name (aliases), the lowest one is kept.
"""
import json
import pathlib

from fontTools.ttLib import TTFont

root = pathlib.Path(__file__).resolve().parent.parent
font_path = (
    root
    / "node_modules/@expo-google-fonts/material-symbols-outlined/400Regular"
    / "MaterialSymbolsOutlined_400Regular.ttf"
)
out_path = root / "src/assets/icons/materialSymbolsOutlined.glyphMap.json"

glyph_map = {}
for code, name in sorted(TTFont(font_path).getBestCmap().items()):
    # Material Symbols icons live in the private use area; skip ASCII and the like.
    if 0xE000 <= code <= 0xF8FF or code >= 0xF0000:
        glyph_map.setdefault(name, code)

out_path.write_text(json.dumps(dict(sorted(glyph_map.items())), separators=(",", ":")) + "\n")
print(f"{len(glyph_map)} glyphs written to {out_path.relative_to(root)}")
