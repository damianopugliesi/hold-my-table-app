# Task 02b-05: Logout timeout and verify-email outcome lifetime

- Chapter: 02b-tech-debt
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-03, reviewer approved)
- Sources: `docs/adr/005-session-client-implementation.md` (Consequences), progress line
  "Chapter 02 access closed"

## Goal

Stop the logout button from staying busy when the request hangs, and stop an old
verify-email outcome from showing up after the user left the screen mid-request.

## Files to create or change

- `src/features/auth/useLogout.ts`: abort the `POST /auth/logout` after 10 s (lead
  decision, `AbortSignal.timeout` or an `AbortController` cleared on completion), then sign
  out locally as on any failure.
- `src/features/auth/verificationApi.ts` and/or `src/features/auth/VerifyEmailScreen.tsx`:
  the verify mutation result must not outlive the screen. Today `useMutationState` keeps it
  in the mutation cache (default `gcTime` 5 min) when the request settles after unmount.
  Keep the 02-07 behaviour that `router.replace` remounts the screen without a second post.
- `docs/adr/005-session-client-implementation.md`: replace the "no timeout" consequence with
  the decision.

## Endpoints used

- `POST /api/v1/manager/auth/logout`, `POST /api/v1/manager/auth/verify-email`.

## Acceptance criteria

- Logout with a request that never answers: after 10 s (fake timers) the token is cleared,
  the cache cleared and Login shown; the button is not busy any more.
- Logout that answers in time: unchanged (one request, no timer left running).
- Verify-email: user opens `/verify-email?token=…`, leaves before the answer, the answer
  arrives, user opens `/verify-email` without token → the "missing" state, not the old
  outcome. Remount by `router.replace` still shows the outcome without a second post.
- Lint, typecheck, Jest, Playwright green. One line in `docs/progress.md`.

## Backend check

None beyond the chapter 02 local check (logout `204`, verify `200`/`410`).

## Out of scope

- Timeouts on other requests (no general policy yet; propose one in the report if needed).

## Dependencies

02b-02.
