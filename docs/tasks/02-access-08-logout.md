# Task 02-08: Logout from the shell

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved after one rejection)
- Sources: `docs/adr/001-web-session-token-storage.md` (point 8), `docs/architecture.md`
  (Responsive shell: sidebar footer slot), `docs/spec.md` (screen 13e)

## Goal

Let the user sign out from the sidebar (expanded) and from Account (compact), clearing the
token and the query cache in every tab, and show the unverified-e-mail banner in the shell.

## Files to create or change

- `src/features/auth/useLogout.ts` (new): `POST /auth/logout`, then always (even on network
  error or `401`) clear `tokenStore` with reason `logout` (broadcast by 02-02), clear the
  QueryClient and navigate to `/login` without `next`.
- `src/features/auth/AccountFooter.tsx` (new): user e-mail (from `useMe`, hidden while
  loading) and a "Esci" button; passed as `sidebarFooter`.
- `src/features/auth/LogoutButton.tsx` (new): button used by the footer and by Account.
- `app/(app)/_layout.tsx`: pass `AccountFooter` to `AppShell` and render
  `UnverifiedEmailBanner` above the content.
- `app/(app)/settings/account.tsx`: keep the placeholder title and add `LogoutButton`, so
  compact users can sign out (full Account screen comes later).

## Endpoints used

- `POST /api/v1/manager/auth/logout` (`logout`): `204`, `401`, `429`.
- `GET /api/v1/manager/me` (`getMe`) through `useMe` (02-07).

## Acceptance criteria

- Clicking "Esci" calls `POST /auth/logout` once, clears the token and the query cache
  (a cached `['me']` is gone) and shows Login.
- Logout still signs out locally when the API call fails.
- e2e (two pages, mocked API): logout in one page sends the other page to Login without a
  reload (chapter DoD).
- Expanded layout shows the footer in the sidebar; compact layout shows the logout button in
  `/settings/account`; both reachable by keyboard, touch targets ≥ 44 px.
- The banner appears in the shell for an unverified user and not for a verified one.
- Strings from `auth.json` / `settings.json` (IT and EN).
- Lint, typecheck, tests and Playwright green.

### From the 02-02 review (done here)

- `src/features/auth/tabSync.web.ts`: after a local `logout` clear, ignore `token` messages
  that arrive later (a refresh finishing in another tab must not bring the session back in a
  tab that just logged out; the other tabs receive `signed-out` anyway). Test with two tabs.
- `src/features/auth/tabSync.web.ts`: when `BroadcastChannel` exists but `navigator.locks`
  does not, still broadcast the token after a successful refresh.
- This makes `tabSync.web.ts` the 6th source file of the task (accepted by the lead).

## Out of scope

- Logout from all devices, change password, language (Account screen, later chapter).

## Dependencies

02-04, 02-07.
