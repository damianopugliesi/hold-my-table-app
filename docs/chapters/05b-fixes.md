# Chapter 05b: Fixes before release

- Due date: 2026-12-11 (before chapter 06, due 2026-12-12)
- Branch: `chapter/05b-fixes`
- Phase: 1 (fixes on existing screens)
- Status: done 2026-12-09 (14 tasks: 01-08, then 09-12 from user feedback, 13-14 switch contrast); QA pass 33/33 plus the delete flow checked through the app; logs (area 13) pending the user; PR opened 2026-12-09

## Scope

Fixes and small UX changes the user found while using the app, done before the production
release of chapter 06.

### 1. New reservation: say why it cannot be saved (user request, 2026-12-09)

Found by the user: the submit button of a booking never enabled. Reproduced by the lead on the
local backend (2026-12-09): `NewReservationForm` disables the submit while the chosen date has
no slot (`!walkIn && slots.length === 0`). This happens on a day with no active shift, today
after the last seating, or with an area that no shift serves. The only hint is a small helper
under the time field ("Scegli un'altra data o cambia area."), far from the disabled button; a
busy manager does not see why nothing happens. Most likely cause in the user's case: no active
shifts.

Wanted: when the reservation cannot be saved, the form says why, clearly and near the action
(for example a message next to or above the disabled button with the reason: no shifts that
day, all times past, area not served). Design and copy to be agreed in planning.

### 2. Back button on every settings screen (user request, 2026-12-09)

Locale, Regole, Orari e chiusure, Sala (when reached from Impostazioni) and Account have no
way back to the Impostazioni index other than the tab bar or sidebar (`app/(app)/settings/`
has no stack layout or header). Design review B7 already chose "index list + native stack
push for every section (back arrow / Android back)"; it was never built. Wanted: a back
control on every settings sub-screen, at every width.

### 3. Account screen is still empty (user request, 2026-12-09)

`app/(app)/settings/account.tsx` is still the chapter 01 `PlaceholderScreen` plus the logout
button. Spec screen 13e: name, language, change password, logout, logout from all devices
(`GET/PUT /me`, `POST /me/password`, `/auth/logout`, `/auth/logout-all`). Language choice is
phase 2 in the spec (line "choosing the language in Account is phase 2"); ask the user whether
it comes in now. No design yet (design review M10: build it with the existing form + sticky
CTA patterns).

### 4. Booking rules: an iOS-style switch (user request, 2026-12-09)

Regole shows the confirmation mode as a segmented control "Automatica / Manuale" with a
"Salva modifiche / Annulla" bar that appears after a change. The user finds it confusing and
wants a single switch (iOS style; `Switch` is already used in `ShiftForm`), e.g. "Conferma
automatica" on = `AUTO`, off = `MANUAL`. To agree in planning: whether the switch saves at
once (with undo or rollback on failure) or keeps the save bar, and the helper text under it.

### 5. Theme choice in the settings (user request, 2026-12-09)

