# PR draft: Chapter 03, setup and publish

Draft of the pull request description for `chapter/03-setup` → `main`. The user opens the PR
when they decide; nothing below has been posted.

- Title: `Chapter 03: setup and publish (onboarding, Locale, Regole, Sala, Orari)`

---

## What changes

An owner can now set up a restaurant from an empty account and publish it:

- **Onboarding** (`/onboarding`): checklist (e-mail verified, profile, a table, a shift) with
  links to each step and "Pubblica il locale". While the restaurant is unpublished, `/` opens
  Onboarding and the shell shows an Onboarding tab; a failed publish lists the missing steps.
- **Settings** (`/settings`): section list (no top tab bar, design review B7).
  - **Locale** (`/settings/restaurant`): name, phone, address, city, postal code; whole
    `PUT /restaurant` with the cached `version`.
  - **Regole** (`/settings/rules`): automatic or manual confirmation.
  - **Orari** (`/settings/hours`): weekly shifts, ROLLING or FIXED seatings, duration,
    maximum covers, area, active; one create for several days, with a per-day outcome.
- **Sala** (`/layout`): areas and tables, shared omakase counter, delete confirmations,
  "Applica comunque" (`force=true`) when a change touches future reservations.
- Owner-only editing; other roles see every setup screen read-only.
- Shared building blocks: `FormSheet` (bottom sheet < 1024 px, centred dialog ≥ 1024 px,
  rendered in a React Native `Modal` so it covers the tab bar, ADR 007), `SegmentedControl`,
  `useRole`, `Icon` (Material Symbols Outlined, ADR 004), one API problem error in
  `src/features/setup/apiProblem.ts` (ADR 009). States a screen reader must hear are also
  passed as `aria-*` props on the web (ADR 008).
- Tooling: Prettier (`printWidth` 100) inside `npm run lint`; lint rules against style and
  colour literals and against importing the API error from anywhere but `setup/apiProblem`;
  `npm test` runs `scripts/test.sh`, which fails when Jest does not exit by itself (ADR 010);
  CI runs `shellcheck scripts/test.sh`. One commit (`style: format with Prettier`) only
  reformats the repository.
- Local seed script `scripts/seed-local.sh` (never in CI).
- Docs: `docs/architecture.md`, ADR 007–010, ADR 004 consequences, `docs/testing-traps.md`,
  slimmer agent files, QA report `docs/chapters/03-setup-qa-report.md`, backend defects
  BD-02…BD-07, `CHANGELOG.md`.
- New dependencies: `@expo-google-fonts/material-symbols-outlined` (font, MIT and Apache-2.0)
  and `prettier` (dev).

Checks on the branch: lint 0 errors, typecheck clean, Jest 79 suites / 1392 tests, Playwright
170 passed on chromium, firefox, webkit, iphone and android. CI must be green on this PR
(chapter definition of done).

## How to test

### Prerequisites

- Local backend (`local` profile), PostgreSQL and Mailpit running, started by you as in
  `docs/backend-testing.md`; preflight first:

  ```bash
  curl -s localhost:8080/actuator/health/readiness
  ```

  ```bash
  curl -s localhost:8025/api/v1/info
  ```

- A configured, published restaurant for the "published" checks (prints e-mail, password and
  slug at the end; every run is a new tenant):

  ```bash
  scripts/seed-local.sh
  ```

- The app on the web:

  ```bash
  npm run web
  ```

  Open `http://localhost:5173` in Chrome or Firefox (the backend allows only that origin;
  Safari may drop `Secure` cookies on http). A phone browser on the LAN address is refused by
  CORS, so check "phone" sizes with the browser's device emulation.

### Web at 375 px (phone) and 1280 px (desktop), light and dark

1. Sign up a new owner, log in before verifying: `/onboarding`, 0 of 4, Onboarding tab
   visible.
2. Locale: an invalid phone is blocked; save → "Modifiche salvate". Edit in a second tab and
   save in the first: conflict message, typed values kept, the next save works.
3. Regole: switch to Manuale, save, reload: still Manuale. On the web the selected option has
   `aria-checked="true"` (DevTools).
4. Sala at 375 px: add an area and a table; the sheet's scrim covers the tab bar and "Salva",
   "Annulla", "Elimina" can be pressed; Esc, scrim and the close button close it and focus
   returns to the opener. A table with min > max is blocked. Delete a table.
5. Sala / Orari at 1280 px: the dialog is centred in the window, sidebar under the scrim.
6. Orari: a dinner shift Tue–Sun on Sala in one save; then an overlapping shift Mon + Tue →
   "Turni creati per: Lunedì. Non creati per: Martedì" with the reason.
7. Verify the e-mail from Mailpit (`http://localhost:8025`): 4 of 4, publish (one request on a
   double click), published state, Onboarding tab gone, `/` no longer redirects.
8. Log in as the seeded owner: Oggi opens directly, every setup screen shows the seed data.

### Expo Go (optional, best effort)

v1 is a web app; native is not a target of this chapter and has not been run. To look at
the native `Modal` sheet anyway: `npx expo start`, open in Expo Go, with
`EXPO_PUBLIC_API_BASE_URL=http://<Mac LAN address>:8080` set in the shell (the phone cannot
reach `localhost`). Session storage on native (`expo-secure-store`, ADR 001) is not built yet,
so sign-in may not survive a reload. Useful checks: the sheet covers the tab bar, the Android
back button closes it once, the safe area at the bottom of the sheet.

## Risks

- **`Modal` on native not run on a device** (ADR 007): Android back, safe area and keyboard
  behaviour of the sheet are unverified; the web is covered by Jest, Playwright on 5 projects
  and the local lead's browser checks.
- **BD-02, area delete cascades:** the backend deletes an area's tables and shifts with it
  (`204`), while our contract copy says `409 AREA_IN_USE`. The confirmation only says
  "L'operazione non si può annullare", so an owner can lose configuration without warning (no
  reservation data). Needs a decision: the backend follows the contract, or the contract and
  the confirmation text change (A-7).
- **Backend log check (QA area 13) still open:** the backend output is on the user's machine;
  personal data or tokens in the backend logs have not been checked for this chapter.
- Other backend items (BD-03…BD-07, `docs/notes/backend-defects.md`): BD-03 means an emptied
  duration or maximum covers is not cleared by PATCH even though the save looks successful.
- Known app gaps left for chapter 04: A-3…A-7 (QA report), the current tab not announced on
  the web (`aria-current` on `TabBar` / `Sidebar`), the unnamed outer dialog of
  react-native-web's `Modal`, floor limits duplicated in schema and i18n, Locale built without
  a design. DST days are checked in chapter 04 with availability.
- Large diff (230 files): most of it is the Prettier formatting commit and tests; review that
  commit on its own.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
