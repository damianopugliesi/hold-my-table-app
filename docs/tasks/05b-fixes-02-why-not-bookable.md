# Task 05b-02: New reservation says why it cannot be saved

- Chapter: 05b-fixes (item 1)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 2)
- Design: `stitch_design/nuova_prenotazione_*` (footer with the primary button); `docs/design/tokens.md`
- Patterns to reuse: chapter 05 Shared conventions (slot rules, testIDs, i18n); ADR 008 (web
  aria props); the existing helper text style of the form

## Goal

When a booking cannot be saved because the chosen date offers no time, the form says why, next
to the disabled button, so a busy manager understands at a glance.

## Files to create or change

Source (2):
- `src/features/reservations/slots.ts`: new `noSlotReason(input: SlotsInput)` returning
  `"noShifts" | "allPast" | "areaNotServed" | null` (null when `slotsForDay` is not empty):
  - `noShifts`: no active shift on that weekday (any area);
  - `areaNotServed`: active shifts on that weekday exist, but none for the chosen area kind;
  - `allPast`: the date is today and every slot of that day (for the chosen kind) is before `now`.
- `src/features/reservations/NewReservationForm.tsx`: in booking mode, while the submit is
  disabled for lack of slots, a reason text (`testID="new-reservation-blocked-reason"`) right
  above the submit button in the footer (both the mobile and the dialog footer), linked to the
  button (`accessibilityHint` on native, `aria-describedby` on the web, ADR 008). Offline also
  shows its reason there. The old helper under the time field stays only for `noShifts` with
  the weekday (or is replaced by the same text: no duplicate message on screen).

Not counted: tests, `src/i18n/locales/{it,en}/reservations.json`.

## Endpoints used

None new (`GET /shifts`, `GET /areas` already loaded).

## Acceptance criteria

1. Booking on a weekday with no active shift: the footer says (IT) "Nessun turno attivo il
   <giorno della settimana>: scegli un'altra data o aggiungi un turno in Orari." and the
   submit is disabled.
2. Booking today after the last slot: "Gli orari di oggi sono finiti: scegli un'altra data,
   o usa Walk-in per chi è già al locale."
3. Booking with an area kind no shift of that day serves: "Nessun turno per <area> in questa
   data: scegli Qualsiasi o un'altra area."
4. Offline: "Sei offline: la prenotazione si potrà salvare quando torna la connessione."
5. When a slot exists and the app is online, no reason is shown. Walk-in never shows a slot
   reason.
6. The reason is announced with the disabled button (screen reader reads it as the button's
   hint / description) and is visible without scrolling at 375 × 812 and in the 1280 px dialog.
7. `noSlotReason` unit tests cover the three reasons, `null`, an after-midnight shift and an
   area-limited shift; tests run under `TZ=America/New_York` (scripts/test.sh) and stay green
   with `TZ=UTC`.
8. Web check at 375 and 1280 px, light and dark; `npm run e2e` line and exit code quoted.
9. Lint, typecheck, `npm test` green.

## Backend check

Read-only against the local backend: on the seed restaurant, a weekday without shifts and a
time after the last seating show the right reason (shifts from `GET /shifts`, E4-1, E4-2).

## Out of scope

Free time entry with `force` when no slot exists (user decision 2026-12-09: message only);
availability marking (no manager API, BD-10).

## Dependencies

None (does not touch the files of 05b-01). Runs before 05b-03 (same form file).

## Result (lead)

Tests `2ce7c8f`, implementation `c00b698`, chapter 05 test update `cd4f23b` (planned change),
round 2 fix `a535e25` (architecture.md, JSDoc). Round 1 rejected for the missing architecture.md
update. Lead: lint, typecheck, Jest 123 suites / 2390, `E2E: 825 passed / 825 total` (exit 0); web
check on the local backend at 1280 and 375 px (Monday without shifts: footer reason, submit
disabled, `aria-describedby` to the reason). AC 6 read as "visible together with the submit"
(at 375 px both are at the end of the form; reviewer agreed). `areaNotServed` covered by Jest only
(no area-limited shift in the seed data).
