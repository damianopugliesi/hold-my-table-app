# Task 02b-06: Jest open handles and chapter 01 tooling debts

- Chapter: 02b-tech-debt
- Owner: devops
- Status: done (2026-12-03, reviewer approved)

## Goal

Find why Jest prints "worker failed to exit gracefully" and check the chapter 01 tooling
debts, fixing only what is safe and reporting the rest.

## Files to create or change

- `jest.config.js`, `src/test/environment.js`, `src/test/setup.ts` (test runner config).
- `package.json`, `package-lock.json` (only for the items below).

## Acceptance criteria

1. Open handles: run `npx jest --detectOpenHandles` (and `--runInBand`); name the cause. Fix
   it in runner config / setup if it is there; if it is in app code or a test, report file
   and line so the lead plans the fix (do not edit app code or tests).
2. `overrides.openapi-typescript.typescript`: drop it only if the latest openapi-typescript
   supports TypeScript 6 (peer range); check `npm run api:generate` gives no diff either way.
3. Custom Jest environment on `jest-expo/src/preset/nativeEnvironment`: check whether
   jest-expo now exports a public path or option that keeps Node `fetch` for MSW; switch only
   if all tests stay green, otherwise document why it stays.
4. `npm audit`: list the moderate findings; apply only fixes that do not need
   `--force` or a major bump; report what is left and why.
5. MaterialIcons filled vs Outlined: report options only (the lead asks the user); no change.
- Jest, lint, typecheck, `npm audit --audit-level=high`, api:generate without diff green.
- Any dependency change flagged in the report. One line in `docs/progress.md`.

## Backend check

None.

## Out of scope

- CI workflow, EAS, Sentry; app code and tests.

## Dependencies

02b-01. Runs in parallel with 03–05 (no shared files).
