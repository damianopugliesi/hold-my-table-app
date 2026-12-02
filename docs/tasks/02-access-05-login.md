# Task 02-05: Login screen

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved after one rejection)
- Sources: `docs/spec.md` (screen 1, Users: no sign-up link), `docs/architecture.md` (Error
  handling), `docs/design/tokens.md`, design reference `stitch_design/*login*`

## Goal

Let the user sign in with e-mail and password and land on `next`, handling wrong
credentials, rate limiting, validation, offline and an expired session.

## Files to create or change

- `src/features/auth/LoginScreen.tsx` (new): e-mail, password with show / hide toggle
  (`accessibilityLabel`), submit; no "Registrati" link; no password-reset link (phase 2).
  Notice "Sessione scaduta, accedi di nuovo" when `reason=expired`.
- `src/features/auth/useLogin.ts` (new): `useMutation` on `POST /auth/login`; on `200`
  calls `signIn(tokenResponse)` and navigates to `safeNext(next)`.
- `src/features/auth/loginSchema.ts` (new): zod schema mirroring `LoginRequest`
  (e-mail format, max 254; password required, max 128).
- `app/(auth)/login.tsx`: render `LoginScreen` (one-line route).

### From the 02-04 review (test support, test-engineer)

- `src/features/auth/nextParam.test.ts`: fix the header ("no control characters anywhere; no
  whitespace in the path; search and hash may contain spaces") and pin it with a test
  (`/calendar?q=a b`, `/calendar#a b` unchanged).
- `e2e/support/mockApi.ts`: add a catch-all `context.route` that aborts and records any request
  not to `localhost:5173` or the API origin (protects against `EXPO_PUBLIC_API_BASE_URL`
  pointing elsewhere); give `idle()` an upper bound with a clear error message.

## Endpoints used

- `POST /api/v1/manager/auth/login` (`login`): `200` `TokenResponse`,
  `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `429 RATE_LIMITED` with `Retry-After`.

## Acceptance criteria

- Valid credentials → session `signedIn` and navigation to `next` (or `/`).
- `401 INVALID_CREDENTIALS` → one form-level message that does not say which field is wrong;
  the password field is cleared, the e-mail kept.
- `429` → message with the wait time from `Retry-After`; submit disabled until it elapses
  (fake timers).
- `400` with `errors[]` → messages on the matching fields.
- Offline / network error → offline message, form values kept.
- Client validation blocks submit with empty or malformed e-mail and empty password.
- Keyboard: Enter submits from the password field; focus order e-mail → password → toggle →
  submit; touch targets ≥ 44 px; all strings from `auth.json` (IT and EN).
- e2e (mocked API, 02-04 fixture): signed-out user opens `/settings`, signs in and returns to
  `/settings` (chapter DoD).
- Lint, typecheck, tests and Playwright green.

## Out of scope

- Unverified e-mail notice after login (02-07: the login endpoint does not reject unverified
  accounts; see the chapter open decision).
- Password reset (phase 2), language switch.

## Dependencies

02-04.
