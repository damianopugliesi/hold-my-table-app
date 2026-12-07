# Task 05-01: Slot computation, form schema and shared test helpers

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first, shared helpers), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: none (pure logic); rules in the chapter file, Shared conventions (Slot rules, Form rules)

## Goal

Pure, tested rules for the new reservation: the slots of a day from the shifts in the restaurant
time zone, and the form schema that turns the input into a `ManagerCreateReservationRequest`.

## Files to create or change

Source (2):
- `src/features/reservations/slots.ts` (new): `slotsForDay({ shifts, date, timeZone, areas,
  areaKind, now })` → `Slot[]` (`time`, `startAt`, `shiftId`, `shiftName`) and
  `todayInZone(timeZone, now)` (`YYYY-MM-DD`). Rules: chapter file, Slot rules.
- `src/features/reservations/newReservationSchema.ts` (new): zod schema (messages typed as i18n
  keys `new.validation.*`, as `loginSchema`), `toCreateRequest(values, { force })` building the
  request body (E.164 phone, `null` for empty strings, no `startAt` and `walkIn: true` for a
  walk-in, `tableIds` only when a table is chosen), `tableFits(table, partySize)` (capacity rule).

Not counted: tests, `src/i18n/locales/{it,en}/reservations.json` (`new.validation.*` only).
Shared test helpers (test-engineer, before the tests that use them): `src/test/reservationHandlers.ts`
(`RESERVATION_URLS.create`, `mockCreateReservation`, `createdItem`) and `src/test/setupHandlers.ts`
(shift factories, `outdoorAreaFixture`), as listed in the chapter file, Test helpers. Each helper
is proven by a passing test in `src/test/`.

## Endpoints used

None at runtime. Types from `src/api/schema.d.ts`: `ShiftResponse`, `AreaResponse`,
`TableResponse`, `ManagerCreateReservationRequest`.

## Acceptance criteria

1. ROLLING 19:00–21:30 every 30 min on the shift's weekday → 19:00 … 21:30 (6 slots, last
   included); another weekday → none; inactive shift → none.
2. FIXED seatings 19:00 and 21:15 → exactly those two.
3. `crossesMidnight` 22:00 → 01:00 every 30 min on Friday 2026-12-11: the 00:00 … 01:00 slots
   have `startAt` on 2026-12-12 and still belong to the Friday service date.
4. `Europe/Rome`: 19:00 on 2027-03-28 is `2027-03-28T17:00:00Z` and on 2027-03-27 is
   `…T18:00:00Z`; 19:00 on 2026-10-25 is `…T18:00:00Z` and on 2026-10-24 `…T17:00:00Z`; a
   midnight-crossing shift on the night of the change gives the right instants; the result does
   not depend on the device zone (tests run in `America/New_York`).
5. Area filter: a shift limited to the "Aperitivo" area (kind INDOOR) is offered with kind INDOOR
   and with no kind, not with OUTDOOR or COUNTER; `areaId` null is always offered.
6. Two shifts giving the same instant → one slot; result sorted by `startAt`.
7. Today with now 20:10 restaurant time: slots before 20:10 are not returned; another day: all.
8. Schema: walk-in needs no date or time; booking needs both; neither name nor phone → error on
   both; phone `+39 347 812-4590` → `+393478124590`; `+0…`, too short, too long → error; e-mail
   optional and validated; limits 120 / 254 / 1000 / 2000; party 1–100 integer.
9. `toCreateRequest`: empty strings → `null`; `force` only when asked; walk-in body has
   `walkIn: true` and no `startAt`; booking body has the slot's `startAt`.
10. `tableFits`: 4 at a 2–4 table yes, 5 no; counter with `maxPartySize` 4 and 10 seats: 4 yes,
    5 no; counter without `maxPartySize`: up to `maxSeats`.
11. Lint, typecheck, `npm test` green.

## Backend check

None (no API call). The slot rules are compared with the backend's own slots in the task 04
backend check.

## Out of scope

UI, requests, availability marking, minimum advance and booking window (server side).

## Dependencies

None.

## Result (lead)

Implemented in `f4039b0` (`slots.ts`, `newReservationSchema.ts`), tests `b50caf0`, `48707c8`,
docs `1f3665b`. Reviewer approved round 1 with three non-blocking notes: 1 (slot in the DST gap
moved to the next wall time and merged) and 3 (shift of an unknown area not offered with a kind)
pinned by tests in `0af97c1`; 2 (phone accepts only spaces and dashes as separators) carried to
task 04. Lead check: lint, typecheck, Jest 102 suites / 2012 tests green.
