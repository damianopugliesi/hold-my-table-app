# Chapter 03 setup: backend QA pass report

- Date: 2026-12-03, lead (local session), branch `chapter/03-setup`
- Environment: backend `local` profile on :8080, Mailpit :8025, app `npm run web` on :5173
- Tenants: four new ones, `qa03-<a|b|c|app>-<ts>@example.test` (A main, B other tenant and slug
  collision, C unverified, app = signed up in the app). Credentials and scripts stayed in
  `/tmp/hmt-qa/03-setup/`, never in the repository.
- Plan: areas 2, 3, 4, 9, 11, 12, 13 (docs/backend-testing.md) plus the chapter journey in the
  app. DST (E4-6) moved to chapter 04 with availability (user decision).

## Results

| Area | Pass | Recorded (no expected value, see notes) | Fail | Blocked |
|------|------|------------------------------------------|------|---------|
| 2 Restaurant setup | 19 | 2 | 0 | 0 |
| 3 Layout | 27 | 7 | 0 | 0 |
| 4 Opening hours | 13 | 5 | 0 | 0 (DST moved to chapter 04) |
| 9 Security | 29 | 0 | 0 | 0 |
| 11 Error format | 6 | 0 | 0 | 0 |
| 12 API conventions | 18 | 0 | 0 | 0 |
| 13 Logs | – | – | – | pending (backend output is in the user's terminal) |
| App journey J1–J10 | 9 | – | 0 | J10 read-only role: not testable (no team API in 1.0) |

112 API cases passed, 14 recorded behaviours, 0 failures. Backend defects and ambiguous specs:
BD-02 … BD-07 in `docs/notes/backend-defects.md` (2 medium, 4 low).

## What passed (highlights)

- Restaurant: full-body PUT, stale version `409 CONCURRENT_MODIFICATION`, field errors on
  `timezone`, `phone`, `name`; slug collision gives `-2`, another tenant's slug
  `409 SLUG_TAKEN`; booking settings MANUAL keep every other field; logo PNG ok, fake PNG and
  > 2 MB `400 INVALID_FILE`; publish incomplete `422` with `missingSteps`; publish idempotent.
- Layout: areas and tables with limits, counter `shared: true`, combinations
  (`COMBINATION_CROSS_AREA`, `COUNTER_NOT_COMBINABLE`, inactive member → `available: false`),
  `TABLE_HAS_FUTURE_RESERVATIONS` on deactivate and delete with `reservationCodes`,
  `force=true`, `AREA_IN_USE` with a future reservation.
- Hours: ROLLING and FIXED, `SHIFT_OVERLAP` (same area, and whole-restaurant vs area),
  shifts on different areas may overlap, across-midnight shift accepted, `SEATINGS_OVERLAP`
  (E4-2 example), closures with `affectedReservations`.
- Security: every endpoint group answers `401` without or with a bad token; tenant B gets
  `404` on every read, change and delete of A's areas, tables, shifts, combinations and
  closures, and cannot use A's ids in its own creates; a foreign `restaurantId` in a body is
  ignored.
- Error format and conventions: `application/problem+json`, `X-Trace-Id` equals `traceId`,
  `Accept-Language` changes `title` not `code`, camelCase, ISO dates, no internal fields.

## App journey (built-in browser, 1280 × 800 dark, 375 × 812 light)

| Step | Result |
|------|--------|
| J1 sign-up, login before verifying → `/onboarding`, 0 of 4, Onboarding tab, icons render | pass |
| J2 publish before verifying | not reachable in the UI: the button is disabled until complete (as designed); covered by curl (BD-05) |
| J3 publish with steps missing | same as J2; `422` covered by curl |
| J4 Locale: invalid phone blocked on the client; save → "Modifiche salvate"; stale version → conflict message, typed values kept, next save ok | pass |
| J5 Regole: Manuale saved, kept after reload | pass (see A-2) |
| J6 Sala: areas, table min > max blocked, counter 10 / max 4 shown, duplicate label | pass with A-4 (duplicate label shows a generic error) |
| J7 Orari: dinner Tue–Sun on Sala, six days in one save | pass |
| J8 overlapping shift Mon+Tue → "Turni creati per: Lunedì. Non creati per: Martedì" with the reason | pass (see A-5) |
| J9 verify link from Mailpit opens the app, 4 of 4, publish: one request on double click, published state, tab gone, `/` no redirect | pass |
| J10 published tenant / read-only role | published: pass (seed tenants); read-only: not testable |

## App defects found (not backend)

| Id | Severity | What | Where |
|----|----------|------|-------|
| A-1 | high | Below 1024 px on the web the tab bar is drawn over the bottom sheet: the sheet's action row ("Salva", "Elimina", "Annulla") is under the tab bar and cannot be pressed (`elementFromPoint` on "Salva" returns the tab bar). Every `FormSheet` on compact web is affected. Not caught: no e2e opens a sheet. | `src/components/FormSheet.tsx`, shell layout |
| A-2 | medium | `SegmentedControl` radios have no `aria-checked` on the web: a screen reader cannot tell the selected option (Regole, Sala sheets, Orari sheet). | `src/components/SegmentedControl.tsx` |
| A-3 | low | After the first area is created from the empty state, focus goes to `body` (the opener unmounted). | `src/features/floor/FloorScreen.tsx` |
| A-4 | low | Duplicate table label: generic error instead of the label field message (backend answers `409 CONFLICT` with `errors[label]`, BD-04). | `src/features/floor/api.ts` `classifyFailure` |
| A-5 | low | Shift partial failure at 1280 × 800: the alert sits at the top of the sheet, out of view when the sheet was scrolled to "Salva"; it is announced (alert) but not visible. | `src/features/settings/ShiftForm.tsx` |
| A-6 | low | Row actions share one accessible name: several "Azioni area", "Azioni tavolo", "Modifica" buttons without the area, table or shift name. | Floor and Hours screens |
| A-7 | low | The area delete confirmation does not say that tables and shifts are deleted too (BD-02). | `floor.json` `area.delete.message` |

## Not tested

- DST days (moved to chapter 04, availability).
- Roles other than OWNER (no team API in 1.0, E1-8 post 1.0).
- Dark at 375 px and light at 1280 px were not screenshotted separately (dark 1280 and light
  375 were).
- Area 13 logs: pending the backend terminal output.

## Recheck after task 03-13 (local lead, 2026-12-03)

- 375 × 812 dark, real local backend: Sala new table saved ("Salva" on top, one row added,
  focus back on "Aggiungi tavolo"); table delete confirmation "Elimina tavolo" pressed, row
  gone; Orari edit sheet: "Elimina turno", "Annulla", "Salva" on top; Esc closes, focus back on
  the opener. The scrim covers the tab bar. A-1 fixed.
- 1280 × 800 dark: the shift dialog is centred in the window, sidebar under the scrim; Esc
  closes. Accepted.
- A-2: `SegmentedControl` radios expose `aria-checked`. Still missing on the web in
  `src/features/settings/ShiftForm.tsx`: the day checkboxes (Lun … Dom) and the area radios
  ("Tutto il locale", area names) have no `aria-checked` (own `accessibilityState`, same
  react-native-web gap).
