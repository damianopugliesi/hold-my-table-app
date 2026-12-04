# PR draft: Chapter 04, today

Draft of the pull request description for `chapter/04-today` → `main`. The user opens the PR
when they decide; nothing below has been posted.

- Title: `Chapter 04: today (Oggi, reservation detail and actions)`

---

## What changes

Staff can now run the day's service from the app:

- **Oggi** (`/`, `?shift=<id>` or `?shift=none`): one `GET /dashboard/today`, refreshed every
  30 s while visible. Shift selector (API order, then "Fuori turno"), the shift's own counters
  (bookings, covers, to confirm, arrived), a timeline with time, guest, party, "T3 · Sala",
  status and "In ritardo" (CONFIRMED and 15 min past the start), the date with the weekday.
  Side column from 1024 px: requests to confirm (Conferma / Rifiuta) and the counter card
  ("Bancone · 19:00 · 4/10 posti"). A one-press "Arrivato" on CONFIRMED and NO_SHOW rows.
- **Reservation detail** (`/reservations/<code>`): a real route, bottom sheet below 1024 px and
  a 420 px right panel above, with Oggi kept behind it. Reload and shared links load it with
  `GET /reservations?q=<code>`; a wrong code or another restaurant's code shows "Prenotazione
  non trovata".
- **Actions** (ADR 011): `seat` and `complete` on one press; `confirm`, `reject`, `cancel`,
  `no-show` and `unseat` through a confirmation sheet with an optional reason and "Avvisa
  l'ospite via e-mail" where the contract says the guest is notified. Optimistic update with
  rollback; failures classified once (`src/features/reservations/actionFailure.ts`).
- **Shell and sheets**: `aria-current="page"` on the current tab / sidebar entry (`webCurrent`,
  ADR 008); one named dialog per sheet; `useModalDialog` shared by `FormSheet` and the detail:
  Esc closes only the topmost dialog, also from a text field (ADR 007).
- **Setup fixes from the chapter 03 QA pass**: focus on the first area after creating it, the
  multi-day shift alert in view and focused, row buttons named with their item.
- Docs: architecture.md (Oggi screen, error handling), ADR 011, QA report
  `docs/chapters/04-today-qa-report.md`, backend defects BD-08 … BD-10, CHANGELOG.

## How to test it on a device

Prerequisites: the local backend and Mailpit running (docs/backend-testing.md), then
`scripts/seed-local.sh` for a published restaurant, and a few bookings for today
(`POST /api/v1/manager/reservations`, `force: true` for times less than an hour away; public
bookings with a SECRET key for requests to confirm, the restaurant is in MANUAL mode).

1. `npm run web`, open `http://localhost:5173` in Chromium or Firefox (the only origin the
   local backend allows) and sign in with the seeded owner. Use the browser's device mode for
   phone widths: a native device cannot reach the local backend as configured.
2. Oggi: switch shifts, reload: the shift stays; the counters match the timeline; a CONFIRMED
   booking more than 15 min in the past shows "In ritardo" under "Fuori turno" or its shift.
3. Conferma and Rifiuta a request from the card: it leaves the list; Mailpit
   (`http://localhost:8025`) shows the guest e-mail.
4. Press "Arrivato" on a row once: the row turns "Arrivato" and the counter goes up.
5. Open a row: on a phone a bottom sheet, on desktop a side panel. Reload, then try
   `/reservations/ZZZZZZ`: not-found state.
6. In the detail: "Annulla arrivo" (asks), "Segna arrivato" and "Completa" (one press),
   "Cancella prenotazione" with a reason: the guest e-mail carries the reason.
7. Keyboard on the web: Tab into a sheet, type in the reason, Esc closes only the sheet and the
   focus goes back to the button that opened it.
8. Phone width (375 px) and dark mode: the sheets cover the tab bar, nothing is cut.

## Risks

- **Known app issues** (chapter 04 debt, one small fix task): "No-show" is offered before
  start + 15 min and the backend's `409` is shown as "La prenotazione è cambiata nel
  frattempo"; after a `409` that leaves the reservation without actions, the error message is
  not shown at all.
- **BD-08**: the backend honours `notifyGuest: false` only for `cancel`; on Conferma and
  Rifiuta the switch has no effect. Needs a decision (backend or contract + app).
- **Refresh**: Oggi polls every 30 s; backlog E8-1 asks for new bookings within 10 s.
- Backend gaps seen but not blocking: BD-09 (a cancelled counter booking listed under the
  dinner shift), BD-10 (E8-10 manager availability and E8-11 history are not on the local
  backend; chapter 05 needs E8-10).
- Not verified: the sheets on a native iOS / Android device (web and Jest only); backend logs
  for personal data (area 13, the logs are in the user's terminal).
- 77 commits; the shell and `FormSheet` changes touch every chapter 03 setup screen. Jest
  (100 suites, 1900 tests) and Playwright (620, 5 projects) cover them.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)
