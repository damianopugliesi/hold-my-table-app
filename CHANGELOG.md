# Changelog

All notable changes to the Hold My Table Manager app. One entry per chapter.

## [Unreleased]

### Chapter 02b: Technical debt (2026-12-03)

Changed
- Sign-up announces "E-mail inviata" to screen readers after a resend (polite live region).
- Logout no longer hangs: the request is abandoned after 10 s and the user is signed out
  locally.
- Leaving the verify-email page mid-request no longer shows the old outcome on a later visit.
- Login, Sign-up, verify-email and the unverified banner share one rate-limit countdown and
  one resend flow (no visible change).

Fixed
- Lint is green again (agent and skill scripts are no longer linted).
- Jest exits cleanly (no leaked timers in the test suite).

### Chapter 02: Access (2026-12-02)

Added
- Silent sign-in on load with a launch screen and an offline screen with retry; the session
  stays alive across reloads and is refreshed before expiry and when the tab comes back.
- Access token in memory only; refresh through the API cookie, single-flight in a tab and
  coordinated across tabs (one refresh at a time, token and sign-out shared between tabs).
- Route guards: signed-out users go to Login and come back to the page they asked for
  (`next`, same-app paths only); "Sessione scaduta" notice after an expired session.
- Login with wrong-credentials, rate-limit (`Retry-After`), validation and offline handling.
- Sign-up by direct link with a "Controlla la posta" state and resend.
- Verify e-mail from the link (verified, expired or used, invalid, missing, offline with retry)
  and a banner for accounts not yet verified.
- Logout from the sidebar (desktop) and from Account (phone), signing out every tab.
- End-to-end tests against a mocked API, including two-tab and storage checks; ADR 005 and
  ADR 006.

Fixed
- The app no longer waits forever on the launch view when a font fails to load.

### Chapter 01: Foundations (2026-12-02)

Added
- Expo SDK 58 project (Expo Router, strict TypeScript) served on the web at
  `http://localhost:5173`; scripts `start`, `web`, `lint`, `typecheck`, `test`, `api:generate`.
- Libraries of ADR 002, bundled fonts (Alata, Instrument Sans, Spline Sans Mono) and
  MaterialIcons.
- Test tooling: Jest with React Native Testing Library and MSW (typed handlers), Playwright on
  Chromium, Firefox, WebKit, iPhone and Android profiles.
- Theme tokens from `docs/design/tokens.md` in light and dark, following the system scheme;
  `useBreakpoint()` (compact < 1024 px, expanded ≥ 1024 px).
- i18n in Italian (default) and English, one namespace per feature, typed keys, 24-hour time
  and date formatters.
- Shared state components: `LoadingState`, `ErrorState`, `EmptyState`, `OfflineBanner`,
  `ReadOnlyNotice`.
- Root layout with font loading and providers; `openapi-fetch` client (`X-Client: web`,
  credentials) and QueryClient without persistence.
- Responsive `AppShell`: bottom tab bar on phones, 240 px sidebar on desktop; entries Oggi,
  Sala, Impostazioni (Onboarding when enabled).
- Placeholder screens for every phase 1 route; not-found page.
- Continuous integration on GitHub Actions: lint, typecheck, Jest, `npm audit` (high),
  generated API types check, Playwright on five browser profiles.
- `docs/api-contract/notes.md`; ADR 003 (API client wiring) and ADR 004 (shell accessibility
  and icons).
