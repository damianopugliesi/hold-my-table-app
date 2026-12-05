# Task 05-06: Unsaved-form guard

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: no design for the guard; spec "Web requirements" (unsaved forms warn before leaving,
  in-app and browser close), review B5 ("form data must not be lost"), section 5 (swipe-down
  dismiss with dirty-form guard)
- Patterns to reuse: `FormSheet` (ADR 007) for the confirmation, `useModalDialog` topmost-only Esc,
  `*.web.ts` / `*.native.ts` platform modules (as `tabSync`); chapter file Shared conventions

## Goal

Leaving the new reservation form with unsaved input asks first, in the app and when the browser
tab is closed or reloaded.

## Files to create or change

Source (3):
- `src/features/reservations/useBeforeUnload.web.ts` (new): while `active`, a `beforeunload`
  listener that calls `preventDefault()` (browser's own prompt); removed when inactive or
  unmounted.
- `src/features/reservations/useBeforeUnload.ts` (new): native no-op with the same signature.
- `src/features/reservations/NewReservationScreen.tsx`: tracks `dirty` from the form; while dirty,
  `usePreventRemove` (exported by `expo-router`) intercepts every way out (back arrow, Annulla,
  Esc, scrim, browser back, a tab bar or sidebar entry) and opens a `FormSheet`
  (`new-reservation-unsaved`: "Modifiche non salvate", "Esci senza salvare" / "Continua a
  modificare"); leaving dispatches the blocked action; staying keeps focus in the form. A
  successful save and the walk-in / booking switch on an untouched form never ask.

Not counted: tests, `reservations.json` (`new.unsaved.*`), `e2e/newReservation.spec.ts`.

## Endpoints used

None.

## Acceptance criteria

1. Untouched form: back, Esc, Annulla and a tab change leave at once.
2. After typing a name: each of them opens the guard; "Continua a modificare" keeps the input
   and the route; "Esci senza salvare" leaves to where the user was going (`/`, `/layout`, …).
3. Esc while the guard is open closes only the guard (topmost dialog).
4. Web: while dirty a `beforeunload` listener is registered and calls `preventDefault`; it is
   removed after a save, after leaving and on unmount (Jest with `installWebDocument`; e2e: a
   reload on a dirty form triggers the browser dialog, handled with Playwright's `dialog` event).
5. After a successful save the navigation to the detail is not blocked.
6. Web check at 375 and 1280 px, light and dark, of the guard; `npm run e2e` line quoted.
7. Lint, typecheck, `npm test` green.

## Backend check

None (no API call).

## Out of scope

Restoring drafts after a forced re-login (ADR 001 note, not required by the chapter DoD);
guards on the setup forms.

## Dependencies

05-05.

## Result (lead)

Tests `bea96f5`, implementation `d7a5e45` (`useBeforeUnload.web.ts` / `.ts`, `NewReservationScreen.tsx`,
`NewReservationForm.tsx` `onEditedChange`: 4 source files), e2e test defect fixed `a058ec4`
(Chromium raises `beforeunload` only after user activation: `pressSequentially`), wrapper
hardening `b968ffd` (review note: a stale `navigate` wrapper only forwards). Reviewer approved
round 1. Jest 113 suites / 2277 tests, `E2E: 825 passed / 830 total` (5 skipped by design).
Tab bar and sidebar use `router.navigate`, which pushes, so the screen wraps it while armed:
accepted as debt, the guard registry consulted by `AppShell` goes to the review fix-ups. Focus
after "Continua a modificare" returns to the opener (a tab-bar entry when leaving from there):
accepted (AC2 only requires input and route).
