# Task 05-05: Create errors, "Forza le regole" and optional table

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1; backend check done)
- Design: "Scegli un altro tavolo" row of `stitch_design/nuova_prenotazione_*` (the "Tavolo
  consigliato" line is omitted, B1a); review B1 (force on `422`), B5 (states)
- Patterns to reuse: `classifyCreateFailure` (task 02), chapter 03 `TABLE_HAS_FUTURE_RESERVATIONS`
  "Applica comunque" flow in `TableForm` (one forced retry), `tableLabel`; chapter file Shared
  conventions (Error mapping, capacity rule)

## Goal

Every create failure is explained in the form, business rules can be forced once, and an optional
table can be chosen without ever forcing real seat capacity.

## Files to create or change

Source (2):
- `src/features/reservations/TablePicker.tsx` (new): optional single choice (`new-reservation-table`):
  "Assegna automaticamente" (default) then the active tables of the chosen area kind (all areas
  with no kind), by area `sortOrder` then table `sortOrder`, each "T3 · Sala · 2–4 posti" (counter:
  "Bancone · max 4 per gruppo"); a table that does not fit the party (`tableFits`) is disabled and
  says why; changing the party or the area clears a choice that no longer fits or is no longer
  listed.
- `src/features/reservations/NewReservationForm.tsx`: mounts `TablePicker` (sends `tableIds` with
  one id); maps every kind of `classifyCreateFailure` as in the chapter's Error mapping; after a
  `rule` failure the alert shows the reason and the button "Forza le regole", which resends the
  same body with `force: true` once; any field change removes the offer; `slotTaken` never
  offers it; `notFound` refetches `['tables']` and clears the table; `forbidden` invalidates
  `['me']`.

From the task 05-04 review:
- write the outcome of a save (failure kind, force offered, table cleared) to the existing polite
  live region `new-reservation-status`, which nothing writes to yet;
- in the >= 1024 px dialog the submit sits in a fixed footer while the alert is inside the
  ScrollView: after a failed save scroll the alert into view (or place it above the footer), so a
  failure is never invisible;
- `now` for today's slots is frozen in a `useMemo` (`NewReservationForm.tsx` around line 159):
  recompute it (e.g. on focus of the slot list or each minute) so past slots disappear.

Not counted: tests, `reservations.json` (`new.table.*`, `new.errors.*`, `new.force`),
`e2e/newReservation.spec.ts`, `e2e/support/mockApi.ts` (one-shot `409` / `422` option).

## Endpoints used

`POST /reservations` (with `tableIds`, with `force`); `GET /tables` (refetch after `404`).

## Acceptance criteria

1. `422 PARTY_SIZE_NOT_ALLOWED` with `minPartySize` 1 and `maxPartySize` 8 → alert naming the
   range and "Forza le regole"; pressing it sends one request equal to the first plus
   `force: true`; `201` → detail.
2. `422 SLOT_NOT_BOOKABLE` and `OUTSIDE_BOOKING_WINDOW` (with `lastBookableDate` formatted in
   the restaurant zone) → their messages and the same force flow; editing any field hides the
   button and the next save has no `force`.
3. `409 SLOT_TAKEN` (also after a forced retry) → its message, no force button, input kept.
4. A table too small for the party is disabled and is never in a request; raising the party
   above the chosen table's seats clears the choice.
5. `404` with a chosen table → tables refetched, choice cleared, alert; `403` → common message
   and `/me` refetched; `500` → generic with trace id; network error → `OfflineBanner`.
6. One `role=alert` at a time, announced; the force button is a 44 pt target with its own name.
7. Web check at 375 and 1280 px, light and dark (422 with the force button, 409), screenshots
   listed; `npm run e2e` line quoted.
8. Lint, typecheck, `npm test` green.

## Backend check

Local backend, seeded tenant: party above `maxPartySize` → force → created (E2-3, E8-7); every
table taken at 20:00 then a booking at 20:00 → `409`, and the same with a chosen free-looking but
taken table and force → still `409` (E7-3, E8-7 "never the physical constraint"); preferred area
full → `409` (E7-2); a table deleted with curl while the form is open → `404` path; date beyond
`bookingWindowDays` → `422 OUTSIDE_BOOKING_WINDOW` and its extras. Areas 7, 10 (one parallel run of
20 creates on the last table: exactly one `201`), 11.

## Out of scope

Choosing several tables or a combination (server assignment, E7-2); availability marking.

## Dependencies

05-04.

## Result (lead)

Tests `ee0cf52`, implementation `3e2bf36` (`TablePicker.tsx` new, `NewReservationForm.tsx`), test
defect fixed `5c8fad8` (T9 picked while INDOOR was chosen), review note 4 fixed `c8c48f4` (a failure
belongs to the time it was sent with, so the clock removing the slot drops the force offer).
Reviewer approved round 1. Jest 110 suites / 2231 tests, `E2E: 750 passed / 750 total` (lead rerun).
Backend check by frontend-dev on a fresh tenant: force lifts `422` (party, window), never `409`
(area full, taken table); 20 parallel creates on the last table → 1 × `201`; deleted table → `404`;
`code` and `traceId` on every problem. Force with every table of the shift taken and no area placed
the booking on a free table outside the shift: consistent with E8-7 / E7-2 (reviewer), not a defect.
Notes: i18n keys in a `test:` commit (test-engineer leaves them to frontend-dev next time); two
alerts can coexist if the device goes offline while a failure is shown (edge, accepted); design
difference: the design has a "Scegli un altro tavolo" button after the notes, the app lists the
tables inline after the area: user decision 2026-12-07, keep the inline list.
