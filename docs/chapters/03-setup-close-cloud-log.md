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

### 2026-12-03, step 4: ADRs

- Read ADR 000–006, the task files 03-01…03-13, the 03-13 cloud log and the code each
  decision points to (`FormSheet.tsx`, `SegmentedControl.tsx`, `ShiftForm.tsx`,
  `setup/apiProblem.ts`, `eslint.config.js`, `scripts/test.sh`, `ci.yml`).
- Written (same format as 000-template: Date, Status, Context, Decision, Consequences):
  - **ADR 007 FormSheet rendered in a React Native Modal** (03-13): cause of A-1, options
    (z-index in AppShell, portal library, `Modal`), Esc handled once (`onRequestClose`
    native only), dialog centred in the window, e2e guard; consequences: unnamed outer
    dialog, native `Modal` not run on a device.
  - **ADR 008 `aria-*` props for states on react-native-web** (03-13 and fix-up `00e9881`):
    web-only typed `aria-*` next to `accessibilityState`, asserted in Playwright; TabBar /
    Sidebar left for chapter 04.
  - **ADR 009 One shared API problem error for the setup features** (08b, 09, 10, 10b, 11):
    one module, non-`ApiProblemError` = network failure, only import source enforced by lint.
  - **ADR 010 Jest must exit by itself, enforced by a wrapper script** (03-11): cause of the
    leak, `scripts/test.sh` instead of `--forceExit`, shellcheck in CI, `gcTime: Infinity`
    rule; consequence: the gate depends on Jest's warning text (recheck on Jest upgrades).
- ADR 004 amended in its Consequences only: Material Symbols switch done in chapter 03;
  point 2's `accessibilityState.selected` is not exposed on the web (ADR 008).
- Skipped, and why:
  - Material Symbols Outlined: already ADR 004 point 4 (amended 2026-12-03).
  - Prettier (`printWidth` 100) and the style-literal lint rules (03-11): tooling choices
    whose reason is the retrospective rule "automate first" already in CLAUDE.md; the options
    measured are in the 03-11 progress line and `architecture.md` describes the rules. The
    local lead may still want an ADR "agent prose rules become lint checks" if the
    retrospective sees it as an architecture decision.
  - Seed script, onboarding redirect only from `/`, multi-day shift create as sequential
    POSTs, PUT of the whole restaurant: design or contract consequences already in
    `architecture.md` and the task files, no alternative was weighed.
- Unclear: task 03-11 asked for `no-restricted-imports` with `importNames`; the code uses
  `no-restricted-syntax` selectors (also catches re-exports). ADR 009 and architecture.md
  describe what the code does.

### 2026-12-03, step 5: `docs/progress.md`

- One chapter line at the end, same shape as the chapter 01, 02 and 02b close lines (date |
  what | done | differences from plan, then technical debt in the last column).
- Content: tasks 01–13 and their outcome; checks (lint, typecheck, Jest 79 / 1392,
  Playwright 170 on 5 projects, from the 03-13 log); QA counts from
  `docs/chapters/03-setup-qa-report.md` (112 pass, 14 recorded, 0 fail; J1–J10; recheck after
  03-13); differences (08b, 09/10/10b, 11, 12, 13, DST to chapter 04, area 13 logs open);
  debt (BD-02…BD-07 with BD-02's open decision, A-3…A-7, TabBar/Sidebar `aria-current`,
  unnamed outer dialog, floor limits duplicated in schema and i18n, Locale without a design,
  native `Modal` not run on a device).
- Rejection counts (01, 03, 07 one each) come from `docs/chapters/03-setup-cloud-report.md`
  (tasks up to 08b) and the 03-13 log; the progress lines of 09–12 mention no rejection. If
  the local lead knows otherwise for 09–12, correct the line.
- Not added as a separate progress line for this cloud session: the chapter line already
  names the docs written here and this log.

### 2026-12-03, step 6: `CHANGELOG.md`

- The file exists (Keep a Changelog style, one entry per chapter under `[Unreleased]`, groups
  Added / Changed / Fixed, user-facing wording). Added "Chapter 03: Setup and publish
  (2026-12-03)" above chapter 02b, same style.
- Left out on purpose (not user-facing, as in earlier entries): the problem error refactor
  (03-08b…10b), slim agents (03-12); the ADRs and automated checks are listed, as chapter 01
  and 02 listed theirs.
- Date: the chapter file gives due date 2026-12-08; the entry uses the close date 2026-12-03.

### 2026-12-03, step 7: PR description draft

