# Task 01-09: continuous integration (devops)

- Chapter: 01-foundations (added after chapter close, 2026-12-02, user request: no CI was planned)
- Owner: devops agent (no TDD: infrastructure task)
- Status: done (2026-12-02, reviewer approved after one rejection)
- Sources: `.claude/agents/devops.md` (CI must fail on lint, typecheck, tests, npm audit high),
  CLAUDE.md (Commands), `docs/architecture.md` (Infrastructure), `playwright.config.ts`

## Goal

Run the project checks on GitHub Actions for every pull request to `main`, so PR #3 and every
later chapter are verified outside the developer's machine.

## Files to create or change

- `.github/workflows/ci.yml`
- `docs/architecture.md` (Infrastructure: one short paragraph on CI)

## Endpoints used

None.

## Acceptance criteria

- Triggers: `pull_request` targeting `main` and `push` to `main`. Cancels superseded runs on
  the same branch (`concurrency`).
- Node version pinned to the one the project uses (Node 26 locally; pick the matching
  `actions/setup-node` version and npm cache).
- Job `checks` runs, failing on the first error: `npm ci`, `npm run lint`, `npm run typecheck`,
  `npm test`, `npm audit --audit-level=high`, and `npm run api:generate` followed by
  `git diff --exit-code src/api/` (the committed types match the contract).
- Job `e2e` runs `npx playwright install --with-deps` for the browsers it needs and
  `npx playwright test` on all projects of `playwright.config.ts` (the config already starts
  the web server with `CI=1`); uploads the Playwright report as an artifact on failure.
- Actions pinned to a major version (or SHA); minimal `permissions` (`contents: read`).
- No secrets, no `.env`, no deployment, no EAS, no Sentry.
- The workflow file is valid (e.g. checked with `actionlint` if available, otherwise
  explained); every command it runs passes locally on this branch.

## Out of scope

- Deployment and hosting (chapter 06, `docs/tasks/devops-web-hosting.md`).
- Dependabot, branch protection rules (branch protection is set by the user on GitHub).
- Fixing the 20 moderate `npm audit` findings (the check is `high` only).

## Dependencies

01-01 to 01-08 (done).
