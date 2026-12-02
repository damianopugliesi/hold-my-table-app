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

- **Deployment constraint (confirmed by the backend team, 2026-12-02, from the code, not yet
  tested in a browser):** `SameSite=Strict` cookies are only sent within the same site, so the
  web app and the API must share the registrable domain (`app.<domain>` and `api.<domain>`).
  Default hosting domains on the Public Suffix List (`*.vercel.app`, `*.netlify.app`,
  `*.onrender.com`, `*.fly.dev`, …) count as different sites even when both apps use them:
  custom domains are required. The cookie has no `Domain` attribute and stays bound to the API
  host. No backend code change: the API answers CORS with the exact origin from
  `CORS_ALLOWED_ORIGINS`, sends `Access-Control-Allow-Credentials: true` and accepts `X-Client`
  (a `*` in the list stops the API from starting). Production settings on the backend:
  `CORS_ALLOWED_ORIGINS=https://app.<domain>` (scheme, host, optional port, no trailing `/`)
  and `MANAGER_APP_BASE_URL` for the links in e-mails.
- **Production setup (decided 2026-12-02):** app and API share one origin,
  `https://holdmytable.devarchitect.it`, behind a reverse proxy on the user's VPS (`/` → web
  build, `/api/` → backend). See `docs/tasks/devops-web-hosting.md`.
- `credentials: 'include'` is mandatory at least on login, refresh, logout, logout-all and
  `POST /me/password`; without it the browser drops the `Set-Cookie` and never sends the
  cookie back. Point 3 above already applies it to every manager request.
- **Local development:** the backend `local` profile only allows the origin
  `http://localhost:5173`, and port 8081 (Expo/Metro default) is taken by the backend actuator.
  The Expo web dev server therefore runs on **port 5173**. Another origin needs
  `APP_SECURITY_CORS_ALLOWED_ORIGINS` on the backend (`CORS_ALLOWED_ORIGINS` is ignored by the
  `local` profile). `localhost:5173` and `localhost:8080` are the same site; Chrome and Firefox
  accept `Secure` cookies on `http://localhost`, Safari may not, so local web testing uses
  Chrome or Firefox (or HTTPS).
- A reload costs one refresh request (typically well under a second) before the first screen
  renders; the user sees the launch screen, not the Login form.
- **Session lifetime (confirmed by the backend team, 2026-12-02):** the 30 days are sliding.
  Every refresh renews them; the access token lasts 15 minutes, so the app refreshes every
  15 minutes while in use and on every page load. A user who opens the app at least once every
  30 days stays signed in indefinitely. After 30 days without a refresh the API answers
  `401 TOKEN_EXPIRED` → Login. The session also ends on logout / logout-all, reuse of a rotated
  token (`TOKEN_REUSED`, revokes the whole family), a disabled user or one without memberships,
  and a password reset. The client never computes expiry: it uses `expiresIn` from each
  login / refresh response.
- XSS can still read the in-memory access token while the page is open, but it is short-lived
  and the refresh token stays out of reach. A Content Security Policy for the web host is
  recommended (devops).
- Opening the app from a link in an e-mail (cross-site navigation) still works: the refresh
  call is a same-site request made by the app after load.
- Tests: MSW handlers must cover the cookie flow (`X-Client: web`, refresh on load,
  single-flight refresh, `TOKEN_REUSED` → sign-out).
- No change to the backend or to `docs/api-contract/`.
