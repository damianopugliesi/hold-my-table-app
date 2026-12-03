# Task: web hosting and local web dev server (devops)

- Owner: devops agent
- Requested by: lead, 2026-12-02
- Source: `docs/adr/001-web-session-token-storage.md` (Consequences), backend team answer of
  2026-12-02
- Status: open

## Context

v1 is a web app (`docs/spec.md`). Sessions use the API's `refresh_token` cookie
(`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/manager`, no `Domain`), which the browser
only sends when the web app and the API are on the same site.

## Requirements

1. **Local dev server on port 5173.** The Expo web dev server must run on
   `http://localhost:5173`: it is the only origin the backend `local` profile allows, and the
   Expo default port 8081 is used by the backend actuator. Make it the default of the start
   script for web, and document it in the README.
2. **Production domain.** `https://holdmytable.devarchitect.it` for both app and API (see
   Decisions). Never move the app to a hosting
   default domain on the Public Suffix List (`*.vercel.app`, `*.netlify.app`, `*.onrender.com`,
   `*.fly.dev`, …): the refresh cookie would not be sent and every reload would end on Login.
3. **Backend settings to request** (backend configuration, no code change):
   `CORS_ALLOWED_ORIGINS=https://holdmytable.devarchitect.it` (no trailing `/`, never `*`) and
   `MANAGER_APP_BASE_URL=https://holdmytable.devarchitect.it` for links in e-mails.
4. **HTTPS only** in every non-local environment (the cookie is `Secure`).
5. **Content Security Policy** on the web host (recommended by ADR 001), compatible with
   bundled fonts and the API origin in `connect-src`.
6. **SPA routing:** every app route (`docs/spec.md`, Screens) must serve the app on direct
   load and reload (fallback to `index.html`, or Expo Router static output).

## Acceptance criteria

- `npx expo start --web` (or the project's web start script) opens on `http://localhost:5173`.
- With the backend on `localhost:8080`, login, reload and logout keep and clear the session in
  Chrome (manual check; this is the browser test the backend team has not done).
- Hosting choice and domains written in `docs/architecture.md` (Infrastructure).
- No secrets or `.env` values committed.

## Decisions

- 2026-12-02 (user): the web app is hosted on the user's VPS, the same machine as the backend,
  at **`https://holdmytable.devarchitect.it`** (domain owned by the user). `devarchitect.it`
  is the registrable domain, so any API host under it is the same site.

- 2026-12-02 (user): **option (a), same origin.** A reverse proxy on the VPS (nginx or Caddy)
  serves the web build at `https://holdmytable.devarchitect.it/` and forwards `/api/` to the
  backend on `localhost:8080`. Backend settings:
  `CORS_ALLOWED_ORIGINS=https://holdmytable.devarchitect.it` and
  `MANAGER_APP_BASE_URL=https://holdmytable.devarchitect.it`.
  The app's production API base URL is `https://holdmytable.devarchitect.it` (same origin).
  Only port 443 (and 80 for the redirect / certificate challenge) is public; the backend
  ports 8080 and 8081 (actuator) are not exposed.

- 2026-12-03 (user, spec Q1): the guest booking page (`hold-my-table-reservation-page`, static
  build) is served by the same reverse proxy on the same VPS at
  **`https://book.holdmytable.devarchitect.it`**, with its own certificate. Backend setting:
  `MANAGE_BASE_URL=https://book.holdmytable.devarchitect.it` (set by the user). Building and
  deploying that page belongs to its own repository.
