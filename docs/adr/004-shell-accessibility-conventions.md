# ADR 004: Shell accessibility and icon conventions

- Date: 2026-12-02
- Status: accepted (chapter 01, tasks 01-06 and 01-07; reviewer approved); point 4 amended
  2026-12-03 (user decision)

## Context

The spec requires keyboard access with a visible focus ring on the web, touch targets of at
least 44 px, and screen-reader access on phones. `docs/design/tokens.md` defines no focus-ring
token. The first version of the shell set `accessible` on the tab bar and sidebar containers
so tests could find them by role; on iOS and Android that groups all entries into a single
element and VoiceOver / TalkBack cannot reach them (review of task 01-06). The Stitch design
uses Material Symbols Outlined; the project uses `@expo/vector-icons` `MaterialIcons`.

## Decision

1. **Containers are never `accessible`.** Navigation containers carry only
   `accessibilityRole` (`tablist` for the tab bar, `navigation` for the sidebar) and a
   `testID` (`tab-bar`, `sidebar`). Tests find containers by `testID` and assert that they are
   not `accessible`; entries are found by role.
2. **Roles:** tab-bar entries are `tab` (with `accessibilityState.selected`), sidebar entries
   are `link`; both have an `accessibilityLabel` from i18n and `sizes.touchTarget` as minimum
   width and height.
3. **Focus ring:** the browser default `:focus-visible` outline, no token. Checked in
   Chromium on the tab bar and on the sidebar, including the active entry; the Playwright smoke
   test asserts a computed outline on Chromium, Firefox and WebKit.
4. **Icons:** `MaterialIcons` (filled family). All 48 glyph names of the design exist; the
   shapes are slightly heavier than Outlined. Onboarding uses `checklist`, which is not in the
   design list.
   **Amended 2026-12-03 (user, after the chapter 02b tooling review):** switch to a
   Material Symbols Outlined font, as in the design, behind one small icon wrapper component.
   Options considered: keep `MaterialIcons` filled (no cost, off-design);
   `MaterialCommunityIcons` "-outline" variants (no new dependency, but a 1.3 MB font, 48
   names remapped by hand and no direct `table-restaurant`); Material Symbols Outlined
   (exact match, new dependency, wrapper). Planned in chapter 03: devops adds the font
   (dependency flagged), frontend-dev adds the wrapper and replaces the icons.
5. **New size tokens:** `sidebar-width` 240 and `compact-content-max-width` 600, from
   `docs/spec.md`, added to `docs/design/tokens.md`.

## Consequences

- If the design later needs a branded focus ring, add a token and apply it to every
  `Pressable` with a shared style; the e2e focus check must then compare focused and
  unfocused styles (chapter 06 note).
- Switching to Material Symbols Outlined (decided 2026-12-03, point 4) needs a new dependency
  (devops) and a check of every glyph name, including `checklist`. Done in chapter 03 (tasks
  03-01, 03-02, 03-08): `@expo-google-fonts/material-symbols-outlined`, the `Icon` wrapper and
  a Jest check of every glyph name.
- On the web react-native-web 0.21 does not expose `accessibilityState.selected` (point 2):
  the current tab is not announced until `TabBar` and `Sidebar` also pass `aria-*` props
  (ADR 008, chapter 04 fix-up).
