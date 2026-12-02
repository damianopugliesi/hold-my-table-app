# Design review — Stitch export (`stitch_design/`)

Date: 2026-11-30 · Source: `stitch_design/` (44 HTML files) checked against
`docs/api-contract/openapi.yaml` (manager API) and `docs/notes/features.md`.

Status: **closed** — all blocking decisions taken on 2026-11-30 (see section 7).

## 1. Inventory

The 44 files are **11 screens × 2 layouts (desktop 1440 px / mobile ~390 px) × 2 themes**.
Light and dark files have an identical `<body>`; only the Tailwind colour config differs,
so every finding applies to both themes unless stated otherwise.

| # | Screen | Mobile file | Desktop file | Notes |
|---|--------|-------------|--------------|-------|
| S1 | Login | `login_mobile_*` | `login_*` | email + password, links to reset and sign-up |
| S2 | Onboarding checklist | `onboarding_mobile_*` | `onboarding_*` | 4 steps + "Pubblica il locale" |
| S3 | Oggi (dashboard) | `oggi_mobile_*` | `oggi_*` | shift switch, 4 KPIs, pending requests, counter card, timeline |
| S4 | Dettaglio prenotazione | `oggi_mobile_dettaglio_prenotazione*` | `oggi_dettaglio_prenotazione*` | sheet on mobile, side panel on desktop |
| S5 | Prenotazioni (list) | `prenotazioni_mobile_*` | `prenotazioni_*` | search, filters, grouped by day, "Carica altre" |
| S6 | Nuova prenotazione | `nuova_prenotazione_mobile_*` | `nuova_prenotazione_*` | booking / walk-in, party, date, time slots, area, guest, table |
| S7 | Calendario | `calendario_mobile_*` | `calendario_*` | month grid with fill level, selected-day panel |
| S8 | Sala | `sala_mobile_*` | `sala_*` | areas accordion, tables, active switch, merged tables, edit sheet |
| S9 | Impostazioni (index + Regole) | `impostazioni_mobile_*` | `impostazioni_regole_*` | settings list; booking rules |
| S10 | Impostazioni · Orari | `impostazioni_orari_mobile_*` | `impostazioni_orari_*` | weekly shifts, closures, shift sheet |
| S11 | Impostazioni · Widget | `impostazioni_widget_mobile_*` | `impostazioni_widget_*` | booking link, widget snippet, API keys |

### Implied navigation flow (mobile)

```
Login ──(onboarding incomplete)──▶ Onboarding ──"Inizia"──▶ Sala / Orari
  │                                    └──"Pubblica il locale" (enabled when 4/4)
  └──▶ Bottom tabs
        ├─ Oggi ──row / request──▶ Dettaglio (sheet) ──▶ Modifica*, Cambia tavolo*
        │    └─ FAB + ─▶ Nuova prenotazione (stack, back arrow)
        ├─ Prenotazioni ──row──▶ Dettaglio ;  FAB + ─▶ Nuova prenotazione
        ├─ Calendario ──"Vedi prenotazioni"──▶ Prenotazioni filtered by day
        ├─ Sala ──⋮──▶ Modifica tavolo (sheet) ; Aggiungi tavolo/area*, Unisci tavoli*
        └─ Impostazioni ─┬─ Locale*            ─┬─ Notifiche*
                         ├─ Regole (full screen) ├─ Account*
                         ├─ Orari (top tabs!)    │
                         └─ Widget (top tabs!) ──▶ Nuova chiave API (sheet)
(* = target exists in the design but has no screen)
```

Screens referenced but **not designed**: sign-up, e-mail verification, password reset,
Locale (profile, logo, IT/EN texts), Notifiche, Account (name, language, change password,
logout, logout from all devices), Modifica prenotazione, Cambia tavolo picker,
Aggiungi area, Unisci tavoli, Aggiungi chiusura, create-API-key form, restaurant switcher.

## 2. Design vs API

### Data shown → API field

