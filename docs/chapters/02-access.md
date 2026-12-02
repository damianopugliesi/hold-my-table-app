# Chapter 02: Access

- Due date: 2026-12-05
- Branch: `chapter/02-access`
- Phase: 1

## Scope

Spec screens 1–3: login (no sign-up link), sign-up (reachable by direct link), verify e-mail
with resend. Session bootstrap, single-flight and cross-tab refresh, `(app)` and `(auth)`
guards, `next` redirect (ADR 001). Logout from the shell. Error and expired-session
handling of `docs/architecture.md`. Password reset is phase 2.

## Blocked by

- Spec Q3: path of the verification link (the app assumes `/verify-email?token=`).

## Definition of done

- Common DoD of chapter 01.
- Sign-up → e-mail in Mailpit → verification link: valid, expired (`410`) with resend.
- Login handles wrong credentials, `429` with `Retry-After` and an unverified e-mail.
- Reload on any route keeps the user signed in without showing Login.
- Two tabs never cause `TOKEN_REUSED` (Playwright test with two pages).
- `401` on refresh → `/login?next=…`; after login the user returns to `next`.
- Logout clears the query cache and signs out the other tabs.
- A test asserts that no token is ever written to `localStorage` or `sessionStorage`.

## Carried from chapter 01

- `app/_layout.tsx` ignores the `useFonts` error: if a font fails to load the app stays on
  the launch state forever (01-05 review). The session bootstrap launch screen of this
  chapter must also render (with fallback fonts) when font loading fails.
- Refresh and 401 logic go in `apiClient.use(...)` middleware, not inside the lazy `fetch`
  wrapper of `src/features/auth/apiClient.ts` (01-05 review).
- `e2e/smoke.spec.ts` opens `/` directly: once the `(app)` guard exists it needs a signed-in
  session fixture (01-07 tests).
