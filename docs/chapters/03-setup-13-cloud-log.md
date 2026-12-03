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

## Open items for the local lead

- All "lead check" acceptance items above (375 × 812 and 1280 × 800 in the browser, J5 and J6
  against the local backend, backend log check).
