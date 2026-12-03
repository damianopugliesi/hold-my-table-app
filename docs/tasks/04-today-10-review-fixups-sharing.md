# Task 04-10: Review fix-ups, shared helpers and the timeline action slot

- Chapter: 04-today
- Owner: test-engineer (tests first, where behaviour changes), then frontend-dev
- Status: todo (planned by the cloud lead at the end of the run; not executed, waits for the user)
- Sources: reviewer notes on 04-01 (4), 04-03 (1), 04-05 (c), 04-06 (d), 04-07 (1)

## Goal

Remove the duplications and cross-feature imports the reviewers left as non-blocking.

## Files to create or change

Source (5, split in two tasks if the planner counts more):
- `src/components/navItems.ts`: a typed `webCurrent(active)` web-aria helper (ADR 008, typed
  object, no `as PressableProps` cast), used by `src/components/TabBar.tsx` and
  `src/components/Sidebar.tsx` (today duplicated in both).
- `src/features/reservations/actionFailure.ts` (new): `classifyActionFailure`, `ActionFailure`
  and the alert texts map, now exported from `ActionConfirmSheet.tsx` and duplicated in
  `ReservationActions.tsx` / `ReservationRow.tsx` / `TodayScreen.tsx`.
- `tableLabel`: move from `src/features/today/dashboard.ts` to the reservations feature (it is
  used by `ReservationRow` and `ReservationDetail`, reused by Prenotazioni), fix the import order.
- `ReservationRow` at ≥ 1024 px: reserve the same action slot width on every row so the right
  edges align when only some rows have "Arrivato" (04-06 screenshot).
- Test helper `src/test/reservationHandlers.ts`: import `ReservationStatus` / `ReservationAction`
  from `src/features/reservations/status.ts` instead of redeclaring them (test file, not counted).

## Acceptance criteria

1. No behaviour change except the aligned action slot; existing tests green, none weakened.
2. No `as PressableProps` cast for `aria-current`; no cross-feature import of `tableLabel`.
3. Lint, typecheck, `npm test`, Playwright green; 1280 px screenshot of Oggi with the slot.

## Backend check

None.
