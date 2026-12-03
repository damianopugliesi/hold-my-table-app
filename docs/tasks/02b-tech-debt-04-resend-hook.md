# Task 02b-04: One resend-verification flow, live region on Sign-up

- Chapter: 02b-tech-debt
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-03, reviewer approved)
- Design: no change (Sign-up success state, verify-email resend, unverified banner as in
  02-06 / 02-07 / 02-08)
- Patterns to reuse: `docs/architecture.md`, Error handling (429 row and form patterns);
  `ResendVerificationForm` live region (always mounted, empty, filled on success)

## Goal

Put the resend logic (mutation, synchronous in-flight guard, cooldown, failure kind, sent
state) in one hook used by Sign-up, `ResendVerificationForm` and `UnverifiedEmailBanner`, and
announce the Sign-up resend confirmation in an always-mounted polite live region.

## Files to create or change

- `src/features/auth/useResendVerificationFlow.ts` (new): the shared logic; takes the e-mail,
  returns what the three UIs render (pending, blocked, cooldown initial/remaining, failure,
  sent, `resend()`).
- `src/features/auth/ResendVerificationForm.tsx`: use the hook.
- `src/features/auth/UnverifiedEmailBanner.tsx`: use the hook.
- `src/features/auth/RegisterScreen.tsx`: use the hook; add an always-mounted polite live
  region (`register-resend-status`) that is empty until a resend succeeds.

4 source files.

## Endpoints used

- `POST /api/v1/manager/auth/verify-email/resend` (through `useResendVerification` in
  `verificationApi.ts`): `202`, `400`, `429` with `Retry-After`, `500`.

## Acceptance criteria

- Hook tests: one request per same-tick double call; 429 starts the cooldown (30 s fallback)
  and blocks; network and other failures map to the existing failure kinds; success sets sent.
- Sign-up success state: the live region exists before any resend, is empty, and contains the
  confirmation after a successful resend; it is a polite live region (not `alert`).
- Behaviour of the three UIs otherwise unchanged; their existing tests green.
- No resend mutation / cooldown / in-flight code left in the three components.
- Lint, typecheck, Jest, Playwright green; web check at 375 and 1280 px, light and dark, of
  Sign-up success, verify-email expired and the banner.
- One line in `docs/progress.md`.

## Backend check

Resend against the local backend with Mailpit: done by the local session with the chapter 02
check, not here.

## Out of scope

- Copy or layout changes; "resend stays pressable after E-mail inviata" stays as is.

## Dependencies

02b-02.
