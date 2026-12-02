# ADR 001: Session token storage on the web

- Date: 2026-12-02
- Status: accepted (2026-12-02)

## Context

v1 ships as a responsive web app only (`docs/spec.md`, design review B8). CLAUDE.md says
"Access tokens only in expo-secure-store", but `expo-secure-store` has no web implementation,
and the browser storage alternatives (`localStorage`, `sessionStorage`, IndexedDB) can be read
by any script running on the page, so a cross-site scripting bug would leak a long-lived session.

The manager API already provides a web session flow (`docs/api-contract/openapi.yaml`,
"Manager API → Authentication"):

- Requests with header `X-Client: web` receive the refresh token as a cookie
  `refresh_token` with `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/manager`,
  not in the JSON body.
- `POST /auth/login` and `POST /auth/refresh` return a short-lived JWT access token
  (`expiresIn` seconds) in the body.
- Refresh tokens are single-use and rotated on every refresh; presenting an already rotated
  token revokes the whole token family (`401 TOKEN_REUSED`). Sessions last up to 30 days.
- `POST /auth/logout`, `POST /auth/logout-all` and `POST /me/password` read the same cookie.

## User experience requirement

The user signs in **once** and stays signed in. The Login screen appears only when the session
can no longer be renewed: the access token has expired **and** the refresh fails (refresh
token expired after the 30-day session, revoked by "logout from all devices" or by a password
change, or reused). Opening the app again after 10 seconds, 10 minutes or 10 days must land
directly on the last screen, without asking for credentials.

## Decision

On the web:

1. **Refresh token:** never handled by the app. It lives only in the `HttpOnly` cookie set by
   the API; JavaScript cannot read it.
2. **Access token:** kept **in memory only** (a module-level variable in the auth module),
   never written to `localStorage`, `sessionStorage`, IndexedDB, cookies or logs.
3. **Every manager API request** sends `X-Client: web` and uses `credentials: 'include'`.
   This is configured once where the generated client is instantiated, outside the generated
   files in `src/api/`, which are never edited by hand.
4. **App start and page reload (silent sign-in):** the in-memory access token is gone after a
   reload, so the app calls `POST /auth/refresh` with an empty body; the browser sends the
   cookie automatically. While it runs the app shows the launch screen, never the Login form.
   200 → the user lands on the requested screen; only a 401 leads to Login.
   A network error is not a 401: the app stays signed in and shows the offline state.
5. **Phone put down and picked up again:** when the tab becomes visible again
   (`visibilitychange`) or regains focus, the app checks the access token and, if it has
   expired or is about to, refreshes silently before refetching data.
6. **Expiry during use:** refresh shortly before `expiresIn` elapses and on any
   `401 UNAUTHORIZED` from a manager endpoint, then retry the request once. Refresh is
   **single-flight**: concurrent requests wait for the same refresh call. A form being filled
   in is kept if the user must sign in again, and restored afterwards.
7. **Several browser tabs:** because refresh tokens are single-use, two tabs refreshing at the
   same time would trigger `TOKEN_REUSED` and sign the user out everywhere. Only one tab
   refreshes at a time, using the Web Locks API (`navigator.locks`), and the new access token
   is shared with the other tabs over a `BroadcastChannel`. Sign-out is broadcast the same way.
8. **Logout:** call `POST /auth/logout` (or `/logout-all`), clear the in-memory token, broadcast
   sign-out, and clear the TanStack Query cache.
9. **Platform split:** token storage sits behind one interface with a web implementation
   (this ADR) and a native implementation (`expo-secure-store`, as CLAUDE.md states) for a
   later native build. Screens and hooks never know which one is used.

CLAUDE.md rule to be amended on acceptance:
"Access tokens: on native only in expo-secure-store; on the web only in memory, refresh token
in the API's HttpOnly cookie (ADR 001). Never log personal data or tokens."

## Consequences

- **Deployment constraint:** `SameSite=Strict` cookies are only sent between the same site,
  so the web app must be served from the same registrable domain as the API
  (e.g. `app.<domain>` and `api.<domain>`). The API must answer CORS with the exact app origin
  and `Access-Control-Allow-Credentials: true`. To be confirmed with the backend team; it is a
  backend configuration, not a contract change.
- **Local development:** the API runs on `http://localhost:8080`; the Expo web dev server on
  another localhost port is the same site. Chrome and Firefox accept `Secure` cookies on
  `http://localhost`; Safari may not, so local web testing uses Chrome or Firefox (or HTTPS).
- A reload costs one refresh request (typically well under a second) before the first screen
  renders; the user sees the launch screen, not the Login form.
- **Open question for the backend:** the contract does not say whether the 30-day session is
  sliding (renewed by every refresh) or absolute (fixed from login). With a sliding session a
  daily user never sees Login; with an absolute one they sign in once a month.
- XSS can still read the in-memory access token while the page is open, but it is short-lived
  and the refresh token stays out of reach. A Content Security Policy for the web host is
  recommended (devops).
- Opening the app from a link in an e-mail (cross-site navigation) still works: the refresh
  call is a same-site request made by the app after load.
- Tests: MSW handlers must cover the cookie flow (`X-Client: web`, refresh on load,
  single-flight refresh, `TOKEN_REUSED` → sign-out).
- No change to the backend or to `docs/api-contract/`.
