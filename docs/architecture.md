# Architecture

Last update: 2026-12-03 (end of chapter 03). Scope: v1, a responsive web app (`docs/spec.md`).
Related: ADR 001 (session tokens on the web), ADR 002 (libraries), ADR 003 (API client
wiring), ADR 004 (shell accessibility conventions), ADR 005 (session client implementation),
ADR 006 (end-to-end tests with a mocked API), ADR 007 (FormSheet in a Modal), ADR 008 (`aria-*`
props on react-native-web), ADR 009 (shared API problem error), ADR 010 (Jest must exit by
itself), `docs/design/tokens.md`, `docs/design/review.md`, `docs/testing-traps.md`.

## Overview

- Expo + React Native + TypeScript (strict), rendered on the web with React Native Web.
  The code stays platform-neutral so that native builds can be added later; the few
  web-only pieces live in `*.web.ts` files with a `*.native.ts` counterpart.
- Expo Router (file-based routes in `app/`), TanStack Query for server state, a client
  generated from `docs/api-contract/openapi.yaml` into `src/api/`.
- `app/` only composes screens; logic lives in `src/features/<name>/`.

```
app/                      routes (composition only)
src/api/                  generated client only (never edited by hand)
src/features/
  auth/                   session, login, register, verify e-mail, password reset, account;
                          configures the generated client (base URL, X-Client, credentials,
                          access token, 401 handling)
  onboarding/             checklist, publish
  today/                  dashboard (Oggi)
  reservations/           list, detail, actions, new / edit, walk-in
  calendar/               month view, selected day
  floor/                  areas, tables, counter, combinations (Sala)
  settings/               restaurant, rules, hours and closures, widget and API keys
  setup/                  shared by the setup features: `apiProblem.ts` (ADR 009)
src/components/           shared UI, no API calls (state components, AppShell, TabBar,
                          Sidebar, navItems, Icon, FormSheet, SegmentedControl,
                          PlaceholderScreen)
src/theme/                tokens, theme provider, breakpoints
src/i18n/                 it / en strings, formatters
src/test/                 Jest environment, MSW server and typed handlers, render helpers,
                          route-level tests (they cannot live in app/)
e2e/                      Playwright tests
scripts/                  `test.sh` (Jest exit gate), `seed-local.sh`, glyph map generator
.claude/agents/           project agents (no global agents)
```

State at the end of chapter 03: `src/features/auth/` holds the API client and the whole
session layer (token store, refresh, middleware, cross-tab sync, session provider and gate,
guards helpers), the access screens (Login, Sign-up, Verify e-mail, unverified banner,
logout, account footer) and `useRole`; `onboarding/`, `floor/`, `settings/` (Locale, Regole,
Orari, settings index) and `setup/` hold the setup screens of chapter 03. `today/`,
`reservations/` and `calendar/` are created by their chapters.

The route `/layout` and the screen "Sala" map to the feature `floor`, to avoid a clash
with Expo Router's `_layout` files.

## Navigation

### Route tree

```
app/
  _layout.tsx                 providers, font loading, session bootstrap, launch screen
  (auth)/
    _layout.tsx               redirects to / when a session exists
    login.tsx                 /login
    register.tsx              /register
    verify-email.tsx          /verify-email?token=
    reset-password.tsx        /reset-password?token= (path set by the backend e-mail, spec Q3)
  (app)/
    _layout.tsx               session guard + AppShell (tab bar or sidebar)
    index.tsx                 /                       Oggi
    onboarding.tsx            /onboarding
    reservations/
      index.tsx               /reservations           list
      new.tsx                 /reservations/new
      [code]/index.tsx        /reservations/K7M2QX    detail
      [code]/edit.tsx         /reservations/K7M2QX/edit
    calendar.tsx              /calendar?month=2026-12
    layout.tsx                /layout                 Sala
    settings/
      index.tsx               /settings
      restaurant.tsx, rules.tsx, hours.tsx, widget.tsx, account.tsx
  +not-found.tsx
```

Chapter 01 created every phase 1 route as a placeholder (`PlaceholderScreen` with the
i18n title); chapter 02 replaced `login`, `register` and `verify-email` with their screens
(one-line routes) and added the logout button to `settings/account`. Chapter 03 replaced
`onboarding`, `layout`, `settings/index`, `settings/restaurant`, `settings/rules` and
`settings/hours` (one-line routes); `index`, `reservations/new` and `reservations/[code]` are
still placeholders. The placeholders cover all of the tree above except `reset-password`, `reservations/index`,
`[code]/edit`, `calendar` and `settings/widget` (phase 2), which fall into `+not-found`.
Guards are described below (chapter 02). Each route file is a small component that
translates its title and renders `PlaceholderScreen`.

### Guards

- **Session bootstrap** (root layout): on load the app runs the silent refresh of ADR 001
  and shows the launch screen until it answers. 200 → signed in; 401 → signed out;
  network error → signed in state unknown, offline screen with retry. `SessionProvider`
  (`src/features/auth`) holds `status` (`checking`, `signedIn`, `signedOut`, `offline`) and
  `signOutReason`, refreshes the token 60 s before it expires (never sooner than 5 s from now) and, on web, when the tab becomes
  visible or focused with an expired or about-to-expire token; any sign-out clears the
  QueryClient cache. `SessionGate` shows the launch or offline screen and otherwise the routes.
- **`(app)` guard:** no session → `<Redirect>` to `/login?next=<path and search>` built by
  `buildLoginHref` (`src/features/auth/nextParam.ts`); the shell is not rendered meanwhile.
  `reason=expired` is added when the session ended with `expired` or `reused`; an explicit
  logout goes to plain `/login` (no `next`). After login the user returns to `next`. A sign-out
  that comes from another tab (`remote`) keeps the `next` behaviour.
- **Logout** (`useLogout`, `LogoutButton`): one `POST /auth/logout` (aborted after 10 s),
  then always, even on network error or timeout, 401, 429 or 500: `tokenStore.clear('logout')`,
  `queryClient.clear()`, `router.replace('/login')`. The logout paths (`/auth/logout`, `/auth/logout-all`) are
  `security: []` in the contract, so `authMiddleware` treats them like the other public auth
  paths: no Bearer header, no refresh, no retry, never a clear with `expired`. On web
  `tabSync.web` broadcasts the sign-out and, in the tab that logged out, ignores later `token`
  messages until a local `tokenStore.set`. The `(app)` layout renders `UnverifiedEmailBanner`
  above the stack, inside the shell content.
- **`(auth)` guard:** signed-in users are redirected to `safeNext(next)`, except on
  `/verify-email` (link from the e-mail). `safeNext` accepts only same-app paths with a single
  leading `/` (no `//host`, backslashes, control characters, encoded slashes, schemes) and
  returns `/` for anything else, including `/login`, `/register` and `/verify-email`
  (they would loop).
