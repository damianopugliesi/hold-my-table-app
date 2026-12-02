# Task: frontend libraries and tooling (devops)

- Owner: devops agent
- Requested by: lead, 2026-12-02
- Source: `docs/adr/002-frontend-libraries.md` (accepted), `docs/architecture.md` (Libraries)
- Status: open

## Context

ADR 002 fixes the libraries for v1 (responsive web app, Expo + React Native Web, ready for
native builds later). The repository has no `package.json` yet: install these when the Expo
project is scaffolded, together with `docs/tasks/devops-fonts-icons.md` and
`docs/tasks/devops-web-hosting.md`. Use `npx expo install` where a package has an
Expo-compatible version.

## Dependencies

Runtime: `@tanstack/react-query`, `openapi-fetch`, `openapi-react-query`, `i18next`,
`react-i18next`, `date-fns`, `@date-fns/tz`, `react-hook-form`, `zod`, `@hookform/resolvers`.

Development: `openapi-typescript`, `msw`, `openapi-msw`, `@playwright/test`.

## Scripts and setup

- `npm run api:generate`: `openapi-typescript docs/api-contract/openapi.yaml` → a types file in
  `src/api/` (e.g. `src/api/schema.d.ts`). Generated output is committed and never edited by
  hand.
- Jest: MSW server started in the test setup (Node), handlers typed with `openapi-msw`.
- Playwright: `npx playwright test` (command set in CLAUDE.md), tests in `e2e/`, projects for
  Chromium, Firefox and WebKit plus an iPhone and an Android phone device profile; base URL
  `http://localhost:5173`; the web dev server started by Playwright's `webServer` option.
- Lint, typecheck and test scripts as listed in CLAUDE.md.

## Known issue

`docs/api-contract/openapi.yaml`, schema `ApiKeyView.prefix`: a description split over two
lines is parsed as an extra key (`e.g. \`pk_live_ab12\`.: null`). If `openapi-typescript` fails or
warns on it, report it in the task report; do not edit the contract (the fix belongs to the
backend team).

## Acceptance criteria

- Packages installed with versions compatible with the Expo SDK in use, listed in the task
  report.
- `npm run api:generate` produces the types without errors (or reports the contract issue).
- `npm test` runs with MSW active; `npx playwright test` runs a smoke test that opens the app
  on the three browser engines.
- Lint, typecheck and tests green.
