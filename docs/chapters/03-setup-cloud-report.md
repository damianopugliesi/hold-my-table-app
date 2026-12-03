# Chapter 03 setup: cloud session report

- Date: 2026-12-03
- Branch: `chapter/03-setup` (from `e2926c0`, plan), pushed; no PR opened.
- Session: cloud, lead plus project agents (devops, test-engineer, frontend-dev, reviewer).
- Final state: lint 0 errors (2 pre-existing warnings in `src/i18n` tests), typecheck clean,
  Jest 79 suites / 1391 tests green (with `--forceExit`, see Process problems).

## Cloud rules applied

From the user, relayed by the local lead session during the run:

- Backend checks and the seed script run: "blocked (cloud)" without attempts.
- Playwright: only installed browsers, no downloads, symlinks or path workarounds. The
  container has Chromium build 1243, Playwright 1.65.2 expects 1255, so **no Playwright
  project ran on chapter code**. Before the rule arrived the lead ran chromium + android once
  on the unchanged baseline (58/58) through a symlinked browsers path; that path was then
  dropped.
- Other tooling problems: one attempt, then blocked.

## Tasks

| Task | Result | Reviewer rounds | Jest at approval |
|------|--------|-----------------|------------------|
| 01 devops font + seed | done | 2 (1 rejection) | 727 |
| 02 Icon wrapper + shell | done | 1 | 740 |
| 03 shared setup UI | done | 2 (1 rejection) | 706 (targeted; floor tests in progress) |
| 04 onboarding + settings index | done | 1 | 285 (targeted) |
| 05 restaurant + rules | done | 1 | 455 of 457 targeted (2 = 07 route cases not yet implemented) |
| 06 Sala | done | 1 | 1038 full |
| 07 weekly shifts | done | 2 (1 rejection) | 1363 full |
| 08 auth icons + fix-ups | done | 1 | 1391 full |
| 08b shared API problem error (split from 08) | done | 1 | 1391 full |

No task reached two rejections.

### 01 Material Symbols font and seed script (devops)

- Rejection 1: `scripts/seed-local.sh` password generation (`tr </dev/urandom | head`) exits
  141 under `set -euo pipefail` (SIGPIPE), so the script would abort before creating anything.
  Fixed with a finite `head -c 9 /dev/urandom | od` read.
- Non-blocking notes (unverifiable here): dinner shift limited to Sala, whole-body PUTs,
  Mailpit link format.
- Deviations: glyph map generated from the TTF (package ships none) by a Python script that
  needs `fonttools` (not a project dependency); lock diff kept to the new package only.
- Seed assumptions to confirm locally: dinner ROLLING Tue–Sun on Sala only, aperitivo ROLLING
  17:30–18:30 on an OUTDOOR "Aperitivo" area, durations 105/120/75 min, ISO `dayOfWeek`.
- Blocked: seed script never run (two consecutive runs AC unverified); Playwright.

### 02 Icon wrapper and shell icons

- Test changes: test-engineer rewrote the "uses the MaterialIcons glyph" test in
  `TabBar.test.tsx` and `Sidebar.test.tsx` (the MaterialIcons mock no longer applied), by lead
  decision.
- Non-blocking notes fixed in the task: `Icon` size defaults to `sizes.iconMd`; blank line in
  `navItems.ts`.
- Commit slip (lead): `Icon.tsx` landed in the `test:` commit `8da8746` instead of the `feat:`
  one; not rewritten because already pushed.
- Blocked: web check at 375/1280 px light/dark (no tofu check); Playwright. `expo export
  --platform web` confirmed the TTF is bundled.

### 03 useRole, FormSheet, SegmentedControl

- Rejection 1: (a) `SegmentedControl` had `accessible` on the radiogroup container, which on
  iOS/Android merges the radios into one element; it was forced by a test querying the group by
  role, so the test-engineer changed that query to a testID and asserts `accessible !== true`;
  (b) one Esc press called `onClose` twice in a browser (root `onKeyDown` plus document
  listener); test added for exactly one call, root handler removed.
