# Task 03-04: Onboarding checklist, publish, redirect and settings index

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: `stitch_design/onboarding_hold_my_table`, `onboarding_light_hold_my_table`,
  `onboarding_mobile_hold_my_table`, `onboarding_mobile_light_hold_my_table`;
  `impostazioni_mobile_hold_my_table` and `_light` (settings index list only, design review B7)
- Patterns to reuse: chapter file, Shared conventions; `docs/architecture.md` Guards
  (Onboarding) and Error handling; state components (`LoadingState`, `ErrorState`,
  `EmptyState`, `OfflineBanner`, `ReadOnlyNotice`)

## Goal

Show the onboarding checklist with links to each step and "Pubblica il locale", send
unpublished restaurants to `/onboarding`, show the Onboarding tab while unpublished, and give
`/settings` its list of sections.

## Files to create or change

- `src/features/onboarding/api.ts` (new): `useOnboarding()` (`['restaurant','onboarding']`),
  `usePublish()` (invalidates onboarding and `['restaurant']`), `useOnboardingNavigation()`
  returning `{ showOnboardingTab, redirectToOnboarding }`: both true only when the checklist
  loaded and `published` is `false`; never while loading, on error or offline.
- `src/features/onboarding/OnboardingScreen.tsx` (new): restaurant name, progress "n di 4
  completati", four steps (`emailVerified`, `profile`, `hasTable`, `hasShift`) with done /
  to-do state; links: profile → `/settings/restaurant`, tables → `/layout`, shifts →
  `/settings/hours`, e-mail → the existing resend flow (`UnverifiedEmailBanner` stays the
  place to resend; the step shows the e-mail and its state); "Pubblica il locale" enabled
  only for OWNER and when `complete`; published state with a link to Oggi.
- `app/(app)/_layout.tsx`: pass `showOnboarding` to `AppShell`; on `/` redirect to
  `/onboarding` when `redirectToOnboarding` (other routes stay reachable, no hard wall).
- `src/features/settings/SettingsScreen.tsx` (new): list of sections Locale, Regole di
  prenotazione, Orari e chiusure, Sala, Account (each a row with icon and chevron, pushes the
  route); Widget and Notifiche not shown in this chapter.
- One-line routes: `app/(app)/onboarding.tsx`, `app/(app)/settings/index.tsx`.
- i18n `onboarding.json`, `settings.json` (`index.*`) it and en.
- e2e (test-engineer): `e2e/support/mockApi.ts` answers `GET /restaurant/onboarding`
  (option: published or not) so the existing Playwright tests stay green; one e2e test:
  unpublished owner logs in → lands on `/onboarding`, Onboarding tab visible.

4 source files.

## Endpoints used

- `GET /api/v1/manager/restaurant/onboarding` (`OnboardingResponse`)
- `POST /api/v1/manager/restaurant/publish` (`200 OnboardingResponse`, `403`,
  `422 ONBOARDING_INCOMPLETE` with `missingSteps`; backend story E1-2 adds
  `403 EMAIL_NOT_VERIFIED`, not in the contract)
- `GET /api/v1/manager/me` (restaurant name from `memberships[].restaurantName` of the
  membership `useRole` picks; no extra `GET /restaurant`)

## Acceptance criteria

- Checklist: every step shows done / to-do from `steps`; progress counts done steps; each
  to-do step links to its screen; loading, error (Riprova, traceId), offline states.
- Publish: one request per double press; success shows the published state, the Onboarding
  tab disappears and `/` no longer redirects; `422` lists the missing steps by name and
  refetches; `403 FORBIDDEN` → read-only notice; `403 EMAIL_NOT_VERIFIED` → points to the
  e-mail step; 5xx → alert with traceId.
- Redirect: signed-in, unpublished, path `/` → `/onboarding`; published → no redirect;
  `/layout` and `/settings/*` never redirect; no redirect while the checklist is loading or
  failed.
- Non-OWNER (MSW): no publish button, `ReadOnlyNotice` shown, step links still visible
  (screens are read-only there).
- Settings index: every row is a button with an accessible name and pushes its route; no top
  tab bar (B7).
- Route tests updated (`/onboarding`, `/settings` no longer placeholders); lint, typecheck,
  Jest, Playwright (5 projects where available) green; web check at 375 and 1280 px, light
  and dark: checklist incomplete, complete, published, read-only, settings index.
- One line in `docs/progress.md`.

## Backend check

Fresh tenant (sign-up through curl): unpublished → app lands on `/onboarding`, steps match
`GET /restaurant/onboarding`; publish with steps missing → `422` and the missing steps
listed; with an unverified account → record the actual status and code (E1-2 says
`403 EMAIL_NOT_VERIFIED`; if it differs from the contract, log it in
`docs/notes/backend-defects.md`); with the seed script tenant before publishing → publish
`200`, tab gone. Stories E2-4, E1-2.

## Out of scope

- Restaurant, Sala and Hours screens themselves (05, 06, 07).
- Summaries in the settings rows ("Automatica · 1–8", "3 aree · 7 tavoli").
- Unpublish (no API).

## Dependencies

03-03 (`useRole`, test helpers, `common.errors.*`).
