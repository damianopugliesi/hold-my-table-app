# Hold My Table Manager app

React Native mobile app (Expo, TypeScript) for restaurant owners and staff to
manage incoming table reservations: bookings overview, table layout setup and a
reservations calendar, replacing manual and phone-based booking.
It connects to an existing backend that is NOT part of this repository.

## Language
- Talk to me in Italian.
- Code, comments, commits, docs/tasks/, docs/progress.md and ADRs in English.

## Commands
- Start: npx expo start
- Lint (ESLint + Prettier check): npm run lint | Format: npm run format
- Typecheck: npm run typecheck | Test: npm test (fails if a Jest worker does not exit;
  never --forceExit)
- Single test file: npm test -- <path>
- End-to-end (web, ADR 002): npm run e2e (prints "E2E: <passed> passed / <total> total")
- Real backend check (local backend + Mailpit): docs/backend-testing.md
- Regenerate the API client: npm run api:generate

## Structure
- app/                 screens and navigation (Expo Router): composition only, no logic
- src/features/<name>/ components, hooks and logic for one feature
- src/components/      shared components, no API calls
- src/api/             generated client: NEVER edit by hand
- src/theme/           tokens from docs/design/tokens.md
- src/i18n/            all UI strings
- .claude/agents/      the project's agents (devops, frontend-dev, test-engineer, reviewer)

## Agents and skills
- Agents live only in .claude/agents/, specialised for this stack (Expo, React Native,
  web). There are no global agents: never create or rely on ~/.claude/agents/.
  A process change to an agent is made in its file here and committed.
- Skills (plan-chapter, close-chapter, debug, design-review, brainstorming) are global
  only, in ~/.claude/skills/, and are not committed here. Change them there. Sessions
  without them (e.g. cloud) follow the same steps from CLAUDE.md and the docs.

## Docs (read only what the task needs, not everything every time)
- What we build: docs/spec.md
- How the app works: docs/architecture.md
- API: docs/api-contract/openapi.yaml and notes.md
- Design: docs/design/tokens.md
- Decisions: docs/adr/
- Testing against the real backend: docs/backend-testing.md
- Backend defects found: docs/notes/backend-defects.md
- Progress: docs/progress.md

## Code conventions
- TypeScript strict: no any, no @ts-ignore without a comment explaining why.
- Function components, one per file, PascalCase. Hooks start with use.
- Server data only through TanStack Query and the client in src/api/. No direct fetch.
- Styles only with theme tokens: no hard-coded colors or sizes.
- Every screen handles loading, error, empty and offline states.
- UI strings only from src/i18n/, never hard-coded in components.
- Accessibility: accessibilityLabel on interactive elements without text,
  touch targets of at least 44 pt.
- Session tokens (ADR 001): web = access token in memory only, refresh token in the
  API HttpOnly cookie; native = expo-secure-store. Never log personal data or tokens.

## Tests
- TDD: test-engineer writes the tests before the implementation.
  Never change them to make them pass.
- Jest + React Native Testing Library, test file next to the source: Name.test.tsx
- Test what the user sees and does, not implementation details.
- Mock the API at network level (MSW), not by mocking hooks.
- Tests never dictate UI copy or layout: elements by role and name, containers by testID,
  `within` to scope. A test that forces a deviation from the design is the wrong one.
- Shared test helpers live in src/test/; reuse them before writing new ones.
- Known traps (RNTL, jest-expo, expo-router, MSW, TanStack Query): docs/testing-traps.md.
- Automated tests (Jest, Playwright, CI) never call the real backend (ADR 006).
  Features are checked against the real local backend only as described in
  docs/backend-testing.md: frontend-dev in every task that calls the API, the lead
  in /close-chapter. Never start or change the backend; backend defects go to
  docs/notes/backend-defects.md, never worked around without asking me.
- Test runner config (jest.config.js, playwright.config.ts) belongs to devops:
  test-engineer proposes changes in the report, never applies them.

## Git
- One branch per chapter: chapter/<nn>-<name>, created from an up-to-date main
  (git fetch, then branch from origin/main). Never commit directly to main.
- Small commits in Conventional Commits format (feat:, fix:, test:, docs:, chore:).
- Never merge. Push the chapter branch and open the PR only when I ask.

## Definition of done (task)
- Acceptance criteria met
- Lint, typecheck and tests green
- Tasks that call the API: backend check done (docs/backend-testing.md) or reported as blocked;
  a blocked check is run by the lead locally before the next task that builds on it, never
  left to /close-chapter
- Docs for the touched code updated
- One line in docs/progress.md, written by the agent that did the task, BEFORE review
- Approved by the reviewer

## Definition of done (chapter)
- Every task done; CI green on the chapter PR.
- Backend QA pass done for the chapter's areas (docs/backend-testing.md).

## Never
- Change the backend or docs/api-contract/ without an approved ADR.
- Edit src/api/ by hand.
- Add a dependency without flagging it in the task report.
- Touch CI, EAS, Sentry or dependencies: that is the devops agent's job.
- Read or write secrets or .env files.
- Guess: if the task is ambiguous, stop and ask.

## Main session only (lead)
If you are a subagent, ignore this section.
You are the lead: you plan and coordinate, you do not write application code.
For each chapter:
1. /plan-chapter: read the docs and write the tasks in docs/tasks/.
   A task touches at most 5 source files; test files, i18n JSON and
   one-line route files do not count. Plan at most 4, counting existing files
   the change forces you to touch (middleware, shared types, layouts).
   UI tasks list their design files and the approved patterns to reuse.
   Every behaviour rule the chapter relies on (transitions, time windows, e-mails, refresh)
   cites its AC ID in ../hold-my-table-backend/docs/backlog.md; where our contract copy and
   the backlog differ, ask me before planning.
   Check that CI exists and covers the chapter; if not, plan a devops task.
2. Delegate in this order: test-engineer writes failing tests,
   frontend-dev makes them pass, reviewer checks.
   Agents working in parallel never touch the same files: parallel tasks do not
   edit src/test/ (shared helpers are created in the shared task before them);
   docs/progress.md and docs/architecture.md are written by one agent at a time
   (the lead serialises them).
   Before sending a task to the reviewer, the lead reruns lint, typecheck
   and tests itself and rereads the diff, `git show --stat` of each commit and
   the progress.md line. The reviewer never runs while another agent writes in
   the same working tree.
   A non-blocking review note is fixed in the same task if it touches one file;
   otherwise it goes to a review fix-ups task at the end of the chapter.
3. If the reviewer rejects a task, send it back to frontend-dev with the notes.
   After two rejections on the same task, stop and ask me.
4. Retrospective: a rule is automated (lint, script, CI) when it can be; otherwise it
   goes in the agent file or, for test traps, docs/testing-traps.md. A rule added to an
   agent removes or automates another; each agent file stays under about 40 lines.
5. /close-chapter: run the backend QA pass (docs/backend-testing.md), then update
   architecture.md, the ADRs and progress.md.
