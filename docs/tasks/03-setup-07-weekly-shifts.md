# Task 03-07: Weekly shifts

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: `stitch_design/impostazioni_orari_hold_my_table`, `_light`,
  `impostazioni_orari_mobile_hold_my_table`, `_mobile_light` (week list and sheet "Modifica
  turno"); design review M5 (day multi-select, active switch), M18 (time fields)
- Patterns to reuse: chapter file, Shared conventions; `FormSheet`, `SegmentedControl`,
  `useRole` (03-03); `useAreas` from `src/features/floor/api.ts` (03-06) for the area picker

## Goal

Let the owner define weekly shifts (days, rolling or fixed times, duration, max covers, area,
active) and let other roles read them.

## Files to create or change

- `src/features/settings/shiftsApi.ts` (new): `useShifts()` (`['shifts']`), create for
  several days (one `POST` per selected day, sequential, result per day), patch, delete;
  invalidate `['shifts']` and `['restaurant','onboarding']`.
- `src/features/settings/shiftSchema.ts` (new): name (≤ 40), days (≥ 1), start and last
  seating (`HH:mm`), mode ROLLING (interval 15 / 30 / 45) or FIXED (≥ 1 seating time, unique,
  sorted), duration 15–720 optional, max covers ≥ 1 optional, area or "Tutto il locale"
  (`null`), active.
- `src/features/settings/HoursScreen.tsx` (new): Monday to Sunday, each day with its shifts in
  start order ("Cena 19:00–22:00 · ogni 15 min", "Omakase · Bancone · 19:00 e 21:15") or
  "Chiuso"; inactive shifts marked; a shift whose last seating is before its start is shown
  as ending after midnight; "Aggiungi turno" and per-shift edit for OWNER.
- `src/features/settings/ShiftForm.tsx` (new): in `FormSheet`; create with a day
  multi-select; edit changes one shift (its day shown, editable as a single day); delete with
  confirmation.
- One-line route: `app/(app)/settings/hours.tsx`.
- i18n `settings.json` (`hours.*`) it and en.

4 source files.

## Endpoints used

- `GET /api/v1/manager/shifts`; `POST /api/v1/manager/shifts` (`400 VALIDATION_ERROR`,
  `400 SEATINGS_OVERLAP`, `404` unknown area, `409 SHIFT_OVERLAP`)
- `PATCH /api/v1/manager/shifts/{id}` (`409 CONCURRENT_MODIFICATION`, `SHIFT_OVERLAP`,
  `400 SEATINGS_OVERLAP`); `DELETE /api/v1/manager/shifts/{id}`
- `GET /api/v1/manager/areas` (area names)

## Acceptance criteria

- Week list grouped by ISO day from the API data; loading, error, empty ("Nessun turno"),
  offline states.
- Create on three days sends three `POST`s with the same body and different `dayOfWeek`;
  if one fails (`SHIFT_OVERLAP`), the form says which days were created and which failed,
  and stays open with the failed days selected.
- ROLLING sends `slotInterval` and no seatings; FIXED sends `seatings` and no interval;
  `SEATINGS_OVERLAP` shown on the seatings field.
- Edit sends `version`; `409 CONCURRENT_MODIFICATION` → conflict message, refetch, input kept.
- Area picker lists the areas plus "Tutto il locale" (`areaId: null`); the aperitivo shift
  limited to the aperitivo area is shown with its area name.
- Delete after confirmation; one request per double press everywhere.
- Non-OWNER: list only, `ReadOnlyNotice`.
- Time inputs: `HH:mm` 24 h, numeric keyboard on mobile, labelled.
- Route test updated (`/settings/hours`); lint, typecheck, Jest, Playwright green; web check
  at 375 and 1280 px, light and dark: week, sheet, FIXED seatings, partial failure,
  read-only.
- One line in `docs/progress.md`.

## Backend check

Fresh tenant with the areas of 03-06: dinner ROLLING Tue–Sun, omakase FIXED 19:00 and 21:15
on the counter area, aperitivo shift on the aperitivo area; `hasShift` true in the checklist;
overlapping shift on the same day → `409 SHIFT_OVERLAP`; seatings 19:00 and 20:00 with 120
min → `400 SEATINGS_OVERLAP`; stale version → `409`. Stories E4-1, E4-2, E4-3, E4-4.

## Out of scope

- Closures ("Chiusure straordinarie"), DST checks (QA pass), editing a shift group across
  days in one go.

## Dependencies

03-03, 03-06 (`useAreas`); after 03-05 (both write `settings.json`).
