# Changelog

All notable changes to the Hold My Table Manager app. One entry per chapter.

## [Unreleased]

### Chapter 05: New reservation (2026-12-07)

Added
- New reservation from Oggi: a "+" button at the bottom on phones, "Nuova prenotazione" in the
  header on desktop. Phones get a full screen, desktop a dialog.
- Phone booking or walk-in.
  - Number of people, date, the times of the day computed from the shifts (grouped by shift),
    and area.
  - Optional table, "Assegna automaticamente" by default. Tables too small for the party are
    disabled.
  - Guest name, phone with country code, e-mail, language and notes.
  - A walk-in is recorded as arrived now.
- Every refusal from the server is explained in the form.
  - "Forza le regole" resends the booking once when a restaurant rule blocks it: party size,
    booking window or a day not bookable.
  - "Forza le regole" is never offered when the table or area is full.
- After saving, the detail of the new booking opens and the booking is already in Oggi.
- Leaving the form with unsaved input asks first: back, Annulla, Esc, the tab bar, the sidebar,
  and the browser's reload or close.
- ADR 012 (new reservation decisions).

Changed
- The tab bar and the sidebar ask a screen with unsaved work before they change section.

Fixed
- On phones with a notch, the "+" button on Oggi sits at the normal distance above the tab bar.
- Screen readers on the web read each field's error with the field.

### Chapter 04: Today (2026-12-04)

Added
- Oggi: the day's service by shift ("Fuori turno" for bookings outside every shift), with the
  shift kept in the link, booking, cover, to-confirm and arrived counts, the timeline with
  table and area, "In ritardo" after 15 minutes, and the date with the weekday. It refreshes
  every 30 seconds and shows when it was last updated.
