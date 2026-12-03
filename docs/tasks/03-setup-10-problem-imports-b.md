# Task 03-10: Settings import the API problem error from its shared module (part 2)

- Chapter: 03-setup
- Owner: frontend-dev (no behaviour change: the existing tests are the tests)
- Status: planned
- Design: none
- Patterns to reuse: `src/features/setup/apiProblem.ts` (task 03-08b)

## Goal

Finish 03-09: every remaining importer of the three names uses
`@/features/setup/apiProblem` (the re-exports are removed in 03-10b).

## Files to create or change

- `src/features/settings/HoursScreen.tsx`, `src/features/settings/ShiftForm.tsx`: the
  problem names from `@/features/setup/apiProblem`; `useAreas`, `classifyFailure` and the
  floor types stay imported from `@/features/floor/api` (the floor feature's public API).
- `src/features/floor/FloorScreen.tsx`, `src/features/onboarding/OnboardingScreen.tsx`: the
  problem names from `@/features/setup/apiProblem`, their own hooks and types stay imported
  from `./api` (found when the first attempt stopped: the plan missed these importers).

4 source files.

## Acceptance criteria

- No source file outside `floor/api.ts` and `onboarding/api.ts` imports the three names from
  anywhere but `@/features/setup/apiProblem`; no test changed.
- Lint, typecheck, Jest green, `npm test` exits by itself.
- One line in `docs/progress.md`.

## Backend check

None (no API change).

## Out of scope

Removing the re-exports and the test that checks them (03-10b); lint rules (03-11).

## Dependencies

03-09. Before 03-10b.
