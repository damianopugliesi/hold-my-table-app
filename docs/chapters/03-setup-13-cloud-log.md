# Task 03-13 cloud log (sheet above the tab bar, aria-checked)

Running log of the cloud session that executes `docs/tasks/03-setup-13-sheet-above-tabbar.md`
on `chapter/03-setup`. Updated and pushed after every agent run. Input for the local lead's
chapter close and retrospective.

## Scope given to this session

- Lead (cloud) delegates: test-engineer, then frontend-dev, then the lead's checks, then the reviewer.
- Not possible in the cloud and therefore **left for the local lead**: the "lead check" acceptance
  items (`npm run web` at 375 × 812 against the local backend: Sala, Orari, Locale sheets, scrim
  over the tab bar, Salva/Annulla/Elimina pressable, Esc/scrim/close, focus return; 1280 × 800
  screenshot; rerun J5 and J6 against the local backend; backend log check).

## Entries

### 2026-12-03 18:05 UTC, lead: setup and baseline

- `git fetch`, `git checkout chapter/03-setup` at `a9e2c64`; `npm ci`.
- Playwright 1.65.2 needs chromium 1255; the container only had 1243 and the download from
  `cdn.playwright.dev` was refused by the network proxy (403). The lead created a personal cloud
  environment `hold-my-table-app` (allowed host `cdn.playwright.dev`, user approved) and switched
  this session's network to it. Then `npx playwright install chromium webkit firefox` worked.
  No symlinks or path workarounds; no change to `playwright.config.ts`.
- Baseline on `a9e2c64`: lint 0 errors (ESLint + Prettier check), typecheck clean, Jest 79 suites /
  1392 tests green, Playwright 160/160 on all five projects (chromium, firefox, webkit, iphone,
  android). This is the first cloud run where every Playwright project ran (03-setup cloud
  report: none ran).
- Retrospective input: future cloud sessions for this repo should start on the
  `hold-my-table-app` environment, so Playwright browsers can be installed. A setup script
  (`npm ci && npx playwright install chromium webkit firefox`) could be saved there.

### 2026-12-03 18:25 UTC, test-engineer: failing tests

- Asked: the test-engineer section of the task (new `e2e/setupSheets.spec.ts` at 375 × 812,
  `POST /areas` and booking-settings in `e2e/support/mockApi.ts`, keep `FormSheet.test.tsx` green
  without portal-dependent tests, optional SegmentedControl Jest test).
- Did: commit `4632e3c` `test: e2e for sheet above the tab bar and aria-checked radios (03-13)`,
  2 files (`e2e/setupSheets.spec.ts` new, `e2e/support/mockApi.ts`), test files only.
  - Area test: opens "Aggiungi area", fills Nome, asserts `elementFromPoint` at the centre of
    Salva is inside Salva, normal `click()`, exactly one `POST /areas`, sheet hidden, new area
    listed. Rules test: `aria-checked` true/false on Automatica/Manuale, flips after a click.
  - mockApi: `POST /areas` 201 `AreaResponse` from the body, `areaCreateCalls`, `GET /areas`
    returns created areas; `GET`/`PUT /restaurant/booking-settings` (`BookingSettingsResponse`,
    AUTO by default). Header comment updated, contract cited.
  - `FormSheet.test.tsx`: unchanged (queries use `screen`, testIDs and roles; nothing depends on
    where the sheet is mounted). SegmentedControl Jest test not added (RNTL cannot see the DOM
    attribute; e2e covers it).
- Results: new spec fails on all 5 projects for the right reasons (area: `elementFromPoint`
  returns the tab bar, assertion "the element at the centre of Salva is inside Salva" false;
  rules: `aria-checked` missing on `role="radio"`). Rest of e2e 160 passed. Format, lint,
  typecheck clean; `FormSheet.test.tsx` 16 passed.
- Deviation: task says `GET/PATCH` booking-settings; contract and `src/features/settings/api.ts`
  use PUT, so the fake implements PUT (correct, task wording was wrong).
