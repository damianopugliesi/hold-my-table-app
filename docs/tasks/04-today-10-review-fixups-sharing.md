# Task 04-10: Review fix-ups, typed `aria-current` helper for the shell

- Chapter: 04-today
- Owner: test-engineer (tests only if behaviour is not already covered), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Sources: reviewer note on 04-07 (1). Split by the local lead from the cloud plan of task 10
  (it counted 9 source files): this is 10, then 10b (action failure) and 10c (`tableLabel`,
  action slot).

## Goal

One typed web-aria helper for the current entry, used by `TabBar` and `Sidebar`, with no
`as PressableProps` cast (ADR 008).

## Files to create or change

Source (3):
- `src/components/navItems.ts`: `webCurrent(active)` returning the typed web props
  (`aria-current: "page"` only when active, nothing on native), as ADR 008's typed object.
- `src/components/TabBar.tsx`, `src/components/Sidebar.tsx`: use it; remove the local copies.

Not counted: existing tests (`TabBar.test.tsx`, `Sidebar.test.tsx`, `navItems.test.ts`; add a
unit test for `webCurrent`).

## Acceptance criteria

1. No behaviour change: existing TabBar / Sidebar tests and the e2e `aria-current` assertions
   green, none weakened.
2. No `as PressableProps` (or other) cast for `aria-current` in `src/components/`.
3. Lint, typecheck, `npm test`, Playwright green.

## Backend check

None (no API call).

## Dependencies

None. Can run in parallel with 09 (no shared files).