- Non-blocking notes fixed in the task: scrim not an accessibility element, formatting.
- Notes kept: TalkBack ignores `accessibilityViewIsModal` (scrim reachable on Android); the
  web dialog panel keeps `accessible` (web only). The progress line still quotes the pre-03-06
  Jest count (782).
- Blocked: backend (`GET /me` shape), web check incl. keyboard Tab/Esc, Playwright.

### 04 Onboarding, publish, redirect, settings index

- Test changes: 4 `toHaveTextContent("string")` assertions on multi-text containers could not
  pass (RNTL 14 exact match); frontend-dev stopped, test-engineer added `{ exact: false }`
  (plus a fifth one for the same reason).
- Non-blocking notes: duplicated error class → 08b; offline wording of
  `useOnboardingNavigation` → 08 (doc); e2e import order → 08; `accessible` on the alert View
  accepted; offline-with-no-data shows only the banner (check during the web check).
- Deviations: hook in an inner `SignedInShell` so nothing is fetched while signed out; e2e mock
  default is a published restaurant; `mockMe()` now also answers the onboarding checklist.
- Blocked: backend check (incl. the real code for publish on an unverified account),
  Playwright (`e2e/onboarding.spec.ts` only parses), web check.

### 05 Restaurant essentials and confirmation mode

- Rules saves with "Salva modifiche" / "Annulla" shown only while dirty (from the design).
- Non-blocking notes: hard-coded "–" → 08 (fixed); comment on "non-problem error means
  offline" → JSDoc of the shared module in 08b; prettier formatting → not done (see Open);
  cross-feature import of the error class from `@/features/floor/api` → partly 08b.
- Deviations: `useRestaurant(enabled)` with 60 s staleTime and the screen waits for the role
  (avoids a second `GET /restaurant`); network errors wrapped in a plain `Error`.
- Blocked: backend (stale-version 409 by curl, profile step turning true), Playwright, web
  check.

### 06 Sala

- Test changes: test-engineer fixed 8 tests after frontend-dev's report: 6 exact
  `toHaveTextContent` on rows (+ a missing `waitFor`), 2 conflict tests that expected the
  intercepted 409 PATCH to be recorded; `intercept` gained an opt-in `{ record: true }`.
- Deviations accepted by the reviewer: refused deletes (`AREA_IN_USE`,
  `TABLE_HAS_FUTURE_RESERVATIONS`) close the sheet and show a screen-level alert (shaped by the
  modal sheet hiding the screen from test queries); offline banner inside the sheet;
  mutations settle after the list refetch; lists wait for the session (`enabled`); inline row
  menu; table area and kind read-only in edit (not in `PatchTableRequest`); single grouped
  list instead of the desktop two-column layout; delete confirmations live in the form files
  (4-file budget).
- Non-blocking notes: limits duplicated between schema and i18n `max` (open); literal
  `maxWidth: 960` → 08 (fixed); `opacity: 0.6` (not found at fix-up time); formatting (open);
  `maxPartySize` cannot be cleared by PATCH (contract).
- Blocked: backend check (shared counter, area delete codes, duplicate label), Playwright,
  web check, focus return on web.

### 07 Weekly shifts

- Lead decisions on test-engineer choices: start and last seating required in both modes;
  FIXED seatings entered with an input + add button; edit days single-choice; duplicate
  seatings rejected.
- Test changes: 2 tests fixed after frontend-dev's report: PATCH expected `areaId`, which
  `PatchShiftRequest` does not have (contract wins: area read-only in edit); list queried
  behind the modal sheet (`includeHiddenElements`).
- Rejection 1: form not on react-hook-form + zod (chapter convention) and hard-coded
  `maxWidth: 960`. Fixed: RHF with `zodResolver`; new token `contentMaxWidth: 960`
  (`src/theme/tokens.ts`, `docs/design/tokens.md`), so the task touched 5 source files plus
  the tokens doc. Two one-file notes fixed too (failed days grouped by reason, all-failed
  names the days).
- Deviations: create 404 keeps the sheet; time fields insert the colon while typing; FIXED
  rows joined with ", "; custom vertical area radiogroup.
- Blocked: backend check (SHIFT_OVERLAP, SEATINGS_OVERLAP, stale version), Playwright, web
  check.

