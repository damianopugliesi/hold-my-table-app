# Task 05b-12: Deleting tables and areas that were used

- Chapter: 05b-fixes (user feedback 2026-12-09 after close: "non riuscivo mai a cancellare")
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: the floor sheets of chapter 03 (`FormSheet`, alert, primary / secondary buttons)
- Patterns to reuse: `TableForm` forced save (`force`, "Applica comunque"); `classifyFailure`

## Findings (lead, local backend, 2026-12-09)

- Table never booked → `DELETE /tables/{id}` `204`; area without booked tables → `204` (its
  tables and shifts go with it, BD-02, user decision 2026-12-07: keep the cascade).
- Table with a future reservation → `409 TABLE_HAS_FUTURE_RESERVATIONS` with
  `reservationCodes: ["QJPNFQ"]`; the app shows "la modifica o l'eliminazione le coinvolge" and
  nothing to do.
- Table with only past reservations → `409 CONFLICT` "L'operazione è in conflitto…"; the app
  shows "Qualcosa è andato storto. Riprova." and a retry never works (BD-14).
- Area whose tables have past or future reservations → `409 AREA_IN_USE`, server detail: "L'area
  ha tavoli con prenotazioni future o con storico prenotazioni. Disattiva i tavoli o sospendi la
  prenotazione online." The app says "ha ancora tavoli o turni: eliminali o spostali", which sends
  the user to delete tables that cannot be deleted. Even with every table inactive the area stays.
- `PATCH /tables/{id}?force=true` `{active:false, version}` → `200` with past or future
  reservations (backlog E3-2; the "to reassign" flag is missing, BD-07).

User decision (2026-12-09): when the delete is refused the app explains it plainly and offers
"Disattiva tavolo" in the same sheet; for an area it explains that used tables keep it and
suggests deactivating them or turning off online booking. BD-14 goes to the backend.

## Acceptance criteria

1. `classifyFailure`: on a table delete, `409` with code `CONFLICT` is "the table has past
   reservations" (new kind), not generic; `TABLE_HAS_FUTURE_RESERVATIONS` keeps its
   `reservationCodes` (read from `ApiProblemError.extras`, untyped: validate).
2. Table delete refused (past or future reservations): the sheet stays open with an alert that
   says why in plain words (future: lists the codes, e.g. "QJPNFQ", and says they stay on the
   table and must be moved from Oggi; past: deactivating keeps the history) and a primary button
   "Disattiva tavolo" → `PATCH /tables/{id}?force=true` `{active:false, version}`; success
   closes the sheet and announces it (status region); the table shows the existing "inattivo"
   chip. 409 `CONCURRENT_MODIFICATION` on that PATCH: the usual reload message. Offline: banner.
3. Area delete confirmation states what goes with the area: "N tavoli e M turni verranno
   eliminati" (A-7, BD-02 decision); counts from the cached tables and shifts.
4. Area delete refused (`AREA_IN_USE`): the sheet stays open and explains that tables with
   reservations (past or future) keep the area, and suggests deactivating its tables or turning
   off online booking from "Modifica area" (no automatic action). The old
   `floor:errors.AREA_IN_USE` text is replaced.
5. A never-booked table and an area without booked tables are still deleted as today.
6. i18n it/en; touch targets; one alert per sheet (role alert, said once).
7. Backend check (frontend-dev, docs/backend-testing.md) on a throwaway seeded tenant: the
   five findings above through the app, plus deactivation of a table with a future reservation.
   Web check at 375 and 1280 px, light and dark. Lint, typecheck, `npm test` green.

## Files

`src/features/floor/api.ts`, `src/features/floor/TableForm.tsx`, `src/features/floor/AreaForm.tsx`,
`src/features/floor/FloorScreen.tsx` (shift counts for the area sheet, status announcement).

## Out of scope

A "Disattiva" entry in the table menu; hiding inactive tables; BD-07 flag.

## Result (lead)

Tests `c775c94` and `4e2626c` (hidden question and button after a refusal, review note), implementation `6c65537`, docs `929c469`, lead-requested fixes `7cb3a51` (table question hidden after refusal) and `85ca405` (area sheet: only alert and Annulla after AREA_IN_USE). Backend check through the app on a throwaway tenant: all five findings plus deactivation. BD-14 recorded. Lead on the branch: lint 0 errors, typecheck, Jest 2522, `E2E: 885 passed / 885 total` (all exit 0).
