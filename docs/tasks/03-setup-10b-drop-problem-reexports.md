# Task 03-10b: Drop the problem error re-exports from floor and onboarding

- Chapter: 03-setup
- Owner: test-engineer (test change first), then frontend-dev
- Status: planned
- Design: none
- Patterns to reuse: `src/features/setup/apiProblem.ts` (task 03-08b)

## Goal

`floor/api.ts` and `onboarding/api.ts` stop re-exporting `ApiProblemError`, `isNetworkError`
and `traceIdOf`, so `@/features/setup/apiProblem` is their only source.

## Files to create or change

- test-engineer: `src/features/setup/apiProblem.test.ts`: the test "floor/api re-exports the
  shared class and helpers" (and the `floorApi` import) becomes a check that
  `@/features/floor/api` and `@/features/onboarding/api` no longer export the three names;
  it fails until the re-exports are removed.
- frontend-dev: `src/features/floor/api.ts`, `src/features/onboarding/api.ts`: remove the
  `export { ApiProblemError, isNetworkError, traceIdOf };` line, keep the imports they use.
- `docs/architecture.md` (the 03-08b sentence about the re-exports).

2 source files.

## Acceptance criteria

- `grep -rnE "export \{ ?ApiProblemError" src/features` finds nothing.
- Lint, typecheck, Jest green.
- One line in `docs/progress.md`.

## Backend check

None (no API change).

## Dependencies

03-10. Before 03-11.
