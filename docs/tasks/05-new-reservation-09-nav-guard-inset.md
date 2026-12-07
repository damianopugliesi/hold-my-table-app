# Task 05-09: Review fix-ups: navigation guard registry, Oggi bottom inset

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: none for the guard; `stitch_design/oggi_mobile_hold_my_table(_light)` for the FAB
- Patterns to reuse: the 05-06 guard (`usePreventRemove`, `FormSheet`, `useBeforeUnload`);
  `AppShell` `navigate`; chapter file Shared conventions

## Goal

Tab bar and sidebar ask a registered guard before leaving instead of the screen patching the
router, and the Oggi FAB sits at the right height on notched phones.

## Files to create or change

Source (4):
- `src/components/navigationGuard.ts` (new): a module-level registry with
  `registerNavigationGuard(guard) → unregister` and `requestNavigation(route, go)`: with no guard
  `go()` runs at once; with one, the guard receives the route and a `proceed` callback. One guard at
  a time (the last registered wins; unregistering a guard that is not current does nothing).
- `src/components/AppShell.tsx`: `navigate` goes through `requestNavigation`.
- `src/features/reservations/NewReservationScreen.tsx`: registers a guard while armed (opens the
  unsaved sheet; "Esci senza salvare" closes the form route and then proceeds) and removes the
  `router.navigate` wrapper of 05-06.
- `src/features/today/TodayScreen.tsx`: the FAB offset and the content padding no longer add the
  bottom safe-area inset that `TabBar` already pads (task 05-07 review note 2), if the check shows
  it doubled; otherwise record the measurement and change nothing.

Not counted: tests, e2e.

## Endpoints used

None.

## Acceptance criteria

1. `navigationGuard`: unit tests for no guard, one guard (proceed / not proceed), replacement and
   out-of-order unregister.
2. All 05-06 unsaved-guard tests (Jest and e2e) still pass, except the Jest cases that call
   `router.navigate` directly without `AppShell` (they tested the patch): the test-engineer moves
   them to the tab bar / sidebar inside `AppShell` or drops them as superseded by
   `NewReservationScreen.registry.test.tsx` (lead decision 2026-12-07); `appRouter.navigate` is
   never reassigned (grep-free assertion: the router's `navigate` is the original after mount).
3. Tab bar and sidebar from an untouched form leave at once; from an edited form they ask.
4. Oggi FAB: with a bottom inset of 34 the gap between the FAB and the tab bar equals the one with
   inset 0 (Jest with the safe-area mock), and the last row is still not covered (e2e).
5. Web check at 375 px (FAB, guard from the tab bar) and 1280 px (guard from the sidebar), light
   and dark; `npm run e2e` line quoted.
6. Lint, typecheck, `npm test` green.

## Backend check

None (no API call).

## Out of scope

Guards on other forms (setup forms use none); `Link` / `router.push` interception (no such caller
to another tab today).

## Dependencies

05-08 (serial: `docs/progress.md`, `docs/architecture.md`).

## Result (lead)

Tests `d244887`, superseded 05-06 cases moved behind `AppShell` `c735882` (AC2 amended in
`5a28fad`), implementation `07f181f` (`navigationGuard.ts` new, `AppShell.tsx`,
`NewReservationScreen.tsx` without the `router.navigate` wrapper, `TodayScreen.tsx` without the
doubled bottom inset: it was 50 instead of 16 with a 34 inset). Reviewer approved round 1.
Jest 117 suites / 2309 tests (lead rerun), `E2E: 825 passed / 830 total` (5 skipped by design).
From 1024 px the dialog scrim covers the sidebar (modal rule, intended); the registry guard on
the sidebar stays as defence in depth.
