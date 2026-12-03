# Task 02b-07: Review fix-ups (test teardown)

- Chapter: 02b-tech-debt
- Owner: test-engineer (test files only)
- Status: done (2026-12-03, reviewer approved)
- Sources: task 02b-06 report (Jest worker warning), 02b-05 reports (overlapping act)

## Goal

Make Jest exit cleanly (no "worker failed to exit gracefully") and remove the pre-existing
"overlapping act()" console errors in the verify-email tests.

## Files to create or change

- `src/features/auth/queryClient.test.tsx`: clear (or unmount) every QueryClient created by
  `setup()` in `afterEach` (cause found by devops in 02b-06: 5 min gc timers keep the worker
  alive).
- `src/features/auth/VerifyEmailScreen.test.tsx`: find and remove the 3 "overlapping act()"
  console errors without weakening any assertion.

## Acceptance criteria

- Full `npm test` prints no "worker failed to exit gracefully" warning (two runs).
- `VerifyEmailScreen.test.tsx` prints no "overlapping act()" error.
- Same test count (673), all green; no assertion weakened; no app code or runner config change.
- One line in `docs/progress.md`.

## Backend check

None.

## Dependencies

02b-05, 02b-06.
