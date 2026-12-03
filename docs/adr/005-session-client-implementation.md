# ADR 005: Session client implementation

- Date: 2026-12-02
- Status: accepted (chapter 02, tasks 02-01 to 02-08; reviewer approved)

## Context

ADR 001 fixes the web session model: access token in memory, refresh token in an `HttpOnly`
cookie, single-use rotation, single-flight refresh, cross-tab coordination with Web Locks and
BroadcastChannel. ADR 003 puts auth logic in `apiClient.use(...)` middleware. Chapter 02
implemented it and had to settle details that neither ADR states: how to avoid an import
cycle, which outcomes end the session, how tabs talk to each other and what logout does when
the API fails.

## Decision

1. **Two clients.** `apiClient` carries `authMiddleware`; `refresh.ts` uses its own
   `refreshClient` with the same configuration (base URL, `X-Client: web`,
   `credentials: 'include'`) and no middleware. This avoids the cycle
   apiClient → middleware → refresh → apiClient and guarantees that a refresh never carries a
   Bearer header or triggers another refresh. `getApiBaseUrl()` moves to `baseUrl.ts`. This
   amends ADR 003 point 1 ("one client instance").
2. **Session outcomes.** Refresh `401` with `TOKEN_REUSED` clears the session with reason
   `reused`; any other refresh `401` (and a second `401` after a successful refresh) with
   `expired`. Refresh `429`, `5xx` and network errors are transient: the token is kept and the
   original response is returned. A request sent without a token never triggers a refresh.
3. **Retry.** A `401` is retried once: with a newer token already in the store if one arrived
   meanwhile (no refresh), otherwise after one refresh.
4. **Public paths.** Login, register, verify-email, resend, refresh, logout and logout-all
   (`security: []` in the contract) get no Bearer header and no `401` handling.
5. **Cross-tab.** `tabSync.web.ts` owns both broadcasts: Web Locks `hmt-auth-refresh` around
   the refresh (a waiting tab reuses a token delivered meanwhile) and BroadcastChannel
   `hmt-auth` with `token` and `signed-out` messages. Remote events are applied with reason
   `remote` and never re-broadcast. Without Web Locks the tab still broadcasts its token.
   After a local logout the tab ignores `token` messages until a local sign-in. Message
   delivery and lock hand-off are not ordered by the browser; a late tab only costs one extra
   sequential rotation, never `TOKEN_REUSED`, because the cookie jar is shared.
   `tabSync.native.ts` is a no-op.
6. **Scheduling.** The provider refreshes 60 s before expiry, never sooner than 5 s, and on
   tab focus or visibility when the token is expired or about to expire. A scheduled `401`
   clears with `expired`; a scheduled network failure retries after 30 s.
7. **Logout.** One `POST /auth/logout` with a synchronous guard; then always, whatever the
   response: clear the token (`logout`), clear the QueryClient, go to plain `/login`.
8. **Redirects.** `buildLoginHref` adds `next` except for an explicit logout and adds
   `reason=expired` for `expired` and `reused`; `safeNext` accepts only same-app paths and
   rejects auth routes to avoid loops.

## Consequences

- Refresh tokens have no grace window on the backend: a reload exactly while a refresh is in
  flight can lose the rotated cookie and end the session with `TOKEN_REUSED`. Only a backend
  change can remove this; ask for it if users report unexpected sign-outs.
- The logout request is aborted after 10 s (`setTimeout` + `AbortController`, cleared when the
  request ends), then the local sign-out runs as for any other failure. The server session may
  stay alive until its refresh token expires; accepted, the user is signed out on this device.
- Native builds need a `tokenStorage` on `expo-secure-store` and a native cross-tab story
  (not needed: one app instance).
