# Task 04-05: Detail actions (by status, confirmation, errors, offline)

- Chapter: 04-today
- Owner: test-engineer (tests first, e2e mock), then frontend-dev
- Status: done (awaiting review)
- Design: action buttons of `stitch_design/oggi_mobile_dettaglio_prenotazione(_light)` and
  `oggi_dettaglio_prenotazione(_light)` ("Segna arrivato", "No-show", "Cancella prenotazione");
  the other actions follow the same button styles (M1). Confirmation: review M15.
- Patterns to reuse: `FormSheet` (one open at a time; ADR 007), chapter 03 form patterns
  (one `role=alert`, synchronous in-flight guard, polite live region), `useIsOnline`,
  `useReservationAction`; chapter file Shared conventions (Status rules, Error mapping)

## Goal

The detail offers the actions allowed by the reservation's status; each runs with the
confirmation rule below, an optional reason and "Avvisa l'ospite" where the guest is notified,
with optimistic update, rollback and every error handled.

## Confirmation rule (approved by the user, 2026-12-03)

A confirmation sheet for `confirm`, `reject`, `cancel`, `no-show` and `unseat`; `seat` and
`complete` run on one press (host stand speed; undo is `unseat`, and `seat` again after
`no-show`). The sheet has the optional reason (≤ 500, counter) for every action that asks and
"Avvisa l'ospite via e-mail" (switch, on) only for `confirm`, `reject`, `cancel`.

## Files to create or change

Source (3 planned, 4 touched: `ReservationDetailScreen.tsx` for the Esc guard, accepted by the lead):
- `src/features/reservations/ReservationActions.tsx` (new): buttons from
  `availableActions(status)` in `reservation-detail-actions`, primary for the forward action
  (confirm, seat, complete), destructive style for reject, cancel, no-show; all disabled while
  offline or while an action is pending (with the reason exposed, not colour only).
- `src/features/reservations/ActionConfirmSheet.tsx` (new, reused by task 06): `FormSheet` with
  the action title and the guest / time summary, reason field (`aria-invalid` on a `400` for
  `reason`), the notify switch when `notifiesGuest(action)`, confirm and cancel buttons; the
  form alert `reservation-form-error`. Props: reservation, action, `onDone`.
- `src/features/reservations/ReservationDetail.tsx`: mounts `ReservationActions` and the polite
  live region `reservation-status` ("Prenotazione confermata", …, `reservations.actions.<a>.done`).

Errors (chapter file mapping): `409 INVALID_STATE_TRANSITION` → rollback, alert, refetch, the
buttons follow the refetched status; `404` → rollback, detail not-found state; `400` → reason
field or alert; `403` → common message, invalidate `['me']`; network error → rollback,
`OfflineBanner`; `5xx` → alert with traceId. The sheet stays open on error, closes on success.

Not counted: `src/i18n/locales/{it,en}/reservations.json` (`actions.*`, `actionForm.*`,
`errors.INVALID_STATE_TRANSITION`), tests, `e2e/support/mockApi.ts` (test-engineer:
`POST /reservations/{id}/{action}` applying the contract table to the mock items, `409` for a
forbidden transition, call recording), `e2e/reservationDetail.spec.ts` (confirm a PENDING item
with reason and notify off, check the request body and the new chip; 375 and 1280 px).

## Endpoints used

`POST /reservations/{id}/{action}` (`applyReservationAction`, body `ReservationActionRequest`).

## Acceptance criteria

1. For each of the 10 statuses the buttons are exactly `availableActions(status)`.
2. Actions follow the approved confirmation rule; reason and notify are sent only when set
   (`notifyGuest: false` when the switch is off; no `notifyGuest` for actions that do not
   notify).
3. The chip changes before the response; after `409` it returns to the old status, the alert is
   shown and the item is refetched.
4. Double press sends one request (synchronous guard); buttons are disabled while pending.
5. Offline: every action disabled, `OfflineBanner` shown.
6. After success the live region announces the result and Oggi (behind) shows the new status
   and counters without reload.
7. Web check at 375 and 1280 px, light and dark (sheet over the detail on compact), keyboard:
   Tab through the actions, Esc closes the confirmation and focus returns to the button.
8. Lint, typecheck, `npm test`, Playwright green.

## Backend check

Seeded tenant, MANUAL confirmation: a PENDING booking (public flow or seed) → confirm with
notify on (Mailpit e-mail to the guest) and reject with notify off (no e-mail); a CONFIRMED one
→ seat → unseat → seat → complete; another → no-show → seat (late); another → cancel with
reason. Provoke `409` by acting twice from two tabs. Areas 7, 8 (e-mails sent or not), 11.

## Out of scope

Requests card and quick "Arrivato" on Oggi (task 06); edit; undo toast.

## Dependencies

04-04.

## Result (frontend-dev)

Files: `ReservationActions.tsx`, `ActionConfirmSheet.tsx` (new), `ReservationDetail.tsx`
(`ReservationActions` in `reservation-detail-actions`, polite live region `reservation-status`,
prop `onConfirmingChange`), `ReservationDetailScreen.tsx` (its document Esc listener ignores Esc
while a confirmation is open: the listener runs before `FormSheet`'s, so one Esc closed both),
it/en `reservations.json` (`actions.*`, `actionForm.*` incl. `reasonTooLong`,
`errors.INVALID_STATE_TRANSITION`).

Web check at 375x812 and 1280x800, light and dark, via a throw-away Playwright spec against the e2e
mock (not committed), screenshots in the cloud scratchpad `.../scratchpad/actions-<375|1280>-<light|dark>-<detail|sheet|sheet-invalid|alert>.png`
(16 files, all opened). Tab / Enter / Esc and focus return are covered by the committed
`e2e/reservationDetail.spec.ts`.

Design differences: buttons are full width, primary for confirm / seat / complete, outline in the
error colour for reject / cancel / no-show (design: "No-show" is a secondary button and
"Cancella prenotazione" a text button; the task asks for the destructive style on all three),
secondary for "Annulla arrivo"; "Modifica" is out of scope. The confirm button of the sheet is
filled with the error colour for reject / cancel / no-show.

Other notes: the dashboard is also refetched when it is cached but not observed
(`refetchInactiveDashboard`; only the test harness unmounts Oggi behind the detail, the real
`transparentModal` keeps it mounted). Dismissing the sheet (Annulla, scrim, Esc) is ignored while its
request is in flight. react-native-web's `TextInput` stops `keydown` from reaching `document`, so
`FormSheet`'s Esc does not fire while a text field has the focus (also true for the chapter 03
forms): `ActionConfirmSheet` closes itself from `onKeyPress` (candidate for the review fix-ups task).

### Backend check

Blocked (cloud): the local backend and Mailpit are not reachable. Steps for the local session
(docs/backend-testing.md, preflight first), seeded tenant with MANUAL confirmation: a PENDING
booking: confirm with notify on (Mailpit e-mail to the guest), another: reject with notify off (no
e-mail); a CONFIRMED one: seat, unseat, seat, complete; another: no-show, then seat (late); another:
cancel with a reason (e-mail sent unless notify off). Provoke `409` by acting twice from two tabs
and check the alert, rollback and refetch. Send a 501-character reason through the API to see the
real `400` field name for `reason`. Areas 7, 8 (e-mails sent or not), 11.
