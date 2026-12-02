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
2. **Production domain.** Serve the web app from a custom domain under the same registrable
   domain as the API (`app.<domain>` with the API on `api.<domain>`). Do not use a hosting
   default domain on the Public Suffix List (`*.vercel.app`, `*.netlify.app`, `*.onrender.com`,
   `*.fly.dev`, …): the refresh cookie would not be sent and every reload would end on Login.
3. **Backend settings to request** (backend configuration, no code change):
   `CORS_ALLOWED_ORIGINS=https://app.<domain>` (scheme, host, optional port, no trailing `/`,
   never `*`) and `MANAGER_APP_BASE_URL=https://app.<domain>` for links in e-mails.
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

## Open decisions for the user

- Where the API is exposed:
  - **(a, recommended)** same host, by path: a reverse proxy on the VPS serves the web build at
    `/` and forwards `/api/` to the backend on `localhost:8080`. App and API share one origin,
    so the cookie always works and no cross-origin request is made; backend settings become
    `CORS_ALLOWED_ORIGINS=https://holdmytable.devarchitect.it` and
    `MANAGER_APP_BASE_URL=https://holdmytable.devarchitect.it`.
  - (b) separate subdomain, e.g. `https://api.holdmytable.devarchitect.it`: same site, works
    with CORS and credentials; one more DNS record and TLS certificate.