### 08 Auth icons and fix-ups, 08b shared API problem error

- 08: Login and Sign-up on `Icon` (no `MaterialIcons` left outside tests), FloorScreen width
  token, empty value from i18n, onboarding offline wording in `architecture.md`, e2e import
  order. Blocked: web check of the icons, Playwright.
- 08b (split by the lead to stay within 4 source files): `src/features/setup/apiProblem.ts`
  is the only API error class; floor and onboarding re-export it. Deviation:
  `OnboardingScreen.tsx` touched (4th file, class import).

## Review fix-ups added to task 08

| Item | From | Where |
|------|------|-------|
| FloorScreen `maxWidth: 960` → `sizes.contentMaxWidth` | 06 | 08, done |
| RestaurantScreen "–" → `settings.restaurant.emptyValue` | 05 | 08, done |
| `useOnboardingNavigation` offline wording | 04 | 08, done (doc) |
| e2e onboarding import order | 04 | 08, done |
| One shared API problem error | 04, 05, 06 | 08b, done |
| "Non-problem error = offline" comment | 05 | 08b JSDoc, done |
| Settings files still import the error from `@/features/floor/api` | 05 | open (6 files, next chapter) |
| Floor limits duplicated in schema and i18n `max` | 06 | open |
| Prettier formatting of floor and settings files | 03, 05, 06 | open (not enforced by lint) |

## Dependencies added

- `@expo-google-fonts/material-symbols-outlined` 0.4.67 (task 01): MIT AND Apache-2.0,
  18.9 MB unpacked, only the 976 KB 400Regular TTF bundled; published 2026-11-25.
  `npm audit --audit-level=high` passes.

## Open questions for the user

1. Design glyph `nights_stay` (`stitch_design/calendario*`) does not exist in Material
   Symbols Outlined; the glyph test uses `bedtime` as stand-in.
2. Seed script choices (task 01 section above).
3. Open fix-ups in the table above: plan them in the next chapter or a tech-debt chapter?

## Backend contract doubts to check locally

- `POST /restaurant/publish` with an unverified e-mail: E1-2 says `403 EMAIL_NOT_VERIFIED`,
  not in the contract.
- `DELETE /areas/{id}` with tables: contract says `AREA_IN_USE` for tables or shifts, story
  E3-1 says future reservations; record the real code.
- Duplicate table `label` and a counter table in a non-COUNTER area: behaviour not in the
  contract.
- `PatchShiftRequest` has no `areaId` (a shift cannot move area); `PatchTableRequest` has no
  `areaId` / `kind`.
- PATCH cannot clear optional values (`maxPartySize`, shift `durationMin`, `maxCovers`).
- Seed: Mailpit link format (`/verify-email?token=`), whole-body PUT of booking settings,
  `SHIFT_OVERLAP` across different areas on the same day.

## Not done here (for the local session)

- Seed script runs (twice), every task's backend check, the chapter backend QA pass.
- Playwright on all 5 projects (including the new `e2e/onboarding.spec.ts`).
- Web check at 375 and 1280 px, light and dark, of every screen; keyboard and focus checks;
  no screenshots exist from this session.
- `/close-chapter` (skills not available in the cloud); CI on the chapter PR.

## Process problems

- Most rework came from tests that could not pass, written before any implementation
  existed: exact `toHaveTextContent` on multi-text containers (04, 06), queries blocked by the
  modal `FormSheet` (06, 07), a role query that forced `accessible` on a container (03), a
  request the helper did not record (06), a field outside the contract (07). Frontend-dev
  stopped and reported each time as instructed. Suggest adding the first three to the
  test-engineer known traps.
- Parallel tasks share `docs/progress.md`, `docs/architecture.md` and `src/test/` helpers;
  the lead serialised the doc writes by telling one agent to hold its lines, and helper edits
  crossed tasks (03-06 and 03-04 test helpers landed in each other's commits).
- `npm test` may not exit by itself here (open handle); runs used `npx jest --forceExit`.
  For devops.
- Peer messages from the local lead session could not be answered from the cloud (no trust
  for that session); the rules were applied without a reply.
