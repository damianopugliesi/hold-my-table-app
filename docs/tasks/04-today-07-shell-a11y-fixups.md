# Task 04-07: Shell accessibility fix-ups (current tab, named Modal dialog)

- Chapter: 04-today (carried from chapter 03, `docs/architecture.md` i18n section notes)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 2)
- Design: none (semantics only, no visual change)
- Patterns to reuse: ADR 008 (typed web `aria-*` props on react-native-web, as in
  `SegmentedControl`), ADR 007 (`FormSheet` in a `Modal`), ADR 004 (shell accessibility)

## Goal

The current entry of the tab bar and the sidebar is announced on the web, and the outer
`role="dialog"` that react-native-web's `Modal` adds around `FormSheet` no longer appears as an
unnamed dialog.

## Files to create or change

Source (3):
- `src/components/TabBar.tsx`: on the web the active entry gets `aria-current="page"` (keep
  `accessibilityState.selected` for native).
- `src/components/Sidebar.tsx`: same.
- `src/components/FormSheet.tsx`: the outer Modal dialog gets the sheet's name, or the inner
  one stops being a dialog; choose the option that leaves exactly one named dialog in the
  accessibility tree and keeps focus handling (never `aria-hidden` on an ancestor of the
  sheet). Record the choice in
  `docs/architecture.md` (i18n section, FormSheet paragraph) and ADR 007 consequences.

Not counted: tests (`TabBar.test.tsx`, `Sidebar.test.tsx`, `FormSheet.test.tsx`), an e2e
assertion in `e2e/setupSheets.spec.ts` (one `role=dialog` with a name while a sheet is open;
`aria-current="page"` on the active tab at 375 and on the active sidebar entry at 1280).

## Endpoints used

None.

## Acceptance criteria

1. Web: exactly one entry has `aria-current="page"` in the tab bar and in the sidebar, matching
   `isNavItemActive`; none on other entries.
2. With a sheet open, the browser accessibility tree has one dialog, named with the sheet title.
3. Existing FormSheet behaviour unchanged (Esc once, focus in and back, scrim).
4. Lint, typecheck, `npm test`, Playwright green.

## Backend check

none (no API call).

## Out of scope

Any visual change; detail panel semantics (task 04).

## Dependencies

None; can run in parallel with 02–06 (no shared files). Not in parallel with 08.
