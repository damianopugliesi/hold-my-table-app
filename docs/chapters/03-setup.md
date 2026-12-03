# Chapter 03: Setup and publish

- Due date: 2026-12-08
- Branch: `chapter/03-setup`
- Phase: 1

## Scope

- Onboarding (spec 5): checklist, links to each step, "Pubblica il locale"; redirect to
  `/onboarding` while `published: false`.
- Restaurant essentials (part of 13a): fields of the `profile` step (name, phone, address
  line, city, postal code: spec Q2); no logo, no EN texts.
- Sala minimal (part of 12): areas, tables, shared omakase counter; no combinations.
- Confirmation mode switch (part of 13b) on `PUT /restaurant/booking-settings`.
- Weekly shifts (part of 13c): days, rolling or fixed times, duration, max covers, area,
  active; after-midnight support stays in the form but is not a priority case. No closures.
- OWNER-only editing, read-only for other roles.
- Icons to Material Symbols Outlined (ADR 004, point 4): devops adds the font, frontend-dev
  adds one icon wrapper and replaces the `MaterialIcons` uses.
- Local seed script (devops, scripts only): signs up, verifies via Mailpit and configures a
  restaurant like the first real one (room, omakase counter, aperitivo table).

## Blocked by

- Nothing. Q2 and Q5 resolved 2026-12-03 (spec, Resolved questions).

## Definition of done

- Common DoD of chapter 01.
- From an empty account, an owner sets up restaurant data, the room, the omakase counter,
  the aperitivo table, weekly shifts and manual confirmation, then publishes: verified with
  MSW and by hand on the local backend.
- Unpublished restaurants land on `/onboarding`; `422 ONBOARDING_INCOMPLETE` lists the
  missing steps; `409 CONCURRENT_MODIFICATION` is handled.
- Non-OWNER roles see every setup screen read-only (MSW tests).
- The seed script recreates the configured restaurant on the local backend.

## Tasks

| # | Task | Owner | Source files |
|---|------|-------|--------------|
| 01 | `03-setup-01-devops-icons-font-seed.md`: Material Symbols Outlined font, local seed script | devops | package files, `scripts/` |
| 02 | `03-setup-02-icon-wrapper-shell.md`: `Icon` wrapper, tab bar and sidebar icons | test-engineer → frontend-dev | 4 |
| 03 | `03-setup-03-shared-setup-ui.md`: `useRole`, `FormSheet`, `SegmentedControl`, `ReadOnlyNotice` icon | test-engineer → frontend-dev | 4 |
| 04 | `03-setup-04-onboarding.md`: checklist, publish, redirect, shell entry, settings index | test-engineer → frontend-dev | 4 |
| 05 | `03-setup-05-restaurant-rules.md`: restaurant essentials, confirmation mode | test-engineer → frontend-dev | 4 |
| 06 | `03-setup-06-floor.md`: Sala (areas, tables, shared counter) | test-engineer → frontend-dev | 4 |
| 07 | `03-setup-07-weekly-shifts.md`: weekly shifts | test-engineer → frontend-dev | 4 |
| 08 | `03-setup-08-auth-icons-fixups.md`: icons in Login and Sign-up, review fix-ups | test-engineer → frontend-dev | 2 + one-file notes |
| 08b | `03-setup-08b-api-problem-error.md`: shared API problem error (split from 08) | test-engineer → frontend-dev | 4 |
| 09 | `03-setup-09-problem-imports-a.md`: settings import the problem error from setup (1) | frontend-dev | 4 |
| 10 | `03-setup-10-problem-imports-b.md`: same (2): Hours, ShiftForm, Floor, Onboarding screens | frontend-dev | 4 |
| 10b | `03-setup-10b-drop-problem-reexports.md`: re-exports removed from floor and onboarding | test-engineer → frontend-dev | 2 |
| 11 | `03-setup-11-devops-automated-checks.md`: Prettier, style-literal and import lint rules, clean Jest exit | devops | config |
| 12 | `03-setup-12-slim-agents.md`: slim agent files (retrospective) | lead | docs |
| 13 | `03-setup-13-sheet-above-tabbar.md`: sheet above the tab bar, `aria-checked` (QA A-1, A-2) | test-engineer → frontend-dev | 2 |