- `docs/chapters/03-setup-pr.md`: title proposal, what changes, how to test (prerequisites
  and preflight from `docs/backend-testing.md`, `scripts/seed-local.sh`, `npm run web`,
  eight steps at 375 px and 1280 px based on the QA journey J1–J9 and the 03-13 recheck,
  Expo Go as optional best effort), risks (native `Modal` not run on a device, BD-02
  cascade delete, open area 13 log check, BD-03, chapter 04 gaps, the large formatting
  commit). Ends with the requested `🤖 Generated with …` line. No PR template in `.github/`.
- Decisions and things the local lead should check before relaying it:
  - Expo Go: v1 is web only, native session storage (`expo-secure-store`, ADR 001) is not
    built and the phone cannot reach `localhost`, so the draft marks Expo Go as optional and
    names `EXPO_PUBLIC_API_BASE_URL=http://<Mac LAN address>:8080` (a shell variable, no
    `.env`). Not tried here (no device, no backend in the cloud).
  - A phone browser on the LAN address is refused by the backend's CORS (`local` profile
    allows only `http://localhost:5173`), so the draft says to use device emulation for
    375 px.
  - The session attribution line that cloud sessions normally add after the 🤖 line was not
    added: the task asked to end with the 🤖 line.
- ADR 008: one code span split across lines reworded (Prettier markdown check, below).

### Final status

- Steps 3–7 done. Only docs changed: `docs/architecture.md`, `docs/adr/004…010`,
  `docs/progress.md`, `CHANGELOG.md`, `docs/chapters/03-setup-pr.md`, this log. No
  application code, tests, config or `src/api/` touched; no PR opened, nothing merged.
- Checks (`npm ci` in the container):
  - `npm run lint`: 0 errors, the 2 pre-existing `import/no-named-as-default` warnings
    (`i18n`); `format:check` clean.
  - `npx prettier --check <touched docs>`: "All matched files use Prettier code style", but
    `.prettierignore` lists `*.md` and `docs/`, so the files were skipped, not checked.
    Run once more with `--ignore-path /dev/null` on the new files: ADR 007–010 and the PR
    draft pass (after the ADR 008 fix). `CHANGELOG.md` would gain blank lines after the
    "Added" / "Changed" / "Fixed" labels: left as is, to keep the style of the earlier
    entries. `architecture.md` and `progress.md` were never Prettier-formatted (ignored).
  - Typecheck, Jest and Playwright not rerun: no code changed since `ee8416e`, where the
    03-13 lead and reviewer ran them green.
- Commits on `chapter/03-setup` after `ee8416e` (all pushed):
  - `3873854` docs: architecture at the end of chapter 03
  - `27d7c46` docs: ADRs 007 to 010 from chapter 03, ADR 004 consequences
  - `0add8be` docs: chapter 03 summary in progress
  - `b99235b` docs: changelog entry for chapter 03
  - `08adc01` docs: chapter 03 PR description draft
  - this commit: docs: final close cloud log entry

## Open items for the local lead

- Relay `docs/chapters/03-setup-pr.md` to the user; the user opens the PR. Then CI green on
  the PR (chapter definition of done).
- BD-02 needs the user's decision (backend follows the contract, or contract and the area
  delete confirmation change); it decides whether A-7 is an app change in chapter 04.
- QA area 13 (backend logs) is still pending on the user's machine; update the QA report and
  the progress line when done.
- Check the chapter progress line: rejection counts for 09–12 (none recorded), and whether
  the local QA recheck also covered dark 375 / light 1280 (the QA report says not shot).
- Decide whether Prettier and the style-literal lint rules deserve their own ADR (skipped
  here, see step 4).
- Optional: a device run of the `Modal` sheet in Expo Go before native work starts (ADR 007).

## Retrospective input

- `.prettierignore` excludes all markdown and `docs/`: the "run prettier --check on the docs"
  instruction is a no-op. Either drop it from the close-chapter steps or decide to format
  docs (large one-off diff, tables would be realigned).
- `architecture.md` had two stale statements written by tasks earlier in the same chapter
  (`ApiProblemError` "imported from floor/api.ts", `ShiftForm` "plain useState"): the task
  that changes a fact (03-07 switch to react-hook-form, 03-09/10) did not update the earlier
  sentence. Reviewer could grep `architecture.md` for the names a task touches.
- Task 03-11 specified the lint mechanism (`no-restricted-imports`), devops chose
  `no-restricted-syntax`; fine, but task files should state the behaviour, not the
  mechanism (same lesson as the 03-13 Playwright message).
- `architecture.md` "i18n" section holds the shared and setup component descriptions; a
  "Shared components" section would be easier to find (not moved here: not stale).
- The progress line format makes chapter summaries very long single lines; a chapter file
  section or the QA report may be the better home for the debt list.
