# Task 05b-10: Back arrow on the title row (component, Aspetto, Account)

- Chapter: 05b-fixes (user feedback 2026-12-09 after close)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: settings screens in `stitch_design/impostazioni_*` (title `headline-sm`); user decision
  2026-12-09: arrow only, on the left of the title, same row, no "Indietro" text
- Patterns to reuse: `BackButton` (05b-01)

## Goal

The back control sits above the title with the text "Indietro". The user wants the arrow alone,
on the left of the title, on the same row.

## Acceptance criteria

1. `BackButton` shows only the `arrow_back` icon; its accessible name stays `common:back`
   ("Indietro" / "Back") or the `label` prop; role button; testID `settings-back`; touch target
   44 × 44 (the icon centred); history back, else `router.replace(fallbackHref)` (unchanged).
2. New `src/components/SubScreenHeader.tsx`: props `fallbackHref`, `title`, optional `trailing`
   (node, e.g. an action button). One row: back arrow, title (role header, `headline-sm` as
   today's titles, takes the remaining width, wraps on narrow screens), trailing at the end;
   items vertically centred; the arrow aligned with the content's left edge (no extra indent).
3. `AppearanceScreen` and `AccountScreen` use `SubScreenHeader` instead of `BackButton` + title;
   header present in every state (loading, error, offline), as today.
4. Web check at 375 and 1280 px, light and dark: screenshots opened. Lint, typecheck,
   `npm test` green.

## Files

`src/components/BackButton.tsx`, `src/components/SubScreenHeader.tsx` (new),
`src/features/settings/AppearanceScreen.tsx`, `src/features/settings/AccountScreen.tsx`.
Locale, Regole and Orari follow in 05b-11.

## Result (lead)

Tests `46ed3e7`, implementation `1b0e06f`, docs `131ac96`, lint fix `1ce1aae` (unused imports in AppearanceScreen). Lead on the branch: lint 0 errors, typecheck, Jest 2522, `E2E: 885 passed / 885 total` (all exit 0).
