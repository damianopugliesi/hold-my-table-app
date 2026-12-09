# Chapter 05b: Fixes before release

- Due date: before chapter 06 (to set when the scope is complete)
- Branch: `chapter/05b-fixes`
- Phase: 1 (fixes on existing screens)
- Status: scope complete (items 1–5, user 2026-12-09); not planned yet, no tasks in
  `docs/tasks/`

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

### Proposals discussed, not decided yet (ask the user in /plan-chapter)

- Guest phone and e-mail labelled as optional; for a walk-in, contacts behind an "Aggiungi
  contatti" control. Already optional in the schema and the contract (backlog E8-7: e-mail
  optional, name or phone required); only the labels make them look required.
- Walk-in with no name: the backend needs `fullName` or `phone` (E8-7), so the app would send a
  placeholder name (e.g. "Walk-in"). The user found it interesting; to confirm before planning,
  since it works around a backend rule.
- Booking outside the shifts from the phone: a free time entry sent with `force` when no slot
  exists (the contract lets `force` skip slot, party size and booking window rules).

## Out of scope

- The backend and `docs/api-contract/` (no ADR for a change).
- Chapter 06 work (journey e2e, deployment, real restaurant).

## Definition of done

- Common DoD of chapter 01.
- Backend QA pass for the touched areas (`docs/backend-testing.md`).
