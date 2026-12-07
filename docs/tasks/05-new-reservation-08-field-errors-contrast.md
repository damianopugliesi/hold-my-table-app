# Task 05-08: Review fix-ups: field errors linked to their inputs, slot chip contrast

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: `stitch_design/nuova_prenotazione_*` (no visual change except the chip colours if the
  contrast fails); `docs/design/tokens.md`
- Patterns to reuse: ADR 008 (aria props on the web), `aria-invalid` already on the fields;
  chapter file Shared conventions (testIDs, i18n)

## Goal

A screen reader on the web announces each field's error with the field, and the checked slot chip
is readable in dark mode.

## Files to create or change

Source (4):
- `src/components/DateField.web.tsx`: with an `error`, the input carries `aria-describedby` and
  `aria-errormessage` pointing at the error text's id (stable, unique per instance); none without
  an error (task 05-03 review note 2).
- `src/features/reservations/PhoneField.tsx`: the same for both inputs, pointing at the one shared
  error text.
- `src/features/reservations/NewReservationForm.tsx`: the same for the text inputs (name, e-mail,
  notes) and the party stepper value, through its field error helper.
- `src/features/reservations/SlotPicker.tsx`: measure the checked chip's text / background
  contrast in dark and light (task 05-03 review note 4); if below 4.5:1, use the token pair that
  passes. If no existing token pair passes, stop and report (a new token is a design change).

Not counted: tests.

## Endpoints used

None.

## Acceptance criteria

1. Web: each field with an error has `aria-describedby` (and `aria-errormessage`) whose id names an
   element holding that error's text; without an error neither attribute is present; ids are
   unique when two forms or two `DateField`s are mounted.
2. Native: no change in behaviour (the props are web only, ADR 008).
3. Checked slot chip contrast ≥ 4.5:1 in light and dark, measured values written in the report.
4. Web check at 375 and 1280 px, light and dark, of a form with errors and a checked chip;
   `npm run e2e` line quoted.
5. Lint, typecheck, `npm test` green.

## Backend check

None (no API call).

## Out of scope

Native date pickers; the table picker placement (user decision 2026-12-07: inline list after the
area, as built).

## Dependencies

05-06. Runs before 05-09 (both write `docs/progress.md`).

## Result (lead)

Tests `1992c55`, test fix `11ac0a9` (web describes now restore `Platform.OS`), implementation
`91f6902` (`DateField.web.tsx`, `PhoneField.tsx`, `NewReservationForm.tsx`; `SlotPicker.tsx`
unchanged). Reviewer approved round 1. Jest 114 suites / 2290 tests, `E2E: 825 passed / 830 total`
(5 skipped by design, lead rerun). Checked slot chip contrast in Chromium: light 12.18:1, dark
4.65:1 (white on rgb(107,118,126)): passes AA with a thin margin, so that dark pair must not be
lightened. Accepted: the party value is a plain `Text` carrying the error link without
`aria-invalid` (allowed by the task wording; little value for screen readers).
