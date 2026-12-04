# Task 04-12: No-show only after the grace period, action alert kept after a 409

- Chapter: 04-today
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Sources: chapter 04 backend QA pass, cases J5c and J6 (`docs/chapters/04-today-qa-report.md`)

## Goal

The detail offers "No-show" only when the backend accepts it, and an action failure is always
shown, also when the reservation reloaded after the failure has no actions left.

## Findings (QA pass, local backend, 2026-12-04)

- J5c: a CONFIRMED reservation starting at 21:00, at 19:03 "No-show" → sheet → confirm →
  `409 INVALID_STATE_TRANSITION`, shown as "La prenotazione è cambiata nel frattempo" (it did
  not change). Backlog E8-5: "CONFIRMED e orario passato da almeno 15 min → NO_SHOW; orario
  futuro → 409". Backend: allowed when `now >= startAt + no_show_grace_min`, default 15, not
  exposed by the manager API (`ReservationTransitionService`).
- J6: the reservation was cancelled from another device; "Segna arrivato" (one press) →
  `409`; the refetch makes it CANCELLED_BY_RESTAURANT, `availableActions` is empty, and the
  alert is inside the block rendered only when there are actions
  (`ReservationActions.tsx`, `actions.length === 0 ? null : …`): no message at all.

## Decisions (lead)

- "No-show" is **hidden** (not disabled) before `startAt + LATE_AFTER_MIN`, like any action the
  backend does not allow yet. Boundary: allowed when `now >= startAt + 15 min` (backend rule),
  while "In ritardo" stays strictly after (`isLate`, unchanged).
- The grace period is the app's `LATE_AFTER_MIN` (15): the per-restaurant value is not in the
  contract. If the backend ever exposes it, the app reads it then (not in this task).
- The alert (and the offline banner) render whenever there is a failure, with or without
  action buttons below it, in the same place (`reservation-form-error`).

## Files to create or change

Source (3):
- `src/features/reservations/status.ts`: `canMarkNoShow(item: { status; startAt }, now: Date)`
  (CONFIRMED and `now >= startAt + LATE_AFTER_MIN`); `availableActions` unchanged (contract
  table, still used by `ReservationRow` and the tests of 01).
- `src/features/reservations/ReservationActions.tsx`: new prop `now: Date`; drop `no-show`
  when `canMarkNoShow` is false; render the alert and the offline banner outside the
  `actions.length` condition.
- `src/features/reservations/ReservationDetail.tsx`: pass its `now` prop to
  `ReservationActions`.

Not counted: `status.test.ts` (boundary: 14:59 after start → false, 15:00 → true, other
statuses false), `ReservationActions.test.tsx` and `ReservationDetail.test.tsx` (No-show hidden
for a future booking, shown after the grace period; a `409` whose refetch returns
CANCELLED_BY_RESTAURANT keeps the alert visible by role `alert` with no action buttons), the
MSW handlers in `src/test/reservationHandlers.ts` and the e2e mock (`e2e/support/mockApi.ts`)
only if they must answer `no-show` before the grace period with `409` like the backend, and
the e2e / fixture start times that click "No-show" (`e2e/reservationDetail.spec.ts`): move
them to a past start, never weaken an assertion.

## Acceptance criteria

1. A CONFIRMED reservation starting in the future, or less than 15 min ago, shows "Segna
   arrivato" and "Cancella prenotazione" but no "No-show"; from start + 15 min "No-show" is
   back. Unit test on the boundary.
2. After any failed action whose refetch leaves no actions (e.g. `409` then CANCELLED), the
   alert "La prenotazione è cambiata nel frattempo" is visible and announced (`role=alert`).
3. No other behaviour change: Oggi rows, quick "Arrivato" and the confirmation sheets as before;
   existing tests green, none weakened.
4. Lint, typecheck, `npm test`, Playwright green.
5. Web check at 1280 px (light) of both cases with screenshots listed.

## Backend check

Required (the task changes what the app sends): preflight, seeded tenant
(`scripts/seed-local.sh`); a phone booking with `force` starting in 2 hours (no "No-show" in
the detail) and one 20 min ago (No-show → `NO_SHOW`); open a CONFIRMED booking in the detail,
cancel it by curl, press "Segna arrivato" → `409`, the alert stays. AC: E8-5, contract
`applyReservationAction`.

## Out of scope

- Showing "No-show" by itself when the clock passes the boundary while the detail stays open
  (the detail re-renders on refetch or focus; a ticking clock is not added here).
- BD-08 (`notifyGuest` on Conferma / Rifiuta): waits for a user decision.
- Oggi refresh interval (30 s vs E8-1's 10 s): waits for a user decision.

## Dependencies

04-11 (last task of the chapter; touches none of these files, but runs on the same branch).
