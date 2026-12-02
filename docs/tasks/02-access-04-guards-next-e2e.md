# Task 02-04: route guards, `next` redirect and session e2e fixture

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/architecture.md` (Guards), `docs/adr/001-web-session-token-storage.md`,
  `docs/chapters/02-access.md` (DoD, Carried: smoke test needs a session fixture)

## Goal

Send signed-out users from `(app)` routes to `/login?next=<path>`, send signed-in users away
from `(auth)` routes, and give Playwright a mocked API with a signed-in session.

## Files to create or change

- `src/features/auth/nextParam.ts` (new): `buildLoginHref(pathname, search, reason?)` and
  `safeNext(value)`: accepts only same-app relative paths starting with a single `/`
  (rejects `//host`, `http:`, `javascript:`, backslashes); falls back to `/`.
- `app/(app)/_layout.tsx`: when `status` is `signedOut`, `<Redirect>` to
  `/login?next=<current path and search>`; add `reason=expired` when the sign-out reason is
  `expired` or `reused` (so Login can say "Sessione scaduta").
- `app/(auth)/_layout.tsx`: when `signedIn`, redirect to `safeNext(next)` (default `/`). The
  verify-email route stays reachable while signed in (link opened from the e-mail).
- `e2e/support/mockApi.ts` (test support, new): Playwright `page.route` fake of the manager
  auth endpoints with single-use refresh tokens in an `HttpOnly` cookie; a reused token answers
  `401 TOKEN_REUSED` and revokes the family; a counter of refresh calls per test.
- `e2e/smoke.spec.ts`, `e2e/session.spec.ts` (new): use the fixture.

### From the 02-03 review (done here)

- `src/features/auth/SessionProvider.tsx`: minimum delay for the scheduled refresh (e.g. 5 s),
  so a short `expiresIn` (≤ 60 s) cannot loop refreshes. Test with fake timers.
- Add a test that renders `SessionProvider` under `<StrictMode>` and asserts one
  `POST /auth/refresh` at bootstrap.

## Endpoints used

- `POST /api/v1/manager/auth/refresh`, `POST /api/v1/manager/auth/login` (mocked in e2e).

## Acceptance criteria

- Jest route tests: signed-out visit to `/settings/rules?x=1` → `/login?next=%2Fsettings%2Frules%3Fx%3D1`;
  signed-in visit to `/login?next=/calendar` → `/calendar`; `next=//evil.example` → `/`.
- Refresh `401` during use (session ends) → `/login?next=<current>&reason=expired`.
- e2e: reload on `/`, `/layout` and `/settings` keeps the user signed in without ever showing
  the Login form (chapter DoD).
- e2e (two pages in one context): both reload at the same time and both stay signed in; the
  mock never answers `TOKEN_REUSED` (chapter DoD).
- e2e: `localStorage` and `sessionStorage` are empty of tokens after sign-in and reload.
- Existing smoke tests pass with the signed-in fixture on all five Playwright projects; if
  WebKit drops the `Secure` cookie on `http://localhost`, report it (do not disable the
  project without asking).
- Lint, typecheck, tests and `npx playwright test` green.

## Out of scope

- Login form and the return to `next` after a real login (02-05 adds the e2e step).
- Onboarding redirect (chapter 03).

## Dependencies

02-02, 02-03.
