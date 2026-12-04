# Task 04-08: Setup screen fix-ups (chapter 03 QA A-3, A-5, A-6)

- Chapter: 04-today (carried from `docs/chapters/03-setup-qa-report.md`)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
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

## Implementation notes

- A-6: i18n `floor.area.menu`, `floor.table.menu`, `floor.menu.edit|delete` and
  `settings.hours.shift.edit` take `{{name}}` (and `{{day}}`) and are used as `accessibilityLabel`;
  the visible text of the menu items moved to `floor.menu.editText|deleteText`.
- A-3: `FloorScreen` remembers that the first area was created from the empty state and, once the
  sheet is closed and the row exists, focuses the area row (`tabIndex={-1}`).
- A-5: `ShiftForm` focuses the `hours-form-error` alert (`tabIndex={-1}`) when it appears or changes.

## Web check

Playwright against the e2e mock (chromium, light and dark, 375 x 812 and 1280 x 800), not committed,
in `/tmp/claude-0/-home-user-hold-my-table-app/fd9caf89-2284-59a0-a9ed-f416df37a582/scratchpad/`:
`a3-focus-{light,dark}-{375,1280}.png`, `a5-alert-{light,dark}-{375,1280}.png`,
`a6-floor-menu-{light,dark}-{375,1280}.png`, `a6-hours-{light,dark}-{375,1280}.png`.

## Backend check

Blocked (cloud): the local backend is not reachable, no attempt made. Steps for the local session:
preflight (docs/backend-testing.md); on a seeded tenant with no areas create a first area from the
empty state and check focus lands on its row; create a shift on two days where one overlaps
(`SHIFT_OVERLAP`) with the sheet scrolled to "Salva" and check the alert is in view and focused;
check the Sala and Orari row buttons have unique names (screen reader or accessibility tree).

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

## Out of scope

A-4 (duplicate label `409 CONFLICT`, BD-04) and A-7 (area delete cascade, BD-02): they wait
for a user decision on the backend defects.

## Dependencies

None; can run in parallel with 02–06. Not in parallel with 07.
