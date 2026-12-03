# Task 04-02: Server state (dashboard, reservation by code, actions with optimistic update)

- Chapter: 04-today
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: none (hooks and pure logic)
- Patterns to reuse: `src/features/floor/api.ts` (hook shape, `ApiProblemError` from
  `@/features/setup/apiProblem`), chapter file Shared conventions (Server state, Status rules)

## Goal

Provide the dashboard query with 30 s refresh, the pure shift / timeline logic, the
reservation-by-code query and the action mutation with optimistic update and rollback.

## Files to create or change

Source (3):
- `src/features/today/api.ts` (new): `useTodayDashboard()` on `['dashboard','today']`,
  `refetchInterval: 30_000`, `refetchIntervalInBackground: false`, refetch on focus and reconnect.
- `src/features/today/dashboard.ts` (new, pure):
  - `shiftOptions(dashboard)`: one option per `shifts[]` entry in `start` order; the entry with
    `shiftId = null` is "Fuori turno", always last; value is the `shiftId` or `none`.
  - `defaultShift(dashboard, now)`: the shift whose `start` ≤ now ≤ `lastSeating` in the
    restaurant time zone, else the next one to start, else the last one; "Fuori turno" only when
    it is the only group. `selectShift(dashboard, param, now)` uses the `shift` URL param when it
    names an existing group, otherwise the default.
  - `timeline(shift)`: items by `startAt`, then guest name.
  - `pendingRequests(shift)`: `PENDING` items by `startAt`.
  - `counterOccupancy(shift, tables, areas)`: for each active `COUNTER` table that the shift can
    use (shift `areaId` null or equal to the table's area), groups by `startAt` of the items on
    that table whose status occupies seats (`occupiesSeats`): `{ areaName, time, seats, maxSeats }`;
    one entry with `time = null` and `seats = 0` when there are none.
  - `tableLabel(item, tables, areas)`: `T3 · Sala`; several tables joined with ` + `; a counter
    shows the area name only; unknown table id shows the label only.
- `src/features/reservations/api.ts` (new):
  - `useReservationByCode(code)` on `['reservations','byCode',code]`: `initialData` from the
    dashboard cache when an item has that exact `code`; otherwise `GET /reservations?q=<code>` and
    keep the item whose `code` equals the param (none → a not-found result, not an error).
  - `useReservationAction()`: `POST /reservations/{id}/{action}` with `{ reason, notifyGuest }`
    (omit absent fields). `onMutate`: cancel queries, snapshot, set the item's target status in
    the dashboard (and adjust that shift's `pending` / `seated`) and in the byCode cache.
    `onError`: restore the snapshots. `onSuccess`: write the response item into both caches.
    `onSettled`: invalidate `['dashboard']`, `['reservations']`, `['calendar']`. Errors are
    `ApiProblemError`; a rejected fetch is a network error.
  - Target status per action from the contract table (confirm → CONFIRMED, reject → REJECTED,
    seat → SEATED, unseat → CONFIRMED, complete → COMPLETED, no-show → NO_SHOW,
    cancel → CANCELLED_BY_RESTAURANT).

Not counted: tests next to each file; `src/test/reservationHandlers.ts` extended if needed.

## Endpoints used

- `GET /api/v1/manager/dashboard/today` (`getTodayDashboard`, `DashboardResponse`)
- `GET /api/v1/manager/reservations?q=` (`listManagerReservations`, `ReservationPage`)
- `POST /api/v1/manager/reservations/{id}/{action}` (`applyReservationAction`,
  `ReservationActionRequest`, response `ReservationItem`, errors 400 / 404 / 409
  `INVALID_STATE_TRANSITION`)

## Acceptance criteria

1. The dashboard is requested again after 30 s (fake clock) and not while the page is hidden
   (TanStack focus manager unfocused).
2. `shiftOptions`, `defaultShift`, `selectShift`, `timeline`, `pendingRequests`,
   `counterOccupancy`, `tableLabel` are covered by unit tests, including: lunch + dinner +
   "Fuori turno"; now before, during, between and after shifts; an unknown `shift` param; an
   area-scoped omakase shift with two seatings (19:00, 21:15) on a 10-seat counter; cancelled
   items not counted.
3. Time comparisons use the dashboard `timezone` (test: device in UTC, restaurant
   `Europe/Rome`).
4. By code: seeded from the dashboard with no request; otherwise one request with `q=<code>`;
   a partial match (`K7M2QX` vs `K7M2QXA`) is not accepted.
5. Action: the cache shows the new status before the response; a `409` restores status and
   counters; success stores the server item and invalidates the three keys; the request body has
   only the given fields.
6. Lint, typecheck, `npm test` green.

## Backend check

Status: blocked (cloud). The local backend and Mailpit are not reachable from the cloud session,
so nothing was attempted. Steps left for the local session: run the checks below (preflight first).

Local backend (docs/backend-testing.md), seeded tenant (`scripts/seed-local.sh`) plus a few
phone bookings for today (curl `POST /reservations`): `GET /dashboard/today` shape matches the
types (null group present when a booking is outside the shifts); `GET /reservations?q=<code>`
returns the item; each action of the contract table once, and one forbidden transition →
`409 INVALID_STATE_TRANSITION` (area 7). Report any mismatch in
`docs/notes/backend-defects.md` through the lead.

## Out of scope

UI. Paginated list (`['reservations','list',…]`, Prenotazioni chapter). Calendar query.

## Dependencies

04-01 (status rules, test helpers).