`src/theme/ThemeProvider.tsx` follows only the system scheme (`Appearance`, spec: "Respects
`prefers-color-scheme`"). Wanted: a theme choice in Impostazioni, "Sistema / Chiaro / Scuro"
(default Sistema); a user choice overrides the system. The choice is a device preference (not
in the API), kept across reloads: on the web in `localStorage`, on native in a local store
(no AsyncStorage dependency today: devops task or `expo-secure-store`, decide in planning).
Where it lives (Account or its own row in the index) to agree in planning; spec line 46 to
update.

### User decisions (2026-12-09, planning)

- Walk-in with no name: the app sends the placeholder name "Walk-in" (only for walk-ins with
  neither name nor phone; bookings keep "name or phone", E8-7).
- Guest phone and e-mail labelled "(facoltativo)"; in a walk-in, contacts behind "Aggiungi
  contatti".
- No free time entry with `force` when a date has no slot: the form only explains why.
- Regole: the switch saves at once (no save bar), rolls back on failure.
- Account: language choice stays phase 2 (`PUT /me` resends the current locale).
- Theme: its own row "Aspetto" in Impostazioni; Sistema / Chiaro / Scuro.
- Theme storage on native: the user chose `expo-secure-store`, but it is not installed (only
  named in ADR 001 point 9). Planned: web `localStorage`, native in memory; open point below.
- Sala (`/layout`) gets no back control: it is a main tab (lead, reported to the user).

### Points settled with the plan

- Native theme persistence: deferred to the first native build (user approval 2026-12-09); the
  web keeps the choice in `localStorage`, no new dependency.
- `POST /me/password` answers `429` after 5 wrong attempts (backlog E1-7), but our contract
  copy lists only `400`, `401`, `500`. Planned: the app handles `429` with the standard pattern
  and the difference is logged as BD-13.

## Tasks

| # | Task | Item | Depends on |
|---|------|------|------------|
| 01 | `docs/tasks/05b-fixes-01-settings-back.md` | 2 | none |
| 02 | `docs/tasks/05b-fixes-02-why-not-bookable.md` | 1 | none |
| 03 | `docs/tasks/05b-fixes-03-walk-in-guest.md` | decisions | 02 |
| 04 | `docs/tasks/05b-fixes-04-rules-switch.md` | 4 | 01 |
| 05 | `docs/tasks/05b-fixes-05-account-profile.md` | 3 | 01 |
| 06 | `docs/tasks/05b-fixes-06-change-password.md` | 3 | 05 |
| 07 | `docs/tasks/05b-fixes-07-appearance-theme.md` | 5 | 01 |
| 08 | `docs/tasks/05b-fixes-08-review-fixups.md` | review 05 | 06 |
| 09 | `docs/tasks/05b-fixes-09-ios-switch.md` | user feedback | 04 |
| 10 | `docs/tasks/05b-fixes-10-header-row.md` | user feedback | 01 |
| 11 | `docs/tasks/05b-fixes-11-header-row-rest.md` | user feedback | 09, 10 |
| 12 | `docs/tasks/05b-fixes-12-delete-layout.md` | user feedback | — |
| 13 | `docs/tasks/05b-fixes-13-switch-contrast.md` | review 09, user decision | 09 |
| 14 | `docs/tasks/05b-fixes-14-switch-off-contrast.md` | review 13, user decision | 13 |

01 and 02 can run in parallel (no shared file); after 01, the settings tasks 04, 05 and 07
touch different files. The lead serialises `docs/progress.md` and `docs/architecture.md`.

## QA pass notes (for /close-chapter)

- 05b-03: booking with phone only → `201`; `GET /reservations?q=Walk-in` finds the walk-in (E8-1).
- 05b-04: a public booking is `PENDING` with MANUAL and `CONFIRMED` with AUTO (E2-3, E7-1).
- BD-13: 5 wrong current passwords → `429` on `POST /me/password` (E1-7).

## Shared conventions

### Back control

- `src/components/BackButton.tsx` (05b-01): props `fallbackHref` (required) and optional
  `label`; name from `common.back` ("Indietro" / "Back"); `router.back()` when
  `router.canGoBack()`, otherwise `router.replace(fallbackHref)`. Placed above the screen
  title, outside the `ScrollView` content state switch (visible in loading, error, offline).
- testID: `settings-back` on every settings sub-screen.

### i18n

- New keys: `common.back`; `reservations.new.blocked.{noShifts,allPast,areaNotServed,offline}`
  (interpolations `weekday`, `area`), `reservations.new.guest.{optional,nameOrPhoneHint,addContacts,walkInName}`;
  `settings.rules.autoConfirm.{label,helpOn,helpOff,savedOn,savedOff}`;
  `settings.account.{profile,session,password}.*`; `settings.appearance.{title,theme,options.system,options.light,options.dark}`;
  `settings.index.rows.appearance`. IT and EN complete (spec).
- Placeholder guest name: `reservations.new.guest.walkInName`, "Walk-in" in both languages.

### testIDs

- `new-reservation-blocked-reason`, `new-reservation-add-contacts`; `rules-auto-confirm`;
  `account-screen`, `account-name`, `account-logout-all`, `account-password`;
  `appearance-screen`, `appearance-theme`.

### Errors

- Settings screens: failures as `ApiProblemError` (ADR 009); 409 `CONCURRENT_MODIFICATION`
  refetch + message; 403 read-only notice; network → `OfflineBanner`; 400 `VALIDATION_ERROR`
  mapped by `errors[].field` with the server message as is.
- `/auth/logout-all` and `/me/password` `429`: the rate-limit pattern of the auth screens
  (`src/features/auth/rateLimit.ts`, `useCooldown`).

### Tests

- Shared helpers from `src/test/` (`renderWithSession`, `authHandlers`, `sessionHandlers`,
  `viewport`, `a11y`); no new shared helper in parallel tasks. MSW handlers for `PUT /me`,
  `POST /me/password`, `POST /auth/logout-all` live in the Account test files unless 05b-05
  adds them to `src/test/authHandlers.ts` (then 05b-06 reuses them).
- `localStorage` in the theme tests is reset in `afterEach`.

## Out of scope

- The backend and `docs/api-contract/` (no ADR for a change).
- Chapter 06 work (journey e2e, deployment, real restaurant).

## Definition of done

- Common DoD of chapter 01.
- Backend QA pass for the touched areas (`docs/backend-testing.md`).
