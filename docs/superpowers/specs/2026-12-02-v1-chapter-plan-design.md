# Design: v1 chapter plan

Date: 2026-12-02. Status: approved by the user on 2026-12-02.
Deadline for phase 1 in production: 2026-12-12.

## Intent

The app goes into real use in one restaurant (known to the user) in about two weeks.
The full v1 of `docs/spec.md` does not fit in that time, so v1 is delivered in two phases,
chapter by chapter. Phase 1 is the smallest app a restaurant can run its bookings on
without help; phase 2 adds the rest of v1, still one chapter at a time.

## Goals (phase 1)

A new owner, alone, can:

1. sign up, verify the e-mail, sign in, sign out;
2. set up the restaurant (essential data, areas and tables, weekly shifts) and publish it,
   so the public booking page accepts reservations;
3. see today's service per shift and the requests to confirm, open a reservation and run
   every status action (confirm, reject, seat, unseat, complete, no-show, cancel);
4. enter phone reservations and walk-ins, so the backend always knows the real free seats
   and online bookings cannot overbook;
5. choose manual confirmation, so online bookings arrive as requests to accept.

## Non-goals (phase 1, moved to phase 2)

Password reset (until phase 2 there is only one restaurant, and the user handles a
forgotten password by hand), reservation list and search, Calendario, edit reservation, table combinations, closures,
the rest of the booking rules screen (only the confirmation mode is in phase 1), logo, English descriptions, Widget e sito and API keys, full Account
screen (change password, logout from all devices, language).

Everything in "Out of scope" of `docs/spec.md` stays out of v1.

## Anti-goals

- A phase 1 app that is technically complete but empty: a restaurant that cannot publish
  or cannot record phone bookings is a failure even with green tests.
- Burning the Pro plan usage limit on parallel or exploratory work.

## Constraints

- Deadline: **2026-12-12** (set by the user), ten days from 2026-12-02.
- Claude Pro plan: usage is capped per time window; chapters run **in sequence**, one
  branch open at a time.
- Workflow of `CLAUDE.md`: one branch per chapter `chapter/<nn>-<name>`, TDD
  (test-engineer → frontend-dev → reviewer), the user pushes and merges.
- Publishing requires the onboarding steps `profile`, `emailVerified`, `hasTable`,
  `hasShift` (`POST /restaurant/publish` → `422 ONBOARDING_INCOMPLETE`).
- Dependencies and tooling belong to the devops agent (open tasks in `docs/tasks/`).

## Approaches considered

1. **In sequence** (chosen): one chapter after the other. Simplest to coordinate, one review
   stream, lowest usage rate. Slowest in wall time.
2. **Two tracks after chapter 02**: setup in parallel with reservations, on separate
   branches and worktrees. Saves two to three chapters of wall time, but doubles the usage
   rate, so on the Pro plan it hits the limit twice as fast and the gain mostly disappears;
   adds a second merge and coordination cost. Rejected for the token budget; can be adopted
   from chapter 03 onwards if the deadline slips, without rework.
3. **Skeleton first, then depth**: every phase 1 screen in rough form, then a polish pass.
   Rejected: conflicts with test-first per task and doubles reviews on the same screens.

Also decided in conversation: phase 1 includes a minimal setup (option A) instead of the
user configuring the first restaurant by hand through the API.

## Phase 1 chapters

Each chapter gets its own file `docs/chapters/<nn>-<name>.md` from the template and its
tasks in `docs/tasks/` through `/plan-chapter`. Every task names the exact spec,
architecture and contract sections the agent must read, and nothing else (usage budget).

### 01 Foundations — `chapter/01-foundations`

- Devops (first): Expo project with web export, dependencies of ADR 002, fonts and icons,
  `npm run api:generate`, Jest + MSW, Playwright, lint and typecheck scripts
  (`docs/tasks/devops-frontend-libraries.md`, `devops-fonts-icons.md`). Hosting
  (`devops-web-hosting.md`) is needed only by chapter 06.
- Theme tokens from `docs/design/tokens.md`, light and dark, `useBreakpoint()`.
- i18n set up with one namespace file per feature (IT, EN).
- `AppShell` (tab bar < 1024 px, sidebar ≥ 1024 px) with the phase 1 entries only.
- Empty routes for every phase 1 screen, so later chapters do not touch the route tree
  and navigation again.
