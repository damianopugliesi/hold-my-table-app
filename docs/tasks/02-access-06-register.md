# Task 02-06: Sign-up screen

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/spec.md` (screen 2, Users: sign-up by direct link only),
  `docs/api-contract/notes.md` (Authentication), design reference `stitch_design/*register*`

## Goal

Let a restaurant owner reached by a direct link create an account and then ask them to check
their inbox, with a resend button.

## Files to create or change

- `src/features/auth/RegisterScreen.tsx` (new): full name, e-mail, password (show / hide),
  restaurant name; locale sent from the active i18n language. After `201` shows a "Controlla la
  posta" state with the e-mail typed, a resend button and a link to Login.
- `src/features/auth/registerSchema.ts` (new): zod schema mirroring `RegisterRequest`
  (`fullName` and `restaurantName` max 120, e-mail format). Password strength rules are not in
  the contract: only "required" client-side, server `400` messages shown on the field.
- `src/features/auth/verificationApi.ts` (new): `useRegister` and
  `useResendVerification` mutations (resend reused by 02-07).
- `app/(auth)/register.tsx`: render `RegisterScreen` (one-line route).

## Endpoints used

- `POST /api/v1/manager/auth/register` (`register`): `201` always (no enumeration), `400`,
  `429`.
- `POST /api/v1/manager/auth/verify-email/resend` (`resendVerificationEmail`), body
  `EmailRequest`: `202` always, `400`, `429`.

## Acceptance criteria

- Valid form → `POST /auth/register` with all fields and `locale`; the success state shows the
  e-mail and never reveals whether the account already existed.
- `400 VALIDATION_ERROR` → field messages (including the password rules returned by the
  server); `429` → wait message with `Retry-After`.
- Resend → `202` → confirmation "E-mail inviata"; button disabled for the `Retry-After`
  period on `429`.
- The e-mail never appears in the URL (kept in component state).
- `/register` is not linked from Login (test on `LoginScreen` stays green).
- Strings from `auth.json` (IT and EN); touch targets and labels as in 02-05.
- Lint, typecheck and tests green.

## Out of scope

- Verification link handling (02-07); automatic sign-in after sign-up (the API returns no
  token on register).

## Dependencies

02-01 (`problem.ts`), 02-05 (shared form patterns and `auth.json`; run after it, not in
parallel, because both edit `auth.json`).
