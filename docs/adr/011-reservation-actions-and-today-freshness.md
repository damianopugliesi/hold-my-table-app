# ADR 011: Reservation actions (confirmation rule, optimistic update) and Oggi freshness

- Date: 2026-12-04
- Status: accepted (chapter 04; confirmation rule decided by the user on 2026-12-03)

## Context

Chapter 04 lets staff change a reservation's status from Oggi and from the detail. The chapter
DoD asked for "every action with confirmation", but a host seats and clears tables many times a
service, and a sheet on each of those presses slows the service. The other actions either notify
the guest (confirm, reject, cancel) or are hard to explain to the guest when wrong (no-show,
unseat). Oggi must also show new bookings without a reload; the backend backlog (E8-1) asks for
"within 10 seconds", polling or SSE, and the manager API has no push channel.

## Decision

1. `seat` and `complete` run on one press (detail buttons and the quick "Arrivato" on Oggi rows).
   `confirm`, `reject`, `cancel`, `no-show` and `unseat` open `ActionConfirmSheet` (a
   `FormSheet`, ADR 007) with an optional reason (≤ 500) and, for the actions the contract says
   notify the guest, the "Avvisa l'ospite via e-mail" switch.
2. Every action is optimistic: the item's status (and the shift counters) changes in
   `['dashboard','today']` and `['reservations','byCode',code]`, is rolled back on error and
   replaced by the response on success; then `dashboard`, `reservations` and `calendar` are
   invalidated. A synchronous in-flight ref blocks a second press before React re-renders.
3. Failures are classified once in `src/features/reservations/actionFailure.ts`; each surface
   maps the kinds to its own message (sheet alert, detail alert, `today-status`).
4. Oggi polls `GET /dashboard/today` every 30 s while the page is visible, and refetches on
   focus and reconnect. "Aggiornato alle" shows the response's `generatedAt`.

## Consequences

- A wrong one-press `seat` is undone with "Annulla arrivo" (`unseat`); a wrong `complete` cannot
  be undone in the app (the contract has no reverse transition).
- 30 s is three times the backlog's 10 s (E8-1): a booking made online can take up to 30 s to
  appear. Lowering the interval is a one-line change (`refetchInterval`); left at 30 s until the
  user decides (chapter 04 summary in `docs/progress.md`).
- The chapter 04 QA pass found that the backend honours `notifyGuest: false` only for `cancel`
  (BD-08): until it is settled the switch shown on Conferma and Rifiuta has no effect.
