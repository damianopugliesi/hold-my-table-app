# Chapter 05: New reservation

- Due date: 2026-12-10
- Branch: `chapter/05-new-reservation`
- Phase: 1

## Scope

Spec 10: booking or walk-in, party, date, time slots from the shifts, area by kind, guest,
notes, optional table; "Forza le regole" after a 422. Reached from the "+" of Oggi.

## Definition of done

- Common DoD of chapter 01.
- A phone booking and a walk-in appear in Oggi without reload.
- Slots computed from rolling and fixed shifts in the restaurant time zone, correct across
  the daylight saving change (unit tests).
- Phone in E.164 with country code; `409 SLOT_TAKEN` explained; `422` offers "Forza le
  regole" and retries with `force`; real seat capacity is never forced.
- Unsaved-form guard on navigation and browser close; FAB < 1024 px, header button ≥ 1024 px.

## Out of the chapter

- Availability marking and "Tavolo consigliato" (design review B1, option a): the manager
  availability endpoint (E8-10) is not in our contract and not on the local backend (BD-10).
  Slots are computed in the app with no free / busy marking; the server assigns the table when
  none is chosen, and the detail opened after the save shows it.
- Closures: the date field does not mark closed days (no availability marking); a booking on a
  closed day is refused by the server with a `422` and can be forced like any other rule.
- Edit reservation (spec 8, `PATCH /reservations/{id}`, phase 2): no edit form in this chapter,
  so no `ManagerUpdateReservationRequest` field is used.
- Free time entry outside the computed slots: not offered, so the backlog's `OFF_SEATING`
  warning (E4-2, absent from the contract and the backend) cannot arise.
- Table combinations chosen by hand: one table (or the counter) at most; combinations are left
  to the server's assignment (E7-2).
