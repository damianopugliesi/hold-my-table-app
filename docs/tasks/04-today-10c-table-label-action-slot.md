# Task 04-10c: Review fix-ups, `tableLabel` in reservations, aligned action slot

- Chapter: 04-today
- Owner: test-engineer (tests for the slot), then frontend-dev
- Status: done (reviewer APPROVED, round 2; round 1 rejected: e2e row selector matched the slot, Playwright misreported)
- Sources: reviewer notes on 04-01 (4), 04-03 (1), 04-06 (d); split from the cloud plan of
  task 10
- Design: `stitch_design/oggi_hold_my_table(_light)` (timeline "Azione" column: one column
  width for every row)

## Goal

`tableLabel` belongs to the reservations feature (used by `ReservationRow`, `ReservationDetail`,
later Prenotazioni); at ≥ 1024 px every timeline row reserves the same action slot so the right
edges align; `ReservationRow` uses the shared action failure module of 10b.

## Files to create or change

Source (4):
- `src/features/reservations/tableLabel.ts` (new): `tableLabel` moved from
  `src/features/today/dashboard.ts`.
- `src/features/today/dashboard.ts`: remove it (and its import of areas / tables types if
  unused); `counterOccupancy` stays.
- `src/features/reservations/ReservationRow.tsx`: import `tableLabel` from the
  reservations feature; at ≥ 1024 px a fixed-width action slot
  on every row (empty when the row has no "Arrivato"), width from a theme token or an existing
  size (no literal: lint rule).
- `src/features/reservations/ReservationDetail.tsx`: import `tableLabel` from the new module.

Not counted: `tableLabel` tests moved from `dashboard.test.ts` to `tableLabel.test.ts`
(test-engineer, same cases), a `ReservationRow` test that a row without the quick action has
the slot at ≥ 1024 px (by testID, e.g. `today-row-<id>-action-slot`), and
`src/test/reservationHandlers.ts` importing `ReservationStatus` / `ReservationAction` from
`src/features/reservations/status.ts` instead of redeclaring them. If a new size token is
needed, `src/theme/tokens.ts` + `docs/design/tokens.md` are a 5th file: allowed only if no
existing size fits (say which in the report).

## Acceptance criteria

1. No cross-feature import of `tableLabel` (reservations does not import it from `today`).
2. At 1280 px the right edges of rows with and without "Arrivato" align (screenshot in the
   report, light and dark); below 1024 px no slot.
3. No behaviour change otherwise; existing tests green, none weakened.
4. Lint, typecheck, `npm test`, Playwright green.

## Backend check

None (no API change).

## Dependencies

04-10b.
