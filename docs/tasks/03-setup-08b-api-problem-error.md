# Task 03-08b: Shared API problem error (review fix-up)

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: none
- Patterns to reuse: `ApiProblemError`, `isNetworkError`, `traceIdOf` in
  `src/features/floor/api.ts`; `OnboardingApiError` in `src/features/onboarding/api.ts`;
  `problemCode` / `fieldErrors` (`src/features/auth/rateLimit.ts`)

## Goal

Remove the duplicated API error class (review notes on 03-04, 03-05, 03-06): one shared
module used by the onboarding and floor features.

## Files to create or change

- `src/features/setup/apiProblem.ts` (new): `ApiProblemError` (status, code, traceId,
  missingSteps, field errors readable by `problemCode` / `fieldErrors`), `isNetworkError`,
  `traceIdOf`; JSDoc says that any error that is not an `ApiProblemError` is treated as a
  network failure by the setup screens (review note on 03-05).
- `src/features/floor/api.ts`: import from the shared module and re-export the three names
  (settings files keep importing them from `@/features/floor/api` for now).
- `src/features/onboarding/api.ts`: use the shared class; `OnboardingApiError` removed (or a
  type alias if a test needs the name).

3 source files.

## Acceptance criteria

- One class definition: `grep -rn "extends Error" src/features` finds only the shared one
  for API problems.
- `src/features/setup/apiProblem.test.ts`: status, code, traceId, missingSteps, field
  errors, network error detection.
- Every existing test green, unchanged; lint, typecheck green.
- One line in `docs/progress.md`.

## Out of scope

- Moving the settings imports off `@/features/floor/api` (6 files, technical debt for the
  next chapter); prettier formatting of the chapter's files (not enforced by lint).

## Dependencies

03-04, 03-05, 03-06, 03-07 done.