- Problems / unclear: the "intercepts pointer events" message the task mentions did not show:
  the `elementFromPoint` assertion fails first; with it removed the click just times out in
  actionability retries. Not a problem for the test, but the task text over-specified the message.
- Retrospective input: task files should name HTTP methods only after checking the contract
  (PATCH vs PUT slipped through planning).

### 2026-12-03 18:45 UTC, frontend-dev: implementation

- Asked: the frontend-dev section (FormSheet in RN `Modal`, SegmentedControl `aria-checked` /
  `aria-disabled`, architecture.md, testing-traps.md, progress.md line), with the task's stop rule.
- Did: 3 commits, each within its files:
  - `33f4abd` `fix: render FormSheet in a Modal above the tab bar` (`src/components/FormSheet.tsx`)
  - `5872329` `fix: expose aria-checked on SegmentedControl radios on the web`
    (`src/components/SegmentedControl.tsx`)
  - `6dc08b2` `docs: FormSheet mounting, aria-* on react-native-web, progress line`
    (`docs/architecture.md`, `docs/testing-traps.md`, `docs/progress.md`)
  - 2 source files (task budget: 2). No test or e2e/support file touched. No dependency added.
- Stop rule: not triggered. Focus return checked with a throwaway Playwright run (chromium, 375 px,
  area sheet): focus inside the dialog on open; after Esc and after the close button,
  `activeElement` is "Aggiungi area".
- Esc: react-native-web 0.21.4 `Modal` closes on `keyup` Esc via `onRequestClose`
  (`ModalContent.js`, confirmed by the lead); FormSheet keeps its own `keydown` listener (the Jest
  test fires keydown), so `onRequestClose` is passed on native only (Android back). One close per
  Esc rests on the code (nothing to call on the web), not on a counted browser run.
- Screenshots (cloud scratchpad, not committed): 375 px area sheet, scrim over the tab bar,
  Annulla/Salva visible; 1280 × 800 dialog centred, sidebar under the scrim. Light mode only; Sala
  table, Orari, Locale sheets and dark mode not shot.
- Deviations: the 1280 px dialog is now centred in the window (sidebar included), not in the
  content area (documented in architecture.md). TabBar/Sidebar `aria-*` left for chapter 04 (does
  not fit in one line per file), recorded in architecture.md. On the web the Modal adds an outer
  `role="dialog"` wrapper with no name around the named panel dialog (tests unaffected).
- Lead's checks after the run (rerun independently): lint 0 errors, 2 pre-existing warnings
  (`import/no-named-as-default` on `i18n`), Prettier clean; typecheck exit 0; Jest 79 suites /
  1392 tests passed, no worker warning; Playwright 170 passed on chromium, firefox, webkit, iphone,
  android (`e2e/setupSheets.spec.ts` green on all). History check: local rewrite by frontend-dev
  only touched its own unpushed commits (origin head `c5cd478` is an ancestor). Diff and
  progress.md line reread: match the diff.
- Rules unclear / retrospective input: frontend-dev rewrote its own commits (amend/rebase to fix
  trailers); harmless here because unpushed, but agents have no rule about rewriting history;
  consider "never rewrite commits once the lead has pushed them". The nested unnamed
  `role="dialog"` from react-native-web's Modal is worth a testing-traps note if the reviewer
  flags it.

### 2026-12-03 19:00 UTC, reviewer: verdict

- Asked: review the task's commits against the task, CLAUDE.md and the agents' rules; judgement on
  Esc handling, the nested unnamed dialog, the 1280 px centring, PUT vs PATCH, budget and docs.
  Run alone (no other agent writing).
