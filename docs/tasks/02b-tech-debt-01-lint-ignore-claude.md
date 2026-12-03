# Task 02b-01: ESLint ignores `.claude/`

- Chapter: 02b-tech-debt
- Owner: devops
- Status: done (2026-12-03, reviewer approved)

## Goal

Make `npm run lint` green again by excluding `.claude/` (agents and skills, not app code)
from ESLint.

## Files to create or change

- `eslint.config.js`: add `.claude/**` to `globalIgnores`.

## Endpoints used

None.

## Acceptance criteria

- `npm run lint` reports 0 errors (today 16 `no-undef` in
  `.claude/skills/brainstorming/scripts/*`); warnings unchanged in app code.
- No rule disabled, no change to app code or `.claude/`.
- The CI `checks` job steps (npm ci, lint, typecheck, test, npm audit high, api:generate
  without diff) pass locally.
- One line in `docs/progress.md`.

## Backend check

None.

## Out of scope

- The existing lint warnings (6 after the fix; the other 15 were in `.claude/`), CI workflow changes.

## Dependencies

None. Do this first.
