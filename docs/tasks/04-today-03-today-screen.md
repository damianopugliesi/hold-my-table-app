# Task 04-03: Oggi screen (shift selector, KPIs, timeline, refresh, states)

- Chapter: 04-today
- Owner: test-engineer (tests first, e2e mock), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: `stitch_design/oggi_mobile_hold_my_table`, `oggi_mobile_light_hold_my_table`
  (< 1024 px), `oggi_hold_my_table`, `oggi_light_hold_my_table` (≥ 1024 px). Without: day arrows
  (M3), search (m9), "+" / "Nuova prenotazione" (chapter 05), requests and counter card (task 06),
  the timeline "Azione" column (task 06).
- Patterns to reuse: `SegmentedControl`, `StatusChip`, `LoadingState`, `ErrorState`,
  `EmptyState`, `OfflineBanner`, `useIsOnline`, `Icon`; FloorScreen layout width
  (`sizes.contentMaxWidth`); chapter file Shared conventions

## Goal

Replace the Oggi placeholder with the dashboard of today's service: date, shift selector,
four KPIs, timeline and the last update time, with all screen states.

## Files to create or change

Source (3):
- `src/features/today/TodayScreen.tsx` (new): header with today's long date
  (`formatDate`, restaurant time zone) and "Aggiornato alle HH:mm" (`today-updated-at`,
  from `generatedAt`); shift selector (`SegmentedControl` from `shiftOptions`, in a horizontal
  scroll when there are more than 3; value in the URL search param `shift`, `router.setParams`,
  so reload keeps it); title "Timeline servizio · <shift>" with `start – lastSeating` labelled as
  last entry (review S3 note); KPI tiles `today-kpi-*` from the selected shift (`reservations`,
  `covers`, `pending`, `seated`), one row that wraps to 2 × 2 when it does not fit (M13);
  timeline list `today-timeline` of `ReservationRow`.
  States: loading (`LoadingState`); error with no data (`ErrorState`, Riprova, `traceId`); a
  failed background refetch keeps the data; no shifts today (`EmptyState` "Nessun turno oggi");
  selected shift with no items (`EmptyState` in the timeline); offline (`OfflineBanner` above the
  cached data).
- `src/features/reservations/ReservationRow.tsx` (new, reused by Prenotazioni later): time
  (mono), guest name, note icon when `guestNotes` (accessible name "Nota: <text>", M21), party
  ("4 pers."), `tableLabel`, `StatusChip` with `late` from `isLate(item, now)`. The whole row is
  a `button` (M16) with a name that includes time, name and status; press →
  `router.push('/reservations/<code>')`. Row wraps at large text (M13). Lookups `useAreas` /
  `useTables`.
- `app/(app)/index.tsx`: one-line route rendering `TodayScreen` (not counted).

Not counted: `src/i18n/locales/{it,en}/today.json`, tests, `e2e/support/mockApi.ts`
(test-engineer: `GET /dashboard/today` default `{ shifts: [] }`-like body with today's date,
configurable shifts/items, call count; document it in the header comment), `e2e/today.spec.ts`
(new: Oggi renders the timeline of the mock at 375 and 1280 px; the shift choice survives
reload). The onboarding redirect from `/` is unchanged.

## Endpoints used

`GET /dashboard/today`, `GET /areas`, `GET /tables` (through existing hooks).

## Acceptance criteria

1. With lunch, dinner and "Fuori turno", the selector shows the three in that order, the
   default is the current or next shift (fake clock), and `?shift=<id>` / `?shift=none` select
   the group after a reload.
2. KPIs show the selected shift's four counters with the m12 labels.
3. Timeline rows are in time order, show table and area ("T3 · Sala", counter as area name),
   the status chip and "In ritardo" when late; the "In ritardo" tag appears without reload when
   the clock passes `startAt + 15 min` (next 30 s refetch).
4. Pressing a row navigates to `/reservations/<code>`.
5. "Aggiornato alle" shows `generatedAt` in the restaurant time zone and changes after the 30 s
   refetch.
6. Loading, error (Riprova refetches, traceId shown), no shifts, empty shift and offline states
   are rendered; tests find them by role / testID, not copy.
7. Web check at 375 and 1280 px, light and dark, screenshots listed in the report; existing and
   new Playwright tests green.
8. Lint, typecheck, `npm test` green.

## Backend check

Seeded tenant with bookings for today in two shifts and one outside any shift (curl, phone
bookings with `force`): Oggi shows the three groups, counters equal to the API, table + area
names right, a booking whose start passed 15 min shows "In ritardo"; "Aggiornato alle" moves
after 30 s. Area 7 (dashboard), 12 (timestamps with offset).

## Out of scope

Requests to confirm, counter card, quick "Arrivato" (task 06); detail (04, 05); day navigation;
search; new reservation.

## Dependencies

04-01, 04-02.

## Implementation notes (frontend-dev)

- Jest: `TodayScreen.test.tsx` and `ReservationRow.test.tsx` green; Playwright `today.spec.ts` and
  the rest green on the 5 projects.
- Web check (mock API, Playwright script outside the repo, Chrome): screenshots in the agent
  scratchpad `/tmp/claude-0/-home-user-hold-my-table-app/fd9caf89-2284-59a0-a9ed-f416df37a582/scratchpad/`:
  `today-375-light.png`, `today-375-dark.png`, `today-1280-light.png`, `today-1280-dark.png`.
  "In ritardo" tag (`statusPending` on `surfaceContainerLow`): about 5.8:1 light, 9.7:1 dark (AA).
- Differences from the design: no weekday in the date (`formatDate` has none), no logo / search
  / requests / counter / "Azione" column (other tasks), the timeline is a list of rows at both
  widths (the desktop table is not reproduced), the selected shift uses the shared
  `SegmentedControl` look (white pill, not filled primary), the status chip drops under the name
  at 375 px when "In ritardo" is shown.
- `src/test/routes/phase1Routes.test.tsx` expects a `header` named "Oggi" on `/` (the old
  placeholder); Oggi now shows the date as its header. The test is outdated: lead to decide.

## Backend check

Blocked (cloud session: local backend and Mailpit not reachable), not attempted. For the local
session, following docs/backend-testing.md (preflight first): seed a tenant with bookings for
today in two shifts and one outside any shift (phone bookings with `force`), then check:
1. Oggi shows the three groups in order lunch, dinner, Fuori turno; the default is the current
   or next shift; `?shift=<id>` / `?shift=none` survive a reload.
2. KPI counters equal the API values of the selected group.
3. Rows show "T3 · Sala" / the counter area name, status chip, note icon with guest notes.
4. A confirmed booking whose start passed 15 min shows "In ritardo" without reload (next 30 s).
5. "Aggiornato alle" is `generatedAt` in the restaurant time zone and moves after 30 s.
6. Pressing a row opens `/reservations/<code>`; stop the backend (or go offline) for the
   offline banner and error state.
Areas 7 (dashboard) and 12 (timestamps with offset).