| Screen | Data shown | API source | Result |
|--------|-----------|-----------|--------|
| S1 | email, password | `POST /auth/login` | OK |
| S2 | 4 steps, done flags | `GET /restaurant/onboarding` `steps.{emailVerified,profile,hasTable,hasShift}` | OK |
| S2 | owner e-mail, address | `GET /me.email`, `GET /restaurant.addressLine/city` | OK |
| S2 | Pubblica il locale | `POST /restaurant/publish` | OK |
| S3 | date, shift tabs, KPIs (prenotazioni, coperti, da confermare, arrivati) | `GET /dashboard/today` `shifts[].{name,reservations,covers,pending,seated}` | OK (today only) |
| S3 | shift time range "19:00 – 22:30" | `shifts[].start/lastSeating` | OK (lastSeating ≠ end of service; label it "ultimo ingresso") |
| S3 | row: time, name, party, table + area, status, note icon | `ReservationItem.startAt, guest.fullName, partySize, tables[].label, status, guestNotes`; area via `GET /tables` (`areaId`) + `GET /areas` | OK, area needs a client-side join |
| S3 | "Bancone omakase · 19:00 · 8/10 posti" | not provided; derivable from dashboard items on COUNTER tables + `TableResponse.maxSeats` | Derivable |
| S3 desktop | previous / next day | none: dashboard is today only | **Missing** |
| S4 | code, status, date + start–end, party, table, phone, e-mail, origin, guest note | `code, status, startAt, endAt, partySize, tables, guest.phone/email, source, guestNotes` | OK |
| S4 | "Attività: Creata 28 nov 14:02, Confermata 14:05" | no `createdAt`, no history endpoint | **Missing** |
| S4 | internal note | `internalNotes` exists but is not shown | Design gap |
| S5 | list, search, status filter, date range | `GET /reservations?from&to&status&q&cursor` | OK |
| S5 | area filter (desktop select, mobile "Bancone" chip) | no `area` parameter | **Missing** |
| S5 | sort by date / time | no sort parameter | **Missing** |
| S5 | day header "24 prenotazioni · 68 coperti" | not in `ReservationPage`; available from `GET /calendar` | Derivable (second query) |
| S5 | origin "Widget / Telefono / Pagina / API" | `source` = WIDGET, HOSTED_PAGE, API, MANAGER | Partial: MANAGER cannot tell phone from walk-in |
| S6 | time slots with disabled ones | no manager availability endpoint (public one needs an API key) | **Missing** |
| S6 | "Tavolo consigliato: T3 · Sala (4–6 posti)" | none; server assigns tables when `tableIds` is omitted, but the result is known only after creation | **Missing** |
| S6 | area chips Sala / Dehors / Bancone | `preferredArea` is a kind (INDOOR/OUTDOOR/COUNTER), not an area id | Partial |
| S6 | name, phone (+39), e-mail, language, notes, walk-in | `guest.*`, `locale`, `guestNotes`/`internalNotes`, `walkIn` | OK (single "Note" vs two fields) |
| S6 | force rules (phone bookings) | `force` exists | Not in the design |
| S7 | per day: covers, closed day, fill level | `GET /calendar?month` `days[].{covers,reservations,capacity,fillRatio}`, `GET /closures` | OK |
| S7 | per day: pranzo / cena covers, bancone "18/20" | not provided (totals only) | **Missing** |
| S8 | areas, tables, seats min–max, active switch | `GET /areas`, `GET /tables` (`minSeats,maxSeats,active`) | OK |
| S8 | shared counter, "max 4 per gruppo" | `TableKind.COUNTER`, `shared`, `maxPartySize` | OK |
| S8 | merged tables "T4 + T5 · 6–8 posti", Separa | `GET/DELETE /table-combinations` | OK |
| S8 | area "bookable online", area kind | `AreaResponse.bookableOnline`, `kind` | Not in the design |
| S9 | confirmation mode, party min/max, window, min advance, cancel cut-off, duration | `BookingSettingsResponse.*` (minutes) | OK (unit conversion) |
| S9 | request expiry ("scadenza richieste") | `pendingTtlMin` | Not in the design |
| S9 index | "Notifiche · Email e SMS" | no endpoint | **Missing** |
| S9 index | "Account · Matteo R." | `GET /me.fullName` | OK |
| S10 | weekly shifts, ROLLING/FIXED, interval, fixed times, duration, max covers, area | `ShiftResponse.*` | OK, but one shift per `dayOfWeek` (see M6) |
| S10 | closures, reason, delete | `GET/POST/DELETE /closures` | OK; `affectedReservations` not shown |
| S11 | booking link `book.holdmytable.app/sushi-ko` | `slug` + base URL from app config | OK |
| S11 | keys: name, kind, prefix, allowed domain, last use, rotate, revoke | `ApiKeyView.*`, `POST /rotate`, `DELETE` | OK; `previousKeyExpiresAt` not shown |
| Desktop shell | "Cambia ristorante", role "Maître" | `me.memberships[]` exists; no tenant-switch endpoint (tenant is in the token); roles are OWNER/MANAGER/STAFF | **Missing** / mapping |

