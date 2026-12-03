# Task 03-11: Automated checks for rules now written in the agents (devops)

- Chapter: 03-setup
- Owner: devops
- Status: blocked: test-engineer (floor/api.test.tsx and onboarding/api.test.tsx: `mutations` without `gcTime: Infinity`)
- Design: none
- Patterns to reuse: `eslint.config.js` (flat config on `eslint-config-expo`),
  `.github/workflows/ci.yml`

## Goal

Turn the prose rules of the agents into checks that fail lint or CI, so the agent files can
be slimmed (task 03-12).

## Files to create or change

1. **Formatting.** Prettier as a dev dependency (flag it in the report: version, licence),
   `.prettierrc` chosen to change as few lines as possible against the current code
   (measure the main options, report the diff size of each), `.prettierignore`
   (`src/api/`, generated glyph map, build and report folders, `.claude/`). Scripts
   `format` (write) and `format:check`; `npm run lint` runs ESLint and `format:check`.
   The whole-repo formatting goes in **its own commit** (`style: format with Prettier`)
   with nothing else in it; Jest and Playwright green after it.
2. **Style literals** (`eslint.config.js`, files under `src/` and `app/`, tests excluded):
   error on number literals for sizes, spacing, radius, font, opacity and width/height keys
   in style objects, and on colour literals (`#…`, `rgb(`, named colours). Allowed: `0`,
   `borderWidth: 1` and `StyleSheet.hairlineWidth` (tokens doc: 1 px borders), percentages
   and `flex` values. Use core `no-restricted-syntax` selectors if they are enough, no
   new plugin without flagging it. Today the tree has no other violation: if the rule finds
   one, list it in the report, do not fix app code.
3. **Feature boundaries** (`eslint.config.js`): `ApiProblemError`, `isNetworkError`,
   `traceIdOf` may be imported only from `@/features/setup/apiProblem`
   (`no-restricted-imports` with `importNames`, or `import/no-restricted-paths`). A
   feature may import another feature's `api.ts`, `auth/*` hooks and `setup/*`; propose in
   the report whether a stricter zone rule is worth it.
4. **Jest exits cleanly.** Find the open handle behind "A worker process has failed to exit
   gracefully" (it came back in chapter 03; `--detectOpenHandles`). If it is in config or
   `src/test/` setup files, fix it; if it is in a test file, name the file and the handle in
   the report (test-engineer fixes it). Then CI fails when the Jest output contains that
   warning (a wrapper script in `scripts/` used by `npm test` or a CI step, your choice;
   `--forceExit` is never added).
5. `docs/architecture.md` (Infrastructure): the checks and how to run them.

## Acceptance criteria

- `npm run lint` fails on: an unformatted file, `padding: 12` in a style, `color: "#fff"`,
  `import { ApiProblemError } from "@/features/floor/api"` (prove each with a throwaway
  change, reverted, listed in the report).
- `npm run lint`, typecheck, Jest, Playwright green on the branch; `npm test` exits by
  itself with no worker warning, or the remaining leak is named for test-engineer.
- CI runs the same lint and fails on the Jest warning.
- Commits: `chore:` for config and scripts, `style:` for formatting only.
- One line in `docs/progress.md`.

## Backend check

None.

## Out of scope

Git hooks (husky, lint-staged), app code fixes.

## Dependencies

03-09, 03-10 (otherwise the import rule fails lint).