- **Onboarding (chapter 03):** after login, if `GET /restaurant/onboarding` says `published: false`, the user
  lands on `/onboarding`. The other tabs stay reachable; the checklist is not a hard wall.
  Implementation (`src/features/onboarding/api.ts`): `useOnboardingNavigation()` reads the checklist
  (`['restaurant','onboarding']`) and returns `showOnboardingTab` and `redirectToOnboarding`, both true only once
  it loaded and `published` is false (never while loading or for a checklist that never loaded, e.g. on error or offline). Once a checklist has loaded, the hook keeps using that last loaded data while offline or after a failed refetch (cached data is trusted). The `(app)` layout (inner
  `SignedInShell`, rendered only with a session) passes `showOnboarding` to `AppShell` and redirects to
  `/onboarding` only from the pathname `/`. `usePublish` (`POST /restaurant/publish`) invalidates the checklist and
  `['restaurant']`; `OnboardingScreen` handles `422 ONBOARDING_INCOMPLETE` (lists `missingSteps`, refetches),
  `403 EMAIL_NOT_VERIFIED`, `403 FORBIDDEN` (read-only notice, invalidates `['me']`), 5xx (generic message and
  traceId) and network errors (`OfflineBanner`). `/settings` is `SettingsScreen`: five section rows that push their
  routes, no top tab bar (design review B7). Every settings sub-screen (Locale, Regole, Orari, Aspetto,
  Account; tasks 05b-10, 05b-11) renders `SubScreenHeader` (`src/components/`, testID `sub-screen-header`):
  one row with the arrow-only `BackButton` (`fallbackHref="/settings"`, testID `settings-back`, name
  "Indietro"), the title and an optional trailing node (Orari: the add-shift button), outside the state
  switch: `router.back()` with history, `router.replace` to the fallback when opened by URL.
