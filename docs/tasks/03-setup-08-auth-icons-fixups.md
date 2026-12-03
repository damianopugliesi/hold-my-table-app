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
- Review fix-ups (added by the lead after the reviews of 02–07; the shared error extraction
  is split into `03-setup-08b-api-problem-error.md` to stay within 4 source files):
  1. `src/features/floor/FloorScreen.tsx`: `maxWidth: 960` → `sizes.contentMaxWidth` (token
     added in 03-07). Check: no literal 960 left in `src` outside `src/theme`.
  2. `src/features/settings/RestaurantScreen.tsx`: the read-only placeholder "–" for an empty
     value comes from i18n (`settings.restaurant.emptyValue`, it and en). Check: no literal
     "–" left in the file.
  3. `docs/architecture.md` (Guards, Onboarding): state that `useOnboardingNavigation` keeps
     using the last loaded checklist while offline or after a failed refetch (cached data is
     trusted); "never offline" applies to a checklist that never loaded. Doc only (review
     note on 03-04).
  4. `e2e/onboarding.spec.ts`: import order (test-engineer, cosmetic).

4 source files (LoginScreen, RegisterScreen, FloorScreen, RestaurantScreen) + i18n + docs.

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
