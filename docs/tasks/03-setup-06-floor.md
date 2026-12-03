# Task 03-06: Sala (areas, tables, shared counter)

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: `stitch_design/sala_hold_my_table`, `sala_light_hold_my_table`,
  `sala_mobile_hold_my_table`, `sala_mobile_light_hold_my_table` (list grouped by area, sheet
  "Modifica tavolo"); area sheet from design review M9
- Patterns to reuse: chapter file, Shared conventions; `FormSheet`, `SegmentedControl`,
  `useRole` (03-03); state components; design review B6, M9, M15

## Goal

Let the owner create, edit and delete areas and tables, including a shared omakase counter,
and let other roles read the layout.

## Files to create or change

- `src/features/floor/api.ts` (new): `useAreas()` (`['areas']`), `useTables()` (`['tables']`),
  create / patch / delete hooks for areas and tables (invalidate their key and
  `['restaurant','onboarding']`; area delete also `['tables']`).
- `src/features/floor/FloorScreen.tsx` (new): areas in `sortOrder`, each with its icon by kind
  (INDOOR `table_restaurant`, OUTDOOR `deck`, COUNTER `countertops`), table count and its
  tables ("T1 · Tavolo · 2–4 posti", counter "10 posti · max 4 per gruppo"); inactive tables
  marked; actions "Aggiungi tavolo", "Aggiungi area" and a menu per row (Modifica, Elimina)
  for OWNER only; empty state with "Aggiungi area".
- `src/features/floor/AreaForm.tsx` (new): name (≤ 60), kind (Sala / Esterno / Bancone),
  "Prenotabile online" switch; create and edit in `FormSheet`; delete with confirmation.
- `src/features/floor/TableForm.tsx` (new): area, label (≤ 20), kind (Tavolo / Bancone
  condiviso), min seats, max seats (1–200, min ≤ max), max persons per party (counter only),
  active; create and edit; delete with confirmation; `TABLE_HAS_FUTURE_RESERVATIONS` on
  `PATCH` → explain and "Applica comunque" (`force=true`).
- One-line route: `app/(app)/layout.tsx`.
- i18n `floor.json` it and en.

4 source files.

## Endpoints used

- `GET`, `POST /api/v1/manager/areas`; `PATCH`, `DELETE /api/v1/manager/areas/{id}`
  (`409 AREA_IN_USE`, `409 CONCURRENT_MODIFICATION`)
- `GET`, `POST /api/v1/manager/tables`; `PATCH /api/v1/manager/tables/{id}` (query `force`;
  `409 CONCURRENT_MODIFICATION`, `TABLE_HAS_FUTURE_RESERVATIONS`); `DELETE
  /api/v1/manager/tables/{id}` (`409 TABLE_HAS_FUTURE_RESERVATIONS`)

## Acceptance criteria

- List: areas in order with their tables; loading, error, empty, offline states.
- Area: create, rename, change kind and bookable online, delete after confirmation; `409
  AREA_IN_USE` explained, area kept.
- Table: create in an area, edit, deactivate, delete after confirmation; min > max blocked on
  the client; `400` field errors on the right field; counter fields shown only for kind
  Bancone; `409 TABLE_HAS_FUTURE_RESERVATIONS` on patch offers the forced retry, which sends
  `force=true` once.
- `409 CONCURRENT_MODIFICATION` → conflict message, refetch, input kept.
- Non-OWNER: same list, no add / menu / sheets, `ReadOnlyNotice`.
- One request per double press on every save and delete; sheets close on success and focus
  returns to the opener.
- Route test updated (`/layout`); lint, typecheck, Jest, Playwright green; web check at 375
  and 1280 px, light and dark: list, sheet / dialog, empty, read-only, delete confirmation.
- One line in `docs/progress.md`.

## Backend check

Fresh tenant: create "Sala" with tables, "Bancone" (COUNTER) with a counter of 10 seats (check
`shared: true` in the response), "Aperitivo" with one table; `hasTable` becomes true in the
onboarding checklist; delete an area with tables → record the actual code (contract: tables
or shifts; story E3-1: future reservations); `label` duplicate → record the error; counter
table in a non-COUNTER area → record the behaviour. Differences from the contract go to
`docs/notes/backend-defects.md`. Stories E3-1, E3-2, E3-3.

## Out of scope

- Table combinations ("Unisci tavoli", "Tavoli uniti", "Separa"), drag and drop, sort order
  editing.

## Dependencies

03-03. Can run in parallel with 03-04, 03-05 or 03-07 (no shared files).
