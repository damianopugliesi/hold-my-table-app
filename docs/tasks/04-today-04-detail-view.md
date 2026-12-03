# Task 04-04: Reservation detail view (route, sheet / side panel, content, states)

- Chapter: 04-today
- Owner: test-engineer (tests first, e2e mock), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: `stitch_design/oggi_mobile_dettaglio_prenotazione(_light)` (sheet < 1024 px),
  `oggi_dettaglio_prenotazione(_light)` (side panel 420 px ≥ 1024 px). Without: "Attività" (B2),
  "Modifica" and "Cambia tavolo" (edit, phase 2). Added: internal notes (review S4 gap).
- Patterns to reuse: ADR 007 (`FormSheet` in a React Native `Modal`: portal on the web, Esc,
  focus in and back), `StatusChip`, state components, `sizes.detailPanelWidth`; chapter file
  Shared conventions

## Goal

`/reservations/<code>` shows the reservation as a bottom sheet below 1024 px and as a right side
panel from 1024 px, over the page it was opened from, and still works on reload and from a
shared link.

## Files to create or change

Source (3):
- `src/features/reservations/ReservationDetailScreen.tsx` (new): reads `code` from the route,
  `useReservationByCode`; presentation by breakpoint (sheet / side panel of
  `sizes.detailPanelWidth`, scrim on compact, close button with an accessible name, Esc closes,
  focus moves into the panel and back to the opener when there is one). Close:
  `router.back()` when there is history, otherwise `router.replace('/')`. States: loading,
  not found (code unknown or not matching: message and link to Oggi), error (Riprova, traceId),
  offline (`OfflineBanner`, cached item shown).
- `src/features/reservations/ReservationDetail.tsx` (new, content only, container
  `reservation-detail`): status chip (+ late), code (mono, copyable text), guest name; date and
  `start–end` in the restaurant time zone; party; tables and area (`tableLabel`); phone
  (`tel:` link) and e-mail (`mailto:` link) when present; source
  (`reservations.source.<SOURCE>`); guest note (warning style) and internal note, each only when
  present. An empty `reservation-detail-actions` slot for task 05.
- `app/(app)/_layout.tsx`: only if needed for the presentation (e.g. Stack screen options for
  `reservations/[code]/index`). The route `app/(app)/reservations/[code]/index.tsx` becomes a
  one-line route (not counted).

Mechanism (frontend-dev chooses, records it in `docs/architecture.md`, Responsive shell): opened
in-app from Oggi, Oggi stays visible behind the panel at ≥ 1024 px and behind the scrim below;
on a direct load or reload the panel opens alone over the app background and closing goes to
`/`. The time zone comes from the dashboard cache, else `['restaurant']` (`useRestaurant`).

Not counted: `src/i18n/locales/{it,en}/reservations.json` (`detail.*`, `errors.NOT_FOUND`),
tests, `e2e/support/mockApi.ts` (test-engineer: `GET /reservations?q=` from a configurable item
list), `e2e/reservationDetail.spec.ts` (new: open from Oggi, reload keeps the detail, close
returns; at 375 and 1280 px).

## Endpoints used

`GET /reservations?q=<code>` (only when not in the dashboard cache), `GET /restaurant` (time
zone fallback), `GET /areas`, `GET /tables`.

## Acceptance criteria

1. Opened from an Oggi row: no `GET /reservations` request; reload: exactly one with `q=<code>`.
2. < 1024 px: bottom sheet over the page and the tab bar; ≥ 1024 px: side panel 420 px wide on
   the right; both have dialog semantics with a name, Esc and the close button close it, focus
   returns to the row that opened it.
3. Every field of the content list is shown when present and absent fields leave no empty row;
   times in the restaurant time zone.
4. Unknown code → not-found state with a link to Oggi; 5xx → `ErrorState` with traceId; offline
   → banner and the cached item.
5. Closing after a direct load lands on `/`.
6. Web check at 375 and 1280 px, light and dark (sheet and panel), screenshots listed; Playwright
   green.
7. Lint, typecheck, `npm test` green.

## Backend check

Seeded tenant: open the detail from Oggi, reload, paste the URL in a new tab (same session),
a wrong code; compare fields with `GET /reservations?q=`. Area 9: a code of another tenant
gives the not-found state (the API returns no item).

## Out of scope

Actions (task 05); edit and change table; history.

## Dependencies

04-01, 04-02, 04-03 (rows open the detail).

## Result (frontend-dev)

Mechanism: `transparentModal` stack screen in `app/(app)/_layout.tsx` plus a `Modal` inside
`ReservationDetailScreen` (see docs/architecture.md, Responsive shell). Web check at 375x812 and
1280x800, light and dark (sheet and panel), screenshots in the cloud scratchpad
(`detail-sheet-light|dark.png`, `detail-panel-light|dark.png`), not committed.

Design differences: none known beyond a content-height sheet (not full height). There is no
visible heading: the close button sits at the right of the header row (chip, code, name) through
the `headerAction` prop of `ReservationDetail`; the dialog is named by `aria-label` (`detail.title`).
While loading, not-found or error the screen shows a standalone close button instead.

### Backend check

Blocked (cloud): the local backend is not reachable. Steps for the local session
(docs/backend-testing.md, preflight first): seeded tenant, open the detail from an Oggi row (no
`GET /reservations`), reload (one `GET /reservations?q=<code>`), paste the URL in a new tab with
the same session, open a wrong code (not-found state), compare the fields with
`GET /reservations?q=`; area 9: a code of another tenant gives the not-found state.
