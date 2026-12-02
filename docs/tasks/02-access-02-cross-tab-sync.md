# Task 02-02: cross-tab refresh lock and session broadcast

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/adr/001-web-session-token-storage.md` (points 7, 8, 9),
  `docs/architecture.md` (Overview: `*.web.ts` / `*.native.ts`, Auth and token storage)

## Goal

Make sure only one browser tab refreshes at a time and that a new access token or a sign-out
in one tab reaches every other tab, so that two tabs never cause `TOKEN_REUSED`.

## Files to create or change

- `src/features/auth/tabSync.web.ts` (new): `withRefreshLock(fn)` using
  `navigator.locks.request('hmt-auth-refresh', ...)`; inside the lock, if another tab already
  delivered a token newer than the one that failed, reuse it instead of refreshing.
  `BroadcastChannel('hmt-auth')` messages: `token` (access token + expiry) and `signed-out`
  (reason). Incoming messages update `tokenStore` with reason `remote` for sign-out. Fallback
  when `navigator.locks` or `BroadcastChannel` is missing: run in-tab only (no crash).
- `src/features/auth/tabSync.native.ts` (new): no-op implementation with the same exports.
- `src/features/auth/tabSync.ts` (new, only if TypeScript needs a base module for the platform
  split; types only).
- `src/features/auth/refresh.ts`: run the refresh through `withRefreshLock` and broadcast the
  result.
- `src/features/auth/tokenStore.ts`: broadcast local `clear` (not `remote` ones, to avoid echo).

### From the 02-01 review (non-blocking notes, done here)

- `refresh.ts`: export the `RefreshLock` type; wrap the lock call so a synchronous throw maps
  to `network` and never escapes `refreshSession` (`Promise.resolve().then(...)`).
- `authMiddleware.ts`: keep the token that was sent in the pending entry; on `401`, if
  `tokenStore.get()` already holds a different token (refreshed meanwhile by this or another
  tab), retry once with it without calling `refreshSession()`. This file is the 6th source
  file of the task (accepted by the lead; `tabSync.ts` only if strictly needed).
- `authMiddleware.test.ts`: replace `lock as never` with the exported `RefreshLock` type
  (test-engineer).

## Endpoints used

- `POST /api/v1/manager/auth/refresh` (`refreshSession`), through 02-01.

## Acceptance criteria

- With two simulated tabs (two module instances or a fake `navigator.locks` and
  `BroadcastChannel` in Jest), simultaneous refreshes produce one `POST /auth/refresh`; the
  second tab receives the token over the channel.
- A tab whose refresh waits for the lock and finds a fresh token already received does not
  call the API.
- `signed-out` from another tab clears the store with reason `remote` and is not re-broadcast.
- Without `navigator.locks` / `BroadcastChannel` the app still refreshes in-tab.
- The access token is sent over `BroadcastChannel` only (same-origin, memory); never written to
  any storage (the storage spy of 02-01 still passes).
- Lint, typecheck and tests green.

## Out of scope

- The Playwright two-page test (02-04, it needs the bootstrap and guards).
- Logout UI (02-08).

## Dependencies

02-01. Can run in parallel with 02-03 (no shared files; this task adds no i18n strings).
