# Task 04-06: Requests to confirm, omakase counter card, quick "Arrivato"

- Chapter: 04-today
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: "Da confermare" cards and "Bancone omakase · 19:00 · 8/10 posti" card in
  `stitch_design/oggi_mobile_hold_my_table(_light)` and `oggi_hold_my_table(_light)`; the
  desktop timeline "Azione" column ("Arrivato" on CONFIRMED and NO_SHOW rows).
- Patterns to reuse: `ActionConfirmSheet` (task 05), `useReservationAction`, `useIsOnline`,
  `counterOccupancy` / `pendingRequests` (task 02); chapter file Shared conventions

## Goal

Oggi lists the requests to confirm of the selected shift with Conferma / Rifiuta, shows the
counter occupancy, and offers a one-press "Arrivato" on timeline rows at ≥ 1024 px.

## Files to create or change

Source (4):
- `src/features/today/RequestCard.tsx` (new): one card per `pendingRequests(shift)` item
  (`today-request-<id>`): name, party, time; "Conferma" and "Rifiuta" open `ActionConfirmSheet`
  (names include the guest name, e.g. "Conferma Giulia Ferretti"); the card body opens the
  detail. A section header with the count (`today-requests`); hidden when there are none.
- `src/features/today/CounterCard.tsx` (new, `today-counter`): one line per
  `counterOccupancy` entry, "<area> · <time> · <seats>/<maxSeats> posti" (no time when there are
  no bookings); text, not colour, carries the meaning (M19). Not pressable (the design chevron
  has no destination in v1). Hidden when the shift has no usable counter.
- `src/features/reservations/ReservationRow.tsx`: optional quick action "Arrivato" (accessible
  name with the guest name) for CONFIRMED and NO_SHOW rows, shown only ≥ 1024 px; one press runs
  `seat` (rule of task 05) with optimistic update; disabled offline or pending; the row press
  still opens the detail (separate targets, 44 pt each).
- `src/features/today/TodayScreen.tsx`: mounts requests and counter card (compact: above the
  timeline; expanded: side column, as the design), the polite live region `today-status` for
  results, errors of the quick action and of the request buttons (same mapping as task 05).

Not counted: `src/i18n/locales/{it,en}/today.json`, tests, `e2e/today.spec.ts` (confirm a
request from Oggi; quick "Arrivato" at 1280 px).

## Endpoints used

`POST /reservations/{id}/{action}` (`confirm`, `reject`, `seat`); dashboard, areas, tables
(existing hooks).

## Acceptance criteria

1. Requests show only PENDING items of the selected shift, in time order; after a confirm the
   card disappears, the KPI "Da confermare" decreases and the timeline chip changes before the
   response; a `409` restores all three and announces the error.
2. Counter card: omakase FIXED shift with 19:00 (8 of 10 seats used, one cancelled booking not
   counted) and 21:15 (no bookings) → one line "19:00 · 8/10" (lines come from the bookings'
   start times, `counterOccupancy`); with no counter bookings at all, one line "<area> · 0/10";
   a shift limited to another area has no card.
3. Quick "Arrivato" present only ≥ 1024 px and only on CONFIRMED / NO_SHOW rows; one press, one
   request; the row's detail navigation still works.
4. Offline: Conferma, Rifiuta and Arrivato disabled.
5. Web check at 375 and 1280 px, light and dark, screenshots listed; Playwright green.
6. Lint, typecheck, `npm test` green.

## Backend check

Seeded tenant (MANUAL): two PENDING bookings in dinner, counter bookings at 19:00 for 8 seats
and one cancelled: compare the cards with `GET /dashboard/today`; confirm one, reject one
(Mailpit), quick seat one; counter numbers after a cancel. Area 7.

## Out of scope

Swipe actions (M16, native); counter card navigation; search.

## Dependencies

04-03, 04-05.

## Result (frontend-dev)

`RequestCard` (body button to the detail, Rifiuta / Conferma named with the guest, disabled
offline), `CounterCard` (text lines, no pressable), quick "Arrivato" in `ReservationRow` (from
1024 px on CONFIRMED / NO_SHOW rows, a sibling button of the row, one press runs `seat` with a
synchronous guard, disabled pending / offline) and `TodayScreen` (requests section with the count
header, counter card, polite live region `today-status`, side column from 1024 px as in the
design, compact: above the timeline). Lint, typecheck, Jest (96 suites / 1839 tests) and
Playwright 605 (121 per project) green.

Web check at 375x812 and 1280x800, light and dark, via a throw-away Playwright spec against the e2e
mock (not committed), screenshots in the cloud scratchpad
`.../scratchpad/oggi06-<375|1280>-<light|dark>.png` (4 files, all opened). Design differences: the
quick "Arrivato" is a separate filled button at the right of the row (the design has an "Azione"
table column; the timeline stays a row list, task 03), the counter icon is the `countertops` glyph
(design chevron omitted, no destination in v1), the 375 px full-page capture stops at the tab bar
(the screen scrolls inside its own container).

Deviations: `RequestCard` takes an optional `onRequest` prop. `TodayScreen` uses it and owns the
`ActionConfirmSheet`: the card leaves the list at the optimistic update and a sheet mounted inside
it would unmount before the answer (the tests require the sheet to stay open, with the card gone).
Without `onRequest` the card mounts the sheet itself (standalone use, `onDone`). `ReservationRow`
has an optional `onQuickSeat` prop for the live region. Errors of Conferma / Rifiuta stay in the
sheet alert (lead decision); errors of the quick seat go to `today-status`.

### Backend check

Blocked (cloud): the local backend and Mailpit are not reachable. Steps for the local session
(docs/backend-testing.md, preflight first), seeded tenant with MANUAL confirmation: two PENDING
bookings in dinner and counter bookings at 19:00 for 8 seats plus one cancelled: compare the cards
and the counter line with `GET /dashboard/today`; confirm one (Mailpit e-mail), reject one
(Mailpit), quick-seat a CONFIRMED one at 1280 px; cancel a counter booking and check the counter
numbers after the refetch; provoke a `409` by acting twice from two tabs. Area 7.
