# Task 01-07: phase 1 route placeholders

- Chapter: 01-foundations
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/architecture.md` (Route tree), chapter plan (phase 1 chapters 02–05)

## Goal

Create every phase 1 route with a `PlaceholderScreen`, so chapters 02–05 replace screen
content without touching the route tree.

## Files to create or change

Each file only renders `PlaceholderScreen` with its i18n title (one line of composition):

- `app/(auth)/_layout.tsx`, `login.tsx`, `register.tsx`, `verify-email.tsx`
- `app/(app)/index.tsx` (Oggi), `onboarding.tsx`, `layout.tsx` (Sala)
- `app/(app)/reservations/new.tsx`, `reservations/[code]/index.tsx`
- `app/(app)/settings/index.tsx`, `settings/restaurant.tsx`, `settings/rules.tsx`,
  `settings/hours.tsx`, `settings/account.tsx`

**Exception to the 5-file rule:** 14 route files with no logic. Splitting them in two tasks
would only double the review.

Placeholders left by 01-01, to replace in this task (same change, or the route tree breaks):

- delete `app/index.tsx`: it resolves to `/` like `app/(app)/index.tsx` (duplicate route);
- replace `src/test/boot.test.tsx` (imports `app/index` and asserts "Hold My Table") with the
  route tests of this task;
- update `e2e/smoke.spec.ts` (asserts "Hold My Table" on `/`) to assert something stable that
  survives chapter 02 guards, e.g. the page title or the shell / launch screen.

Not created (phase 2): `password-reset`, `reservations/index`, `reservations/[code]/edit`,
`calendar`, `settings/widget`.

## Endpoints used

None.

## Acceptance criteria

- Each route above resolves and shows its title (one test per route through Expo Router's
  testing renderer).
- `/login`, `/register`, `/verify-email` render without the AppShell; every `(app)` route
  renders inside it.
- `/reservations/K7M2QX` resolves to the detail placeholder and receives `code = K7M2QX`.
- A phase 2 path (e.g. `/calendar`) shows `+not-found`.
- Titles come from the feature namespaces of task 01-03.
- One Playwright smoke test opens `/` at 375 px and at 1280 px and finds the tab bar and the
  sidebar respectively.
- Lint, typecheck and tests green.

### Open items carried from 01-06 review

- Visual check on the web (`npm run web`, 375 px and 1280 px): tab bar and sidebar render
  as designed, content centred max 600 px in compact.
- Keyboard: Tab reaches every tab-bar and sidebar entry with a visible focus outline (browser
  default `:focus-visible`), also on the active sidebar entry. If it is missing or hidden,
  report it: a focus-ring token is an open decision for the user.
- Onboarding icon is `checklist`, not in the design icon list (accepted deviation).

## Out of scope

- Guards and redirects (chapter 02), screen content (chapters 02–05).

## Dependencies

01-03, 01-05, 01-06.
