# Task 03-05: Restaurant essentials and confirmation mode

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: no Locale design (review M10): reuse the form layout of
  `stitch_design/impostazioni_regole_hold_my_table` (and `_light`) and the mobile Regole
  screen in `impostazioni_mobile_hold_my_table` (and `_light`); confirmation segmented control
  "Automatica / Manuale" from the same files
- Patterns to reuse: chapter file, Shared conventions (forms, Error mapping); Login / Sign-up
  form patterns; `SegmentedControl` and `useRole` (03-03)

## Goal

Let the owner edit the restaurant fields of the `profile` onboarding step and switch the
confirmation mode between automatic and manual; other roles see both read-only.

## Files to create or change

- `src/features/settings/api.ts` (new): `useRestaurant()` (`['restaurant']`),
  `useUpdateRestaurant()` (`PUT`, whole resource back with the edited fields, invalidates
  `['restaurant']` and `['restaurant','onboarding']`), `useBookingSettings()`
  (`['restaurant','booking-settings']`), `useUpdateConfirmationMode()` (`PUT` with every
  field read, only `confirmationMode` changed).
- `src/features/settings/restaurantSchema.ts` (new): name (required, ≤ 120), phone (E.164
  `^\+[1-9][0-9]{6,14}$`, the form accepts spaces and strips them), address line (≤ 200),
  city (≤ 100), postal code (≤ 20); all five required to complete the step (spec Q2).
- `src/features/settings/RestaurantScreen.tsx` (new): the five fields, save / cancel, success
  in a polite live region, read-only text for non-OWNER.
- `src/features/settings/RulesScreen.tsx` (new): section "Conferma" with the segmented control;
  saves on change (or with "Salva modifiche" as in the design: follow the design); read-only
  text for non-OWNER.
- One-line routes: `app/(app)/settings/restaurant.tsx`, `app/(app)/settings/rules.tsx`.
- i18n `settings.json` (`restaurant.*`, `rules.*`) it and en.

4 source files.

## Endpoints used

- `GET`, `PUT /api/v1/manager/restaurant` (`ManagerRestaurantResponse`,
  `UpdateRestaurantRequest`; `400`, `403`, `404`, `409 CONCURRENT_MODIFICATION`)
- `GET`, `PUT /api/v1/manager/restaurant/booking-settings` (`BookingSettingsResponse`,
  `UpdateBookingSettingsRequest`; `400`, `403`, `409`, `422` payment codes not reachable from
  this UI → generic)

## Acceptance criteria

- Restaurant: fields prefilled; client validation mirrors the contract; `PUT` body keeps
  slug, timezone, countryCode, e-mail, locales and sends the read `version`; field errors from
  `400` on the right field; `409` shows the conflict message, reloads, keeps the typed values
  and the next save succeeds with the new version; one request per double press; offline
  disables save.
- Confirmation mode: current value selected; switching sends one `PUT` with every other field
  unchanged (asserted on the recorded body); `409` → conflict message and the server value
  shown again.
- Both screens: loading, error, offline states; non-OWNER sees values as text, no inputs, no
  save, `ReadOnlyNotice`.
- Saving the restaurant refreshes the onboarding checklist (profile step done).
- Route tests updated; lint, typecheck, Jest, Playwright green; web check at 375 and 1280 px,
  light and dark: form, field error, conflict, read-only, Regole.
- One line in `docs/progress.md`.

## Backend check

Fresh tenant: fill the five fields → `GET /restaurant/onboarding` has `profile: true`; invalid
phone → `400` on `phone`; stale version with curl → `409 CONCURRENT_MODIFICATION` shown;
switch to MANUAL → `GET /restaurant/booking-settings` has `MANUAL` and the other values
unchanged. Stories E2-1, E2-3.

## Out of scope

- Slug, time zone, e-mail, logo, IT/EN texts (phase 2); the other booking rules (party size,
  window, cut-off, duration, expiry).
- Unsaved-changes guard (lead's open point).

## Dependencies

03-03; after 03-04 (both write `settings.json`).
