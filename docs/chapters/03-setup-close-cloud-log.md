# Chapter 03 close, cloud log (steps 3–7 of /close-chapter)

Running log of the cloud session that writes the chapter 03 close documentation on
`chapter/03-setup` (from `ee8416e`). Docs only: no application code, tests, config or
`src/api/` touched. Updated, committed and pushed after every step. Input for the local lead,
who relays the PR draft to the user and runs the retrospective.

## Scope given to this session

- Steps 3–7 of `/close-chapter`: `docs/architecture.md`, ADRs, chapter summary in
  `docs/progress.md`, `CHANGELOG.md`, PR description draft `docs/chapters/03-setup-pr.md`.
- Steps 1, 2 and the backend QA pass were done locally (`docs/chapters/03-setup-qa-report.md`).
- No new branch, no PR, never merge.

## Entries

### 2026-12-03, step 3: `docs/architecture.md`

- Setup: `git fetch`, checkout `chapter/03-setup` at `ee8416e` (53 commits on top of
  `origin/main`; `origin/main` has no commit missing from the branch).
- Read the whole file against the code and the task files. Most of chapter 03 was already
  written by the tasks (Onboarding, Sala, Locale and Regole, Orari, setup building blocks,
  icons, automated checks of 03-11, Jest exit gate, FormSheet in `Modal`, `aria-*`). Changed
  only what was stale or missing:
  - Header: last update end of chapter 03; ADR 007–010 and `docs/testing-traps.md` in Related.
  - Folder tree: `src/features/setup/`, `FormSheet` and `SegmentedControl` in
    `src/components/`, `scripts/`.
  - "State at the end of chapter 02" → chapter 03 (which feature folders exist now).
  - Route tree note: which routes chapter 03 replaced, which are still placeholders
    (`index`, `reservations/new`, `reservations/[code]`; checked in `app/`).
  - Locale and Regole: `ApiProblemError` "imported from `floor/api.ts` until a shared one is
    extracted" was stale (03-09/10/10b) → from `@/features/setup/apiProblem`.
  - Orari: `ShiftForm` "plain `useState` and `shiftSchema.safeParse`" was stale: the code uses
    react-hook-form with `zodResolver(shiftSchema)` (as the 03-07 progress line says).
  - Building blocks: ShiftForm days and area radios also set `aria-checked` (03-13 fix-up
    `00e9881`); the unnamed outer `role="dialog"` of react-native-web's `Modal` noted as a
    chapter 04 fix-up; ADR 007 / 008 references.
  - Error handling: setup screens use `ApiProblemError`, any other error is a network failure,
    `429` on setup endpoints handled as unknown (chapter file "Shared conventions").
  - Infrastructure: `Scripts:` line (lint = ESLint + `format:check`, `format`, `test` =
    `scripts/test.sh`); the duplicated CI sub-bullet of 03-11 merged into the CI bullet
    (now lists the Prettier check, `shellcheck scripts/test.sh` and the Jest leak gate, in the
    order of `ci.yml`).
- Jest leak: no stale line left in `architecture.md`; commit `28aa316` had already replaced
  the old "leak still open" text with the cause and the gate. Only an ADR 010 reference added.
- Unclear: `.prettierignore` ignores `*.md` and `docs/`, so `npx prettier --check` on the docs
  this session touches reports them as ignored and checks nothing (see the final entry).
