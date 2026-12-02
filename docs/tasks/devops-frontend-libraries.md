# Task: frontend libraries and tooling (devops)

- Owner: devops agent
- Requested by: lead, 2026-12-02
- Source: `docs/adr/002-frontend-libraries.md` (accepted), `docs/architecture.md` (Libraries)
- Status: done (2026-12-02), installed during task 01-01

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

## Result (2026-12-02)

- Runtime: `@tanstack/react-query` ^5.108.4, `openapi-fetch` ^0.17.0, `openapi-react-query`
  ^0.5.4, `i18next` ^27.2.10, `react-i18next` ^18.0.3, `date-fns` ^4.4.0, `@date-fns/tz` ^1.5.0,
  `react-hook-form` ^7.92.0, `zod` ^4.6.7, `@hookform/resolvers` ^7.0.10.
- Development: `openapi-typescript` ^7.13.0, `msw` ^3.0.8, `openapi-msw`, `@playwright/test`
  (exact versions in `package.json`).
- `openapi-typescript` 7 declares a peer dependency `typescript@^5`, while Expo SDK 58 uses
  TypeScript ~6.0: `package.json` has an `overrides` entry so that it uses the project's
  TypeScript. Generation works.
- `npm run api:generate` writes `src/api/schema.d.ts` without errors or warnings. The known
  `ApiKeyView.prefix` defect is present in the YAML but is silently ignored by the generator
  (the extra key is dropped, `prefix: string` is generated with the first description line);
  the backend team still has to quote the description. The contract was not edited.
- Jest (`jest-expo` preset) with MSW 3 in `src/test/` (`setup.ts`, `server.ts`, `http.ts` with
  the typed `openapi-msw` factory). Because jest-expo stubs `fetch` with native-module
  classes, a custom environment (`src/test/environment.js`) keeps Node's `fetch`, `Request`,
  `Response` and `Headers` and the setup restores them; MSW 3 is ESM only, so `jest.config.js`
  transforms it. Unhandled requests fail the test.
- Playwright: `playwright.config.ts` (projects chromium, firefox, webkit, iphone = iPhone 14,
  android = Pixel 7; `webServer` runs `npm run web`), `e2e/smoke.spec.ts`. Browsers installed
  locally with `npx playwright install chromium firefox webkit`.
