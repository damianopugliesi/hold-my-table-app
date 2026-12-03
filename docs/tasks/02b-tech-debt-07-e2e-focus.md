# Task 02b-07: Smoke e2e focus check (sidebar and tab bar)

- Chapter: 02b-tech-debt
- Owner: test-engineer; frontend-dev only if the tab bar focus is not visible
- Status: planned
- Sources: `docs/chapters/06-release.md`, "Carried from chapter 01"; ADR 004

## Goal

Make the keyboard focus check in `e2e/smoke.spec.ts` meaningful and add it for the tab bar.

## Files to create or change

- `e2e/smoke.spec.ts` (test).
- `docs/chapters/06-release.md`: remove the item from "Carried from chapter 01".
- Only if the tab bar check fails: the tab bar component (frontend-dev, report first).

## Acceptance criteria

- The focus check compares the focused and unfocused computed styles of the same element
  (outline or box-shadow must change on focus), so a static shadow cannot pass.
- The outline colour differs from the background behind it.
- Same Tab loop at 375 px for the tab bar entries, in order.
- Green on all 5 Playwright projects; no `test.skip` per engine without asking the lead.
- One line in `docs/progress.md`.

## Backend check

None.

## Out of scope

- A focus-ring token (not needed per chapter 01).

## Dependencies

02b-01.
