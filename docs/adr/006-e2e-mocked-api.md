# ADR 006: End-to-end tests with a mocked API

- Date: 2026-12-02
- Status: accepted (chapter 02, tasks 02-04 to 02-08; WebKit cookie handling decided by the user)

## Context

CI runs Playwright on five projects (Chromium, Firefox, WebKit, iPhone, Android) but has no
backend and no Mailpit. Chapter 02 needs e2e tests for the session (reload, two tabs, no
token in storage, logout across tabs). A real backend also runs locally on port 8080 on the
developer machine, so a test that leaks a request would hit it. WebKit never sends `Secure`
cookies to `http://localhost`, and Playwright on WebKit does not expose the `Cookie` header
of intercepted requests.

## Decision

1. E2e tests use a fake manager API in `e2e/support/mockApi.ts`, installed by the fixture in
   `e2e/support/fixtures.ts` with Playwright `context.route`. It implements login, refresh
   (single-use rotation; reuse answers `401 TOKEN_REUSED` and revokes the family), logout,
   register, resend and `/me`, with CORS for `http://localhost:5173`.
2. Rotated cookies are written to the context jar before the response is fulfilled, so the
   browser never presents a stale cookie because of late `Set-Cookie` handling.
3. Any request to an origin other than the app and the API is aborted and recorded; unknown API
   paths answer `501` and are recorded. The fixture fails the test if either list is not empty.
4. On WebKit (webkit and iphone projects) the mock sets the cookie without `Secure` and reads it
   from the context jar instead of the request header. Other projects keep `Secure` and read
   the real header.
5. The real backend and the e-mail flow (Mailpit) are verified by hand at the end of each
   chapter that touches them.

## Consequences

- The e2e tests check the app's behaviour, not the backend's. Contract drift is caught only by
  the generated types check in CI and by the manual check.
- On WebKit the tests cannot notice that the app failed to send the cookie (for example a
  missing `credentials: 'include'`); Chromium, Firefox and Android still do.
- `mockApi.idle()` waits for a quiet period (bounded, with a clear error) before a reload in
  multi-tab tests, because a reload during an in-flight refresh would also fail on the real
  backend (ADR 005, Consequences).
- A seeded real backend in CI (chapter 06 Playwright journey) would replace part of this; that
  is a devops decision.
