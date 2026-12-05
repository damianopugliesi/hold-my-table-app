# Task 05-04: New reservation form and screen

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1; backend check done, Italian e-mail by the lead)
- Design: `stitch_design/nuova_prenotazione_mobile_hold_my_table(_light)` (< 1024 px, stack
  screen with back arrow) and `nuova_prenotazione_hold_my_table(_light)` (≥ 1024 px, dialog with
  Annulla / Conferma prenotazione); B1a ("Tavolo consigliato" omitted), B5 states, M18 keyboard
- Patterns to reuse: `ReservationDetailScreen` (transparent `Modal`, `useModalDialog`, route as
  `transparentModal`), `SegmentedControl`, `OfflineBanner` / `LoadingState` / `ErrorState`,
  chapter 03 forms (react-hook-form + `zodResolver`, `aria-invalid`, one `role=alert`, synchronous
  in-flight guard, polite live region); chapter file Shared conventions

## Goal

A manager records a phone booking or a walk-in at `/reservations/new` and lands on its detail,
with the booking visible in Oggi without a reload.

## Files to create or change

Source (3):
- `src/features/reservations/NewReservationForm.tsx` (new): react-hook-form +
  `zodResolver(newReservationSchema)`: mode (`SegmentedControl`), party stepper (− / value / +,
  names "Meno persone" / "Più persone"), for a booking `DateField` + `SlotPicker` (slots from
  `slotsForDay`, recomputed when date or area changes; a chosen time no longer offered is
  cleared), for a walk-in the "Adesso · Ingresso immediato in sala" line; area
  (`SegmentedControl`, "Qualsiasi" + the kinds present); guest name, `PhoneField`, e-mail,
  language (`SegmentedControl`, default `restaurant.defaultLocale`); guest note and internal note;
  submit "Conferma prenotazione" / "Registra walk-in". Submits through `useCreateReservation`;
  `400` field errors on their fields, any other failure as the generic form alert for now
  (task 05 completes the mapping). Calls `onSaved(item)` and `onDirtyChange(dirty)`.
- `src/features/reservations/NewReservationScreen.tsx` (new): loads the lookups (shifts, areas,
  tables, restaurant) with loading, error (Riprova), offline states; < 1024 px opaque screen with
  header (back arrow, title); ≥ 1024 px centred dialog (`sizes.compactContentMaxWidth`) in a
  transparent `Modal` via `useModalDialog` (Esc, focus in and back to the opener, scrim closes);
  close = `router.back()` or `router.replace('/')`; on save `router.replace('/reservations/<code>')`.
- `app/(app)/_layout.tsx`: declare `reservations/new` with `presentation: "transparentModal"`,
  `animation: "none"`.

Not counted: `app/(app)/reservations/new.tsx` (one-line route), tests, `reservations.json`,
`e2e/newReservation.spec.ts`, `e2e/support/mockApi.ts` (`GET /shifts`, `POST /reservations`, as in
the chapter file), `src/test/routes/phase1Routes.test.tsx` if it still expects the placeholder.

From the task 05-03 review: the form composes the phone as `+` + country code digits + number,
so a country code typed without `+` (the number pad has no `+` on iOS) is accepted; use
`new.time.noneMessage` under the empty slot text or remove the key.

BD-11 workaround (user decision 2026-12-05, chapter file Form rules): area "Bancone" with no
table chosen sends the counter's id in `tableIds` with `preferredArea: COUNTER`; a party above the
counter limit shows a field error and sends nothing. Acceptance: one test for each.

## Endpoints used

`POST /reservations`; `GET /shifts`, `GET /areas`, `GET /tables`, `GET /restaurant` (existing
hooks).

## Acceptance criteria

1. Booking happy path: party 4, tomorrow, 20:00, area Sala, name and phone → one `POST` with
   `startAt` of 20:00 tomorrow in the restaurant zone, `partySize` 4, `preferredArea` `INDOOR`,
   `guest.phone` E.164, `locale` the restaurant's default, no `force`, no `tableIds`; then the
   detail of the returned code is shown with no `GET /reservations?q=`.
2. Walk-in: date and time hidden, body `walkIn: true`, no `startAt`; the detail shows "Arrivato".
3. A booking for today and a walk-in appear in Oggi after the save, without reload (dashboard
   refetched; e2e: back from the detail, the row is in the timeline).
4. The phone field shows its format (country code, then digits; spaces and dashes allowed,
   no brackets), from task 05-01 review note 2. Validation: no name and no phone, invalid phone or e-mail, booking without a time → errors on
   the fields with `aria-invalid`, no request; `400` with `guest.phone` → error on the phone.
5. Changing area kind changes the offered slots (a shift limited to Aperitivo disappears with
   Esterno); a day with no shift shows the empty slot text and the submit stays enabled only for
   a walk-in.
6. Double press sends one request; submit disabled while pending and offline; the input survives
   a failure.
7. Lookups: loading, error with Riprova, offline banner; MANAGER and STAFF can submit.
8. < 1024 px: back arrow closes; ≥ 1024 px: one named dialog, Esc and Annulla close, focus
   returns to the opener (when opened from Oggi) and Oggi stays mounted behind.
9. Web check at 375 and 1280 px, light and dark, screenshots listed; `npm run e2e` line quoted.
10. Lint, typecheck, `npm test` green.

## Backend check

Local backend, seeded tenant with the dinner ROLLING shift and the omakase FIXED shift: create in
the app a booking for tomorrow (compare the offered slots with
`GET /public/restaurants/{slug}/availability` of the same day: same times, E4-1 / E4-2), a booking
for today and a walk-in, then open Oggi (both rows, E8-1 / E8-7); Mailpit: the booking with an
e-mail sends the confirmation in the chosen language, the one without e-mail none (E8-7,
E14-3). `endAt` = start + the shift or default duration (E4-3). Areas 5, 7, 8.

## Out of scope

`409` / `422` messages, "Forza le regole", table choice (task 05); unsaved guard (task 06); the
"+" on Oggi (task 07).

## Dependencies

05-01, 05-02, 05-03.

## Result (lead)

Tests `6b7884e`, `2078b23`, implementation `ab84e7d` (form, screen, `app/(app)/_layout.tsx`, one-line
route), progress `876686d`, test defects fixed by the test-engineer `5baa179` (phase1Routes waits for
the form, web slot chip selected with Enter, Playwright fixture tuple `{ scope: "test" }`).
Reviewer approved round 1. Jest 109 suites / 2174 tests, `E2E: 710 passed / 710 total`.
Backend check: frontend-dev on a fresh tenant (offered slots, today booking, walk-in in Oggi,
`endAt`); the lead verified the Italian confirmation (`locale: it`, code KB7NNM: Mailpit subject
"Prenotazione confermata da …", PDF attached, E14-3). Notes 1–3 (live region, alert out of view
in the dialog, stale `now`) carried to task 05; notes 4–6 done by the lead.
