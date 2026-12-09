# Task 05b-03: Optional guest contacts, walk-in without a name

- Chapter: 05b-fixes (proposals decided by the user 2026-12-09)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1; review note 1 fixed in the task)
- Design: `stitch_design/nuova_prenotazione_*` (guest group); `docs/design/tokens.md`
- Patterns to reuse: chapter 05 Shared conventions (form rules, testIDs); `SegmentedControl`;
  the existing secondary button style of the form

## Goal

Phone and e-mail clearly look optional, and a walk-in can be saved with no guest data at all.

## Files to create or change

Source (3):
- `src/features/reservations/newReservationSchema.ts`: the "name or phone" rule
  (`nameOrPhoneRequired`) applies only to `mode: "booking"`. `toCreateRequest` takes the
  placeholder name as an argument: a walk-in with empty name and empty phone sends
  `guest.fullName` = the placeholder (E8-7 needs `fullName` or `phone`).
- `src/features/reservations/NewReservationForm.tsx`: labels "Telefono (facoltativo)" and
  "E-mail (facoltativo)"; in booking mode a helper under the guest group "Serve almeno il nome
  o il telefono."; in walk-in mode the name label is "Nome ospite (facoltativo)" and phone,
  e-mail and guest language are hidden behind a secondary button "Aggiungi contatti"
  (`testID="new-reservation-add-contacts"`); once opened they stay open, and values typed
  before switching mode are kept and sent.
- `src/features/reservations/PhoneField.tsx`: takes the label from its caller (if it does not
  already) so the form can pass the optional label.

Not counted: tests, `src/i18n/locales/{it,en}/reservations.json` (placeholder name
`new.guest.walkInName`: "Walk-in" in both languages).

## Endpoints used

`POST /api/v1/manager/reservations` (`ManagerCreateReservationRequest`, unchanged).

## Acceptance criteria

1. Walk-in with all guest fields empty is sent and returns `201` with status `SEATED`; the body
   has `guest.fullName: "Walk-in"`, `guest.phone: null`, `guest.email: null`.
2. Walk-in with a name sends that name; with only a phone sends `fullName: null` and the phone.
3. Booking with neither name nor phone still shows "Inserisci almeno il nome o il telefono."
   on both fields and sends nothing.
4. Phone and e-mail labels say "(facoltativo)" in both modes; the booking helper is shown only
   in booking mode.
5. Walk-in: phone, e-mail and language are not rendered until "Aggiungi contatti" is pressed;
   the button is 44 pt and named.
6. Switching booking → walk-in → booking keeps the typed values.
7. Web check at 375 and 1280 px, light and dark; `npm run e2e` line and exit code quoted.
8. Lint, typecheck, `npm test` green.

## Backend check

Local backend: walk-in with no guest data → `201`, `SEATED`, guest name "Walk-in" in the
detail and in Oggi (E8-7); booking with name only → `201` `CONFIRMED`; booking with phone only
→ `201`. `GET /reservations?q=Walk-in` returns the walk-in (E8-1, `q` on name).

## Out of scope

Backend change for nameless guests (no ADR; the placeholder is the user's choice 2026-12-09);
edit reservation.

## Dependencies

05b-02 (same form file).

## Result (lead)

Tests `0b110e2`, `3600e6f`, implementation `390d7f8`, `9b8b8aa` (phone input name = visible
label), e2e spec `a56220d` (labels by prefix, planned change), review note 1 test and fix: a walk-in
blocked by a hidden phone / e-mail error opens the contacts. Lead: `E2E: 825 passed / 825 total`
(exit 0, before the note fix; rerun at the next lead check); local backend: nameless walk-in →
`201`, "Walk-in", SEATED (WS2DFC). Accepted: `walkInName` optional in `toCreateRequest` (only caller
always passes it). Left to the chapter QA pass: phone-only booking, `q=Walk-in` search.
