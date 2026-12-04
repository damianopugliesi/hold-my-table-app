# Task 04-14: Test tooling from the chapter 04 retrospective

- Chapter: 04-today (retrospective, points A, B, C)
- Owner: devops
- Status: done (reviewer APPROVED, round 1)

## Goal

Three checks that agents kept getting wrong by hand become scripts.

## Changes

A. `npm run e2e` (`scripts/e2e.sh`): runs the whole Playwright suite (arguments passed
   through), prints one final line `E2E: <passed> passed / <total> total` (total from
   `playwright test --list` with the same arguments) and exits non-zero when they differ
   (failed, flaky, skipped or not run). CI uses it.
B. A fixed time zone for tests that is neither UTC nor `Europe/Rome`: `TZ=America/New_York` in
   `scripts/test.sh`, `timezoneId: "America/New_York"` in `playwright.config.ts` (and CI if it
   sets its own). A test that silently assumes device zone = UTC or = restaurant zone then
   fails on every machine. If tests fail because of it, do not fix them: list them in the
   report (test-engineer fixes them).
C. A check that fails `npm run lint` when a file in `docs/tasks/` declares more than 4 source
   files (`Source (n):` with n > 4), with a clear message. Existing task files that exceed it
   (04-09 has 6, accepted by the lead) are allowed through an explicit `budget-exception:` line
   in the task, which the check reads; add that line to the files that need it.

Shellcheck clean for new scripts; update `docs/architecture.md` (Infrastructure) and
`docs/testing-traps.md` (the time zone entry points to B).

## Acceptance criteria

1. `npm run e2e` prints the line and fails on a deliberately failing test (checked, then
   reverted).
2. `npm test` and `npm run e2e` run in `America/New_York`; failures caused by it listed.
3. `npm run lint` fails on a task file with `Source (5):` and passes on the current tree.
4. CI workflow updated to use `npm run e2e`.

## Dependencies

04-13.