- **Sala (chapter 03, `src/features/floor/`):** `/layout` renders `FloorScreen`: areas by `sortOrder`, each with its
  tables (icon by area kind, table count, seats; shared counter "10 posti · max 4 per gruppo"; inactive tables
  marked). `api.ts`: `useAreas` / `useTables` (`['areas']`, `['tables']`, `staleTime` 5 min, optional `enabled`
  so the screen waits for the open session), create / patch / delete hooks (not optimistic; each success
  invalidates its key and `['restaurant','onboarding']`, area delete also `['tables']`, and settles after the
  refetch), `ApiProblemError` (status, `code`, `traceId`, `errors`, `missingSteps`, `extras`; one shared class in `src/features/setup/apiProblem.ts` with `isNetworkError` and `traceIdOf`; the floor and onboarding api files do not re-export them; any other error counts as a network failure), `classifyFailure` (non-API error = offline).
  OWNER only: add buttons and a menu per row (Modifica / Elimina, inline under the row); other roles and the role
  loading phase get no controls and `ReadOnlyNotice`. `AreaForm`, `TableForm` and their delete confirmations
  (`AreaDeleteConfirm`, `TableDeleteConfirm`, same files) open in `FormSheet` (react-hook-form + zod, `aria-invalid`,
  one `role=alert` `floor-form-error`, synchronous in-flight guard, save disabled while pending). Editing a table
  never sends `areaId` or `kind` (not in the contract's PATCH). Errors: `400` on the field, `409
  CONCURRENT_MODIFICATION` (refetch first, then the message, input kept, next save has the new `version`),
  `TABLE_HAS_FUTURE_RESERVATIONS` on PATCH offers "Applica comunque" (`force=true`, once), a table delete refused
  with `TABLE_HAS_FUTURE_RESERVATIONS` (`classifyFailure` keeps `reservationCodes`, validated from `extras`) or `409 CONFLICT`
  (past reservations, `pastReservations`, BD-14) stays in `TableDeleteConfirm`: one alert says why and the primary button
  becomes "Disattiva tavolo" (one `PATCH ?force=true {active:false, version}`; success closes, announces
  `status.deactivated`; `CONCURRENT_MODIFICATION` refetches and shows the usual message, offline shows the banner);
  `AREA_IN_USE` stays in `AreaDeleteConfirm` as an alert (tables with reservations keep the area: deactivate them or turn off
  online booking), which also states how many tables and shifts (those with that `areaId`, `useShifts`) go with the area,
  `404` closes the sheet and refetches, `403` shows the notice and invalidates `['me']`, a network error shows an
  `OfflineBanner` inside the sheet (the sheet's `accessibilityViewIsModal` hides the screen behind it). Saved and
  deleted are announced in the always-mounted polite region `floor-status`. No combinations ("Unisci tavoli").
- **Locale and Regole (chapter 03, `src/features/settings/`):** `/settings/restaurant` renders `RestaurantScreen`,
  `/settings/rules` renders `RulesScreen`. `api.ts`: `useRestaurant(enabled)` (`['restaurant']`, the raw body, same
  key and shape as `useRole`; the screen waits for the role and the query has a 60 s `staleTime`, so a user with
  several memberships still makes one `GET /restaurant`), `useUpdateRestaurant` (whole-resource PUT: the five edited
  fields plus slug, time zone, e-mail, country, locales and `version` from the cached read; invalidates
  `['restaurant']` and `['restaurant','onboarding']`), `useBookingSettings` (`['restaurant','booking-settings']`),
  `useUpdateConfirmationMode` (every field read, only `confirmationMode` replaced). A failed request is an
  `ApiProblemError` (from `@/features/setup/apiProblem`, ADR 009) or, with no connection, a plain
  `Error` without status. `restaurantSchema.ts` mirrors `UpdateRestaurantRequest` (trim, whitespace is empty, limits
  120/200/100/20, E.164 phone with spaces stripped). OWNER only edits: five inputs with Salva modifiche / Annulla
  (save always shown, disabled while pending or offline, Enter on the postal code submits); `400` goes to the field
  (unknown field: generic alert), `409` refetches and keeps the typed values, `403` shows `ReadOnlyNotice` and
  invalidates `['me']`, 5xx shows the generic alert with the trace id, a network error shows `OfflineBanner`. Regole
  is one `Switch` "Conferma automatica" (`rules-auto-confirm`, on = `AUTO`) saved at once, with a helper that
  follows the state; it shows the new value and is disabled while saving or offline (a ref also guards a second
  toggle), `rules-status` announces "Conferma automatica attivata / disattivata", and on failure it shows the
  server value again (`409` also refetches). No save bar. Other roles read the mode as text. Both screens have an always-mounted polite live region (`restaurant-status`,
  `rules-status`) and a single `role="alert"` form error.
- **Orari (chapter 03, `src/features/settings/`):** `/settings/hours` renders `HoursScreen`: Monday to Sunday
  (`hours-day-<n>`), each day with its shifts in start order (`hours-shift-<id>`: name, area name, `start–lastSeating`,
  the interval or the FIXED seating times, "finisce dopo mezzanotte", "Non attivo") or "Chiuso". `shiftsApi.ts`:
  `useShifts` (`['shifts']`, 5 min `staleTime`), `useCreateShifts` (one `POST` per selected day, strictly sequential,
  never rejects: resolves one `created | failed` entry per day, invalidates `['shifts']` and
  `['restaurant','onboarding']` when at least one was created), `usePatchShift` (body plus `version`), `useDeleteShift`.
  `shiftSchema.ts` mirrors `CreateShiftRequest` (name <= 40, days >= 1, 24 h `HH:mm`, ROLLING interval 15/30/45, FIXED
  >= 1 unique seating, duration 15-720 and covers >= 1 optional). `ShiftForm` (one `FormSheet`, react-hook-form with
  `zodResolver(shiftSchema)`): create picks several days; after a partial failure the sheet stays open, created days are
  unchecked, failed ones stay checked and `hours-form-error` names both lists; saving again posts only the failed days.
  Edit changes one shift (days are a single choice); the delete confirmation replaces the content of the same sheet.
  Time fields take digits and insert the colon (numeric keyboard). `SEATINGS_OVERLAP` is shown inside the seatings group,
  `SHIFT_OVERLAP` and other failures in the alert, `409 CONCURRENT_MODIFICATION` refetches and keeps the input, `404`
  closes the sheet. Contract gap: `PatchShiftRequest` has no `areaId`, so the area picker is read-only when editing
  (and an emptied duration or maximum covers cannot be cleared by PATCH). Polite live region `hours-status`.

### Responsive shell

`AppShell` reads the breakpoint from `src/theme` (`compact` < 1024 px, `expanded` ≥ 1024 px):

| | compact | expanded |
|---|---|---|
| Main navigation | bottom tab bar (v1: 5 tabs; phase 1: Oggi, Sala, Impostazioni, plus Onboarding while unpublished) | left sidebar 240 px with the same entries and a footer slot for user and logout (chapter 02) |
| Reservation detail | stack screen presented as a sheet | right side panel over the current page |
| New reservation | stack screen | modal dialog |
| Edit forms (table, shift, key, closure) | bottom sheet | centred dialog |
| "+" new reservation | FAB above the tab bar | button in the page header |

Detail, new and edit are real routes in both layouts, so reload, back and shared links work;
only their presentation changes.

Reservation detail (chapter 04, task 04): `app/(app)/_layout.tsx` declares the screen
`reservations/[code]/index` with `presentation: "transparentModal"` and `animation: "none"`, so
when it is opened from Oggi the page stays mounted behind it (the e2e checks focus returning to
the opener row and Oggi visible next to the panel). On a direct load or reload the stack holds the
detail alone, over the app background; closing there does `router.replace("/")`, otherwise
`router.back()` (`canGoBack`). `ReservationDetailScreen` renders its own transparent `Modal`
exactly as `FormSheet` does (ADR 007: portal to `body`, the Modal wrapper is the single named
dialog, Esc, focus in and back to the opener, all through the shared `useModalDialog` hook), but `FormSheet` itself
is not reused because its shapes are bottom sheet and centred dialog: here compact is a bottom
sheet (`reservation-detail-sheet`, scrim `reservation-detail-scrim`) and expanded is a right panel
of `sizes.detailPanelWidth` (`reservation-detail-panel`, transparent backdrop that still closes on
click). The time zone is read from the dashboard cache, else `GET /restaurant`.

Reservation actions (chapter 04, task 05): `ReservationDetail` mounts `ReservationActions` in
`reservation-detail-actions` and an always-mounted polite live region `reservation-status`. Buttons
come from `availableActions(status)`; `seat` and `complete` run on one press, `confirm`, `reject`,
`cancel`, `no-show` and `unseat` open `ActionConfirmSheet` (a `FormSheet`, reused by task 06) with
the optional reason and, for the notifying actions, the "Avvisa l'ospite" switch. Failures follow
the Error mapping through `classifyActionFailure`; both components keep a synchronous in-flight
ref. Esc closes only the confirmation (the topmost dialog, see `useModalDialog`), also from the reason field.

Implementation (chapter 01, ADR 004): `app/(app)/_layout.tsx` renders `AppShell` around a
`Stack` without headers. `AppShell` is the only component that talks to Expo Router
(`usePathname`, `router.navigate`); `TabBar` and `Sidebar` are presentational
(`items`, `pathname`, `onNavigate`). Entries come from `navItems.ts` (`getNavItems`,
`isNavItemActive`: `/` matches exactly, other entries also match nested routes). Compact
content is centred with `sizes.compactContentMaxWidth` (600); the sidebar is
`sizes.sidebarWidth` (240) and has a `footer` slot. The `(app)` layout fills it with
`AccountFooter` (the user's e-mail from `useMe`, hidden while loading or on error, then the
"Esci" button); compact users sign out from `/settings/account`, which shows the same button
(expanded shows both). Safe areas come from the
`SafeAreaProvider` that Expo Router mounts; the tab bar pads the bottom inset.

Account (task 05b-05, `settings/AccountScreen`): `BackButton`, the e-mail as read-only text and the
name as the only field (`accountSchema`: trimmed, required, max 120). "Salva" is enabled only when
the trimmed name differs from `/me`; `useUpdateProfile` sends `PUT /me` with the name and the
unchanged `locale` from `/me` (language choice is phase 2) and writes the response to `['me']`
(400 on `fullName` shows the server message under the field). The Session section (always shown,
also while `/me` loads) has `LogoutButton` and "Esci da tutti i dispositivi", which opens a
`FormSheet`; `useLogout().logoutAll` posts `/auth/logout-all` once: `204` or `401` run the same
local sign-out as `logout`, a network error, `5xx` or `429` keep the session and return the outcome
(`offline` shows the banner and "Riprova", `429` a stable alert with a `useCooldown` countdown).
The screen clears the query cache again on unmount after a sign-out, because its `useMe` observer
re-creates `['me']` while the session flips.

Change password (task 05b-06, `settings/ChangePasswordForm`, between Profilo and Sessione): two
masked fields with show / hide, client check "required" only (never trimmed, strength is the
server's). `useChangePassword` posts `{currentPassword, newPassword}` to `/me/password` (web: no
`refreshToken`, the cookie keeps this session; the other sessions get `401` at refresh, E1-7).
`204` clears the fields and shows the success text in a `role="status"` element inside an
always-mounted polite live region; typing again removes it. `400` maps `currentPassword` /
`newPassword` messages as is under the fields. `429` (backlog E1-7, BD-13, `Retry-After` 900 s on
the local backend) throws `RateLimitedError` (an `ApiProblemError` with `retryAfterSeconds`):
one stable alert plus a separate `useCooldown` countdown, submit disabled until it elapses. A
network error shows the offline banner (only when `onlineManager` is still online, so the screen
never shows two) and keeps the fields.

### Oggi screen (chapter 04)

`TodayScreen` (`src/features/today/`, route `/`) renders one `GET /dashboard/today`
(`useTodayDashboard`, every 30 s while visible). The pure helpers live in
`src/features/today/dashboard.ts`: `shiftOptions` (the API's shift order, then the group
without a shift as "Fuori turno", value `none`), `defaultShift` (the current or next shift by
restaurant time), `selectShift` (from `?shift=`), `timeline`, `pendingRequests`,
`counterOccupancy`. KPI tiles show the selected group's own counters, never sums computed by the
app. The side column (from 1024 px, above the timeline below it) holds `RequestCard` (PENDING
items, Conferma / Rifiuta through `ActionConfirmSheet`, owned by `TodayScreen` so the sheet
survives the card leaving the list) and `CounterCard` (seats taken out of the counter capacity,
counted with `occupiesSeats`). A `CONFIRMED` / `NO_SHOW` row gets a quick "Arrivato" button
(one press, `seat`); from 1024 px every row reserves the same action slot
(`<testID>-action-slot`, `sizes.touchTarget * 3`) so the right edges align. Results and quick
action errors are announced in the polite live region `today-status`.

New reservation entry (chapter 05): below 1024 px a FAB (`today-new-fab`, `sizes.fab`, bottom right,
offset by `pageMarginMobile` above the tab bar, which already pads the bottom safe-area inset; scroll content padded by
FAB height + `gutterMd`); from 1024 px a header button (`today-new-button`, no FAB). Both
are `Pressable`s outside the loading / error / empty branches (so also offline) and push
`/reservations/new`; the accessible name is `today.new`, the `add` icon is decorative.

Reservation rules shared by Oggi, the detail and later Prenotazioni live in
`src/features/reservations/`: `status.ts` (`availableActions`, `notifiesGuest`, `isLate`,
`occupiesSeats`), `tableLabel.ts` ("T3 · Sala" from the `tables` / `areas` lookups) and
`actionFailure.ts` (`classifyActionFailure`: offline, validation, conflict, forbidden, not
found, generic with `traceId`). `canMarkNoShow(item, now)` offers "No-show" only from start +
`LATE_AFTER_MIN` (15 min, the backend grace period, E8-5); `ReservationActions` shows the action
alert and offline banner also when no actions are left (task 04-12).

### New reservation (chapter 05)

Decisions in ADR 012 (client-side slots, one forced retry, BD-11 workaround, inline table list,
unsaved-form guard and navigation guard registry).

Pure rules in `src/features/reservations/`. `slots.ts`: `slotsForDay` gives the `Slot`s
(`time`, `startAt`, `shiftId`, `shiftName`) of a service date from the active shifts of that
ISO weekday that fit the chosen area kind: ROLLING from `start` to `lastSeating` every
`slotInterval`, FIXED from `seatings`, times before `start` of a midnight-crossing shift on the
next calendar day. Wall-clock times become instants with `TZDate` in the restaurant zone (so the
offset follows the day, DST included, whatever the device zone); sorted, merged by instant, and
for today the slots before `now` are dropped. `todayInZone` gives the restaurant-local date.
`noSlotReason` (same input) says why a date has no slot: `noShifts` (no active shift that weekday),
`areaNotServed` (shifts that weekday but none for the area kind) or `allPast` (today, every slot
before `now`); `null` exactly when `slotsForDay` is not empty.
`newReservationSchema.ts`: the flat zod form schema (messages are `new.validation.*` keys;
`time` holds the chosen slot's `startAt`; "name or phone" is required only in booking mode),
`toCreateRequest(values, { force, walkInName })` building the
`ManagerCreateReservationRequest` (E.164 phone, `null` for empty text, no `startAt` and
`walkIn: true` for a walk-in, `tableIds` only with a chosen table) and `tableFits` (capacity,
never forced). A walk-in with no name and no phone is sent with `guest.fullName` =
`walkInName` (`new.guest.walkInName`, "Walk-in"), because E8-7 needs one of the two.

`api.ts` `useCreateReservation()`: `POST /reservations` with the body as built by
`toCreateRequest`, not optimistic, throws `ApiProblemError` on a non-2xx. On success it
invalidates `['dashboard']`, `['reservations']`, `['calendar']` and then writes the item to
`['reservations','byCode',code]` (after the invalidation, which would otherwise mark the fresh
detail stale); on failure no cache is touched. `createFailure.ts` `classifyCreateFailure(error)`
gives `offline` (not an `ApiProblemError`), `validation` (400 `VALIDATION_ERROR` with at least
one field error), `slotTaken` (409 `SLOT_TAKEN`), `rule` (422 with one of the three codes, plus
`minPartySize` / `maxPartySize` / `lastBookableDate` read from `ApiProblemError.extras` when of
the right type), `notFound` (any 404), `forbidden` (403 `FORBIDDEN`) and `generic` (everything
else, with the `traceId`).

Form fields (task 05-03): `src/components/DateField` takes `label`, `value` (`YYYY-MM-DD`), `min`,
`onChange`, `error`, `disabled`, `testID`. The web build (`DateField.web.tsx`) renders a native
`<input type="date">` and enforces `min` in the browser; the native/Jest build (`DateField.tsx`) is
a numeric `TextInput` that inserts dashes while typing (placeholder `common:dateField.placeholder`)
and leaves the `min` check to the form. `features/reservations/SlotPicker` shows `Slot[]` as a
radiogroup of chips (`new-reservation-slot-<HHmm>`) that wraps, grouped under the shift name when
the day has several shifts; its `value` is the chosen slot's `startAt` (`''` for none). On the web
the chips are `View`s with `aria-checked` (RN's `Pressable` drops it in Jest), a single tab stop and
arrow keys with wrap-around (ADR 008). `features/reservations/PhoneField` holds
`{ countryCode, number }` in two separately named inputs with one label, one format hint and one
error for the pair; it passes the text through as typed and the schema normalises it.

Form and screen (task 05-04): `NewReservationForm` (`shifts`, `areas`, `tables`, `timezone`,
`defaultLocale`, `onSaved`, optional `onDirtyChange`, `onCancel`) is react-hook-form with
`zodResolver(newReservationSchema)`; the controls are `SegmentedControl` (mode, area, language),
a party stepper, `DateField` (`min` = today, web) with `SlotPicker` (slots recomputed from the
date and the area kind; a chosen time no longer offered is cleared; the empty day shows
`new.time.none` and only the walk-in can be submitted), `PhoneField`
and text inputs. Phone and e-mail labels carry "(facoltativo)" (`new.guest.optional`; `PhoneField`
takes an optional `label`, default `new.guest.phone`, used as the visible text and as the number input's accessible name: label in name, WCAG 2.5.3); booking shows the
helper `new.guest.nameOrPhoneHint`; walk-in labels the name optional and hides phone, e-mail and
guest language behind `new-reservation-add-contacts` (`new.guest.addContacts`), which stays open
once pressed, values being kept in form state across mode switches. The phone is composed as `+` + the digits of the country code + the digits of the
number (spaces and dashes dropped), so a code typed with or without `+` gives the same E.164.
Checks the schema cannot express run in the submit handler: a date before today (error on the
date) and, for area COUNTER, the BD-11 workaround (no table chosen sends the first active shared
table of a COUNTER area by `sortOrder` in `tableIds`; a party above `tableFits` is an error under
the area and nothing is sent). A synchronous ref guards double submit and stays locked after a
`201`; submit is disabled while pending, offline, or for a booking on a day without slots. `400`
field errors go on their fields (server message as is); an unknown field is a generic form alert.
Why it cannot be saved (task 05b-02): above the submit, in both the mobile and the dialog footer,
`new-reservation-blocked-reason` shows the `new.blocked.*` text of `noSlotReason` (weekday name or
area label interpolated); offline shows `new.blocked.offline` and wins over a slot reason; walk-in
never shows a slot reason. The text is linked to the disabled submit (`accessibilityHint` on
native, `aria-describedby` on the web, ADR 008). The old helper under the time field is removed.
On the web each field with an error also has `aria-describedby` and `aria-errormessage` naming the
id of its error text (`useId()`, ADR 008, absent without an error and on native); `PhoneField` points
both inputs at its one error, `DateField.web` does the same.
`onDirtyChange(isDirty)` is for the unsaved guard (task 06). The form never navigates.

Errors, force and table (task 05-05): every `classifyCreateFailure` kind maps to one form alert
(`new-reservation-form-error`, the only `role="alert"`; the text never contains a countdown): `slotTaken`
(`new.errors.SLOT_TAKEN`, never forceable, E7-3 / E8-7), `rule` (`new.errors.<code>`: the range of
`minPartySize` / `maxPartySize`, `lastBookableDate` formatted as a calendar day with `formatDate` at
noon UTC so no device zone moves it; plus the button `new.force`), `forbidden` (`common.errors.FORBIDDEN`,
invalidates `['me']`; the form observes `useMe` so the refetch runs), `notFound` (`new.errors.NOT_FOUND`,
clears the table and invalidates `['tables']`), `generic` (with the `traceId`); `offline` only shows the
`OfflineBanner`. "Forza le regole" resends the body of the last save plus `force: true` through the same
guarded `send` (a second press while pending sends nothing, a refused retry offers it again); any field
edit, or switching to walk-in, clears the failure and so the offer. After every failed save the polite
live region `new-reservation-status` holds `new.status.failed`. The alert block is keyed per failure and
scrolls itself into view (`onLayout` + `scrollTo`), so in the dialog (submit in a fixed footer) it is
never hidden. `now` is refreshed by a one-minute interval (cleared on unmount), so past slots of today
disappear and a chosen slot that vanishes is cleared. `TablePicker` (`tables`, `areas`, `areaKind`,
`partySize`, `value`, `onChange`, `disabled`) is a radiogroup (`new-reservation-table`): "assign
automatically" first, then the active tables of the areas of that kind by area and table `sortOrder`;
a table `tableFits` rejects is a disabled radio with `new.table.tooSmall`; it calls `onChange("")` itself
when the chosen table no longer fits or is no longer listed. On the web the options are `View`s with
`aria-checked`, one tab stop and arrow keys (as `SlotPicker`).

`NewReservationScreen` (no props) loads shifts, areas, tables and restaurant (loading, error with
Riprova, `OfflineBanner` while the form is not shown; the form has its own banner) and passes the
restaurant `timezone` / `defaultLocale`. Below 1024 px it is an opaque screen
(`new-reservation-screen`) with a header (back arrow `new.back`, title). From 1024 px it is a
centred dialog of `sizes.compactContentMaxWidth` (`new-reservation-dialog`) in a transparent
`Modal` with `useModalDialog` (one named dialog, Esc, focus in and back to the opener) and the
scrim `new-reservation-scrim`; the scrim sits beside a non-modal frame that holds the dialog,
because a sibling of an `aria-modal` panel counts as hidden for assistive tech and Testing
Library. Closing is `router.back()` when possible, else `router.replace('/')`; a save does
`router.replace('/reservations/<code>')`, the detail opening from the cache seeded by the
mutation. The route is declared `transparentModal`, `animation: "none"` in `app/(app)/_layout.tsx`.

Unsaved guard (task 05-06): `NewReservationForm` also reports `onEditedChange` (dirty fields other
than the walk-in / booking `mode`, so the switch alone never asks; `onDirtyChange` still counts it).
While the form is edited `NewReservationScreen` is "armed" and every way out opens a `FormSheet`
("Continua a modificare" / "Esci senza salvare"; the `new-reservation-unsaved` view wraps its
buttons, which sit in the sheet content because `FormSheet` has no testID prop). Two paths, because
`usePreventRemove` only sees a route being *removed*: back arrow, Annulla, Esc, scrim, close button
and browser back pop the route (`router.back()`), so `usePreventRemove(armed, ...)` catches them.
tab bar and sidebar (`AppShell`) *push* a route that is not in the stack, so nothing is removed and the
form would just go out of focus (in a `Slot` it is unmounted and the input lost). They therefore go
through the navigation guard registry (`src/components/navigationGuard.ts`, task 05-09):
`AppShell` calls `requestNavigation(route, () => router.navigate(route))`; with no guard it runs at
once, otherwise the registered guard gets `(route, proceed)` and decides. One guard at a time (the
last registered wins, unregistering a stale one does nothing). While armed the screen registers a
guard that opens the sheet; `router.navigate` itself is never reassigned. Both paths store a
"replay" (`repeat()` of the blocked removal, or closing the form route with `back()` /
`replace('/')`, because in a real stack the route stays mounted under the pushed tab, and then
`proceed()`): "Continua" drops it,
"Esci" sets `released` (prevention lifted in that render) and replays it in an effect. A saved
form sets `released` before `router.replace` to the detail, so that is never blocked. `useBeforeUnload(armed)`
(`*.web.ts`: one `beforeunload` listener calling `preventDefault`; native: no-op) asks the browser
before a tab close or reload. Esc with the sheet open closes only the sheet (`useModalDialog`
topmost). Limit: only the shell entries ask the registry; a `Link` or `router.push` to another tab does not.

### Reservation detail URL

The manager API has no `GET /reservations/{id}`. The detail route uses the reservation
**code** (`/reservations/K7M2QX`): the screen reads the reservation from the query cache when
it was opened from a list, and otherwise loads it with `GET /reservations?q=<code>` and keeps
the item whose `code` matches exactly. Actions and edits use the item's `id` and `version`.

### URL state

Filters and selections that a user may want to keep on reload or share live in search
params: Prenotazioni `from`, `to`, `status`, `q`; Calendario `month`, `day`; Oggi `shift`.

## Server state

- All server data goes through TanStack Query and the generated client. No direct `fetch`.
- Client wiring (ADR 003): `src/features/auth/apiClient.ts` exports `apiClient`
  (`openapi-fetch` over `src/api/schema.d.ts`, base URL from `getApiBaseUrl()`,
  `X-Client: web`, `credentials: 'include'`) and `queryClient.ts` exports
  `createQueryClient()` (no persister, refetch on window focus, default `staleTime` 0). The
  root layout creates one QueryClient per app instance. Auth, refresh and 401 handling are
  `apiClient.use(authMiddleware)` (chapter 02, see Auth and token storage).
- One file of query hooks per feature (`src/features/<name>/api.ts` or similar), exporting
  hooks such as `useTodayDashboard`, `useReservations`, `useReservationAction`.
- **Query keys** (stable, hierarchical):

  | Key | Endpoint |
  |-----|----------|
  | `['me']` | `GET /me` (`useMe`: enabled only when signed in, `staleTime` 60 s so that a route remount does not refetch; invalidated after a successful e-mail verification; cleared with the whole cache on sign-out) |
  | `['restaurant']`, `['restaurant','onboarding']`, `['restaurant','booking-settings']`, `['restaurant','translations',locale]` | restaurant endpoints |
  | `['dashboard','today']` | `GET /dashboard/today` |
  | `['reservations','list',filters]` | `GET /reservations` (infinite query, `nextCursor`) |
  | `['reservations','byCode',code]` | `GET /reservations?q=code` |
  | `['calendar',month]` | `GET /calendar` |
  | `['areas']`, `['tables']`, `['combinations']`, `['shifts']`, `['closures']`, `['api-keys']` | layout, schedule and key endpoints |

- **Freshness:** dashboard refetches every 30 s while the page is visible, and on focus and
  reconnect; the other queries refetch on focus. `generatedAt` is shown as "Aggiornato alle …".
- **Mutations:** reservation actions update the affected item in the dashboard and list caches
  optimistically and roll back on error; on success they invalidate `dashboard`,
  `reservations` and `calendar`. Settings, layout and schedule mutations are not optimistic
  and invalidate their own key.
- **Mutation keys:** `['verify-email']` keeps the outcome of the verification (and the token
  for "Riprova") in the mutation cache, because `router.replace` remounts the screen; the
  entry is removed on a real unmount (also while the request is still pending) and on
  sign-out (memory only, never persisted).
- **Optimistic locking:** every `PUT`/`PATCH` sends the `version` read with the resource.
- **No persistence of the query cache** across reloads: it holds guests' personal data and
  must not be written to browser storage. Offline after a reload therefore shows the offline
  state without data.
- Lookups needed by several screens (`areas`, `tables`, `shifts`) are long-lived
  (`staleTime` 5 min) and used to show "T3 · Sala" from `tables[].id` → `areaId` → area name.

## Local state

- Component state (`useState`, `useReducer`) by default; React context only for app-wide
  values: session, theme, breakpoint, locale. No global store library.
- Form state stays inside the form; drafts are kept in memory so that a forced re-login
  restores them (ADR 001). Unsaved-changes guard on navigation and on browser close.
- Browser storage (`localStorage`) only for non-personal UI preferences, e.g. a manual theme
  override. Never tokens, never guest data.

## Auth and token storage

Defined by ADR 001; summary:

- Web: access token in memory only; refresh token in the API's `HttpOnly` cookie; every
  manager request sends `X-Client: web` with `credentials: 'include'`.
- Session lifetime: access token 15 min; refresh on every page load, before `expiresIn`
  elapses, on tab focus after a pause, and on any `401 UNAUTHORIZED`. The 30-day session is
  sliding, so regular users never see Login. Login only after `401` on refresh
  (`TOKEN_EXPIRED`, `TOKEN_REUSED`, `UNAUTHORIZED`).
- Refresh is single-flight in a tab and coordinated across tabs (Web Locks + BroadcastChannel).
- Logout and logout-all clear the in-memory token, the query cache, and notify other tabs.
- **Role:** from `GET /me` → `memberships[].role`. v1 supports one restaurant per session; with
  several memberships the app uses the one matching the token's tenant. Non-OWNER users get
  the read-only mode of design review B6. The server is the authority (`403`); the UI only
  hides what would fail.
- Native (later): `expo-secure-store` behind the same `tokenStorage` interface.

Implementation (chapter 02, ADR 005), all in `src/features/auth/`:

| Module | Role |
|--------|------|
| `tokenStore.ts` | in-memory access token and expiry (`expiresIn`), `subscribe`, `clear(reason)` with `logout`, `expired`, `reused`, `remote`; `clear` on an empty store does not notify |
| `refresh.ts` | `refreshSession()`: single-flight `POST /auth/refresh` through `refreshClient` (same config as `apiClient`, no auth middleware, avoids an import cycle); result `ok`, `unauthorized` (with `code`) or `network` (also 429 and 5xx); runs inside the cross-tab lock |
| `baseUrl.ts` | `getApiBaseUrl()` (re-exported by `apiClient.ts`) |
| `authMiddleware.ts` | adds `Authorization: Bearer` except on public auth paths (login, register, verify-email, resend, refresh, logout, logout-all); on `401` retries once with a newer token already in the store, otherwise refreshes once and retries; refresh `401` clears with `reused` (`TOKEN_REUSED`) or `expired`; no refresh when the request was sent without a token |
| `problem.ts`, `rateLimit.ts` | RFC 9457 parsing, `Retry-After` (default 30 s, minimum 1 s), field errors, `useCooldown` |
| `useResendVerificationFlow.ts` | the one resend-verification flow (mutation, synchronous in-flight guard, 429 cooldown, `offline`/`generic` failure, `sent`) used by Sign-up, `ResendVerificationForm` and `UnverifiedEmailBanner`; the caller validates the e-mail |
| `tabSync.web.ts` / `.native.ts` | Web Locks `hmt-auth-refresh` around the refresh (a tab that waited reuses a token received meanwhile); BroadcastChannel `hmt-auth` with `token` and `signed-out` messages, no echo of remote events; without Web Locks still broadcasts; after a local logout ignores `token` messages until a local sign-in; native is a no-op |
| `SessionProvider`, `SessionGate`, `useSession` | bootstrap, status, scheduled and visibility refresh (a `401` there clears with `expired`, a network failure retries after 30 s), launch and offline screens |
| `nextParam.ts` | `buildLoginHref`, `safeNext` (see Guards) |

Known limit: refresh tokens are single-use with no grace window, so a reload exactly while a
refresh is in flight can lose the rotated cookie and end the session with `TOKEN_REUSED`.
Only a backend grace window can remove it.

## Error handling

All API errors are RFC 9457 `Problem` documents; the app branches on `code`, never on text.

| Case | Handling |
|------|----------|
| Network error, offline | `OfflineBanner`, cached data read-only, mutating actions disabled |
| `400 VALIDATION_ERROR` | `errors[].field` mapped to form fields, showing the server `message` as is (not translated; password rules are only known to the server); unknown fields → generic form-level message |
| `401` | handled by the auth layer (refresh, retry once, then Login with `next`) |
| `403 FORBIDDEN` | read-only notice; refetch `/me` in case the role changed |
| `404 NOT_FOUND` | not-found state in the screen (deleted or other tenant) |
| `409 CONCURRENT_MODIFICATION` | "Modificata da un altro dispositivo", reload the resource, keep the user's input when possible |
| `409 SLOT_TAKEN`, `INVALID_STATE_TRANSITION` | explain and refetch |
| `422` business rules (`SLOT_NOT_BOOKABLE`, `PARTY_SIZE_NOT_ALLOWED`, `OUTSIDE_BOOKING_WINDOW`) | explain; offer "Forza le regole" (`force`) where the API allows it |
| `429 RATE_LIMITED` | wait `Retry-After` (30 s if missing or invalid): a stable `role=alert` message said once, a separate countdown that is not a live region, the action disabled until it elapses |
| `5xx`, unknown | generic error with "Riprova" and the `traceId` to quote |
| Render error | error boundary per route with "Ricarica" |

- Every `code` has an i18n message; unknown codes fall back to the generic one.
- Setup screens (chapter 03) read failures as `ApiProblemError` from
  `@/features/setup/apiProblem` (ADR 009); any other error counts as a network failure
  (`OfflineBanner`). A `429` on a setup endpoint is handled like an unknown error: the contract
  documents it only on `/auth/**`.
- Reservation actions (chapter 04) classify failures once with `classifyActionFailure`
  (`src/features/reservations/actionFailure.ts`); `ActionConfirmSheet`, `ReservationActions`,
  `ReservationRow` and `TodayScreen` map its kinds to their messages.
- Creating a reservation (chapter 05) classifies failures once with `classifyCreateFailure`
  (`src/features/reservations/createFailure.ts`); the `422` extras come from
  `ApiProblemError.extras`.
- Action results ("Prenotazione confermata") are announced in a polite live region
  (`reservation-status` in the detail, `today-status` on Oggi); inline states for screen data.
- Forms (Login, Sign-up, resend) share the same patterns: field errors with `aria-invalid`, a
  form-level alert, a synchronous in-flight guard against double submit, success messages in
  an always-mounted polite live region.
- Never log personal data or tokens. Crash reporting is a devops decision (not in v1 scope).

## Theme

- `src/theme` implements `docs/design/tokens.md`: light and dark palettes, typography,
  spacing, sizes, radii, motion. Components read tokens through `useTheme()`; no hard-coded
  colours or sizes.
- Colour scheme: the device preference (`src/theme/themePreference.ts`, `system | light |
  dark`, task 05b-07) over the system scheme. `ThemeProvider` reads both through
  `useSyncExternalStore` (the store and React Native `Appearance`; on the web RNW maps it to
  `prefers-color-scheme`); `light` / `dark` override the system and ignore its later changes,
  `system` follows it live; a missing system scheme falls back to light. `useTheme()` throws
  outside `ThemeProvider`.
- The preference is read synchronously once at module load, so the first render already has
  the stored choice (no flash). Web: `localStorage["hmt-theme"]` (plain value); unknown or
  missing value, or unavailable / throwing storage → `system`; a failed write keeps the choice
  in memory. Native: memory only, not kept after a restart (deferred to the first native build,
  user decision 2026-12-09). Other tabs pick a change up on their next load (no live sync).
- The choice is made in Impostazioni → Aspetto (`/settings/appearance`, `AppearanceScreen`,
  a `SegmentedControl`): applied at once, no save step, no API call, every role.
- Breakpoints: `useBreakpoint()` returns `compact` (< 1024) or `expanded` (≥ 1024), from
  `useWindowDimensions`; it needs no provider.
- Fonts (Alata, Instrument Sans, Spline Sans Mono) are bundled and loaded with `expo-font`
  in `app/_layout.tsx`, one file per weight under the family names used in
  `src/theme/tokens.ts` (e.g. `InstrumentSans_600SemiBold`); until they load the root layout
  renders `LaunchScreen` (token-styled, system fonts, app name from i18n). A font loading
  error does not block the app: the layout continues with the fallback system fonts.
- Text scales with browser zoom and text size; touch targets ≥ 44 px (`sizes.touchTarget`:
  44 on iOS and web, 48 on Android); visible focus ring on web (browser default
  `:focus-visible`, no token, ADR 004); reduced motion respected.

## i18n

- `src/i18n/index.ts` creates one i18next instance, initialised synchronously with bundled
  resources (`initAsync: false`), `it` default and fallback, `defaultNS` `common`;
  `setLanguage('it' | 'en')` switches it. Keys are typed from the Italian resources
  (`i18next.d.ts`); an unknown key is a TypeScript error.
- One namespace per feature in `src/i18n/locales/{it,en}/<ns>.json`: `common`, `auth`,
  `onboarding`, `today`, `reservations`, `floor`, `settings`. A test keeps `it` and `en` keys
  and placeholders identical.
- Components call `useTranslation(ns, { i18n })` with the instance from `@/i18n`, so they work
  with or without the `I18nextProvider` mounted in the root layout (same instance).
- `format.ts`: `formatTime(date, timeZone)` is always `HH:mm` 24 h; `formatDate(date, timeZone, now = new Date())`
  is a long date with weekday in the active language ("Giovedì 3 dicembre", "Thursday, December 3"),
  with the year only when it differs from the year of `now` in the same zone (both read with `Intl`
  in `timeZone`). Both use `Intl`.
- `ToggleSwitch` (`src/components/`, task 05b-09): the iOS-style switch drawn by the app on every
  platform (51 × 31 track, 27 px white thumb, primary when on), role switch with `aria-checked` /
  `aria-disabled` and Space / Enter on the web, 44 pt target; used by Regole.
- Shared components (design review, section 6): `StatusChip`, `SegmentedControl`, `Chip`,
  `ReservationRow`, `KpiTile`, `BottomSheet`/`Dialog`, `SettingsRow`, `RequestCard`,
  `CounterCard`, and the state components `LoadingState`, `ErrorState`, `EmptyState`,
  `OfflineBanner`, `ReadOnlyNotice` (uses `Icon`).
- Setup building blocks (chapter 03): `FormSheet` (`title`, `onClose`, `actions`; mounted only
  while open, inside a transparent React Native `Modal` (ADR 007) so it covers the whole app, tab bar
  included (on the web react-native-web portals it to `body`; inside the screen the tab bar
  would paint over it, QA A-1); bottom sheet below 1024 px, centred dialog from 1024 px
  (centred in the window, sidebar included), testIDs `form-sheet`, `form-sheet-bottom|dialog`,
  `form-sheet-scrim`; web: `role=dialog`, `aria-modal`; the dialog behaviour is the shared hook
  `useModalDialog({ title, onClose })` (`{ modalProps, panelProps }`, also used by the reservation
  detail): Esc through a capture-phase `document` keydown listener, so it works from a focused
  `TextInput` too, calling the latest `onClose`, only for the topmost open dialog (module-level
  stack); `Modal.onRequestClose` is passed on native only: react-native-web's Modal also closes on
  keyup Esc, which would be a second close; focus moves in and returns to the opener); `SegmentedControl` (`label`, `options`, `value`, `onChange`, `disabled`; radiogroup,
  arrow keys on web, 44 pt targets; on the web it also sets `aria-checked` / `aria-disabled`,
  because react-native-web 0.21 does not turn `accessibilityState` into ARIA attributes, ADR 008;
  the `ShiftForm` day checkboxes and area radios do the same. `TabBar` and `Sidebar` keep
  `accessibilityState` for native and on the web add `aria-current="page"` to the active entry only).
  On the web react-native-web's `Modal` adds an outer `role="dialog"`: `FormSheet` names it
  (`aria-label` = title, passed through `Modal`) and, once it detects that the `Modal` ref is a DOM
  node, drops `role`, `aria-modal` and the name from the inner panel (kept as a focus target, `tabIndex`
  -1), so the browser tree has one dialog named with the title. Where the `Modal` is not a DOM node
  (Jest's mock) the panel stays the named, modal dialog. No `aria-hidden` anywhere.
- `useRole()` (`src/features/auth/useRole.ts`): `{ role, canEdit, isLoading }`. One membership in
  `GET /me`: its role; several: the one matching `GET /restaurant` (`['restaurant']`, requested
  only then). `canEdit` is true only for OWNER; unknown, loading or failed means false.

## Infrastructure

| Environment | Web app | API | Notes |
|-------------|---------|-----|-------|
| Local | `http://localhost:5173` (Expo web dev server) | `http://localhost:8080` | only origin allowed by the backend `local` profile; port 8081 is the backend actuator; test in Chrome or Firefox |
| Production | `https://holdmytable.devarchitect.it/` | same origin, `/api/` | user's VPS, reverse proxy (nginx or Caddy) in front of the static web build and the backend |

- Build: static web export of the Expo app, served by the reverse proxy, with a fallback to
  the app for every route (direct load and reload).
- API base URL: `http://localhost:8080` locally, the page origin in production. It is not a
  secret and needs no `.env` file. Injection rule, implemented once in `src/features/auth`
  (task 01-05): use `process.env.EXPO_PUBLIC_API_BASE_URL` if it is set (native builds and
  special cases); otherwise `http://localhost:8080` when `__DEV__` is true (Expo dev server,
  `npm run web`); otherwise `window.location.origin` (static web export, same origin as the
  API behind the reverse proxy). No value is committed.
- Project setup (task 01-01): Expo SDK 58, Expo Router, TypeScript `strict`, path alias `@/`
  for `src/`. Scripts: `start`, `web` (dev server on port 5173, `expo start --web --port 5173`),
  `lint` (ESLint with `eslint-config-expo`, then `format:check`), `format` and `format:check`
  (Prettier), `typecheck` (`tsc --noEmit`), `test` (`scripts/test.sh` around Jest with the
  `jest-expo` preset, React Native Testing Library, MSW), `api:generate`
  (`openapi-typescript docs/api-contract/openapi.yaml -o src/api/schema.d.ts`).
  Playwright (`npx playwright test`, tests in `e2e/`) starts the web dev server itself and runs
  on Chromium, Firefox, WebKit and an iPhone and an Android profile.
- Test tooling (task 04-14): `npm run e2e` (`scripts/e2e.sh`) runs the whole Playwright suite
  (arguments passed through), prints `E2E: <passed> passed / <total> total` (total from
  `playwright test --list`) and fails unless the two are equal (failed, flaky, skipped and not-run
  tests all count); CI uses it. Tests run in a fixed device time zone that is neither UTC nor the
  restaurant zone: `TZ=America/New_York` in `scripts/test.sh`, `timezoneId: "America/New_York"` in
  `playwright.config.ts`. `npm run lint` also runs `scripts/check-task-budget.sh`
  (`npm run check:tasks`): a file in `docs/tasks/` with `Source (n):`, n > 4, fails unless it has a
  `budget-exception:` line. CI shellchecks every `scripts/*.sh`.
- Test setup: MSW runs in Jest through `src/test/` (`setup.ts`, `server.ts`, typed `http`
  factory from `openapi-msw`); unhandled requests fail the test. `src/test/environment.js`
  keeps Node's `fetch` because jest-expo replaces it with native stubs that MSW cannot
  intercept. `openapi-typescript` needs an npm `overrides` entry in `package.json` (it declares
  a peer dependency on TypeScript 5, Expo SDK 58 uses 6).
  Drop the override once `openapi-typescript` declares TypeScript 6 support.
- Jest fake timers keep `nextTick`, `setImmediate` and `queueMicrotask` real
  (`jest.config.js`), because expo-router's `renderRouter` installs fake timers and Node's
  `fetch` (so MSW) would hang. Route tests register a refresh handler and a `/me` handler from
  `src/test/sessionHandlers.ts` before rendering.
- End-to-end tests run against a mocked manager API (ADR 006): `e2e/support/mockApi.ts` and
  `fixtures.ts` fake the auth endpoints and `/me` with single-use refresh cookies, abort any
  request to another origin, and fail the test on unhandled calls. On WebKit the mock cookie
  is not `Secure` and is read from the context jar. The real backend and Mailpit are checked
  per task and per chapter as described in `docs/backend-testing.md` (ADR 006, point 5).
- Warning: `src/test/environment.js` extends the environment that `jest-expo/jest-preset`
  exposes as `testEnvironment` (jest-expo has no `exports` map, no public environment entry and
  no option to keep Node's network globals); re-check it on every jest-expo upgrade. Its
  `customExportConditions` (`node`) apply to all packages in Jest, not only MSW.
- Jest must exit by itself (ADR 010). `npm test` runs `scripts/test.sh`, which passes its arguments to
  Jest and fails when the output contains "failed to exit gracefully" or "Jest did not exit one
  second after" (Jest only warns, the exit code stays 0). `--forceExit` is never used. Cause
  found in task 03-11 with `async_hooks`: TanStack Query mutations have their own 5-minute
  `gcTime`, so a `QueryClient` whose `mutations` options lack `gcTime: Infinity` leaves one
  timer per mutation after the test. The shared helpers `src/test/{renderWithSession,
  queryWrapper,renderRoutes}.tsx` and the own clients of `src/features/floor/api.test.tsx` and
  `src/features/onboarding/api.test.tsx` all set `mutations: { gcTime: Infinity }`, and
  `scripts/test.sh` fails `npm test` (and CI) if the warning comes back. Find a
  handle with `npx jest --detectOpenHandles <path>`; it did not report this one, a `-i` run with
  an `async_hooks` hook on `Timeout` did.
- Automated checks (task 03-11), all run by `npm run lint` and in CI:
  - Formatting: Prettier 3 (`.prettierrc`: `printWidth` 100, all other options default),
    `.prettierignore` (generated API types, glyph map, build and report folders, `.claude/`,
    markdown and `docs/`). `npm run format` writes, `npm run format:check` verifies, and
    `npm run lint` runs ESLint and then `format:check`.
  - Style literals (`eslint.config.js`, `no-restricted-syntax`, files under `src/` and `app/`,
    not `src/theme/`, `src/test/` or tests): no number literal (other than 0 and a border width
    of 1) for spacing, size, radius, font, opacity or position keys, no `#`/`rgb(`/`hsl(`
    colour literal and no named colour in `color` / `*Color` keys. Percentages and `flex` are
    allowed.
  - API problem error (`no-restricted-syntax`, tests included): `ApiProblemError`,
    `isNetworkError` and `traceIdOf` can be imported or re-exported only from
    `@/features/setup/apiProblem` (or `./apiProblem` inside `setup/`) (ADR 009).
- `npm audit` shows 20 moderate findings, all dev tooling: `glob` and `minimatch` ranges pinned
  by Jest (`test-exclude`) and by `expo` (`@expo/fingerprint`); the only fixes offered are
  downgrades (`jest@30.4.2`, `expo@52`) and are not applied.
- The Playwright `webServer` runs `npm run web` with `CI=1`, so Expo never waits for a prompt
  or opens a browser.
- Web build output is `single` (one `index.html`, client-side routing), which gives the SPA
  fallback required above; the export command and hosting are chapter 06.
- Fonts and icons: bundled packages `@expo-google-fonts/{alata,instrument-sans,spline-sans-mono}`,
  `expo-font` and `@expo/vector-icons` (`MaterialIcons` is no longer used anywhere, replaced by Material Symbols
  Outlined below via `Icon`, which is built on its `createIconSet`); loading is done in the root layout (task 01-05).
- Icons, Material Symbols Outlined (task 03-01, ADR 004 point 4 amended): package
  `@expo-google-fonts/material-symbols-outlined` (400 Regular, unfilled; only the 976 KB TTF is
  bundled). The package has no glyph map, so `src/assets/icons/materialSymbolsOutlined.glyphMap.json`
  (name to code point, generated from the font cmap by
  `scripts/generate-material-symbols-glyphmap.py`) is committed. The `Icon` wrapper (`src/components/Icon.tsx`, 03-02, decorative, `IconName` type) builds
  `createIconSet(glyphMap, 'MaterialSymbolsOutlined', require(<ttf>))` from `@expo/vector-icons`,
  which loads the font itself on first mount: `app/_layout.tsx` needs no change. Glyph names are
  snake case (`table_restaurant`, `visibility_off`), not kebab case as in `MaterialIcons`. A Jest
  test checks that every glyph of the app and the designs is in the map.
- `scripts/seed-local.sh` (task 03-01): local-only script that creates a published restaurant on
  the local backend (see `docs/backend-testing.md`); never run in CI.
- HTTPS only outside local; CSP on the web host (recommended by ADR 001).
- Backend settings: `CORS_ALLOWED_ORIGINS` and `MANAGER_APP_BASE_URL` set to
  `https://holdmytable.devarchitect.it`.
- CI (task 01-09): `.github/workflows/ci.yml` runs on pull requests to `main` and pushes to
  `main` (superseded runs on the same ref are cancelled; `contents: read`, no secrets, Node 26
  with npm cache). Job `checks`: `npm ci`, lint (ESLint and the Prettier check),
  `shellcheck scripts/test.sh`, typecheck, `npm test` (fails on a Jest worker leak),
  `npm audit --audit-level=high`,
  then `npm run api:generate` and `git diff --exit-code src/api/` (committed types match the
  contract). Job `e2e`: installs the Playwright browsers and runs `npx playwright test` on all
  five projects; the HTML report is uploaded as an artifact on failure. Make both jobs required
  checks in the GitHub branch protection of `main`.
- Deployment and monitoring belong to the devops agent (`docs/tasks/devops-web-hosting.md`).

## Libraries

Decided in ADR 002 (2026-12-02):

| Topic | Choice |
|-------|--------|
| API client (`npm run api:generate`) | `openapi-typescript` generates types into `src/api/`; requests through `openapi-fetch` (middleware for ADR 001); hooks with `openapi-react-query` / `queryOptions` inside each feature |
| Server state | `@tanstack/react-query` |
| i18n | `i18next` + `react-i18next`, typed keys; dates and numbers formatted with `Intl` |
| Dates and time zones | `date-fns` + `@date-fns/tz` (`TZDate` in `restaurant.timezone`) |
| Forms | `react-hook-form` + `zod` + `@hookform/resolvers`; schemas per feature, mirroring contract limits |
| Unit and component tests | Jest + React Native Testing Library; MSW with typed handlers from `openapi-msw` |
| End-to-end tests | Playwright (Chromium, Firefox, WebKit, phone device profiles) |
