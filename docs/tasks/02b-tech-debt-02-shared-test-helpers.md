# Task 02b-02: Shared test helpers in `src/test/` and the reset route rename

- Chapter: 02b-tech-debt
- Owner: test-engineer only (tests and test helpers, no application code)
- Status: done (2026-12-03, reviewer approved)

## Goal

Move test helpers duplicated across test files into `src/test/`, and rename the reset route
in the phase 1 route test after spec Q3.

## Files to create or change

Test support only (none counts as a source file):

- `src/test/` new modules for the helpers duplicated today (found by the lead):
  `problem` (9 copies), `settle` (7), `tokens` (6), `setWidth` (5), `mockRefresh` (4),
  `isDisabled` (4), `open` (4), `mockLogout` (3), `LoginFixture` (3), `mockResend` /
  `mockMe` (2, and `mockMe` already exists in `src/test/sessionHandlers.ts`). Group them by
  purpose (e.g. `problem.ts`, `authHandlers.ts`, `viewport.ts`, `act.ts`); reuse
  `sessionHandlers.ts` where it fits.
- The test files that hold the copies: import from `src/test/` instead.
- `src/test/routes/phase1Routes.test.tsx`: `/password-reset` → `/reset-password` (it stays a
  not-found path in phase 1).
- A short header comment in each new helper module (what it is for).

## Endpoints used

None (MSW handlers keep the endpoints they mock today).

## Acceptance criteria

- No helper above defined in more than one test file; a helper used by one file only may
  stay local.
- Same test count before and after, every test green; no assertion weakened or removed.
- Each new helper module is exercised by at least one passing test (known-traps rule).
- `phase1Routes.test.tsx` lists `/reset-password`, not `/password-reset`.
- Lint and typecheck green. One line in `docs/progress.md`.

## Backend check

None.

## Out of scope

- `jest.config.js`, `src/test/environment.js`, `src/test/setup.ts` (devops, task 06).
- e2e helpers (`e2e/support/`).

## Dependencies

02b-01.
