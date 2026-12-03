# Task 03-02: Icon wrapper and shell icons

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: `stitch_design/*` shell (tab bar, sidebar), ADR 004 point 4 (amended 2026-12-03)
- Patterns to reuse: ADR 004 (shell accessibility); current `TabBar` / `Sidebar` props

## Goal

Add one `Icon` component over the Material Symbols Outlined font and use it in the tab bar
and the sidebar.

## Files to create or change

- `src/components/Icon.tsx` (new): `name` typed from the font's glyph map, `size`, `color`;
  decorative by default (hidden from assistive tech); token sizes only.
- `src/components/navItems.ts`: `icon` typed as the `Icon` name; Material Symbols names
  (`today`, `table_restaurant`, `settings`, `checklist`).
- `src/components/TabBar.tsx`, `src/components/Sidebar.tsx`: render `Icon`.
- `app/_layout.tsx` only if 03-01 reported that the font must be loaded there (then it counts
  as the 5th file: tell the lead before starting).

4 source files.

## Endpoints used

None.

## Acceptance criteria

- `navItems.test.ts` checks every entry against the new glyph map (no `MaterialIcons` left in
  the shell).
- `Icon` is not focusable and not announced; TabBar and Sidebar tests (names, selected state,
  testIDs) unchanged and green.
- No `@expo/vector-icons` `MaterialIcons` import left in the four files.
- Lint, typecheck, Jest, Playwright green; web check at 375 and 1280 px, light and dark: icons
  render (no tofu boxes) on first load and after reload.
- One line in `docs/progress.md`.

## Backend check

No API call.

## Out of scope

- `ReadOnlyNotice` (03-03), `LoginScreen` and `RegisterScreen` (03-08).

## Dependencies

03-01 (font).
