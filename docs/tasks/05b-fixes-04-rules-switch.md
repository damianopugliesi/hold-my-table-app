# Task 05b-04: Booking rules with an iOS-style switch

- Chapter: 05b-fixes (item 4)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: `stitch_design/impostazioni_regole_*` (section "Conferma"); `docs/design/tokens.md`
- Patterns to reuse: the `Switch` row of `ShiftForm` (`switchRow` style, label + helper);
  architecture.md Error handling (409 `CONCURRENT_MODIFICATION`, 403, offline); the
  `rules-status` polite live region

## Goal

The confirmation mode is one switch, "Conferma automatica", saved as soon as it is toggled.

## Files to create or change

Source (2):
- `src/features/settings/RulesScreen.tsx`: replace the `SegmentedControl` and the
  "Salva modifiche / Annulla" bar with a `Switch` row (`testID="rules-auto-confirm"`,
  accessibilityRole `switch`, label "Conferma automatica", helper text that follows the state:
  on "Le prenotazioni online sono confermate subito."; off "Le prenotazioni online restano da
  confermare in Oggi."). Toggling saves at once (`AUTO` on, `MANUAL` off); the switch shows the
  new value while saving, is disabled while saving and offline; on success the status region
  says "Conferma automatica attivata" / "disattivata"; on failure the switch returns to the
  server value with the existing error handling (409 refetch + message, 403 read-only notice,
  network → offline banner).
- `src/features/settings/api.ts` (only if needed): `useUpdateConfirmationMode` unchanged unless
  the immediate save needs the version refetched first.

Not counted: tests, `src/i18n/locales/{it,en}/settings.json` (new keys; the unused
`rules.unsaved` / `rules.actions.*` keys removed).

## Endpoints used

`GET` / `PUT /api/v1/manager/restaurant/booking-settings` (as today).

## Acceptance criteria

1. The switch is on when the server says `AUTO`, off for `MANUAL`.
2. One toggle sends exactly one `PUT` with the new `confirmationMode`; a second toggle while
   saving is ignored (switch disabled).
3. On `200` the status region announces the new state; no save bar is ever shown.
4. On `409` the switch shows the server value again and the conflict message appears; on a
   network error it shows the server value again and the offline banner.
5. MANAGER / STAFF (read-only) see the state as text, no switch (as today).
6. Switch target at least 44 pt; accessible name "Conferma automatica", state checked.
7. Web check at 375 and 1280 px, light and dark; `npm run e2e` line and exit code quoted.
8. Lint, typecheck, `npm test` green.

## Backend check

Local backend: toggle on → `PUT` `AUTO`, reload shows on; toggle off → `MANUAL`; a public
booking afterwards is `PENDING` with MANUAL and `CONFIRMED` with AUTO (E2-3, E7-1).

## Out of scope

The other booking rules of the design (party size, windows): not in this chapter.

## Dependencies

05b-01 (same screen file: the back button goes in first).

## Result (lead)

Tests `980e104`, `271369f` (stale i18n keys test), implementation `0dcad5d`, docs `f1261d9`,
fix `934dcdb` (the lead's e2e found two nested `role=switch` on the web). i18n keys
`rules.confirmation.{switchLabel,helperOn,helperOff,statusOn,statusOff}` (lead decision). Lead:
`E2E: 825 passed / 825 total` (exit 0); local backend: one switch in the a11y tree, disabled while
saving, one `PUT` 200, kept after reload, restored to MANUAL. Left to the chapter QA pass: a public
booking is `PENDING` with MANUAL and `CONFIRMED` with AUTO (E2-3, E7-1).
