# Chapter 02b: Technical debt before chapter 03

- Due date: 2026-12-04
- Branch: `chapter/02b-tech-debt` (from `origin/docs/backend-testing`, PR #6 not merged yet)
- Phase: 1 (technical, no new screens)
- Status: closed 2026-12-03 (backend QA pass left to the local session)

## Scope

Close the lead and agent technical debts recorded in `docs/progress.md` (chapter 01 closed,
chapter 02 closed, chapter 02 retrospective) before chapter 03 starts:

- Lint red on main since `a7710a4` (ESLint checks `.claude/skills/**`).
- Shared test helpers scattered in test files (move to `src/test/`).
- Chapter 02 UI and session debts (cooldown, resend logic and live region, logout timeout,
  verify-email outcome lifetime, Jest open handles).
- Spec Q3 route rename in a test (`/password-reset` → `/reset-password`).
- Chapter 01 tooling debts (openapi-typescript override, custom Jest environment, npm audit,
  MaterialIcons style): check and report, do not force.

## Out of scope

- Real-backend check of chapter 02 (local session, user's Mac).
- `docs/api-contract/`, `src/api/` by hand, CI workflows beyond the lint fix, the backend.
- New features, copy or layout changes (except where a task says so).
- `e2e/smoke.spec.ts` focus check: stays in chapter 06 (user decision, 2026-12-03).

## Definition of done

- Common DoD of chapter 01.
- Lint, typecheck, Jest and Playwright (5 projects) green; Jest exits without the
  "worker failed to exit gracefully" warning, or the cause is documented.
- No behaviour change visible to the user except: resend confirmation announced on Sign-up,
  logout no longer hangs, verify-email outcome not shown after leaving mid-request.

## Shared conventions

- i18n: no new keys expected. If one is needed, use the existing namespace and key family
  (`auth.register.*`, `auth.verify.*`, `auth.login.*`, `logout.*`), IT and EN together.
- testIDs: keep the existing ones (`login-cooldown`, `register-resend-error`,
  `register-resend-cooldown`, …). A new live region gets `<screen>-resend-status`.
- Error mapping and rate limit: `docs/architecture.md`, Error handling (stable `role=alert`
  said once, separate non-live countdown, action disabled until it elapses, success in an
  always-mounted polite live region, synchronous in-flight guard).
- Rate-limit helpers: `src/features/auth/rateLimit.ts` (`parseRetryAfter`, `problemCode`,
  `fieldErrors`, `useCooldown`).
- Test helpers to reuse: `src/test/` (`server`, `http`, `renderWithTheme`,
  `sessionHandlers`, plus what task 02b-02 moves there). Elements by role and name,
  containers by testID, `within` to scope; never copy or layout.

## Order

01 (devops, lint) first. Then 02 (test helpers) before 03, 04, 05 because they reuse the
helpers. 06 (devops) can run after 01 in parallel with 03–05 (no shared files).
