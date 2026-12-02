# Task 02-03: session provider, bootstrap and launch screen

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/adr/001-web-session-token-storage.md` (points 4, 5, 6),
  `docs/architecture.md` (Guards: session bootstrap, Theme: fonts),
  `docs/chapters/02-access.md` (Carried from chapter 01: `useFonts` error)

## Goal

Expose the session state to the app, run the silent sign-in on load behind a launch screen,
and keep the access token fresh before expiry and when the tab becomes visible again.

## Files to create or change

- `src/features/auth/SessionProvider.tsx` (new): React context with `status`
  (`checking`, `signedIn`, `signedOut`, `offline`), `signOutReason` (from `tokenStore`),
  `signIn(tokenResponse)`, `retry()`. On mount calls `refreshSession()`: `ok` → `signedIn`,
  `unauthorized` → `signedOut`, `network` → `offline`. Subscribes to `tokenStore`. Schedules a
  refresh shortly before expiry (e.g. 60 s, never below 0) and refreshes on `visibilitychange`
  to visible / `focus` when the token is expired or about to expire (web only, guarded).
  On any sign-out clears the QueryClient cache.
- `src/features/auth/useSession.ts` (new): hook reading the context; throws outside the
  provider.
- `src/components/LaunchScreen.tsx` (new): token-styled launch view (app name or logo text
  from i18n, `accessibilityLabel` from i18n); moves the inline `LaunchState` out of
  `app/_layout.tsx`. Works with system fonts.
- `src/features/auth/SessionGate.tsx` (new): renders `LaunchScreen` while `checking`, an
  offline screen (`ErrorState` with retry calling `retry()`, plus `OfflineBanner`) while
  `offline`, otherwise its children.
- `app/_layout.tsx`: mount `SessionProvider` and `SessionGate` inside `QueryClientProvider`;
  render the launch screen while fonts load, and on a `useFonts` error continue with fallback
  fonts instead of waiting forever.

## Endpoints used

- `POST /api/v1/manager/auth/refresh` (`refreshSession`), through 02-01.

## Acceptance criteria

- On load the launch screen shows until the refresh answers; the Login form is never rendered
  while `checking` (route test with MSW delaying the refresh).
- Refresh `200` → `signedIn`; `401` → `signedOut`; network error → offline screen with
  "Riprova", which repeats the refresh.
- A font loading error does not block the app: the session bootstrap still runs and the app
  renders with fallback fonts (test with a mocked `useFonts` returning an error).
- With `expiresIn` 900 the provider refreshes before 900 s elapse (fake timers), and refreshes
  on `visibilitychange` when the token has expired.
- A sign-out (any reason) clears the QueryClient cache.
- New UI strings in `src/i18n/locales/{it,en}/common.json` (or `auth.json`); EN complete.
- Lint, typecheck and tests green.

## Out of scope

- Redirects and `next` (02-04), screens (02-05 onward), restoring unsaved form drafts after a
  forced re-login (no data forms exist yet; revisit in the first chapter with forms).

## Dependencies

02-01. Can run in parallel with 02-02.
