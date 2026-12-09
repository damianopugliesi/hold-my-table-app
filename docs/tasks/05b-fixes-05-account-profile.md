# Task 05b-05: Account screen: profile, logout, logout from all devices

- Chapter: 05b-fixes (item 3)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: no Account design (design review M10): build it with the Locale screen layout
  (`RestaurantScreen`: title, sections, form + save button) and `stitch_design/impostazioni_*`
  styles; `docs/design/tokens.md`
- Patterns to reuse: `BackButton` (05b-01); `useMe`; `LogoutButton` / `useLogout`; `FormSheet`
  for the confirmation (ADR 007, 011); architecture.md Error handling (400 field mapping, 429
  pattern, offline); `OfflineBanner`

## Goal

Account shows the user's data, lets them change their name, sign out and sign out of every
device.

## Files to create or change

Source (4):
- `src/features/settings/AccountScreen.tsx` (new): `BackButton` to `/settings`; title
  "Account"; section Profilo with e-mail (read-only text) and name (text input, max 120,
  required, "Salva" enabled only when changed); section Sessione with "Esci" (existing
  `LogoutButton`) and "Esci da tutti i dispositivi" (opens a confirmation sheet: "Verrai
  disconnesso da tutti i dispositivi, compreso questo." / "Esci da tutti" / "Annulla").
  Loading, error and offline states like the other settings screens.
- `src/features/settings/accountApi.ts` (new): `useUpdateProfile` (`PUT /me` with `fullName`
  and the current `locale` from `/me`, unchanged: language choice is phase 2, user decision
  2026-12-09; on `200` writes the response to the `['me']` cache).
- `src/features/auth/useLogout.ts`: a `logoutAll` next to `logout`: `POST /auth/logout-all`;
  on `204` or `401` the same local sign-out as `logout`; on network error or `5xx` the user
  stays signed in and the sheet shows the error; on `429` the rate-limit pattern.
- `src/features/settings/accountSchema.ts` (new): name schema (trim, required, max 120;
  messages are i18n keys of `settings`).

Not counted: tests, `app/(app)/settings/account.tsx` (becomes a one-line route to
`AccountScreen`), `src/i18n/locales/{it,en}/settings.json`.

## Endpoints used

`GET /api/v1/manager/me`, `PUT /api/v1/manager/me` (`UpdateProfileRequest`: `fullName`,
`locale`; e-mail not editable), `POST /api/v1/manager/auth/logout`,
`POST /api/v1/manager/auth/logout-all` (web: refresh cookie, `X-Client: web`).

## Acceptance criteria

1. Account shows the e-mail and the name from `/me`; the placeholder screen is gone.
2. Changing the name and pressing "Salva" sends one `PUT /me` with the new name and the
   unchanged locale; on `200` the `['me']` cache holds the new name without a refetch
   (amended by the lead 2026-12-09: `AccountFooter` shows the e-mail, not the name).
3. Empty or whitespace name → field error, nothing sent; `400 VALIDATION_ERROR` on `fullName`
   → server message under the field.
4. "Esci da tutti i dispositivi" asks for confirmation; confirming sends one
   `POST /auth/logout-all` and, on `204`, goes to Login; other tabs of the same browser sign
   out too (existing broadcast).
5. Logout-all failing for network: the user stays signed in and the sheet says so with
   "Riprova".
6. Every button 44 pt and named; the sheet traps focus and returns it (ADR 007).
7. Web check at 375 and 1280 px, light and dark; `npm run e2e` line and exit code quoted.
8. Lint, typecheck, `npm test` green.

## Backend check

Local backend: rename → `GET /me` shows the new name (E1-7); log in in two browsers (two
sessions), logout-all from one → the other's next refresh gets `401` and goes to Login (E1-5).

## Out of scope

Change password (05b-06); language choice (phase 2); account deletion.

## Dependencies

05b-01 (`BackButton`). Runs before 05b-06 (same screen file).

## Result (lead)

Tests `82324da`, implementation and docs `2207794`, e2e fix `19a38ea` (logout spec "Esci" lookup
exact: the new button matched too). AC 2 amended (`f2bfcf6`). Lead: lint, typecheck, Jest
128 suites / 2460, `E2E: 885 passed / 885 total` (exit 0). Local backend: rename → `PUT /me` 200,
kept after reload, restored; logout-all on a throwaway verified account with two web sessions:
`204`, then refresh of both sessions `401` (E1-5). Accepted deviations: session section in every
state; second cache clear after logout-all. Review fix-up for the end of the chapter: `useMe`
throws `ApiProblemError` so `AccountScreen` stops comparing error strings (and the second clear
can go).