### Actions → endpoint

| Action | Endpoint | Result |
|--------|----------|--------|
| Conferma / Rifiuta request | `POST /reservations/{id}/confirm`, `/reject` | OK (no reason / notify toggle in design) |
| Segna arrivato | `/seat` | OK |
| No-show | `/no-show` | OK |
| Cancella prenotazione | `/cancel` | OK |
| Completata, annulla arrivo, annulla no-show | `/complete`, `/unseat`, `/seat` from NO_SHOW | Endpoint exists, **no control in the design** |
| Modifica, Cambia tavolo | `PATCH /reservations/{id}` | OK, screens missing |
| Nuova prenotazione / walk-in | `POST /reservations` | OK |
| Pubblica il locale | `POST /restaurant/publish` | OK |
| Table / area / combination CRUD, active switch | `/tables`, `/areas`, `/table-combinations` | OK |
| Shift / closure CRUD | `/shifts`, `/closures` | OK |
| Crea / Ruota / Revoca chiave | `/api-keys`, `/rotate`, `DELETE` | OK |
| Copia link / codice | client only | OK |
| Notifiche preferences | — | **No endpoint** |
| Day navigation on Oggi (desktop) | — | **No endpoint** |
| Cambia ristorante | — | **No endpoint** |
| Logout, logout all, change password, password reset, sign-up | `/auth/*`, `/me/password` | Endpoints exist, **no screens** |

## 3. Missing states

No screen designs loading, error, offline, permission denied or expired session.
The only designed non-happy states are: filtered-empty list on Prenotazioni, the disabled
"Pubblica il locale" button, disabled time slots and the "In sala" disabled action.

| Screen | Loading | Error | Empty | Offline | Permission denied | Session expired |
|--------|---------|-------|-------|---------|-------------------|-----------------|
| S1 Login | missing (button busy) | missing (wrong credentials, 429 rate limit, unverified e-mail) | n/a | missing | n/a | n/a |
| S2 Onboarding | missing | missing | n/a | missing | missing (non-OWNER cannot publish) | missing |
| S3 Oggi | missing | missing | missing (no reservations in shift, no shifts today, closed day) | missing (critical at the host stand) | n/a | missing |
| S4 Dettaglio | missing | missing (409 state changed / concurrent edit) | n/a | missing (actions must be disabled) | n/a | missing |
| S5 Prenotazioni | missing (first page + next page) | missing | filtered-empty only; no "no reservations yet" | missing | n/a | missing |
| S6 Nuova | missing (submit) | missing (409 SLOT_TAKEN, 422 rules, validation per field) | n/a | missing | n/a | missing (form data must not be lost) |
| S7 Calendario | missing | missing | missing (month with no data) | missing | n/a | missing |
| S8 Sala | missing | missing | missing (no areas / no tables) | missing | missing (writes OWNER only) | missing |
| S9–S11 Impostazioni | missing | missing (save failed, 409 version) | missing (no shifts, no closures, no keys) | missing | missing (writes OWNER only; API keys OWNER only) | missing |

## 4. Issues

