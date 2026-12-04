# Chapter 04: Today and reservation detail

- Due date: 2026-12-09
- Branch: `chapter/04-today`
- Phase: 1

## Scope

Oggi (spec 6) and reservation detail (spec 7) with every status action.
Carried from chapter 03: shell accessibility fix-ups (`aria-current`, unnamed outer dialog) and
the low app defects A-3, A-5, A-6 of the chapter 03 QA report.

## Definition of done

- Common DoD of chapter 01.
- Shift selector built from the API shifts, including "Fuori turno"; KPIs, requests to
  confirm, omakase counter card, timeline in time order with table and area, "In ritardo" tag.
- Refresh every 30 s while visible, "Aggiornato alle …".
- Detail at `/reservations/[code]` survives reload (sheet < 1024 px, side panel ≥ 1024 px).
- Every action by status (confirm, reject, seat, unseat, complete, no-show, cancel) with
  confirmation, optional reason and "avvisa l'ospite"; optimistic update with rollback;
  `409 INVALID_STATE_TRANSITION` handled; actions disabled offline.

## Out of the chapter

- Day navigation on Oggi (spec, design review M3), search on Oggi (m9), the "+" / FAB and the
  new reservation (chapter 05), Modifica / Cambia tavolo (edit reservation, phase 2),
  "Attività" history (B2, no API), swipe actions (M16, native only).
- "Da riassegnare" flag after a forced table deactivation: no API field (BD-07).
- A-4 (duplicate label `409 CONFLICT`, BD-04) and A-7 (area delete cascade, BD-02): wait for a
  user decision on the backend defects; not planned.

## Tasks

| # | Task | Owner | Source files |
|---|------|-------|--------------|
| 01 | `04-today-01-reservation-foundations.md`: status rules, `StatusChip`, `useIsOnline`, panel token, test helpers | test-engineer → frontend-dev | 4 |
| 02 | `04-today-02-server-state.md`: dashboard query, reservation by code, actions with optimistic update | test-engineer → frontend-dev | 3 |
| 03 | `04-today-03-today-screen.md`: Oggi screen (shifts, KPIs, timeline, refresh, states) | test-engineer → frontend-dev | 3 |
| 04 | `04-today-04-detail-view.md`: detail route, sheet / side panel, content, states | test-engineer → frontend-dev | 3 |
| 05 | `04-today-05-detail-actions.md`: actions by status, confirmation sheet, errors | test-engineer → frontend-dev | 3 |
| 06 | `04-today-06-requests-counter-quick-seat.md`: requests to confirm, counter card, quick "Arrivato" | test-engineer → frontend-dev | 4 |
| 07 | `04-today-07-shell-a11y-fixups.md`: `aria-current` in TabBar / Sidebar, named Modal dialog | test-engineer → frontend-dev | 3 |
| 08 | `04-today-08-setup-fixups.md`: chapter 03 QA A-3, A-5, A-6 | test-engineer → frontend-dev | 3 |
| 09 | `04-today-09-review-fixups-modal.md`: shared modal dialog hook, Esc from a focused text field (added at the end of the cloud run, not executed) | test-engineer → frontend-dev | 4 |
| 10 | `04-today-10-review-fixups-sharing.md`: typed `aria-current` helper for TabBar / Sidebar (cloud task 10 split by the local lead) | test-engineer → frontend-dev | 3 |
| 10b | `04-today-10b-action-failure.md`: one action failure classifier | test-engineer → frontend-dev | 4 |
| 10c | `04-today-10c-table-label-action-slot.md`: `tableLabel` in reservations, aligned action slot | test-engineer → frontend-dev | 4 |
| 11 | `04-today-11-date-weekday.md`: weekday in `formatDate` (user answer 2026-12-04) | test-engineer → frontend-dev | 1 |
| 12 | `04-today-12-no-show-window-and-lost-alert.md`: No-show only after start + 15 min, action alert kept after a 409 (chapter QA pass J5c, J6) | test-engineer → frontend-dev | 3 |

## Order

