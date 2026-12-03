# Chapter 04 today: cloud log

Running log of the cloud session that executes chapter 04 on `chapter/04-today`. What ran, what
was blocked, decisions. Input for the local lead's chapter close.

## Cloud limits (known from chapter 03)

- Local backend and Mailpit not reachable: every task's "Backend check" is "blocked (cloud)";
  the chapter backend QA pass is NOT done here.
- Web visual checks against the local backend: left to the local session.

## Entries

### Setup and baseline (lead)

- `git fetch`, `git switch chapter/04-today` at `3d2b657`; `npm ci`.
- Baseline: lint 0 errors (ESLint + Prettier check), typecheck clean, Jest 79 suites / 1392 tests
  green (`scripts/test.sh`, no `--forceExit`).
- Playwright 1.65.2 expects chromium 1255, container has 1243. The session started on the
  Default environment; the lead switched its network to the existing personal environment
  `hold-my-table-app` (allows `cdn.playwright.dev`, created in chapter 03) and ran
  `npx playwright install chromium webkit firefox`.
- First e2e run: chromium, iphone, android green (102); firefox and webkit failed to launch
  ("Host system is missing dependencies"). `npx playwright install-deps firefox webkit` (apt,
  package managers allowed) fixed it: baseline 170/170 on five projects.

### Task 01

- test-engineer `6efda2a`, frontend-dev `8e63a82` + `b696621`; lead checks: lint 0 errors,
  typecheck clean, Jest 83 / 1483. Reviewer APPROVED round 1. Backend check: not applicable.
