# Task 04-09: Review fix-ups, modal dialog behaviour (shared hook, Esc from a text field)

- Chapter: 04-today
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Sources: reviewer notes on 04-04 (1) and 04-05 (e), frontend-dev report of 04-05 (2)

## Goal

One implementation of the Modal dialog behaviour (single named dialog on the web, Esc, focus in
and back to the opener) shared by `FormSheet` and the reservation detail, and Esc that also works
while a text field has focus (react-native-web `TextInput` calls `stopPropagation` on `keydown`,
`node_modules/react-native-web/dist/exports/TextInput/index.js` ~270, so the `document` listener
never sees it: chapter 03 forms and the action confirmation are affected).

## Files to create or change

Source (6):
budget-exception: accepted by the lead, the shared hook replaced two copies of the same logic (6 source files touched).
- `src/components/useModalDialog.ts` (new): the shared logic now duplicated in `FormSheet.tsx`
  (~L43-72) and `ReservationDetailScreen.tsx` (~L35-80): wrapper-is-dialog ref, Esc (capture
  phase or a keydown handler on the panel, so a focused `TextInput` does not swallow it), focus
  in, focus back to the opener, closed-ref guard; a way for an outer dialog to ignore Esc while
  an inner one is open (replaces the `onConfirmingChange` flag of 04-05).
- `src/components/FormSheet.tsx`, `src/features/reservations/ReservationDetailScreen.tsx`: use it.
- `src/features/reservations/ActionConfirmSheet.tsx`: drop the `onKeyPress` Esc workaround on
  the reason field.

Not counted: tests (FormSheet, ReservationDetailScreen, ActionConfirmSheet, chapter 03 form
tests), `e2e/setupSheets.spec.ts` / `e2e/reservationDetail.spec.ts` (Esc from inside a text
field on a chapter 03 sheet and on the confirmation), ADR 007 consequences.

## Acceptance criteria

1. Esc pressed in a focused text field closes the sheet once (chapter 03 area / table / shift
   forms, the action confirmation); with the confirmation over the detail, one Esc closes only
   the confirmation.
2. Exactly one named dialog per open Modal on the web; focus behaviour unchanged (existing tests
   green, no assertion weakened).
3. No duplicated Esc / focus logic left in the two screens.
4. Lint, typecheck, `npm test`, Playwright green.

## Backend check

None.
