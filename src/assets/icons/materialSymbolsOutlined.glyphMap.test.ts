/**
 * Checks the Material Symbols Outlined glyph map (task 03-01): every glyph the app uses today,
 * every glyph of the chapter 03 task list and every glyph of the Stitch designs must exist.
 * The map is generated from the font by scripts/generate-material-symbols-glyphmap.py.
 */
import fs from "node:fs";
import path from "node:path";

import glyphMap from "./materialSymbolsOutlined.glyphMap.json";

const names = glyphMap as Record<string, number>;

// Used by the app today with MaterialIcons (kebab case there, snake case here).
const usedByApp = [
  "today",
  "table_restaurant", // MaterialIcons: table-restaurant
  "settings",
  "checklist",
  "lock",
  "visibility",
  "visibility_off", // MaterialIcons: visibility-off
];

// Listed in the acceptance criteria of task 03-01.
const taskList = [
  "checklist",
  "table_restaurant",
  "countertops",
  "deck",
  "schedule",
  "tune",
  "storefront",
  "lock",
  "close",
  "add",
  "more_vert",
  "delete",
  "expand_more",
  "chevron_right",
  "check_circle",
  "radio_button_unchecked",
];

// Found in stitch_design/*/code.html. The design's `nights_stay` is not a glyph of this font
// (checked in its cmap and ligatures); `bedtime` is the closest moon icon and stands in for it.
const designList = [
  "add",
  "arrow_back",
  "arrow_upward",
  "calendar_month",
  "calendar_today",
  "call",
  "check_circle",
  "chevron_left",
  "chevron_right",
  "close",
  "content_copy",
  "countertops",
  "date_range",
  "deck",
  "delete",
  "event_busy",
  "event_note",
  "expand_more",
  "filter_list",
  "grid_view",
  "group",
  "hourglass_top",
  "how_to_reg",
  "key",
  "language",
  "link",
  "list_alt",
  "logout",
  "mail",
  "menu",
  "more_vert",
  "bedtime",
  "notifications",
  "person",
  "radio_button_unchecked",
  "remove",
  "schedule",
  "search",
  "search_off",
  "settings",
  "sticky_note_2",
  "storefront",
  "table_restaurant",
  "today",
  "tune",
  "unfold_more",
  "visibility",
  "warning",
  "wb_sunny",
];

describe("Material Symbols Outlined glyph map", () => {
  it.each([...new Set([...usedByApp, ...taskList, ...designList])])("has the glyph %s", (name) => {
    expect(names[name]).toEqual(expect.any(Number));
  });

  it("maps every glyph to a private use area code point", () => {
    for (const code of Object.values(names)) {
      const inPua = (code >= 0xe000 && code <= 0xf8ff) || code >= 0xf0000;
      expect(inPua).toBe(true);
    }
  });

  it("ships the font file the map was generated from", () => {
    const font = path.join(
      __dirname,
      "../../../node_modules/@expo-google-fonts/material-symbols-outlined/400Regular",
      "MaterialSymbolsOutlined_400Regular.ttf",
    );
    expect(fs.existsSync(font)).toBe(true);
  });
});
