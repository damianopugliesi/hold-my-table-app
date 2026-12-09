# Task 05b-11: Back arrow on the title row (Locale, Regole, Orari)

- Chapter: 05b-fixes (user feedback 2026-12-09 after close)
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design and patterns: as 05b-10 (`SubScreenHeader`)

## Acceptance criteria

1. `RestaurantScreen`, `RulesScreen` and `HoursScreen` use `SubScreenHeader` (05b-10) instead of
   `BackButton` + title. Orari passes its "add shift" button as `trailing` (shown when it is
   today).
2. Header present in every state, as today (`settingsBack.test.tsx`).
3. Web check at 375 and 1280 px, light and dark, Orari with and without shifts: screenshots
   opened. Lint, typecheck, `npm test` green.

## Files

`src/features/settings/RestaurantScreen.tsx`, `src/features/settings/RulesScreen.tsx`,
`src/features/settings/HoursScreen.tsx`.

## Dependencies

05b-09 (touches `RulesScreen.tsx`), 05b-10 (`SubScreenHeader`).
