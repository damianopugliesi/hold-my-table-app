# Task 05b-07: Theme choice (Aspetto)

- Chapter: 05b-fixes (item 5)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: `stitch_design/impostazioni_mobile_*` (index row), Regole screen layout for the new
  screen; `docs/design/tokens.md`
- Patterns to reuse: `SegmentedControl` (ADR 008 aria-checked); `BackButton` (05b-01); the
  settings index rows

## Goal

The user picks the theme in Impostazioni → Aspetto: Sistema, Chiaro or Scuro; a choice other
than Sistema overrides the system scheme and is kept on this device.

## Files to create or change

Source (4):
- `src/theme/themePreference.ts` (new): `ThemePreference = "system" | "light" | "dark"`;
  a small store (`get`, `set`, `subscribe`) read synchronously at start. Web: `localStorage`
  key `hmt-theme`, an unknown or missing value is `system`; storage errors (private mode) fall
  back to memory. Native: memory only (no persistence dependency in the project yet; see the
  chapter's open point).
- `src/theme/ThemeProvider.tsx`: the scheme is the preference when it is `light` / `dark`, the
  system scheme when `system` (still live: a system change applies at once in `system`).
- `src/features/settings/AppearanceScreen.tsx` (new): `BackButton` to `/settings`, title
  "Aspetto", `SegmentedControl` "Tema" with Sistema / Chiaro / Scuro; the change applies
  immediately (no save button).
- `src/features/settings/SettingsScreen.tsx`: row "Aspetto" (icon `contrast`) before Account,
  to `/settings/appearance`.

Not counted: tests, `app/(app)/settings/appearance.tsx` (one-line route),
`src/i18n/locales/{it,en}/settings.json`.

## Endpoints used

None (a device preference, not in the API).

## Acceptance criteria

1. Default is Sistema: the app follows the system scheme as today.
2. Choosing Chiaro or Scuro switches the whole app at once (shell, open screen, date inputs'
   `colorScheme`) and ignores later system changes; choosing Sistema follows the system again.
3. On the web the choice survives a reload and is applied before the first paint of the app
   (no flash of the other theme after the launch screen).
4. Other tabs of the same browser pick up the change on their next load (no live sync needed).
5. The segmented control announces the checked option; every option 44 pt.
6. Every role can change it (not a restaurant setting, no read-only mode).
7. Web check at 375 and 1280 px, light and dark system scheme with each choice; `npm run e2e`
   line and exit code quoted.
8. Lint, typecheck, `npm test` green.

## Backend check

None (no API call).

## Out of scope

Persistence on native (open point); language choice (phase 2).

## Dependencies

05b-01 (`BackButton`). Touches `SettingsScreen.tsx`, which no other task of the chapter
touches. Docs: spec line "Respects `prefers-color-scheme`" and architecture.md theme section
updated by this task.

## Result (lead)

Tests `cfd006c`, e2e `0fa013f`, implementation `df235a0`, docs `ba41fd4` (lead, parallel
task), test fix `aec7ac3`. Lead: `E2E: 885 passed / 885 total` (appearance 60 on all projects);
live: Chiaro on a dark system applies at once and survives a reload, restored to Sistema.
