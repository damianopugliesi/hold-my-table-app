# Task 02-01: token store, single-flight refresh and auth middleware

- Chapter: 02-access
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/adr/001-web-session-token-storage.md` (points 2, 3, 6, 8, 9),
  `docs/adr/003-api-client-wiring.md`, `docs/architecture.md` (Auth and token storage, Error
  handling), `docs/api-contract/notes.md` (Authentication)

## Goal

Keep the access token in memory, attach it to every manager request through
`apiClient.use(...)` middleware, and refresh it single-flight within the tab on `401`, retrying
the request once.

## Files to create or change

- `src/features/auth/tokenStore.ts` (new): in-memory access token and its expiry time computed
  from `expiresIn`; `get`, `set`, `clear`, `subscribe(listener)` with the reason of a clear
  (`logout`, `expired`, `reused`, `remote`). Module-level variable only. Native later uses
  `expo-secure-store` behind the same interface (ADR 001 point 9): not implemented now.
- `src/features/auth/refresh.ts` (new): `refreshSession()` calls `POST /auth/refresh` with an
  empty body; concurrent callers share one in-flight promise. Result: `ok` (token stored),
  `unauthorized` (with the `Problem.code`), `network`. Exposes a hook point that 02-02 wraps
  with the cross-tab lock (a plain function parameter or setter, no Web API here).
- `src/features/auth/authMiddleware.ts` (new): `onRequest` adds `Authorization: Bearer` when a
  token exists (never on `/auth/login`, `/auth/register`, `/auth/verify-email*`,
  `/auth/refresh`); `onResponse` on `401` from any other manager endpoint calls
  `refreshSession()` and retries the original request once; a second `401` or a refresh
  `401` clears the store with the matching reason.
- `src/features/auth/problem.ts` (new): parse an RFC 9457 `Problem` (`code`, `status`,
  `traceId`, `errors[]`) and `Retry-After` seconds from a response; used by screens in later
  tasks.
- `src/features/auth/apiClient.ts`: register the middleware with `apiClient.use(...)`; replace
  the "extension point" comment on the fetch wrapper (it stays behaviour-free, ADR 003 point 3).

## Endpoints used

- `POST /api/v1/manager/auth/refresh` (`refreshSession`): `200` `TokenResponse`, `401`
  `UNAUTHORIZED` / `TOKEN_REUSED` / `TOKEN_EXPIRED`, `429`.
- Any protected manager endpoint in tests, e.g. `GET /api/v1/manager/me` (`getMe`).

## Acceptance criteria

- With a token in the store, a request carries `Authorization: Bearer <token>`; auth endpoints
  listed above never do.
- A `401` on a protected request triggers one refresh and one retry; the retried request
  carries the new token and the caller gets its response.
- Five concurrent requests that all receive `401` cause exactly one `POST /auth/refresh`
  (MSW counter).
- Refresh `401` with `TOKEN_EXPIRED`, `TOKEN_REUSED` or `UNAUTHORIZED` clears the store and
  notifies subscribers with the reason; the original request resolves with its `401`, no loop.
- A network error on refresh does not clear the store (`network` result).
- A test spies on `localStorage`, `sessionStorage` and `document.cookie` writes across login,
  refresh and clear and asserts none happen (chapter DoD).
- No token or `Authorization` value is ever passed to `console.*` (test spies on console).
- `problem.ts` returns `code`, `traceId`, field errors and `Retry-After` from sample responses,
  and a generic result for a non-Problem body.
- Lint, typecheck and tests green.

## Out of scope

- Cross-tab lock and broadcast (02-02), proactive refresh before expiry and on tab focus
  (02-03), bootstrap and UI.

## Dependencies

None (first task of the chapter).
