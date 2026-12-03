# Task 03-08: Icons in Login and Sign-up, review fix-ups

- Chapter: 03-setup
- Owner: test-engineer (tests first where behaviour changes), then frontend-dev
- Status: planned
- Design: `stitch_design/login_*` (icons only)
- Patterns to reuse: `Icon` (03-02)

## Goal

Replace the last `MaterialIcons` uses with `Icon` and fix the chapter's non-blocking review
notes that touch more than one file.

## Files to create or change

- `src/features/auth/LoginScreen.tsx`, `src/features/auth/RegisterScreen.tsx`: `Icon` instead
  of `MaterialIcons` (Material Symbols names).
- Review fix-ups: the list is added by the lead when 02–07 are reviewed (each item names its
  files; the task is split if it goes over 4 source files).

2 source files + fix-ups.

## Endpoints used

None for the icons; fix-ups as listed.

## Acceptance criteria

- `grep -r "MaterialIcons" src app` finds nothing; `@expo/vector-icons` stays only if `Icon`
  is built on its `createIconSet`.
- Login and Sign-up tests unchanged and green; web check at 375 and 1280 px, light and dark
  (password visibility and brand icons).
- Each fix-up item has its acceptance check from the review note.
- Lint, typecheck, Jest, Playwright green.
- One line in `docs/progress.md`.

## Backend check

None for the icons; fix-ups that change API calls follow `docs/backend-testing.md`.

## Out of scope

- New features.

## Dependencies

03-02; runs last.
