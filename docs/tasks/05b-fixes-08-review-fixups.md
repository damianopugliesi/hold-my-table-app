# Task 05b-08: Review fix-ups (useMe errors)

- Chapter: 05b-fixes (review of 05b-05)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: none (no visible change)
- Patterns to reuse: `ApiProblemError` and `isNetworkError` in `src/features/setup/apiProblem.ts`

## Goal

`useMe` (`src/features/auth/useMe.ts`) throws a plain `Error("me failed" | "me rejected")` for an
API answer without data, so `AccountScreen` tells an API failure from a network failure by
comparing those strings (`isMeRejection`). Fragile: a change of message silently turns a 500
into "offline". Make the distinction typed.

## Acceptance criteria

1. When `GET /me` answers without data, `useMe` rejects with an `ApiProblemError` carrying the
   HTTP status (and the parsed problem body when there is one). A rejected fetch (no
   connection) stays a non-`ApiProblemError`, so `isNetworkError` is true only for it.
2. `AccountScreen` uses `isNetworkError` (or `instanceof ApiProblemError`) instead of the string
   comparison: `/me` failing with 500 shows the error state, not the offline banner; `/me`
   failing on the network shows the offline banner. Same visible behaviour as today.
3. The second `queryClient.clear()` on unmount after logout-all in `AccountScreen`: remove it if
   the existing test "cache is empty after sign-out" passes without it; if it still fails, keep
   it and say why in the report (the comment and architecture.md already explain it).
4. No other caller of `useMe` changes behaviour (AccountFooter, UnverifiedEmailBanner, useRole,
   OnboardingScreen, NewReservationForm, accountApi): their tests stay green unchanged.
5. Lint, typecheck, `npm test`, `npm run e2e` green.

## Tests (test-engineer)

- `useMe.test.tsx`: a 500 on `/me` rejects with `ApiProblemError` with status 500; a network
  error (MSW `HttpResponse.error()`) rejects with something that is not an `ApiProblemError`.
- `AccountScreen.test.tsx`: only if the 500-vs-offline distinction is not already covered there.

## Files

`src/features/auth/useMe.ts`, `src/features/settings/AccountScreen.tsx` (2 source files).
Docs: architecture.md Account paragraph if point 3 changes; progress.md line.

## Backend check

None: no new API call (the GET /me path is unchanged and checked by every screen).

## Dependencies

05b-05, 05b-06 (both touch `AccountScreen.tsx`, done).

## Result (lead)

Tests `2e16515`, fix `81b8d49`, docs `d106f85`. Lead: lint, typecheck, Jest 2482,
`E2E: 885 passed / 885 total` (all exit 0). AC3: the second `client.clear()` stays (removing it
leaves a `['me']` query in two logout-all tests). Review note for a later refactor: `useMe`
(auth) now imports `ApiProblemError` from `features/setup/apiProblem.ts`; the helpers are
generic and belong in a neutral module (more files than this task's budget).