## Order

01 first (devops, the font blocks 02; the seed script can be finished any time before
`/close-chapter`). 02 → 03 (ReadOnlyNotice and FormSheet use `Icon`). 03 → 04, 05, 06, 07.
06 (`floor.json`, `src/features/floor/`) can run in parallel with 04, 05 or 07. 04, 05 and 07
all write `settings.json`, so they run one after the other: 04 → 05 → 07. 08 last.
Added after the retrospective: 09 → 10 → 10b → 11 → 12, one after the other.
Added after the backend QA pass: 13, last, before the docs step of `/close-chapter`.

## Shared conventions

### Roles and read-only mode

- `useRole()` (`src/features/auth/useRole.ts`, task 03) returns `{ role, canEdit, isLoading }`.
  Role from `GET /me` → `memberships[].role`: with one membership use it; with several, use the
  one whose `restaurantId` equals `GET /restaurant` → `id`. `canEdit` is `role === 'OWNER'`;
  while loading or unknown, `canEdit` is `false` (never show controls that may 403).
- Non-OWNER (design review B6): `ReadOnlyNotice` at the top of the screen, values as text, no
  create / edit / delete / publish controls (not rendered, not just disabled).
- A `403 FORBIDDEN` from any setup mutation: show `ReadOnlyNotice`, invalidate `['me']`.

### Server state

- Hooks per feature: `src/features/onboarding/api.ts`, `src/features/settings/api.ts`
  (restaurant, booking settings), `src/features/settings/shiftsApi.ts`,
  `src/features/floor/api.ts`. Generated client only (`apiClient`), TanStack Query only.
- Query keys (`docs/architecture.md`): `['restaurant']`, `['restaurant','onboarding']`,
  `['restaurant','booking-settings']`, `['areas']`, `['tables']`, `['shifts']`; `areas`,
  `tables`, `shifts` use `staleTime` 5 min.
- Mutations are not optimistic. On success each invalidates its own key **and**
  `['restaurant','onboarding']` (restaurant, area, table, shift and publish mutations) so the
  checklist and the Onboarding tab follow the setup.
- Every `PUT` / `PATCH` sends the `version` read with the resource. `PUT /restaurant` and
  `PUT /restaurant/booking-settings` replace the whole resource: send back every field read,
  changing only the edited ones.

### Error mapping (`docs/architecture.md`, Error handling)

| Case | UI |
|------|----|
| `400 VALIDATION_ERROR` | `errors[].field` on the matching form field (server `message` as is, `aria-invalid`); unknown field → form-level alert |
| `400 SEATINGS_OVERLAP` | alert on the seatings field of the shift form |
| `403 FORBIDDEN` | see Roles |
| `404 NOT_FOUND` | sheet closes, list refetched, message "non esiste più" |
| `409 CONCURRENT_MODIFICATION` | alert "Modificata da un altro dispositivo", refetch the resource, keep the user's input, the next save uses the new `version` |
| `409 AREA_IN_USE` | delete refused, explain (area still has tables or shifts) |
| `409 TABLE_HAS_FUTURE_RESERVATIONS` | delete refused, explain; on `PATCH` offer "Applica comunque" → retry with `force=true` |
| `409 SHIFT_OVERLAP` | form-level alert, per day when creating several days |
| `422 ONBOARDING_INCOMPLETE` | list `missingSteps` with the step names, refetch the checklist |
| `403 EMAIL_NOT_VERIFIED` on publish | backend story E1-2, not in the contract: point to the e-mail step (resend); confirm in the backend check of task 04 |
| network error, offline | `OfflineBanner`, data read-only, save / publish disabled |
| `5xx`, unknown code | `ErrorState` or form alert with "Riprova" and `traceId` |

- Error codes are read with `problemCode` / `fieldErrors` (`src/features/auth/rateLimit.ts`)
  and `parseProblem` (`src/features/auth/problem.ts`); do not write new parsers.
