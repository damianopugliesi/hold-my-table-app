# Task 01-01: Expo project scaffold (devops)

- Chapter: 01-foundations (`chapter/01-foundations`)
- Owner: devops agent (no TDD: infrastructure task)
- Status: implemented (2026-12-02), waiting for review
- Sources: `docs/chapters/01-foundations.md`, `docs/architecture.md` (Overview, Infrastructure,
  Libraries), `docs/adr/002-frontend-libraries.md`

## Goal

Create the Expo + TypeScript (strict) project with web export, the CLAUDE.md scripts and the
web dev server on port 5173, so that every other chapter 01 task has a project to work in.

## Files to create or change

- `package.json` (scripts: `start`, `web` on port 5173, `lint`, `typecheck`, `test`, `api:generate`)
- `app.json` (Expo config, web output for Expo Router)
- `tsconfig.json` (strict, path alias `@/` → `src/` if used)
- `eslint.config.js`
- `.gitignore` (add Expo / node entries)

Then, on the same project, run the two existing devops tasks in this order:
`docs/tasks/devops-frontend-libraries.md` and `docs/tasks/devops-fonts-icons.md`
(they own `jest.config`, the MSW test setup, `playwright.config.ts`, `e2e/smoke.spec.ts`,
`src/api/schema.d.ts` and the font and icon packages). Requirement 1 of
`docs/tasks/devops-web-hosting.md` (port 5173) moves here; the rest of that task stays in
chapter 06.

## Endpoints used

None. `npm run api:generate` reads the whole `docs/api-contract/openapi.yaml`.

## Acceptance criteria

- `npx expo start --web` (and the `web` script) serves the app on `http://localhost:5173`.
- `npm run lint`, `npm run typecheck`, `npm test` run and pass on the empty project.
- `tsconfig.json` has `"strict": true`.
- How the API base URL is injected is decided and written in `docs/architecture.md`
  (Infrastructure): `http://localhost:8080` locally, the page origin in production. No `.env`
  values committed.
- After the two devops tasks: `npm run api:generate` produces `src/api/schema.d.ts` without
  errors, or the task report documents the `ApiKeyView.prefix` defect (spec Q4) without editing
  the contract; `npx playwright test` runs one smoke test on Chromium, Firefox and WebKit.
- Every new dependency is listed in the task report.

## Out of scope

- App code (routes, theme, components): later tasks of this chapter.
- Production hosting, reverse proxy, CSP, CI, EAS, Sentry.
- Font loading in the root layout (task 01-05); this task only installs the packages and
  reports icon coverage.

## Dependencies

None. Every other task of the chapter depends on this one.

## Report addendum (review fixes, 2026-12-02)

- Added dev dependency `@types/node` (explicit, matching Node 26 in use; see `package.json`) for the `types: ["jest", "node"]` entry in `tsconfig.json`.
