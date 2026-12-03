# Task 04-01: Reservation foundations (status rules, StatusChip, online hook, panel token, test helpers)

- Chapter: 04-today
- Owner: test-engineer (tests first, and the shared helper file), then frontend-dev
- Status: done (frontend-dev; awaiting review)
- Design: status chips in `stitch_design/oggi_*` (all four Oggi files); `docs/design/tokens.md`
  "Reservation status colors" and "Status → chip mapping"
- Patterns to reuse: `Icon`, theme tokens through `useTheme()`, the online subscription already
  written inline in `src/features/settings/RulesScreen.tsx` (`onlineManager` +
  `useSyncExternalStore`); chapter file, Shared conventions

## Goal

Create the pieces every later task of the chapter shares: the status → actions rules, the
"In ritardo" rule, one `StatusChip` for all 10 statuses, a `useIsOnline` hook, the side panel
width token and the reservation test helpers.

## Files to create or change

Source (4):
- `src/features/reservations/status.ts` (new): `availableActions(status)` (table in the chapter
  file, Status rules), `notifiesGuest(action)` (`confirm`, `reject`, `cancel`),
  `isLate(item, now)` (`CONFIRMED` and `now > startAt + 15 min`), `occupiesSeats(status)`
  (`AWAITING_CARD`, `PENDING`, `CONFIRMED`, `SEATED`), `LATE_AFTER_MIN = 15`. Types from
  `src/api/schema.d.ts` (`ReservationStatus`, the action path enum).
- `src/components/StatusChip.tsx` (new): props `status` and optional `late`; colours, border and
  strikethrough exactly as the tokens.md mapping; label from `reservations.status.<STATUS>`;
  with `late` it also renders the "In ritardo" tag (`reservations.late`, `status-pending`
  outline, text, not colour only). Not pressable; no API calls.
- `src/features/reservations/useIsOnline.ts` (new): `useIsOnline(): boolean` over TanStack
  `onlineManager` with `useSyncExternalStore`. Do not refactor RulesScreen / RestaurantScreen
  here (later fix-up).
- `src/theme/tokens.ts`: `sizes.detailPanelWidth: 420` (design `lg:w-[420px]`); document it in
  `docs/design/tokens.md` (sizes table).

Not counted: `src/i18n/locales/{it,en}/reservations.json` (`status.*` for the 10 statuses,
`late`, `source.*` for the 4 sources), tests next to each file,
`src/test/reservationHandlers.ts` (test-engineer, new): typed factories `reservationItem`,
`dashboardShift`, `dashboardBody`; `mockDashboard(bodyOrResolver)` with a call count;
`mockReservationSearch(resolver)` recording each `q`; `mockReservationAction(resolver)` recording
`{ id, action, body }` per call; URLs as constants. A passing test proves each handler works.

## Endpoints used

None (helpers only mock `GET /dashboard/today`, `GET /reservations`,
`POST /reservations/{id}/{action}` from `docs/api-contract/openapi.yaml`).

## Acceptance criteria

1. `availableActions` returns exactly the chapter table for each of the 10 statuses.
2. `isLate` is false at `startAt + 15 min` and true one minute later, only for `CONFIRMED`.
3. `StatusChip` renders the Italian and English label for every status; REJECTED and both
   CANCELLED statuses are struck through; `late` adds a visible "In ritardo" text.
4. `StatusChip` uses only theme tokens (lint style rule green), in light and dark.
5. `useIsOnline` changes when `onlineManager.setOnline` changes.
6. `sizes.detailPanelWidth` exists and is documented in tokens.md.
7. `src/test/reservationHandlers.ts` exists and its handlers are exercised by a passing test.
8. Lint, typecheck, `npm test` green.

## Backend check

Not applicable: no endpoint (no API call; cloud session, local backend not reachable anyway). The status table is the contract's `applyReservationAction` table.

## Out of scope

Rows, cards, screens; any API hook; refactoring the inline online subscriptions of chapter 03.

## Dependencies

None. Blocks 02–06.
