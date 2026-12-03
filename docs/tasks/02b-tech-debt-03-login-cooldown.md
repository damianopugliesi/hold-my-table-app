# Task 02b-03: LoginScreen uses `useCooldown`

- Chapter: 02b-tech-debt
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-03, reviewer approved)
- Design: no change (`stitch_design/*login*` as implemented in 02-05)
- Patterns to reuse: `docs/architecture.md`, Error handling (429 row);
  `src/features/auth/rateLimit.ts` `useCooldown`

## Goal

Replace the LoginScreen private cooldown code with the shared `useCooldown` hook.

## Files to create or change

- `src/features/auth/LoginScreen.tsx`
- `src/features/auth/rateLimit.ts` only if `useCooldown` lacks something LoginScreen needs
  (say so in the report).

## Endpoints used

- `POST /api/v1/manager/auth/login`: `429 RATE_LIMITED` with `Retry-After`.

## Acceptance criteria

- `429` behaviour unchanged for the user: stable alert with the initial seconds, separate
  non-live countdown (`login-cooldown`), submit disabled until it elapses, enabled after.
- A `429` with no or invalid `Retry-After` waits 30 s.
- LoginScreen has no own interval/timer for the cooldown.
- Existing LoginScreen tests green (test-engineer adds a test only if a behaviour above is
  not covered yet). Lint, typecheck, Jest, Playwright green; web check at 375 and 1280 px.
- One line in `docs/progress.md`.

## Backend check

Login `429` against the local backend (docs/backend-testing.md, auth rate limit): done by the
local session with the chapter 02 check, not here.

## Out of scope

- Copy or layout changes.

## Dependencies

02b-02.