Severity: **blocking** = cannot be built as designed without a decision;
**major** = must be fixed before the screen ships; **minor** = polish.

### Blocking

| ID | Screen | Problem | Proposed alternative |
|----|--------|---------|----------------------|
| B1 | S6, S4 | Time slots with unavailable ones, "Tavolo consigliato" and the "Cambia tavolo" picker need availability data. The manager API has no availability or table-suggestion endpoint (the public one needs an API key and must not be shipped in the app). | **(a, recommended now)** Build slots client-side from the day's shifts (`start`, `lastSeating`, `slotInterval`/`seatings`) without free/busy marking; omit "Tavolo consigliato" (server assigns tables when `tableIds` is omitted, show the assigned table in the success message); table picker lists active tables of the area by capacity; on `409 SLOT_TAKEN` / `422` show the reason and offer "Forza le regole" (`force`). **(b)** ADR for a `GET /manager/availability` endpoint, then restore the design. |
| B2 | S4 | "Attività" timeline (created / confirmed at …) has no data: `ReservationItem` has no `createdAt` and there is no history endpoint. `features.md` lists "storico delle azioni" as a feature. | (a) Remove the section for now. (b) ADR to add `createdAt` and a `GET /reservations/{id}/events` endpoint. |
| B3 | S5 | Area filter and column sorting have no API parameters. With cursor pagination a client-side filter gives wrong results (empty pages, "Carica altre" that loads nothing visible). | (a) Remove the area filter and sorting; list is chronological; area shown in each row. (b) ADR to add `areaId` (and `sort`) to `GET /reservations`. |
| B4 | S9 | "Notifiche · Email e SMS" opens a screen with no API (no preferences, no push registration). | (a) Hide the row until the backend exists. (b) ADR. |
| B5 | all | No loading, error, offline, expired-session or conflict states are designed, but CLAUDE.md requires them on every screen. | Approve a single pattern set: skeleton placeholders matching each layout; inline error with "Riprova"; persistent offline banner, show cached data read-only and disable mutating actions; silent refresh on 401, then back to Login with "Sessione scaduta" and the form draft kept; 409 `CONCURRENT_MODIFICATION` → "Modificata da un altro dispositivo, ricarica"; toasts for action results. |
| B6 | S2, S8–S11 | Roles are ignored: MANAGER and STAFF can only operate reservations, but the design shows edit, publish and API-key controls to everyone (`403 FORBIDDEN`). | Read-only mode for non-OWNER: hide create/edit/delete controls, show values as text, hide the "Chiavi API" section and "Pubblica il locale"; one line "Solo il titolare può modificare". |
| B7 | S9–S11 | Two incompatible mobile settings patterns: the index list opens Regole as a full-screen dialog, while Orari and Widget use a top tab bar (Locale · Regole · Orari · Widget · Notifiche · Account). | Use the index list + native stack push for every section (back arrow / Android back), drop the mobile top tab bar. |
| B8 | all desktop files | `docs/spec.md` is empty: it is not decided whether tablet / large-screen layouts are in scope. The desktop files add features absent on mobile (day navigation, restaurant switcher, side detail panel, table views). | (a, recommended) Phone-only for v1; desktop files are reference only. (b) Tablet in scope: then M3 and M20 become blocking too. |

### Major

