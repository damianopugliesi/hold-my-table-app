# Changelog

All notable changes to the Hold My Table Manager app. One entry per chapter.

## [Unreleased]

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
