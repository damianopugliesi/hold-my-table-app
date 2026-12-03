# Task 04-08: Setup screen fix-ups (chapter 03 QA A-3, A-5, A-6)

- Chapter: 04-today (carried from `docs/chapters/03-setup-qa-report.md`)
- Owner: test-engineer (tests first), then frontend-dev
- Status: todo
- Design: `stitch_design/sala_*`, `impostazioni_orari_*` (no visual change except the alert
  position)
- Patterns to reuse: chapter 03 form patterns, `FormSheet` focus return (ADR 007)

## Goal

Fix three low defects of the chapter 03 QA pass: focus lost after the first area (A-3), the
shift partial-failure alert out of view (A-5), row actions with the same accessible name (A-6).

## Files to create or change

Source (3):
- `src/features/floor/FloorScreen.tsx`: A-3, after the first area is created from the empty
  state (the opener unmounts) focus goes to the new area's row (or its heading), never `body`;
  A-6, row action buttons include the item name ("Azioni area Sala", "Azioni tavolo T3",
  "Modifica Sala").
- `src/features/settings/HoursScreen.tsx`: A-6, shift row actions include the shift and day
  ("Modifica Cena, martedì").
- `src/features/settings/ShiftForm.tsx`: A-5, after a partial failure the alert
  `hours-form-error` is scrolled into view and receives focus (or is placed next to the save
  actions), at 1280 × 800 and 375 × 812.

Not counted: `src/i18n/locales/{it,en}/floor.json` and `settings.json` (labels with
placeholders), tests.

## Endpoints used

None new (existing area, table and shift endpoints).

## Acceptance criteria

1. A-3: after creating the first area, `document.activeElement` is inside the new area's row
   (web check) and the RNTL test asserts the focus target.
2. A-6: no two row action buttons on Sala or Orari share an accessible name; names come from
   i18n with the item name.
3. A-5: with a partial failure at 1280 × 800 the alert is visible without scrolling and is
   announced once.
4. Lint, typecheck, `npm test` green; web check of the three fixes, screenshots listed.

## Backend check

Short: on a seeded tenant create a first area from the empty state and an overlapping shift on
two days (`SHIFT_OVERLAP` on one) and confirm the three fixes against the real API.

## Out of scope

A-4 (duplicate label `409 CONFLICT`, BD-04) and A-7 (area delete cascade, BD-02): they wait
for a user decision on the backend defects.

## Dependencies

None; can run in parallel with 02–06. Not in parallel with 07.