| ID | Screen | Problem | Proposed alternative |
|----|--------|---------|----------------------|
| M1 | S3, S4 | No control for `complete`, `unseat` (undo "Arrivato") or undo no-show, and late arrivals are not marked; `features.md` requires them. | Detail actions by state: CONFIRMED → Arrivato · No-show · Cancella; SEATED → Completata · Annulla arrivo; NO_SHOW → Arrivato (late); "In ritardo" tag when `now > startAt + 15 min`. |
| M2 | S3, S5 | Statuses not covered: REJECTED, AWAITING_CARD, CANCELLED_BY_GUEST vs CANCELLED_BY_RESTAURANT (both shown as "Cancellata"). Status filter misses "Rifiutata". | Map all 10 statuses in a `StatusChip` (Rifiutata = cancelled style; "In attesa carta" = pending outline); filter lists every status. |
| M3 | S3 desktop | Previous / next day arrows: the dashboard is today only. | Remove arrows; other days via Calendario → Prenotazioni. |
| M4 | S7 | Day cell / panel shows pranzo, cena and bancone covers; `CalendarResponse` has totals only. | Grid shows covers + fill; on tap load `GET /reservations?from=day&to=day` and aggregate by shift client-side (bounded per day). |
| M5 | S10 | Shifts are shown grouped by name across days, but the API stores one shift per `dayOfWeek`. The edit sheet has no day selection, no "crosses midnight", no active switch. | Sheet with day multi-select (Lun–Dom) and active switch; saving creates/patches one shift per selected day; allow end after midnight. |
| M6 | S10 | No "Aggiungi chiusura" form; `affectedReservations` returned on creation is never shown (required by features.md); per-shift closure (`shiftId`) not offered. | Closure sheet: from/to date, whole day or shift, reason; after save show the affected reservation codes with a link to each. |
| M7 | S11 | "Crea chiave" goes straight to the secret; no form for name, kind (pubblica/segreta) and allowed domains. After rotation the old key's grace period (`previousKeyExpiresAt`) is not shown. Revoke has no confirmation. | Form sheet before the one-time secret sheet; after rotation show "La chiave precedente resta valida fino a …"; destructive confirm on revoke. |
| M8 | S6 | Area chips are names, `preferredArea` is a kind: two INDOOR areas cannot be distinguished. Rule forcing (`force`) for phone bookings is missing. | Chips map to area kind (one chip per kind present); "Forza le regole" switch shown after a 422. |
| M9 | S8 | Area kind and "prenotabile online" are not editable; "Aggiungi area" and "Unisci tavoli" have no form. | Area sheet: name, kind (Sala/Esterno/Bancone), "Prenotabile online" switch; combination sheet: pick ≥ 2 tables, min/max seats. |
| M10 | S1–S11 | Screens missing: sign-up, verify e-mail, password reset, Locale (profile, logo, IT/EN texts), Account (name, language, change password, logout, logout all devices), Modifica prenotazione. | Design them with the existing components (form + sticky CTA) before their chapters. |
| M11 | all (light) | Input boundaries fail WCAG 1.4.11: `outline-variant` on `surface-container` is 1.46:1 and the input fill vs page is ~1.1:1. | Input border = `outline` (3.83:1 light, 5.89:1 dark). |
| M12 | all | Touch targets are 44 px everywhere (`min-h-11`): fine on iOS, below Android's 48 dp. Desktop language toggle is 36 px (`min-h-9`). | Token `touchTarget` = 44 iOS / 48 Android; use `hitSlop` where the visual must stay smaller. |
| M13 | all | Fixed px sizes: 4 KPI tiles in one row, abbreviated tab labels ("Prenotaz.", "Impostaz."), calendar cells and single-line rows will clip at large Dynamic Type / font scale. | KPI grid 2 × 2 above 1.3× scale; tab labels full words with `maxFontSizeMultiplier` 1.3 only on the tab bar; rows wrap; calendar keeps the number, hides covers above 1.5×. |
| M14 | S3, S5 | Floating "+" button: not an iOS convention, covers the last row and the home indicator. | iOS: "+" in the header; Android: FAB above the tab bar with safe-area offset; list bottom padding = FAB height + 16. |
| M15 | S3, S4, S8, S10, S11 | Destructive / guest-notifying actions have no confirmation and no options: Cancella, Rifiuta, No-show, Revoca, Elimina chiusura, Separa. API supports `reason` and `notifyGuest`. | Confirmation dialog (Alert on iOS, dialog on Android) with optional reason and "Avvisa l'ospite via email" switch (on by default) for confirm/reject/cancel. |
| M16 | S3, S5 mobile | Rows are `<li>` without a button role: unclear how the detail opens; no quick "Arrivato" on mobile. | Whole row pressable → detail sheet; swipe action "Arrivato" on CONFIRMED rows; `accessibilityRole="button"`. |
| M17 | S3 | Shift switch is hard-coded Pranzo / Cena; the API returns any number of shifts, area-scoped ones (Omakase) and a `shiftId = null` group. | Segmented control built from `shifts[]`, scrollable when > 3; null group labelled "Fuori turno"; default = current or next shift. |
| M18 | S6, S10 | Keyboard: long form and bottom sheets with inputs at the bottom; time fields are free text (`type="text"` "19:00"); numeric fields need a numeric keyboard. | `KeyboardAvoidingView` + scroll to focused field, CTA above keyboard; native time / date pickers; `keyboardType="number-pad"`; "Avanti" chaining. |
| M19 | S7 | Fill level uses status colours (green / amber / primary) for a non-status meaning, against the design system rule, and as colour-only dots. | Neutral fill bar + percentage text; status colours stay reserved for reservation states. |
| M20 | desktop shell | "Cambia ristorante": memberships exist but the tenant comes from the token and there is no switch endpoint. | Out of v1 (phone-only); if needed, ADR for a tenant-scoped re-login. |
| M21 | S4, S7, all tabs | Accessibility: note indicator is icon-only with a hover `title`; calendar cells have no accessible name (only `data-label`) and no selected state; bottom tab has no selected state. | `accessibilityLabel` "Nota: Allergia alle noci"; cell label "Martedì 1 dicembre, 68 coperti, quasi pieno" + `selected`; tab `accessibilityState.selected`. |

