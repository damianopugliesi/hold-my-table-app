# Chapter 05: New reservation

## What changes

Staff can now record a phone booking or a walk-in from Oggi.

**Opening the form**
- On phones a "+" button opens a full screen; on desktop "Nuova prenotazione" opens a dialog.

**The form**
- Booking or walk-in, number of people, and the date.
- The times come from the restaurant's shifts: rolling, fixed seatings, after midnight and
  daylight-saving days.
- Area, then an optional table: "Assegna automaticamente" is the default, and tables too small
  for the party are disabled.
- Guest name, phone with country code, e-mail, language and notes.

**Saving**
- After a save the detail of the new booking opens, and the booking is already in Oggi without
  a reload.
- Every refusal from the server is explained in the form.
- "Forza le regole" resends the booking once when a restaurant rule blocks it: party size,
  booking window, or a day that cannot be booked.
- "Forza le regole" is never offered when the table or area is physically full.

**Leaving with unsaved input**
- The form asks before leaving: back, Annulla, Esc, the tab bar, the sidebar, and the browser's
  reload or close.
- The tab bar and sidebar check a small navigation guard registry before they change section.

**Accessibility and layout**
- On the web, field errors are linked to their inputs for screen readers.
- On notched phones the Oggi "+" button no longer sits too high.

Decisions are recorded in ADR 012. Nine tasks, all approved by the reviewer in round 1.

## How to test it

The commands are in `docs/backend-testing.md`. Use the local backend with Mailpit, and seed a
tenant with `scripts/seed-local.sh`.

**Web**
1. Run `npx expo start --web --port 5173` and log in with the seeded owner.
2. Desktop (1280 px):
   - Oggi → "Nuova prenotazione": pick tomorrow at 20:00, Sala, a name and a phone → Conferma.
     The detail opens with status Confermata and table T1.
   - Mailpit shows the confirmation in the chosen language, with an `.ics` attachment.
   - Walk-in: Registra walk-in. The row appears in Oggi as Arrivato.
   - Pick a date more than 60 days ahead and save. The booking window message appears with
     "Forza le regole"; press it and the booking is created.
   - Choose the table already taken at that time. You see "Nessun posto libero" and no force
     button, and your input is kept.
   - Type a name, then press Esc. "Modifiche non salvate" appears.
3. Phone width (375 px):
   - The "+" button sits above the tab bar.
   - The form opens as a full screen.
   - Edit the form, then press Sala in the tab bar: the form asks before leaving.

**Device (Expo Go, iOS or Android)**
- Same flows. Check the number keyboard on the date and country-code fields, and that the "+"
  is not covered by the home indicator.
- This build has not been run on a native device yet.

## Checks

- Lint has 0 errors and typecheck is clean.
- Jest: 117 suites, 2309 tests.
- `E2E: 825 passed / 830 total`, with 5 skipped by design.
- Backend QA pass (`docs/chapters/05-new-reservation-qa-report.md`):
  - 43 cases: 42 pass, 1 fails (BD-11, known), and area 13 (backend logs) is blocked.
  - Concurrency: 25 parallel creates on the last table give one `201`. 20 on the counter give
    two `201` (8 of 10 seats).

## Risks

- **BD-11 workaround.** The backend gives `409` for `preferredArea: COUNTER` without a table, so
  with area "Bancone" and no table chosen the app sends the counter's id. Remove it when the
  backend is fixed.
- **Slot rules duplicated in the app.** If the backend changes how slots are made, the app must
  follow. A manager availability endpoint (BD-10) would remove the copy.
- **Guard coverage.** The unsaved guard covers the shell entries. A future `Link` or
  `router.push` to another tab must call `requestNavigation`.
- **Dark-mode contrast.** The checked time chip is at 4.65:1, so its colours must not be
  lightened.
- **Not verified locally:**
  - native devices;
  - STAFF creating a booking (no staff user locally);
  - the restaurant's notification e-mail;
  - backend logs free of personal data.
- **New backend note BD-12 (low).** The same `Idempotency-Key` sent in parallel gets an
  undocumented `409 CONFLICT` for the duplicates. Only one reservation is created.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
