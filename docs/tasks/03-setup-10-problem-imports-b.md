# Task 03-10: Settings import the API problem error from its shared module (part 2)

- Chapter: 03-setup
- Owner: frontend-dev (no behaviour change: the existing tests are the tests)
- Status: planned
- Design: none
- Patterns to reuse: `src/features/setup/apiProblem.ts` (task 03-08b)

## Goal

Finish 03-09: the last settings importers use `@/features/setup/apiProblem`, and
`floor/api.ts` and `onboarding/api.ts` stop re-exporting the three names.

## Files to create or change

- `src/features/settings/HoursScreen.tsx`, `src/features/settings/ShiftForm.tsx`: the
  problem names from `@/features/setup/apiProblem`; `useAreas`, `classifyFailure` and the
  floor types stay imported from `@/features/floor/api` (the floor feature's public API).
- `src/features/floor/api.ts`, `src/features/onboarding/api.ts`: remove the re-export line
  (keep their own imports).

4 source files.

## Acceptance criteria

- `grep -rnE "export \{ ?ApiProblemError" src/features` finds nothing; the three names are
  imported only from `@/features/setup/apiProblem` (tests included: if a test imports them
  from `floor/api` or `onboarding/api`, stop and report, test-engineer changes it).
- Lint, typecheck, Jest green, `npm test` exits by itself.
- `docs/architecture.md`: the sentence about the re-exports (task 03-08b) updated.
- One line in `docs/progress.md`.

## Backend check

None (no API change).

## Out of scope

Lint rules that enforce this (03-11).

## Dependencies

03-09. Before 03-11.
