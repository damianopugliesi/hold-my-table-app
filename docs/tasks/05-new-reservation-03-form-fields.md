# Task 05-03: Date field, slot picker and phone field

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: "Data", "Orario" chips and "Telefono +39" in
  `stitch_design/nuova_prenotazione_mobile_hold_my_table(_light)` and
  `nuova_prenotazione_hold_my_table(_light)`
- Patterns to reuse: `SegmentedControl` (radiogroup, arrow keys, `aria-checked` on the web,
  ADR 008), `ShiftForm` time inputs (numeric keyboard), chapter file Shared conventions

## Goal

The three controlled fields the form needs that do not exist yet, accessible and token-styled.

## Files to create or change

Source (4):
- `src/components/DateField.web.tsx` (new): a native `<input type="date">` (rendered through
  react-native-web, no new dependency), props `label`, `value` (`YYYY-MM-DD`), `min`,
  `onChange`, `error`, `disabled`, `testID`; label associated, `aria-invalid` with an error.
- `src/components/DateField.tsx` (new, native and Jest): the same props on a `TextInput` that
  accepts `YYYY-MM-DD` (numeric keyboard, dashes inserted while typing, as the `ShiftForm` time
  fields).
- `src/features/reservations/SlotPicker.tsx` (new): the `Slot[]` of task 01 as a radiogroup of
  chips (`new-reservation-slot-<HHmm>`, wraps, 44 pt targets, arrow keys on the web,
  `aria-checked`); grouped under the shift name when the day has more than one shift; with no
  slots, the text "Nessun turno in questo giorno" and no radios.
- `src/features/reservations/PhoneField.tsx` (new): country code (default `+39`, editable,
  numeric) and number (`keyboardType="phone-pad"`) side by side, one label "Telefono", each input
  with its own accessible name, one error under both.

Not counted: tests, `src/i18n/locales/{it,en}/reservations.json` (`new.date.*`, `new.time.*`,
`new.guest.phone*`, `new.guest.countryCode`).

## Endpoints used

None.

## Acceptance criteria

1. `DateField`: changing the value calls `onChange` with `YYYY-MM-DD`; a date before `min`
   cannot be chosen on the web (`min` attribute) and is reported as an error by the form schema
   on native; `aria-invalid` only with an error.
2. `SlotPicker`: one radio per slot named with the time (and the shift when grouped); selecting
   calls `onChange(slot)`; the selected one is checked; arrow keys move on the web; empty state
   text without radios.
3. `PhoneField`: country code and number are two inputs with distinct names; `onChange` receives
   both parts; the error is announced once.
4. Styles from tokens only (lint rule); touch targets ≥ 44 pt.
5. Web check at 375 and 1280 px, light and dark, of the three fields on a throw-away page
   (not committed) or in Jest web snapshots of the rendered DOM; screenshots listed.
6. Lint, typecheck, `npm test` green.

## Backend check

None (no API call).

## Out of scope

The form, its validation and submission (task 04); native date pickers (no native build in v1).

## Dependencies

05-01 (`Slot` type). Can run in parallel with 05-02.

## Result (lead)

Tests `a0db27d`, implementation `6d25d83`; web test helper fixed by test-engineer (`862404f`,
RNTL 14 trap in testing-traps.md); date placeholder to i18n (`6d78e45`); docs `9fc3467`.
Reviewer approved round 1. Note 1 (Space / Enter on web chips) fixed in this task (`test:` then
`51ac67f`); notes 3 and 5 carried to task 04; notes 2 and 4 to the end-of-chapter fix-ups.
Jest 107 suites / 2094 tests, E2E 625 / 625.
