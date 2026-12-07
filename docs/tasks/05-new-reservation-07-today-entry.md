# Task 05-07: "+" on Oggi (FAB < 1024 px, header button ≥ 1024 px)

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: FAB "+" in `stitch_design/oggi_mobile_hold_my_table(_light)`; "Nuova prenotazione"
  header button in `oggi_hold_my_table(_light)`; review M14 (FAB above the tab bar with the
  safe-area offset, list bottom padding = FAB height + 16)
- Patterns to reuse: `Icon` (`add`), `sizes.fab` (56, existing token), `useBreakpoint`; chapter
  file Shared conventions (Presentation)

## Goal

Oggi opens the new reservation from a FAB on phones and from a header button on wide screens.

## Files to create or change

Source (1):
- `src/features/today/TodayScreen.tsx`: < 1024 px a FAB (`today-new-fab`, `sizes.fab`, accessible
  name "Nuova prenotazione", icon decorative) at the bottom right of the screen, above the tab
  bar, offset by the bottom safe-area inset, with the scroll content padded so the last row is
  never covered; ≥ 1024 px a "Nuova prenotazione" button in the header (`today-new-button`) and no
  FAB. Both `router.push('/reservations/new')`; shown in every state (loading, error, empty,
  offline included: the form handles offline itself).

Not counted: tests, `src/i18n/locales/{it,en}/today.json` (`new`), `e2e/today.spec.ts`.

## Endpoints used

None.

## Acceptance criteria

1. 375 px: FAB present, header button absent; 1280 px: the opposite (one entry per width).
2. Pressing either navigates to `/reservations/new` (route test with the placeholder or the real
   screen, whichever exists).
3. The FAB does not cover the last timeline row (bottom padding) and sits above the tab bar.
4. Touch target ≥ 44 pt; keyboard reachable with a visible focus ring on the web.
5. Web check at 375 and 1280 px, light and dark, screenshots listed; `npm run e2e` line quoted.
6. Lint, typecheck, `npm test` green.

## Backend check

None (no API call).

## Out of scope

"+" on Prenotazioni (phase 2), the form itself.

## Dependencies

None (the route exists as a placeholder). Can run in parallel with any task of the chapter: it
touches no file of 01–06.

## Result (lead)

Tests `f3c58f9`, implementation `9aee0f2` (`TodayScreen.tsx` only), docs `e9e3da8`, e2e scroll fix
`f2e0130` (mobile WebKit has no `mouse.wheel`). Reviewer approved round 1. Notes: progress line
updated by the lead; the bottom safe-area inset is added to the FAB offset and content padding
while `TabBar` already pads it (possible double gap on notched phones) carried to the review
fix-ups.