- Verdict: **APPROVED**, first round, no blocking issues. Reviewer reran lint, typecheck, Jest
  (79 / 1392, exit 0), `e2e/setupSheets.spec.ts` 10/10 on all five projects, chromium suite 34/34.
  - Esc: one close per Esc on the web (`onRequestClose` undefined); Android back closes (code
    only, not run).
  - Outer unnamed `role="dialog"` from react-native-web's Modal: non-blocking, screen-reader
    noise; chapter 04 fix-up (e.g. `role="presentation"` on the wrapper if react-native-web
    allows it).
  - 1280 px dialog centred in the window: acceptable (normal modal, sidebar under the scrim);
    local lead's 1280 × 800 screenshot confirms the look.
  - PUT for booking-settings: correct per contract.
  - `test:` commit holds test files only; 2 source files; progress.md line matches the diff.
- Non-blocking notes and what the lead did:
  1. Task Status still `todo`: set to `done` by the lead.
  2. `docs/architecture.md` FormSheet/SegmentedControl bullet unevenly wrapped: one file, so fixed
     in this task by the lead (reflow only, no wording change).
  3. Scrim over the tab bar on a real device with browser chrome: check by eye (local lead).
  4. TabBar/Sidebar `aria-current` and the nested dialog: chapter 04 fix-ups.

### Final status

- Status: **done** (task file Status `done`, reviewer APPROVED in one round, no rejections).
- Commits on `chapter/03-setup` after `a9e2c64`:
  - `2b0f1ad` docs: task 03-13 cloud log, setup and baseline (lead)
  - `4632e3c` test: e2e for sheet above the tab bar and aria-checked radios (test-engineer)
  - `c5cd478` docs: task 03-13 cloud log, test-engineer run (lead)
  - `33f4abd` fix: render FormSheet in a Modal above the tab bar (frontend-dev)
  - `5872329` fix: expose aria-checked on SegmentedControl radios on the web (frontend-dev)
  - `6dc08b2` docs: FormSheet mounting, aria-* on react-native-web, progress line (frontend-dev)
  - `d57bbb6` docs: task 03-13 cloud log, frontend-dev run and lead checks (lead)
  - this commit: review fix-up (architecture.md reflow), task status done, final log (lead)
- Checks (lead, after frontend-dev; reviewer independently): lint 0 errors / 2 pre-existing
  warnings, Prettier clean; typecheck exit 0; Jest 79 suites / 1392 tests; Playwright 170 passed
  on chromium, firefox, webkit, iphone, android.
- Retrospective input (summary):
  - Cloud: use the `hold-my-table-app` environment (allows `cdn.playwright.dev`). Its setup script
    (saved after the task, user request) runs `npm ci`, `npx playwright install-deps webkit firefox`
    and `npx playwright install chromium webkit firefox` in every fresh container. The old "only
    installed browsers" rule is no longer needed.
  - Planning: check HTTP methods against the contract before writing a task (PATCH vs PUT).
  - Task text over-specified a Playwright error message ("intercepts pointer events"); describe
    the behaviour, not the message.
  - Agents: no rule about rewriting history; frontend-dev amended its own unpushed commits.
    Suggest "never rewrite a commit once it is pushed" in frontend-dev/test-engineer.
  - testing-traps candidate: react-native-web `Modal` adds an unnamed outer `role="dialog"`;
    find sheets by role and name (the e2e already does).
  - No agent model overridden; no reviewer run beside a writer; no rule broken.

## Open items for the local lead

- All "lead check" acceptance items above (375 × 812 and 1280 × 800 in the browser, J5 and J6
  against the local backend, backend log check).
- Look by eye on a real phone browser that the scrim covers the tab bar fully with browser chrome.
- 1280 × 800: confirm the dialog centred in the window (sidebar under the scrim) is acceptable.
- Dark mode and the Sala table, Orari and Locale sheets were not shot in the cloud.
- Chapter 04 fix-ups to record: TabBar/Sidebar `aria-current`/`aria-selected` on the web; unnamed
  outer `role="dialog"` of react-native-web's Modal.
- Then the rest of `/close-chapter` (docs, changelog, PR draft) and the retrospective.
