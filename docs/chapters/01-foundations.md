# Chapter 01: Foundations

- Due date: 2026-12-04
- Branch: `chapter/01-foundations`
- Phase: 1 (plan: `docs/superpowers/specs/2026-12-02-v1-chapter-plan-design.md`)

## Scope

- Devops first: Expo project with web export (dev server on port 5173), ADR 002 libraries,
  fonts and icons, `npm run api:generate`, Jest + MSW, Playwright, lint and typecheck
  (`docs/tasks/devops-frontend-libraries.md`, `docs/tasks/devops-fonts-icons.md`).
- Theme tokens from `docs/design/tokens.md` (light and dark), `useBreakpoint()`.
- i18n: one namespace per feature, Italian and English both complete.
- `AppShell`: tab bar < 1024 px, sidebar ≥ 1024 px, phase 1 entries only.
- Every phase 1 route exists with a placeholder, so later chapters do not touch the route tree.
- Shared state components: `LoadingState`, `ErrorState`, `EmptyState`, `OfflineBanner`,
  `ReadOnlyNotice`.
- API client wiring (`openapi-fetch`, TanStack Query provider), no auth middleware yet.
- Docs task: fill `docs/api-contract/notes.md` from the OpenAPI description and ADR 001
  (authentication, environments, errors, pagination, upload, rate limits).

## Blocked by

- Spec Q4: `ApiKeyView.prefix` YAML defect, if the generator fails on it.

## Definition of done

- Common: every task meets the CLAUDE.md task DoD (lint, typecheck, tests green, reviewer
  approved); no hard-coded strings, colours or sizes; `/close-chapter` run.
- `npx expo start --web` serves the app on port 5173 and shows the shell in both layouts.
- `npm run api:generate` produces types from the contract without errors.
- `npm run lint`, `npm run typecheck`, `npm test` and one Playwright smoke test (Chromium,
  WebKit, Firefox) pass locally.
- Light and dark themes follow the system setting; `useBreakpoint` tested at 1023 and 1024 px.
- All phase 1 routes resolve; state components have tests.
- `docs/api-contract/notes.md` filled.