- Requests to confirm with Conferma and Rifiuta, the counter card ("Bancone · 19:00 · 4/10
  posti") and a one-press "Arrivato" on each row.
- Reservation detail with its own link (bottom sheet on phones, side panel on desktop):
  guest, time, party, table, contacts, source, and the actions allowed by the status. "Segna
  arrivato" and "Completa" act on one press; Conferma, Rifiuta, Cancella, No-show and
  "Annulla arrivo" ask first, with an optional reason and, where it applies, "Avvisa l'ospite
  via e-mail".
- ADR 011 (reservation actions and Oggi refresh).

Changed
- Esc closes only the topmost sheet, also while typing in a field.
- On desktop the "Arrivato" column has the same width on every row.

Fixed
- Screen readers on the web hear the current entry of the tab bar and sidebar, and sheets are
  announced once with their title.
- Sala and Orari: focus lands on the first area after creating it, the partial-failure alert of
  a multi-day shift is in view, and row buttons name their area, table or shift.

- "No-show" appears only once the booking is 15 minutes late (before that the backend refuses
  it); an action that fails because another device changed the reservation always shows its
  message.

Known issues
- Turning off "Avvisa l'ospite" on Conferma or Rifiuta does not stop the e-mail (backend BD-08).

### Chapter 03: Setup and publish (2026-12-03)

Added
- Onboarding checklist (e-mail verified, restaurant profile, a table, a shift) with links to
  each step and "Pubblica il locale"; an unpublished restaurant opens on Onboarding and shows
  an Onboarding tab until it is published. Missing steps are listed when publishing fails.
- Settings index with its sections; Locale (name, phone, address, city, postal code) and
  Regole (automatic or manual confirmation).
- Sala: areas and tables, the shared omakase counter ("10 posti · max 4 per gruppo"),
  inactive tables, delete confirmations, "Applica comunque" when a change touches future
  reservations.
- Orari: weekly shifts by day, rolling or fixed seating times, duration, maximum covers, area
  and active flag; one shift can be created for several days at once, and a partial failure
  names the days created and the days not created.
- Read-only setup screens for roles other than the owner.
- Material Symbols Outlined icons, as in the design (ADR 004).
- Local seed script that creates a configured, published restaurant on the local backend
  (`scripts/seed-local.sh`, never run in CI).
- Automated checks: Prettier formatting in `npm run lint`, lint rules against hard-coded
  sizes and colours and against importing the API error from the wrong module, `npm test`
  failing when Jest does not exit by itself (ADR 010), shellcheck in CI.
- ADR 007 (form sheet in a modal), ADR 008 (`aria-*` on the web), ADR 009 (shared API
  problem error), ADR 010 (Jest exit gate).

Changed
- Edit and delete sheets cover the whole window, tab bar and sidebar included; on desktop the
  dialog is centred in the window.

Fixed
- On phones in the browser the tab bar no longer covers the sheet's "Salva", "Annulla" and
  "Elimina" buttons.
- Screen readers on the web now hear which option is selected in the Regole, Sala and Orari
  choices (`aria-checked`).

### Chapter 02b: Technical debt (2026-12-03)

Changed
- Sign-up announces "E-mail inviata" to screen readers after a resend (polite live region).
- Logout no longer hangs: the request is abandoned after 10 s and the user is signed out
  locally.
- Leaving the verify-email page mid-request no longer shows the old outcome on a later visit.
- Login, Sign-up, verify-email and the unverified banner share one rate-limit countdown and
  one resend flow (no visible change).

Fixed
- Lint is green again (agent and skill scripts are no longer linted).
- Jest exits cleanly (no leaked timers in the test suite).

### Chapter 02: Access (2026-12-02)

Added
- Silent sign-in on load with a launch screen and an offline screen with retry; the session
  stays alive across reloads and is refreshed before expiry and when the tab comes back.
- Access token in memory only; refresh through the API cookie, single-flight in a tab and
  coordinated across tabs (one refresh at a time, token and sign-out shared between tabs).
- Route guards: signed-out users go to Login and come back to the page they asked for
  (`next`, same-app paths only); "Sessione scaduta" notice after an expired session.
- Login with wrong-credentials, rate-limit (`Retry-After`), validation and offline handling.
- Sign-up by direct link with a "Controlla la posta" state and resend.
- Verify e-mail from the link (verified, expired or used, invalid, missing, offline with retry)
  and a banner for accounts not yet verified.
- Logout from the sidebar (desktop) and from Account (phone), signing out every tab.
- End-to-end tests against a mocked API, including two-tab and storage checks; ADR 005 and
  ADR 006.

Fixed
- The app no longer waits forever on the launch view when a font fails to load.

### Chapter 01: Foundations (2026-12-02)

Added
- Expo SDK 58 project (Expo Router, strict TypeScript) served on the web at
  `http://localhost:5173`; scripts `start`, `web`, `lint`, `typecheck`, `test`, `api:generate`.
- Libraries of ADR 002, bundled fonts (Alata, Instrument Sans, Spline Sans Mono) and
  MaterialIcons.
- Test tooling: Jest with React Native Testing Library and MSW (typed handlers), Playwright on
  Chromium, Firefox, WebKit, iPhone and Android profiles.
- Theme tokens from `docs/design/tokens.md` in light and dark, following the system scheme;
  `useBreakpoint()` (compact < 1024 px, expanded ≥ 1024 px).
- i18n in Italian (default) and English, one namespace per feature, typed keys, 24-hour time
  and date formatters.
- Shared state components: `LoadingState`, `ErrorState`, `EmptyState`, `OfflineBanner`,
  `ReadOnlyNotice`.
- Root layout with font loading and providers; `openapi-fetch` client (`X-Client: web`,
  credentials) and QueryClient without persistence.
- Responsive `AppShell`: bottom tab bar on phones, 240 px sidebar on desktop; entries Oggi,
  Sala, Impostazioni (Onboarding when enabled).
- Placeholder screens for every phase 1 route; not-found page.
- Continuous integration on GitHub Actions: lint, typecheck, Jest, `npm audit` (high),
  generated API types check, Playwright on five browser profiles.
- `docs/api-contract/notes.md`; ADR 003 (API client wiring) and ADR 004 (shell accessibility
  and icons).
