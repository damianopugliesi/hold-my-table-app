# Task 02-07: Verify e-mail screen and unverified-account banner

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/spec.md` (screen 3, open question Q3), `docs/api-contract/notes.md`
  (Authentication), `docs/architecture.md` (Query keys: `['me']`)

## Goal

Verify the account from the e-mail link (`/verify-email?token=`), offer a resend when the link
is expired or missing, and remind signed-in users whose e-mail is not verified yet.

## Files to create or change

- `src/features/auth/VerifyEmailScreen.tsx` (new): on mount posts the token once (guard
  against double effects); states: verifying, verified (link to Login, or to Oggi when signed
  in), expired or used (`410`), missing token, error, offline.
- `src/features/auth/ResendVerificationForm.tsx` (new): e-mail field + resend, used on the
  expired and missing-token states (uses `useResendVerification` from 02-06).
- `src/features/auth/verificationApi.ts`: add `useVerifyEmail`; on success invalidate `['me']`.
- `src/features/auth/useMe.ts` (new): `useQuery(['me'])` on `GET /me`, enabled only when
  `signedIn`.
- `src/features/auth/UnverifiedEmailBanner.tsx` (new): when `me.emailVerified` is `false`,
  a banner "Verifica il tuo indirizzo e-mail" with a resend button for `me.email`; renders
  nothing otherwise. Mounted in the shell by 02-08.
- `app/(auth)/verify-email.tsx`: render `VerifyEmailScreen` (one-line route).

### From the 02-06 review

- Reuse the approved patterns of 02-05/02-06 (stable 429 alert with separate non-live countdown,
  sync double-submit guard, `aria-invalid`, typed i18n keys, `useCooldown` from `rateLimit.ts`).
- Resend confirmation: keep an empty `accessibilityLiveRegion="polite"` container always mounted
  and fill it on success (a live region created already filled may not be announced). The same
  fix in `RegisterScreen.tsx` and the removal of LoginScreen's own cooldown copy are chapter debt
  for a small follow-up task (see /close-chapter).

## Endpoints used

- `POST /api/v1/manager/auth/verify-email` (`verifyEmail`): `204`, `400`, `410 TOKEN_EXPIRED`.
- `POST /api/v1/manager/auth/verify-email/resend` (`resendVerificationEmail`): `202`, `429`.
- `GET /api/v1/manager/me` (`getMe`): `MeResponse.emailVerified`, `email`.

## Acceptance criteria

- `?token=abc` → one `POST /auth/verify-email` with `{ token: 'abc' }` → verified state.
- `410` → "Il link è scaduto o già usato" with the resend form; resend → `202` → confirmation.
- No `token` → resend form directly; no API call.
- The token is not logged and is removed from the visible URL after use (`router.replace`).
- Reachable both signed in and signed out (02-04 exception).
- `UnverifiedEmailBanner` renders with `emailVerified: false`, not with `true`; resend posts
  `me.email`.
- Strings from `auth.json` (IT and EN).
- Lint, typecheck and tests green.

## Out of scope

- Mounting the banner in the shell (02-08). Onboarding step `emailVerified` (chapter 03).
- Confirming Q3 with the backend: the path `/verify-email?token=` is an assumption until Q3 is
  answered.

## Dependencies

02-06.
