# Spec

Version 1 (v1). Last update: 2026-12-02.

## Goal

Give restaurant owners and staff one place to manage incoming table reservations
(today's service, reservation list, monthly calendar, floor layout, opening hours and
booking rules) and replace manual and phone-based booking.
v1 covers features 1–8 of `docs/notes/features.md` (access, onboarding, restaurant,
floor layout, hours, today, reservations, website and integrations); features 9–12 are out
of scope (confirmed 2026-12-02).
The app connects to the existing HoldMyTable backend (manager API,
`docs/api-contract/openapi.yaml`); the backend is not part of this repository.

## Platform (v1)

- **Web only.** v1 ships as a web app built with Expo (React Native Web) and served from
  a web host. No App Store or Google Play release in v1, to avoid store fees.
- **Responsive, mobile browser first-class.** The app must work equally well on a phone
  browser (Safari iOS, Chrome Android) and on a desktop or tablet browser at the host stand.
- The code base stays React Native so that native store builds can be added later
  without a rewrite. Web-only APIs are kept behind small platform modules.

### Supported browsers

Last two major versions of: Safari iOS, Chrome Android, Chrome, Edge, Firefox and Safari
on desktop. Minimum viewport width 320 px.

### Layouts and breakpoints

| Width | Layout | Navigation | Design reference |
|-------|--------|-----------|------------------|
| < 1024 px | compact (phone, small tablet) | bottom tab bar, stack screens, bottom sheets | `stitch_design/*_mobile_*` |
| ≥ 1024 px | expanded (desktop, large tablet) | left sidebar (240 px), side panels, modal dialogs | `stitch_design/*` (desktop files) |

Content in the compact layout is centred with a max width of 600 px on wider screens.

### Web requirements

- Every screen has its own URL (Expo Router); browser back / forward, reload and deep links
  work and restore the same screen, filters and selected item where the URL holds them.
- Keyboard: every action reachable with Tab / Shift+Tab / Enter / Esc, visible focus ring,
  Esc closes sheets and dialogs, focus returns to the element that opened them.
- Hover states on pointer devices; touch targets of at least 44 × 44 px on every width.
- Respects `prefers-color-scheme` by default; the user can override it in Settings → Appearance
  (System / Light / Dark, kept on this device; light and dark themes, `docs/design/tokens.md`),
  `prefers-reduced-motion` and browser zoom / text size up to 200 % without loss of content.
- Safe areas on phones (notch, home indicator) via `env(safe-area-inset-*)`.
- Unsaved forms warn before leaving the page (in-app navigation and browser close).
- No horizontal page scroll at any supported width; wide tables become lists below 1024 px.

### Authentication on the web

The manager API has a dedicated web flow: requests carry `X-Client: web`, the refresh token
is an `HttpOnly; Secure; SameSite=Strict` cookie set by the API, and the access token is kept
**in memory only** (never in `localStorage` or `sessionStorage`). On reload the app calls
`POST /auth/refresh` to get a new access token. Consequences:

- The web app must be served from the same site as the API (same registrable domain,
  e.g. `app.example.com` and `api.example.com`), and the API must allow the app origin with
  credentials (CORS). Confirmed by the backend; production uses one origin,
  `https://holdmytable.devarchitect.it` (ADR 001).
- `expo-secure-store` does not exist on the web: token storage on the web follows ADR 001
  (accepted); `expo-secure-store` is kept for a later native build.

## Users

All users sign in with e-mail and password and belong to one restaurant. Role comes from the
API (`me.memberships[].role`).

| Role | Label | Can do |
|------|-------|--------|
| OWNER | Titolare | everything: reservations, layout, hours, rules, widget and API keys, publish |
| MANAGER | Manager | read everything, operate reservations |
| STAFF | Staff | read everything, operate reservations |

Non-OWNER users see settings, layout and hours read-only, with the note
"Solo il titolare può modificare" (design review B6). API keys are hidden.

Typical contexts: the maître at the host stand on a desktop or tablet during service;
the owner on a phone browser outside service hours.

Phase 1 (decided at kick-off, 2026-12-02):

- **Sign-up by direct link only.** The service is free in v1. Login shows no "Registrati"
  link; `/register` stays reachable and the user sends the link to restaurant owners.
  This is not a security control (the register endpoint is public); closing sign-up for
  real needs a backend change.
- **No user management.** The API has no invite endpoint; restaurant staff use the owner's
  account. Read-only mode for MANAGER and STAFF is still built and covered by tests.
- **First restaurant:** one dining room with tables, an omakase counter (shared seats) and
  one table used only for aperitivo, in its own area with an aperitivo shift limited to that
  area (Q5); no shift after midnight.

Languages: Italian (default) and English, from the user's profile (`me.locale`). Both
languages are complete from phase 1; choosing the language in Account is phase 2.
Times are shown in the restaurant time zone (`restaurant.timezone`), 24-hour format.

## Screens

Routes are indicative; final names are set in `docs/architecture.md`.

