# Task 05b-01: Back control on the settings screens

- Chapter: 05b-fixes (item 2)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: `stitch_design/impostazioni_mobile_*`, `stitch_design/impostazioni_regole_*`,
  `stitch_design/impostazioni_orari_*` (title row); design review B7 ("index list + native stack
  push for every section, back arrow / Android back"); `docs/design/tokens.md`
- Patterns to reuse: the "Indietro" back control of `NewReservationScreen` (icon `arrow_back`,
  44 pt target, `accessibilityLabel`); chapter file Shared conventions (Back control)

## Goal

Every settings sub-screen has a visible back control to the Impostazioni index, at every width.

## Files to create or change

Source (4):
- `src/components/BackButton.tsx` (new): icon `arrow_back` + visible text, `accessibilityRole`
  `button`, name from `common.back`; `onPress`: `router.back()` when `router.canGoBack()`,
  otherwise `router.replace(fallbackHref)` (prop, required). Touch target `sizes.touchTarget`.
- `src/features/settings/RestaurantScreen.tsx`, `RulesScreen.tsx`, `HoursScreen.tsx`: render
  `<BackButton fallbackHref="/settings" />` above the screen title.

Not counted: tests, `src/i18n/locales/{it,en}/common.json` (`back`: "Indietro" / "Back").

## Endpoints used

None.

## Acceptance criteria

1. Locale, Regole and Orari show a button named "Indietro" above the title at 375 px and at
   1280 px, in every state (loading, error, offline, read-only).
2. Pressing it after arriving from the Impostazioni index goes back to the index (history back).
3. Opened directly by URL (no history, e.g. reload on `/settings/rules`), pressing it opens
   `/settings` (replace).
4. The button is at least 44 × 44 pt and has the accessible name "Indietro" (EN "Back").
5. Sala (`/layout`) is unchanged: it is a main tab (sidebar / tab bar entry), not a settings
   sub-screen (lead decision, reported to the user).
6. Web check at 375 and 1280 px, light and dark; `npm run e2e` line and exit code quoted.
7. Lint, typecheck, `npm test` green.

## Backend check

None (no API call).

## Out of scope

Account and Aspetto (their tasks 05 and 07 add the same `BackButton`); a native stack header.

## Dependencies

None. First task: `BackButton` is reused by 05b-04, 05b-05 and 05b-07.

## Result (lead)

Tests `16c73ae`, implementation `4bc26c8`, docs `114b31f`. Reviewer approved round 1. Lead rerun
on the branch with 05b-02: lint 0 errors, typecheck clean, Jest 121 suites / 2364 tests,
`E2E: 825 passed / 825 total` (exit 0). Accepted: `HoursScreen` reads `onlineManager` (offline
banner with data loaded, as Locale and Regole); optional `label` prop kept (chapter convention).