### Minor

| ID | Screen | Problem | Proposed alternative |
|----|--------|---------|----------------------|
| m1 | S9 | `pendingTtlMin` (request expiry) not editable; "Anticipo minimo … ora" and "Cancellazione … ore prima" cannot express API minutes like 90. | Add "Scadenza richieste"; value + unit picker (minuti / ore). |
| m2 | S6 | One "Note" field vs `guestNotes` + `internalNotes`; internal notes never shown in detail. | Two fields: "Note dell'ospite", "Note interne (non visibili all'ospite)". |
| m3 | S6 | Phone prefix fixed to +39; API needs E.164. | Country code picker defaulting to the restaurant country. |
| m4 | S5, S4 | Origin "Telefono" vs `MANAGER` (covers phone and walk-in); "Pagina" = `HOSTED_PAGE`. | Labels: Widget, Pagina di prenotazione, API, Locale. |
| m5 | desktop shell | Role "Maître" is not an API role. | Show Titolare / Manager / Staff. |
| m6 | S3 | Automatic refresh is invisible. | "Aggiornato alle 20:14" from `generatedAt`, pull-to-refresh. |
| m7 | S8, S10, S11 | Sheets have both a close "X" and "Annulla". | Keep "Annulla" + swipe down / Android back; drop the X (or vice versa). |
| m8 | S3, S5 | Safe areas: sticky tab bar, fixed FAB and bottom sheets need insets. | `SafeAreaView` / `useSafeAreaInsets` in the shell and in sheets. |
| m9 | S3 | Header search filters only today's loaded list while Prenotazioni search hits the API. | Oggi search filters locally and says so ("Cerca nel turno"); global search lives in Prenotazioni. |
| m10 | S5 | "Carica altre" button. | Infinite scroll with `onEndReached`, footer spinner. |
| m11 | S9 mobile | No unsaved-changes guard (desktop has a dirty footer). | Confirm on back when the form is dirty. |
| m12 | S3 | KPI labels differ: "Attesa" / "Prenot." (mobile) vs "Da confermare" / "Prenotazioni" (desktop). | One label set in i18n: "Prenotazioni", "Coperti", "Da confermare", "Arrivati". |
| m13 | all (light) | Disabled text (`outline`) is 4.47:1 / 3.83:1. Exempt from WCAG, but low for a bright room. | Accept, or use `on-surface-variant` at 60 % for disabled labels. |
| m14 | all | Theme choice: both themes designed, no rule. | Follow the system setting; optional manual override stored locally. |
| m15 | all | Fonts (Alata, Instrument Sans, Spline Sans Mono) and Material Symbols icons are new dependencies. | Flag to devops; bundle the font files with `expo-font`; use one icon set. |

