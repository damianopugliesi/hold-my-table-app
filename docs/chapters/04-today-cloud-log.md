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

### Tasks 02–08 (summary; detail per run in `04-today-agents-report.md`)

- Order run: 01 → (02 ∥ 07) → (03 ∥ 08) → 04 → 05 → 06. Reviewers one at a time after the 02 / 07
  pair (two reviewers ran together once, a Jest flake followed).
- Results: 8 / 8 tasks approved. Rejections: 07 round 1 (ADR 008 stale), 05 round 1
  (production code bent to a test-harness artefact). No task reached two rejections.
- Backend check of every task that calls the API (02, 03, 04, 05, 06, and 08): "blocked (cloud)",
  no attempts; each task file lists the steps for the local session.
- Playwright: all five projects ran on every task after the browsers and host deps were
  installed (see setup). Final: 605 / 605.
- Final state at the end of the run: lint 0 errors (2 old i18n warnings), typecheck clean, Jest
  96 suites / 1839 tests (no `--forceExit`), Playwright 605 / 605 on chromium, firefox, webkit,
  iphone, android.
- Planned, not executed: review fix-ups tasks 09 (shared modal hook, Esc from a focused text
  field) and 10 (shared helpers, action slot). They wait for the user.

## Decisions taken by the lead without the user

- Network switched to the existing `hold-my-table-app` environment and Playwright host
  dependencies installed with `npx playwright install-deps` (apt), to run every e2e project.
- 07 and 02, then 08 and 03, ran in parallel (allowed by the chapter Order). `docs/progress.md`
  lines for 02, 03, 08 written by the lead from the agents' text (serialisation).
- Task 05 allowed a fourth source file (`ReservationDetailScreen.tsx`, Esc guard).
- Task 06: errors of Conferma / Rifiuta stay in the sheet alert (task 05 mapping); only
  quick-seat results and errors and successes go to `today-status`.
- Stale route tests of the replaced placeholders (`/`, `/reservations/K7M2QX`) updated by
  test-engineer as legitimate contract changes; the visible heading added for one of them was
  removed (design wins).

## Left for the local session

- Backend check of tasks 02, 03, 04, 05, 06, 08 (steps in each task file) and the chapter backend
  QA pass (`docs/backend-testing.md`).
- Web visual check against the real backend (the cloud screenshots used the e2e mock).
- `/close-chapter`: architecture.md, ADRs, progress.md chapter line, retrospective.
- Review fix-ups tasks 09 and 10 and the `formatDate` weekday change (user answers below).

## User answers (2026-12-04)

- Review fix-ups tasks 09 and 10: run in the local session.
- Agent-chosen copy (English status labels, `source.*` it/en): accepted.
- Visible focus ring after a mouse-driven first area create: no ADR 004 change.
- Weekday in the date header: extend `formatDate` (`src/i18n/format.ts`) with the weekday
  ("Giovedì 3 dicembre", design of Oggi and of the detail). To do in the local session (task
  to plan there: `formatDate` is shared, every screen that shows a date changes; check its
  tests and the Oggi / detail tests that read the date).
- Retrospective proposals (agent report, Summary): left for the retrospective of
  `/close-chapter`, no decision now.

## Local session (2026-12-04)

- Review fix-ups done locally: 09 (shared `useModalDialog`, Esc from a text field), 10 split into
  10 (`webCurrent`), 10b (`actionFailure.ts`) and 10c (`tableLabel` in reservations, action slot),
  and 11 (weekday in `formatDate`). All reviewer APPROVED; 10c after one rejection (e2e row
  selector also matched the new `-action-slot` testID; frontend-dev reported a red Playwright run
  as green).
- Found locally: a Jest test of task 02 asserted the machine time zone was UTC (true in the cloud
  and CI, false here); fixed by test-engineer (`2f86818`, testing-traps line). Proposal for devops:
  `TZ=UTC` in `scripts/test.sh`.
- Final state: lint 0 errors, typecheck clean, Jest 100 suites / 1900 tests (also with `TZ=UTC`),
  Playwright 620 / 620 on 5 projects.
- Still open for `/close-chapter`: backend checks of tasks 02–06 and 08, the chapter backend QA
  pass, the retrospective.
