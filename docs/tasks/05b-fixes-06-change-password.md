# Task 05b-06: Account: change password

- Chapter: 05b-fixes (item 3)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: as 05b-05 (no Account design, form + button pattern of the settings screens)
- Patterns to reuse: password field with show / hide of `LoginScreen`; architecture.md Error
  handling (400 field mapping with the server message as is, 429 pattern with `useCooldown`);
  chapter file Shared conventions

## Goal

The user changes their password from Account and keeps this session.

## Files to create or change

Source (3):
- `src/features/settings/ChangePasswordForm.tsx` (new): section "Password" with current
  password and new password (both with show / hide), button "Cambia password".
- `src/features/settings/accountApi.ts`: `useChangePassword` (`POST /me/password` with
  `currentPassword`, `newPassword`; web sends no `refreshToken`, the cookie keeps the session).
- `src/features/settings/AccountScreen.tsx`: mounts the form between Profilo and Sessione.

Not counted: tests, `src/i18n/locales/{it,en}/settings.json`.

## Endpoints used

`POST /api/v1/manager/me/password` (`ChangePasswordRequest`; `StrongPassword` rules only on
the server).

## Acceptance criteria

1. Both fields required (client check "required" only, no strength rule in the app); the
   password is never trimmed.
2. `204`: fields cleared, the status region says "Password aggiornata. Gli altri dispositivi
   sono stati disconnessi."; the user stays signed in.
3. `400 VALIDATION_ERROR` on `currentPassword` → its message under the current password; on
   `newPassword` → the server message as is under the new password.
4. `429` (backlog E1-7: 5 wrong attempts in 15 min) → the rate-limit pattern, button disabled
   until `Retry-After` elapses. Not in our contract copy: see the chapter's open point.
5. Network error → offline banner, fields kept.
6. Web check at 375 and 1280 px, light and dark; `npm run e2e` line and exit code quoted.
7. Lint, typecheck, `npm test` green.

## Backend check

Local backend: wrong current password → `400` on `currentPassword`; weak new password → `400`
on `newPassword`; correct change → `204`, this tab still works after the next refresh, a second
browser session gets `401` at its next refresh (E1-7); 5 wrong attempts → `429`.

## Out of scope

Password reset by e-mail (spec screen 4, phase 2).

## Dependencies

05b-05.

## Result (lead)

Tests `92fcae8`, test fix `3f5d36f` (fake timers in the 429 describe, null-safe root; asked by
the lead, no assertion changed), implementation `ad22dbd`, docs `67945aa`. Lead: lint, typecheck,
Jest 2479 (exit 0); frontend-dev: `E2E: 885 passed / 885 total` (exit 0). Backend check on
throwaway accounts: wrong current → 400 `currentPassword`; weak new → 400 `newPassword`;
correct → 204, this session refreshes, other session 401 (E1-7); 6th wrong attempt → 429
`Retry-After: 900` (BD-13 result recorded). Accepted deviations: no Enter-to-next-field, form
offline banner only while `onlineManager` is online, status element mounted on success.