| # | Screen | Route | Content | API |
|---|--------|-------|---------|-----|
| 1 | Login | `/login` | e-mail, password, show password, link to reset (phase 2); no sign-up link in v1 | `POST /auth/login` |
| 2 | Sign-up | `/register` | name, e-mail, password, restaurant name | `POST /auth/register` |
| 3 | Verify e-mail | `/verify-email` | token from link, resend | `POST /auth/verify-email`, `/resend` |
| 4 | Password reset | `/reset-password` | request link, set new password | `POST /auth/password-reset`, `/confirm` |
| 5 | Onboarding | `/onboarding` | checklist (e-mail, restaurant data, tables, shifts), progress, "Pubblica il locale" | `GET /restaurant/onboarding`, `POST /restaurant/publish` |
| 6 | Oggi | `/` | today only; shift selector built from the API shifts; KPIs (prenotazioni, coperti, da confermare, arrivati); requests to confirm; counter card; timeline; last update time; automatic refresh | `GET /dashboard/today` |
| 7 | Reservation detail | `/reservations/[code]` (sheet < 1024 px, side panel ≥ 1024 px; by code because the API has no single-reservation GET) | status, code, date and time, party, tables, guest contacts, origin, guest and internal notes; actions by status: confirm, reject, seat, unseat, complete, no-show, cancel (with confirmation, optional reason and "notify guest") | `POST /reservations/{id}/{action}` |
| 8 | Edit reservation | `/reservations/[code]/edit` | date, time, party, tables, notes; force rules after a 422 | `PATCH /reservations/{id}` |
| 9 | Prenotazioni | `/reservations` | search (name, phone, e-mail, code), date range, status filter (all 10 statuses), grouped by day, infinite scroll; no area filter and no sorting in v1 | `GET /reservations`, `GET /calendar` for day totals |
| 10 | Nuova prenotazione | `/reservations/new` (screen < 1024 px, dialog ≥ 1024 px) | booking or walk-in, party, date, time slots computed from the shifts (no availability marking), area by kind, guest (name, phone with country code, e-mail, language), guest and internal notes, optional table choice; "Forza le regole" after a 422 | `POST /reservations` |
| 11 | Calendario | `/calendar` | month grid with covers and fill level (bar + %), closed days, selected-day panel with per-shift totals computed from that day's reservations, link to the list for that day | `GET /calendar`, `GET /closures`, `GET /reservations` |
| 12 | Sala | `/layout` | areas (name, kind, bookable online), tables (label, seats, active), shared counter (max party), table combinations; sheets to add and edit | `/areas`, `/tables`, `/table-combinations` |
| 13 | Impostazioni | `/settings` | list of sections; each opens its own screen (stack, design review B7) | — |
| 13a | Locale | `/settings/restaurant` | name, address, contacts, time zone, booking URL slug, logo, IT/EN description and booking policy | `/restaurant`, `/restaurant/logo`, `/restaurant/translations/{locale}` |
| 13b | Regole di prenotazione | `/settings/rules` | confirmation mode, party min/max, booking window, minimum advance, cancellation cut-off, default duration, request expiry | `/restaurant/booking-settings` |
| 13c | Orari e chiusure | `/settings/hours` | weekly shifts (days multi-select, rolling or fixed times, after midnight, duration, max covers, area, active); closures (dates, whole day or shift, reason) with the affected reservations | `/shifts`, `/closures` |
| 13d | Widget e sito | `/settings/widget` | booking page link, widget snippet, API keys (create with name, kind and allowed domains; key shown once; rotate with grace period; revoke) | `/api-keys` |
| 13e | Account | `/settings/account` | name, language, change password, logout, logout from all devices | `/me`, `/me/password`, `/auth/logout`, `/auth/logout-all` |

Every screen handles loading, error, empty, offline, permission denied and expired session
states with the shared patterns of design review B5.

## Out of scope

Not in v1:

- Native iOS and Android builds and store publishing.
- Push notifications and notification preferences (no API; design review B4).
- Guest reminders by e-mail, SMS or WhatsApp.
- Card guarantee and no-show fees (Stripe).
- Statistics.
- Guest data export and deletion, anonymisation, account closure.
- Reservation activity history (no API; design review B2; ADR proposal pending).
- Availability marking and suggested table in new reservation (no manager API; design
  review B1; ADR proposal pending).
- Area filter and sorting in the reservation list (design review B3).
- Day navigation on Oggi: other days are reached through Calendario and Prenotazioni
  (dashboard API is today only; design review M3).
- Switching between restaurants for users with several memberships: v1 uses the restaurant of
  the signed-in token (design review M20).
- Offline editing: offline shows cached data read-only.
- Installable PWA and service worker.
- Subscription and payment to use the service, and closing open sign-up (later phases;
  need an ADR and backend work).
- Inviting and managing restaurant users (no API).

## Open questions

None.

## Resolved questions

| # | Question | Answer | Date |
|---|----------|--------|------|
| Q1 | Public booking page (guest side): does it exist, who builds it, where is it served? | It exists in the repository `hold-my-table-reservation-page` (hosted page `/{slug}`, manage page `/r/{token}`, widget). It runs on the user's VPS, the same machine as the backend and this app, on the subdomain `book.holdmytable.devarchitect.it`. That repository's CLAUDE.md still says Cloudflare Pages: wrong, to be fixed there. | 2026-12-03 (user) |
| Q2 | Which restaurant fields complete the onboarding step `profile`? | Name, phone, address line, city and postal code (backend handbook `03-restaurant-setup.md`, onboarding steps). Slug and time zone are not part of the step. | 2026-12-03 (user, from the backend docs) |
| Q3 | Paths of the links in the account e-mails (built from `MANAGER_APP_BASE_URL`)? | `/verify-email?token=` (as assumed) and `/reset-password?token=` (backend `AccountEmailHandler`); the app's password reset route is `/reset-password`. | 2026-12-03 (user, from the backend code) |
| Q4 | YAML defect in `ApiKeyView.prefix` (ADR 002). | Fixed by the backend (PR 42, commit `46741be`); contract copy synced and client regenerated; BD-01 closed. | 2026-12-03 |
| Q5 | How is the aperitivo-only table modelled? | Its own area ("Aperitivo") with an aperitivo shift limited to that area (shifts limited to areas are supported by the backend). | 2026-12-03 (user) |
