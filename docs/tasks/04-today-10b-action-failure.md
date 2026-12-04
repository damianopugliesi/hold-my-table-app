# Task 04-10b: Review fix-ups, one action failure classifier

- Chapter: 04-today
- Owner: test-engineer (unit test for the new module), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Sources: reviewer notes on 04-05 (c) and 04-06 (d); split from the cloud plan of task 10

## Goal

`classifyActionFailure`, the `ActionFailure` type and the alert text map live in one module of
the reservations feature; no screen keeps its own copy.

## Files to create or change

Source (4):
- `src/features/reservations/actionFailure.ts` (new): moved from `ActionConfirmSheet.tsx`
  (`classifyActionFailure`, `ActionFailure`, the failure → i18n key map), uses
  `ApiProblemError` / `isNetworkError` from `@/features/setup/apiProblem` (ADR 009).
- `src/features/reservations/ActionConfirmSheet.tsx`: imports it; no longer exports it.
- `src/features/reservations/ReservationActions.tsx`, `src/features/today/TodayScreen.tsx`:
  import it; remove their copies.

`ReservationRow.tsx` had no copy: it imported the classifier from `ActionConfirmSheet`, so its
import moved to `./actionFailure` (5th source file, one line, accepted by the lead).

Not counted: `actionFailure.test.ts` (new, test-engineer: one case per mapped failure), the
existing tests of the three files (import paths only if needed).

## Acceptance criteria

1. No behaviour change; existing tests green, none weakened.
2. `grep -rn "function classifyActionFailure"` finds one definition outside `ReservationRow.tsx`.
3. Lint, typecheck, `npm test`, Playwright green.

## Backend check

None (no API change).

## Dependencies

04-09 (both change `ActionConfirmSheet.tsx`).
