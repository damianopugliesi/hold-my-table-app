# Task 04-13: `renderWithSession` keeps its providers on `rerender`

- Chapter: 04-today (retrospective, point D)
- Owner: test-engineer
- Status: done (reviewer APPROVED, round 1)

## Goal

`rerender` from `renderWithSession` keeps `QueryClientProvider` and `SessionProvider`, so the
trap of task 04-12 (rerender drops the providers: "No QueryClient set") cannot happen again.

## Files to create or change

- `src/test/renderWithSession.tsx` (and `src/test/renderWithTheme.tsx` if it must accept a
  `wrapper`): pass the providers through RNTL's `wrapper` option.
- `src/test/renderWithSession.test.tsx`: a test that `rerender` keeps the providers.
- `docs/testing-traps.md`: the rerender entry becomes one sentence saying the shared helpers
  already handle it.

No production code. No other test changes unless one breaks because of the helper (then fix
the test, never weaken it).

## Acceptance criteria

1. A component using `useQueryClient` survives `rerender` through `renderWithSession`.
2. `npm test` green (all suites), lint and typecheck clean.

## Dependencies

None. Before 04-14 (that task may change the test time zone).