- "+" on Prenotazioni: the list is phase 2; only Oggi gets the entry point.
- Oggi refresh interval (30 s vs E8-1's 10 s): open from chapter 04, not changed here; our own
  creations reach Oggi through cache invalidation, not polling.

## Tasks

| # | Task | Owner | Source files |
|---|------|-------|--------------|
| 01 | `05-new-reservation-01-slots-and-schema.md`: slot computation (DST, midnight, FIXED), form schema, E.164, capacity rule, shared test helpers | test-engineer → frontend-dev | 2 |
| 02 | `05-new-reservation-02-create-mutation.md`: `useCreateReservation`, create failure classifier | test-engineer → frontend-dev | 2 |
| 03 | `05-new-reservation-03-form-fields.md`: `DateField` (web / native), `SlotPicker`, `PhoneField` | test-engineer → frontend-dev | 4 |
| 04 | `05-new-reservation-04-form-screen.md`: form, screen (stack < 1024 px, dialog ≥ 1024 px), route, success to the detail | test-engineer → frontend-dev | 3 |
| 05 | `05-new-reservation-05-errors-force-table.md`: error mapping, "Forza le regole", optional table | test-engineer → frontend-dev | 2 |
| 06 | `05-new-reservation-06-unsaved-guard.md`: unsaved-form guard (in-app navigation, Esc, browser close) | test-engineer → frontend-dev | 3 |
| 07 | `05-new-reservation-07-today-entry.md`: FAB < 1024 px, header button ≥ 1024 px on Oggi | test-engineer → frontend-dev | 1 |
| 08 | `05-new-reservation-08-field-errors-contrast.md`: review fix-ups: field errors linked to inputs, slot chip contrast | test-engineer → frontend-dev | 4 |
| 09 | `05-new-reservation-09-nav-guard-inset.md`: review fix-ups: navigation guard registry, Oggi bottom inset | test-engineer → frontend-dev | 4 |

## Order

01 first (shared test helpers, slot rules, schema). Then 02 ∥ 03 (no common file: 02 writes no
i18n, 03 writes `reservations.json` `new.*` field keys and the shared `src/components/DateField*`).
04 after both. 05 after 04 (same `NewReservationForm.tsx`), 06 after 05 (same
`NewReservationScreen.tsx`, and its tests need the final form).
07 touches only `TodayScreen.tsx`, `today.json` and `e2e/today.spec.ts`: it can run in parallel
with any of 01–06 (the `/reservations/new` route already exists as a placeholder).
Review fix-ups: 08 then 09 (both after 06). Items carried: link field errors to
their inputs (`aria-describedby` / `aria-errormessage`) in `DateField`, `PhoneField` and the form
(task 05-03 review note 2); measure the dark checked-chip contrast of `SlotPicker` (note 4).
Task 05-07 review note 2: `TodayScreen` adds the bottom inset to the FAB offset and content
padding although `TabBar` already pads it; check on a phone and remove if doubled.
Task 05-06 review: replace the `router.navigate` patch in `NewReservationScreen` with a
navigation guard registry (`register` / `unregister` / `ask`) that `AppShell` consults before
`router.navigate`; the screen registers instead of patching (hardened meanwhile in `b968ffd`).

## Shared conventions

### Server state

- Lookups, all existing hooks, no new query: `useShifts` (`src/features/settings/shiftsApi.ts`,
  `['shifts']`, 5 min), `useAreas` / `useTables` (`src/features/floor/api.ts`, `['areas']`,
  `['tables']`, 5 min), `useRestaurant` (`src/features/settings/api.ts`, `['restaurant']`:
  `timezone`, `defaultLocale`).
- Create: `useCreateReservation` in `src/features/reservations/api.ts` (task 02),
  `POST /reservations` with `ManagerCreateReservationRequest`. Not optimistic. On `201`
  `['dashboard']`, `['reservations']` and `['calendar']` are invalidated (this is how a booking
  for today appears in Oggi), then the item is written to `['reservations','byCode',item.code]`
  (after: the `['reservations']` prefix also matches the detail key and would mark it stale).
- After a successful save the form navigates with `router.replace('/reservations/<code>')`: the
  detail opens from the seeded cache (no request) and shows code, status and the table the
  server assigned (design review B1a). Walk-in → status `SEATED`, booking → `CONFIRMED` (E8-7).
- All roles (OWNER, MANAGER, STAFF) create reservations: no read-only mode.
- Times: the restaurant time zone (`restaurant.timezone`) for everything; `@date-fns/tz`
  (`TZDate`) for conversions; `formatTime` / `formatDate` from `src/i18n/format.ts`.

### Slot rules (`src/features/reservations/slots.ts`, task 01)

- Input: the shifts, the service date (`YYYY-MM-DD`, restaurant-local), the time zone, the
  areas, the chosen area kind (or none), `now`.
- Shifts used: `active`, `dayOfWeek` = ISO weekday of the service date, and `areaId` null or an
  area whose `kind` is the chosen kind (no kind chosen: every shift).
- ROLLING: `start`, `start + slotInterval`, … up to and including `lastSeating` (E4-1). FIXED:
  the `seatings` only (E4-2). A ROLLING shift with no `slotInterval` (the backend never stores
  one, `ScheduleRules`) gives `start` only.
- `crossesMidnight`: times earlier than `start` belong to the next calendar day but to this
  service date (E4-1).
- Each slot: `time` (`HH:mm`), `startAt` (ISO with offset, computed in the restaurant zone so the
  UTC instant follows the offset of that day: last Sunday of March and of October in
  `Europe/Rome`, E4-6), `shiftId`, `shiftName`. Sorted by `startAt`, duplicates (same `startAt`
  from two shifts) merged into one.
- Today: slots whose `startAt` is before `now` are not offered (a guest already here is a
  walk-in). The minimum advance and the booking window are not applied in the app: the server
  answers `422` and the user can force.

### Form rules (`src/features/reservations/newReservationSchema.ts`, task 01)

Mirrors `ManagerCreateReservationRequest`:

| Field | Rule |
|-------|------|
| mode | `booking` (default) or `walkIn`; walk-in hides date and time and sends `walkIn: true` with no `startAt` |
| partySize | integer 1–100, default 2; restaurant `min/maxPartySize` not checked (server `422`, forceable) |
| date | `YYYY-MM-DD`, default today in the restaurant zone, not before today |
| time | required for a booking, one of the offered slots |
| preferredArea | `INDOOR`, `OUTDOOR`, `COUNTER` or none (default none, "Qualsiasi"); only kinds that exist among the areas are offered |
| guest.fullName | trimmed, ≤ 120, empty → `null` |
| guest.phone | country code + number, spaces and dashes stripped, sent as E.164 `^\+[1-9][0-9]{6,14}$`; empty → `null`; country code default `+39` |
| fullName / phone | at least one of the two (contract) |
| guest.email | optional, trimmed, e-mail, ≤ 254, empty → `null` |
| locale | `it` / `en`, default `restaurant.defaultLocale` (E14-3) |
| guestNotes / internalNotes | trimmed, ≤ 1000 / ≤ 2000, empty → `null` (two fields as in the spec; the design's single "Note" is the guest note) |
| tableIds | none, or one active table; it must seat the party (see capacity) |

- Capacity (never forced): a table fits when `partySize ≤ maxSeats`; the counter (`shared`)
  fits when `partySize ≤ (maxPartySize ?? maxSeats)`. Tables that do not fit are shown disabled
  with the reason and can never be sent; `force` never applies to them.
- `force` is sent only on the retry after a `422` (task 05), never on the first save.
- Counter workaround for BD-11 (user decision 2026-12-05): with area "Bancone" (`COUNTER`) and
  no table chosen, the form sends the counter's id in `tableIds` (the first active `shared` table
  of a `COUNTER` area by `sortOrder`) together with `preferredArea: COUNTER` (checked on the local
  backend: `201`). A party above the counter's limit (`tableFits` false) is a form error, never
  sent. Remove the workaround when BD-11 is fixed.

### Error mapping (`docs/architecture.md`, Error handling)

Classified once by `classifyCreateFailure` (`src/features/reservations/createFailure.ts`,
task 02); the form maps kinds to messages.

| Case | UI |
|------|----|
| `400 VALIDATION_ERROR` | `errors[].field` on the field (`startAt` → time, `partySize`, `guest.fullName`, `guest.phone`, `guest.email`, `guestNotes`, `internalNotes`, `tableIds` → table), server `message` shown as is; unknown field → form alert |
| `409 SLOT_TAKEN` | form alert "Nessun posto libero a quell'ora" with a hint to change time, area or table; no "Forza le regole" (physical capacity, E7-3, E8-7); the input is kept |
| `422 SLOT_NOT_BOOKABLE`, `PARTY_SIZE_NOT_ALLOWED` (with `minPartySize` / `maxPartySize`), `OUTSIDE_BOOKING_WINDOW` (with `lastBookableDate`) | form alert with the reason and the button "Forza le regole": same body plus `force: true`, once; any field change removes the offer |
| `404 NOT_FOUND` | the chosen table no longer exists: refetch `['tables']`, clear the table, form alert |
| `403 FORBIDDEN` | form alert with `common.errors.FORBIDDEN`, invalidate `['me']` |
| network error, offline | `OfflineBanner`, input kept, submit disabled while offline (`useIsOnline`) |
| `5xx`, unknown (also `429`, undocumented here) | form alert `common.errors.generic` with the `traceId` |

- Failures are `ApiProblemError` from `@/features/setup/apiProblem` (ADR 009); any other error
  counts as a network failure. No new parsers. No rate-limit countdown (no `429` documented on
  `POST /reservations`).
- Form patterns of chapters 03–04: react-hook-form + `zodResolver`, `aria-invalid` on fields with
  errors, one `role="alert"` form error, synchronous in-flight guard, submit disabled while
  pending or offline, results in an always-mounted polite live region.

### Presentation

- Route `/reservations/new` (`app/(app)/reservations/new.tsx`, one line) declared in
  `app/(app)/_layout.tsx` as `presentation: "transparentModal"`, `animation: "none"` (as the
  detail), so Oggi stays mounted behind the dialog.
- < 1024 px: full-height opaque screen with a header (back arrow "Indietro", title) and the
  submit button at the bottom of the scroll content. ≥ 1024 px: centred dialog of
  `sizes.compactContentMaxWidth` in a transparent `Modal` with `useModalDialog` (one named
  dialog, Esc, focus in and back to the opener), "Annulla" and the submit in the footer.
- Closing (back arrow, Annulla, Esc, scrim): `router.back()` when it can go back, else
  `router.replace('/')`; the unsaved guard (task 06) runs first.
- Entry (task 07): Oggi only. < 1024 px: FAB (`sizes.fab`) bottom right above the tab bar with
  the safe-area inset, accessible name "Nuova prenotazione"; ≥ 1024 px: button "Nuova
  prenotazione" in the Oggi header, no FAB (M14).

### i18n (`reservations` namespace, `new.*`; keep `new.title`)

- `new.mode.{booking,walkIn}`, `new.party.{label,decrease,increase,value_one,value_other}`,
  `new.walkInNow.{title,body}` ("Adesso", "Ingresso immediato in sala"), `new.date.label`,
  `new.time.{label,none,noneMessage}`, `new.area.{label,any,INDOOR,OUTDOOR,COUNTER}` (same words
  as Sala: Sala, Esterno, Bancone), `new.guest.{name,namePlaceholder,phone,countryCode,phonePlaceholder,email,emailPlaceholder,language}`,
  `new.notes.{guest,internal,placeholder}`, `new.table.{label,any,option,tooSmall}`,
  `new.submit.{booking,walkIn}`, `new.cancel`, `new.back`, `new.validation.*` (zod messages typed
  as i18n keys, as `loginSchema`), `new.errors.{SLOT_TAKEN,SLOT_NOT_BOOKABLE,PARTY_SIZE_NOT_ALLOWED,OUTSIDE_BOOKING_WINDOW,NOT_FOUND}`,
  `new.force`, `new.unsaved.{title,message,leave,stay}`.
- `today.new` ("Nuova prenotazione") for the FAB and the header button (task 07).
- Shared messages stay in `common.errors.*` (`FORBIDDEN`, `generic`). Plurals `_one` / `_other`.

### testIDs

- `new-reservation-screen`, `new-reservation-dialog` (≥ 1024), `new-reservation-form`,
  `new-reservation-mode`, `new-reservation-party`, `new-reservation-date`,
  `new-reservation-slots` (each slot `new-reservation-slot-<HHmm>`), `new-reservation-area`,
  `new-reservation-guest`, `new-reservation-table`, `new-reservation-form-error`,
  `new-reservation-status` (polite live region), `new-reservation-scrim` (≥ 1024 px),
  `new-reservation-unsaved` (guard dialog, a `FormSheet`).
- Oggi: `today-new-fab` (< 1024), `today-new-button` (≥ 1024).
- Tests find elements by role and name and scope with `within(testID)`; never by copy or layout.

### Test helpers

- Reuse `src/test/`: `server`, `http`, `problem`, `settle`, `setWidth`, `renderWithTheme`,
  `renderWithSession`, `renderRoutesWithSession`, `sessionHandlers`, `setupHandlers`
  (`mockSetupApi` for areas / tables / shifts / restaurant, `shiftFixture`, `areaFixture`,
  `counterAreaFixture`, `tableFixture`, `counterTableFixture`, `intercept`),
  `reservationHandlers` (`reservationItem`, `dashboardBody`, `mockDashboard`,
  `mockReservationSearch`), `webKeyboard`, `focusSpy`.
- New in task 01 (test-engineer), later tasks extend them, never copy:
  - `src/test/reservationHandlers.ts`: `RESERVATION_URLS.create`, `mockCreateReservation`
    (records each body; resolver per call returning an item, a `problem(...)` or a held
    response), `createdItem(body)` (a `ReservationItem` built from the request body: `MANAGER`,
    `CONFIRMED` or `SEATED` for a walk-in, one table).
  - `src/test/setupHandlers.ts`: shift factories `rollingShift`, `fixedShift`,
    `midnightShift`, `areaShift(areaId)` and an `outdoorAreaFixture`, if `mockSetupApi` does not
    already offer them.
- Time: `setSystemTime` inside the existing fake-timer config (`docs/testing-traps.md`); DST
  cases use `Europe/Rome` explicitly (Jest runs in `America/New_York`, task 04-14).
- e2e (`e2e/support/mockApi.ts`): task 04 adds `GET /shifts` (option `shifts`, default one
  ROLLING dinner every day) and `POST /reservations` (201 built from the body, added to the
  dashboard and the `?q=` search so Oggi and the detail agree); task 05 adds an option to answer
  `409` / `422` once. Unhandled calls still fail the test.

### Design

- `stitch_design/nuova_prenotazione_mobile_hold_my_table(_light)` (< 1024) and
  `nuova_prenotazione_hold_my_table(_light)` (≥ 1024): Prenotazione / Walk-in, Persone stepper,
  "Adesso · Ingresso immediato in sala", Data, Orario chips, Area, guest fields, Lingua ospite,
  Note, table, "Conferma prenotazione".
- Review decisions: B1 (option a: slots without availability, no "Tavolo consigliato", force on
  `422`), B5 (states), M14 (FAB / header "+"), M18 (keyboard: numeric keypad for the phone, scroll
  to the focused field), S6 rows of the API mapping (two note fields), `docs/design/review.md`
  section 5 (stack on phones, modal on desktop).
- Patterns to reuse: `SegmentedControl` (mode, area, language), `FormSheet` (unsaved guard),
  `useModalDialog` (dialog ≥ 1024), state components (`LoadingState`, `ErrorState`,
  `OfflineBanner`), `Icon`, `useIsOnline`, chapter 03 forms (`RestaurantScreen`, `ShiftForm`).

### Backend AC IDs

E8-7 (manager create, walk-in, force vs physical constraint), E7-2 (auto assignment,
`preferredArea` full → `409`), E7-3 (`SLOT_TAKEN`), E4-1 / E4-2 / E4-3 / E4-6 (slots, midnight,
fixed seatings, duration, DST), E2-3 (party limits), E14-3 (guest language, default the
restaurant's), E8-1 (dashboard), E0-1 (error format). Contract vs backlog: E4-2's `OFF_SEATING`
is in neither the contract nor the backend and cannot arise (no free time entry); E8-10 is
missing (BD-10, see Out of the chapter). No other difference found.