01 first (shared helpers, token, status rules). 01 → 02 → 03 → 04 → 05 → 06, one after the
other (03–06 all write `today.json` or `reservations.json`, and 06 reuses the confirmation
sheet of 05). 07 and 08 touch no file of 01–06 and no i18n file of them: each can run in
parallel with any of 02–06 (07 and 08 not with each other: 07 changes `FormSheet`, which the
screens of 08 use, so their sheet tests would run against a moving component).
A review fix-ups task is added at the end if needed.
Local session after the cloud run: 09 ∥ 10, then 10b → 10c → 11 (09 and 10b both change
`ActionConfirmSheet.tsx`; 10c moves code that 11's tests read).
After the chapter QA pass: 12 alone (it reopens the chapter: the close docs in progress.md,
CHANGELOG and the PR draft are updated when it is approved).

## Shared conventions

### Server state

- Hooks: `src/features/today/api.ts` (`useTodayDashboard`), `src/features/reservations/api.ts`
  (`useReservationByCode`, `useReservationAction`). Generated client only, TanStack Query only.
- Query keys (`docs/architecture.md`): `['dashboard','today']`, `['reservations','byCode',code]`;
  invalidated after an action: `['dashboard']`, `['reservations']`, `['calendar']`. Lookups
  `['areas']`, `['tables']` through `useAreas` / `useTables` of `src/features/floor/api.ts`
  (5 min `staleTime`), the restaurant time zone through `['restaurant']`
  (`useRestaurant` of `src/features/settings/api.ts`) when the dashboard is not in the cache.
- Dashboard: `refetchInterval` 30 s, not in the background (`refetchIntervalInBackground: false`),
  refetch on focus and reconnect. "Aggiornato alle HH:mm" comes from `generatedAt`, never from
  the device clock.
- Detail by code: `GET /reservations?q=<code>` and keep only the item whose `code` matches
  exactly; seeded from the dashboard cache when present (no request then).
- Actions: `POST /reservations/{id}/{action}` with `ReservationActionRequest`
  (`reason` ≤ 500, `notifyGuest`). Optimistic: the item's `status` changes in
  `['dashboard','today']` (with the shift counters `pending` / `seated`) and in
  `['reservations','byCode',code]`; on error both are rolled back; on success the item from the
  response replaces the cached one, then the three keys above are invalidated.
- All roles (OWNER, MANAGER, STAFF) operate reservations: no read-only mode in this chapter.
- Times: always in the restaurant time zone (`DashboardResponse.timezone`), 24 h, with
  `formatTime` / `formatDate` (`src/i18n/format.ts`) and `@date-fns/tz` for comparisons.

### Status rules (`src/features/reservations/status.ts`, task 01)

| Status | Actions offered (contract table of `applyReservationAction`) |
|--------|-------------------------------------------------|
| PENDING | confirm, reject |
| CONFIRMED | seat, no-show, cancel |
| SEATED | complete, unseat |
| NO_SHOW | seat (late arrival) |
| others (AWAITING_CARD, COMPLETED, REJECTED, EXPIRED, CANCELLED_*) | none |

- `confirm`, `reject`, `cancel` notify the guest: the confirmation shows "Avvisa l'ospite via
  e-mail" (on by default). Every confirmation has an optional reason (≤ 500).
- Confirmation sheet (user decision, 2026-12-03): `confirm`, `reject`, `cancel`, `no-show`,
  `unseat` ask first; `seat` and `complete` run on one press. This refines the DoD line
  "every action … with confirmation".
- "In ritardo": status `CONFIRMED` and now > `startAt` + 15 min (design review M1).
- Counted as occupying seats (counter card): `AWAITING_CARD`, `PENDING`, `CONFIRMED`, `SEATED`.

### Error mapping (`docs/architecture.md`, Error handling)

| Case | UI |
|------|----|
| `409 INVALID_STATE_TRANSITION` | roll back, alert "La prenotazione è cambiata nel frattempo", refetch the dashboard and the item |
| `404 NOT_FOUND` (action or code) | roll back; detail shows its not-found state with a link to Oggi |
| `400 VALIDATION_ERROR` | `errors[].field` `reason` on the reason field, otherwise the form alert |
| `403 FORBIDDEN` | form alert with the common message, invalidate `['me']` |
| network error, offline | `OfflineBanner`, cached data shown, every action disabled (`useIsOnline`) |
| `5xx`, unknown | form alert or `ErrorState` with "Riprova" and the `traceId` |

- Failures are `ApiProblemError` from `@/features/setup/apiProblem` (ADR 009, lint-enforced);
  any other error counts as a network failure. No new parsers.
- `429` is not documented on these endpoints: treated as unknown.
- Forms follow the chapter 03 patterns: one `role=alert` form error, synchronous in-flight
  guard, confirm button disabled while pending or offline, results in an always-mounted polite
  live region.

### i18n

- `today` namespace: Oggi (`today.shift.*`, `today.kpi.*`, `today.requests.*`, `today.counter.*`,
  `today.timeline.*`, `today.updatedAt`, `today.empty.*`). Keep `today.title`.
- `reservations` namespace: `reservations.status.<STATUS>` (all 10), `reservations.late`,
  `reservations.source.<SOURCE>`, `reservations.detail.*`, `reservations.actions.<action>.*`
  (`label`, `title`, `confirm`, `done`), `reservations.actionForm.*` (`reason`, `notifyGuest`),
  `reservations.errors.<CODE>` (`INVALID_STATE_TRANSITION`, `NOT_FOUND`). Keep `detail.title`,
  `new.title`.
- Shared messages stay in `common.errors.*` (`FORBIDDEN`, `generic`).
- KPI labels: one set for both widths (review m12): Prenotazioni, Coperti, Da confermare, Arrivati.
- Plurals with i18next `_one` / `_other` (`4 persone`, `1 persona`).

### testIDs

- Screen and areas: `today-screen`, `today-shifts`, `today-kpi-<reservations|covers|pending|seated>`,
  `today-requests`, `today-counter`, `today-timeline`, `today-updated-at`.
- Items with the API id: `today-row-<id>`, `today-request-<id>`.
- Detail: `reservation-detail`, `reservation-detail-actions`; the confirmation is `form-sheet`.
- Alerts `<screen>-form-error` (`reservation-form-error`); live regions `today-status`,
  `reservation-status`.
- Tests find elements by role and name and scope with `within(testID)`; never by copy or layout.

### Test helpers

- Reuse `src/test/`: `server`, `http`, `problem`, `settle`, `setWidth`, `renderWithTheme`,
  `renderWithSession`, `renderRoutesWithSession`, `sessionHandlers`, `setupHandlers`
  (`mockSetupApi` for areas / tables / restaurant, `mockMeWithRole`, `intercept`).
- New in task 01 (test-engineer): `src/test/reservationHandlers.ts` with typed factories
  (`reservationItem`, `dashboardShift`, `dashboardBody`), `mockDashboard` (call count),
  `mockReservationSearch` (records `q`), `mockReservationAction` (records id, action, body;
  resolver per call). Later tasks extend it, they do not copy it.
- Time: set the clock with Jest's `setSystemTime` inside the existing fake-timer config
  (`docs/testing-traps.md`, Timers and leaks); never a real 30 s wait.
- e2e (`e2e/support/mockApi.ts`): task 03 adds `GET /dashboard/today` (default: one shift,
  empty) so existing Playwright tests stay green; task 04 adds `GET /reservations?q=` and task 05
  the action endpoint. Unhandled calls still fail the test.

### Design

- `stitch_design/oggi_mobile_hold_my_table`, `oggi_mobile_light_hold_my_table`,
  `oggi_hold_my_table`, `oggi_light_hold_my_table`; detail:
  `oggi_mobile_dettaglio_prenotazione(_light)`, `oggi_dettaglio_prenotazione(_light)`.
- Review decisions: B2 (no "Attività"), M1 (actions by state, "In ritardo"), M2 (10 statuses
  in `StatusChip`), M3 (no day arrows), M13 (KPI 2 × 2 when they do not fit, rows wrap),
  M15 (confirmations), M16 (whole row pressable, `button` role), M17 (shifts from the API,
  "Fuori turno", default current or next), M21 (note label), m12 (KPI labels).
- `docs/design/tokens.md`: status colours and the Status → chip mapping; side panel width
  `sizes.detailPanelWidth` (420, task 01).
- Patterns to reuse: state components (`LoadingState`, `ErrorState`, `EmptyState`,
  `OfflineBanner`), `SegmentedControl` (shift selector), `FormSheet` (confirmation; ADR 007),
  `Icon`, chapter 03 error handling (`docs/architecture.md`, Error handling).