- Rate limit: the contract documents `429` only on `/auth/**`; setup endpoints treat a `429`
  like an unknown error (no cooldown UI in this chapter).
- Forms follow the Login / Sign-up patterns: `react-hook-form` + `zod` schema mirroring the
  contract limits, field errors with `aria-invalid`, one form-level `role=alert`, a
  synchronous in-flight guard against double submit, success in an always-mounted polite live
  region, save disabled while offline or pending.
- Edit forms open in `FormSheet` (bottom sheet < 1024 px, centred dialog ≥ 1024 px; Esc
  closes, focus returns to the opener). Destructive actions (delete area, table, shift) ask
  for confirmation in a `FormSheet` first.

### i18n

- Namespaces: `onboarding` (task 04), `settings` (`index.*` 04, `restaurant.*` and `rules.*`
  05, `hours.*` 07), `floor` (06), `common` (shared UI in 03 and the error messages below).
  IT and EN always together; keep existing keys (`*.title`, `common.state.*`).
- Key families: `<screen>.<section>.<element>`, e.g. `onboarding.steps.profile.title`,
  `floor.table.form.maxSeats`, `settings.hours.form.seatingMode.fixed`.
- Error messages shared by every setup screen live in `common.errors.<CODE>`
  (`CONCURRENT_MODIFICATION`, `FORBIDDEN`, `NOT_FOUND`, `generic`), added in task 03; screen
  specific codes in their namespace (`floor.errors.AREA_IN_USE`,
  `settings.hours.errors.SHIFT_OVERLAP`, `onboarding.errors.ONBOARDING_INCOMPLETE`, …).
- Days of the week: `common.weekdays.1` … `common.weekdays.7` (ISO, 1 = Monday) and
  `common.weekdaysShort.*`, added in task 03.

### testIDs

- Screen containers: `<screen>-screen` (`onboarding-screen`, `settings-screen`,
  `restaurant-screen`, `rules-screen`, `floor-screen`, `hours-screen`).
- List items: `<screen>-<kind>-<id>` with the API id (`floor-area-<id>`, `floor-table-<id>`,
  `hours-shift-<id>`), or the step / day key (`onboarding-step-profile`, `hours-day-3`).
- Sheets: `form-sheet` (one open at a time); form alerts `<screen>-form-error`; live regions
  `<screen>-status`.
- Tests find elements by role and name and scope with `within(testID)`; never by copy or
  layout.

### Test helpers

- Reuse `src/test/`: `server`, `http`, `renderWithTheme`, `sessionHandlers` (`mockMe`,
  `meBody`, `mockRefreshSignedIn`, `sessionReady`), `problem`, `act`, `viewport`, `a11y`,
  `routerFixtures`.
- New in task 03 (test-engineer): `src/test/setupHandlers.ts` with typed fixtures and handlers
  for every setup endpoint (restaurant, onboarding, publish, booking settings, areas, tables,
  shifts), a `meBody` variant with a role, and recording of request bodies. Later tasks extend
  it, they do not copy it.
- e2e (`e2e/support/mockApi.ts`): task 04 adds `GET /restaurant/onboarding` (and the
  endpoints the shell calls) so existing Playwright tests stay green; unhandled calls still
  fail the test.

### Design

- Desktop and mobile, light and dark: `stitch_design/onboarding_*`, `sala_*`,
  `impostazioni_mobile_*` (settings index and Regole on mobile), `impostazioni_regole_*`,
  `impostazioni_orari_*`. Design review decisions apply: B6 (read-only), B7 (settings list +
  stack, no top tab bar), M5 (shift days), M9 (area sheet), M15 (confirmations), M18
  (numeric keyboards, time fields).
- No design exists for Locale (review M10): use the Regole form layout (sections, inputs,
  sticky "Salva modifiche" / "Annulla").
- Out of the chapter: table combinations ("Unisci tavoli", "Tavoli uniti"), closures
  ("Chiusure straordinarie"), Widget, Notifiche, logo and EN texts: not rendered.