## 5. iOS and Android conventions (summary)

- Navigation: bottom tabs (5) are correct on both platforms; settings must use a stack (B7).
  Nuova prenotazione is a stack screen with back arrow on mobile, a modal on desktop: on
  phones use a modal presentation on iOS (swipe down to dismiss with dirty-form guard).
- Back: Android hardware back must close sheets and dialogs before leaving the screen.
- Safe areas: see m8. Keyboard: see M18. Touch targets: see M12. FAB: see M14.
- Native pickers for date and time; `Alert`/dialog for confirmations (M15).

## 6. Consistency

Token usage in the export is good: no hex colours in the markup, all font sizes and radii are
tokens, no shadows. Deviations and duplicates:

| Finding | Proposal |
|---------|----------|
| `p-3` / `gap-3` (12 px) used 143× but not a spacing token; also `-1`, `-10`, `-12`, `-24` | Add a 12 px step `gutter-sm2` to the spacing scale (see tokens.md); other values map to existing tokens. |
| Logo tile is 36 px on some screens, 40 px on others | One `AppMark` size: 40. |
| `headline-lg` and `display-lg-mobile` have identical values | Keep `headline-lg`, drop `display-lg-mobile`. |
| Segmented control built 6 ways (shift, booking/walk-in, language, confirm mode, table type, date range) | One `SegmentedControl`. |
| Chips: filter chips, time chips, area chips, shift pills | One `Chip` (selectable, disabled) + `ShiftPill`. |
| Reservation row duplicated between Oggi timeline and Prenotazioni list | One `ReservationRow`. |
| Status chip repeated with per-status classes | One `StatusChip` driven by `ReservationStatus`. |
| Three identical bottom sheets (tavolo, turno, chiave) | One `BottomSheet` with title, body, sticky actions. |
| Settings rows, KPI tiles, request card, counter card | `SettingsRow`, `KpiTile`, `RequestCard`, `CounterCard`. |
| Language toggle 36 px vs 44 px elsewhere | 44 / 48 (M12). |

## 7. Decisions required (blocking)

| ID | Decision | Recommendation | Decision |
|----|----------|----------------|----------|
| B1 | Availability / suggested table | (a) client-side slots, no suggestion, force on 422; ADR later | Accepted (recommendation), 2026-11-30 |
| B2 | "Attività" history | (a) remove for v1 | Accepted (recommendation), 2026-11-30 |
| B3 | Area filter and sorting in Prenotazioni | (a) remove | Accepted (recommendation), 2026-11-30 |
| B4 | Notifiche settings | (a) hide | Accepted (recommendation), 2026-11-30 |
| B5 | Standard state patterns | approve the set in B5 | Accepted (recommendation), 2026-11-30 |
| B6 | Non-OWNER roles | read-only mode | Accepted (recommendation), 2026-11-30 |
| B7 | Settings navigation | list + stack | Accepted (recommendation), 2026-11-30 |
| B8 | Tablet / desktop scope | phone-only v1 | **Changed 2026-12-02:** v1 is a responsive web app (no store release); compact layout < 1024 px from the mobile files, expanded layout ≥ 1024 px from the desktop files. See `docs/spec.md`. |

### Consequences of the decisions

- B1: follow-up ADR proposal for a manager availability endpoint (`GET /api/v1/manager/availability`).
- B2: follow-up ADR proposal for `createdAt` and reservation history (feature 7, "storico delle azioni").
- B3, B4: optional ADRs if the area filter, sorting or notification preferences are wanted later.
- B8 (changed 2026-12-02): v1 is web-only and responsive, so the desktop files are in scope.
  M3 (day navigation) and M20 (restaurant switcher) are resolved with their proposed
  alternatives: both out of v1, as stated in `docs/spec.md`. Native conventions in M14
  (FAB on iOS) and M12 (48 dp on Android) apply only to a later native build; on the web the
  touch target is 44 px and the "+" stays a FAB below 1024 px, a header button above.
