# Task 03-09: Settings import the API problem error from its shared module (part 1)

- Chapter: 03-setup
- Owner: frontend-dev (no behaviour change: the existing tests are the tests)
- Status: planned
- Design: none
- Patterns to reuse: `src/features/setup/apiProblem.ts` (task 03-08b)

## Goal

Settings files stop importing `ApiProblemError`, `isNetworkError` and `traceIdOf` from
`@/features/floor/api` (open review fix-up from 03-05) and import them from
`@/features/setup/apiProblem`.

## Files to create or change

- `src/features/settings/api.ts`, `src/features/settings/shiftsApi.ts`,
  `src/features/settings/RulesScreen.tsx`, `src/features/settings/RestaurantScreen.tsx`:
  import change only.

4 source files.

## Acceptance criteria

- `grep -rn "ApiProblemError\|isNetworkError\|traceIdOf" src/features/settings` shows these
  four files importing from `@/features/setup/apiProblem` only.
- No test changed; lint, typecheck, Jest green, `npm test` exits by itself.
- One line in `docs/progress.md`.

## Backend check

None (no API change).

## Out of scope

`HoursScreen.tsx`, `ShiftForm.tsx` and the re-exports (03-10).

## Dependencies

None. Before 03-10 and 03-11.