- Shared state components: `LoadingState`, `ErrorState`, `EmptyState`, `OfflineBanner`,
  `ReadOnlyNotice`.
- API client wiring (`openapi-fetch`, TanStack Query provider) without auth middleware.

### 02 Access — `chapter/02-access`

Screens 1–3 of the spec: login, sign-up, verify e-mail (with resend). Password reset
(screen 4) moves to phase 2. Session bootstrap, single-flight and cross-tab refresh, `(app)` and
`(auth)` guards, `next` redirect (ADR 001). Logout from the shell (sidebar or a minimal
account entry). Error and expired-session handling of `docs/architecture.md`.

### 03 Setup and publish — `chapter/03-setup`

- Onboarding screen (spec 5): checklist from `GET /restaurant/onboarding`, links to each
  step, "Pubblica il locale"; redirect to `/onboarding` while `published: false`.
- Restaurant essentials (part of 13a): the fields needed by the `profile` step, at least
  name, address, contacts, time zone, booking slug. No logo, no EN translations.
- Sala minimal (part of 12): areas (name, kind, bookable online), tables (label, seats,
  active) and the shared counter (max party), add and edit. The first restaurant has a
  counter, so it is required. No combinations.
- Confirmation mode (part of 13b): one switch automatic / manual on
  `PUT /restaurant/booking-settings` (full object: read with GET, change only `confirmationMode`) (`confirmationMode` `AUTO` | `MANUAL`), shown in
  onboarding and in Impostazioni. The other booking rules stay at the backend values.
- Weekly shifts (part of 13c): days, rolling or fixed times, after midnight, duration,
  max covers, area, active. No closures.
- OWNER-only editing, read-only with `ReadOnlyNotice` for other roles.
- Shared query hooks for areas and shifts, reused by chapter 05.

### 04 Today and reservation detail — `chapter/04-today`

Oggi (spec 6): shift selector, KPIs, requests to confirm, counter card, timeline, last
update time, automatic refresh. Reservation detail (spec 7), sheet or side panel, with all
status actions, cancel confirmation, reason and "notify guest".

### 05 New reservation — `chapter/05-new-reservation`

Spec 10: booking or walk-in, party, date, time slots from the shifts, area, guest data,
notes, optional table; "Forza le regole" after a 422, never forcing real seat capacity.
Reached from the "+" of Oggi (FAB or header button).

### 06 End-to-end and release — `chapter/06-release`

- Playwright journey: sign up → verify → set up → publish → phone reservation → appears
  in Oggi → confirm / seat / complete.
- Devops: production deployment at `https://holdmytable.devarchitect.it`
  (`docs/tasks/devops-web-hosting.md`).
- Smoke check on a phone browser and a desktop browser; onboarding the real restaurant.

## Phase 2 (order to be refined after go-live)

07 Prenotazioni list and search, 08 edit reservation, 09 Calendario, 10 closures and
booking rules, 11 full restaurant settings and Sala (logo, EN texts, combinations),
12 Widget e sito and API keys, 13 Account and password reset. Feedback from the restaurant may reorder these.

## Supporting decisions (lead's calls)

- Chapter 01 prepares routes and i18n namespaces for the whole phase 1 to keep later
  chapters short and free of conflicts.
- A local seed script (API calls with fake data, no secrets) creates a configured
  restaurant on the local backend, so chapters 04–05 can be tried by hand before 03 is used
  for real. Written in chapter 01 or 03.
- Every agent runs on the model set in its own definition file (`model:` frontmatter);
  the lead never overrides it when delegating (user decision, 2026-12-02).
- Every screen still handles loading, error, empty, offline and permission states: these
  are not cut from phase 1.

## Left to the builder

- Exact task split inside each chapter (done by `/plan-chapter`).
- Which fields the `profile` onboarding step requires: not described in the contract;
  check `docs/api-contract/notes.md` or ask the backend before chapter 03.
- Tab bar entries for phase 1 (Oggi, Sala, Impostazioni with only the phase 1 sections,
  plus onboarding while unpublished).
- Whether the confirmation-mode switch is a checklist item or a link on the onboarding
  screen (the API checklist has no step for it).
