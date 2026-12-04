# ADR 007: FormSheet rendered in a React Native Modal

- Date: 2026-12-03
- Status: accepted (chapter 03, task 03-13; reviewer approved; checked by the local lead at
  375 × 812 and 1280 × 800 against the local backend)

## Context

Every edit and delete form of the setup screens opens in `FormSheet` (task 03-03): a bottom
sheet below 1024 px, a centred dialog from 1024 px. It was rendered inside the screen, that
is inside `app-shell-content` of `AppShell`. The chapter 03 backend QA pass found (A-1, high)
that below 1024 px on the web the tab bar paints over the bottom of the sheet, so "Salva",
"Annulla" and "Elimina" cannot be pressed. Cause: react-native-web 0.21 gives every `View`
`z-index: 0`, so each one opens a stacking context; the sheet's `position: fixed` and
`zIndex: 1000` only count inside the content, and the `TabBar`, a later sibling, wins. On
native the sheet's `absoluteFill` also stops at the content, so the tab bar stays visible and
pressable under an open sheet. No Jest or e2e test opened a sheet on a phone viewport.

Options:

1. Raise `app-shell-content` above the tab bar in `AppShell` (z-index). Fixes the web only
   while a sheet is open, touches the shell, and does not help native.
2. A portal library. New dependency, for something React Native already offers.
3. React Native `Modal` (`transparent`). Covers the whole window on every platform;
   react-native-web renders it in a portal on `body` with `aria-modal`. No new dependency.

## Decision

1. `FormSheet` renders its scrim and panel inside a transparent React Native `Modal`
   (`animationType="none"`, portrait and landscape). It stays mounted only while open.
2. Esc on the web is handled once, by the component's own `keydown` listener (kept from
   task 03-03, covered by the Jest tests). `Modal.onRequestClose` is passed on native only
   (Android back button): react-native-web's `Modal` also closes on `keyup` Esc through
   `onRequestClose`, which would be a second close.
3. From 1024 px the dialog is centred in the window, with the sidebar under the scrim (a
   normal modal), not in the content area as before.
4. Focus still moves into the panel on open and back to the opener on close; the panel keeps
   `role="dialog"`, `aria-modal` and the title as its name on the web.
5. `e2e/setupSheets.spec.ts` guards the fix at 375 × 812: the element at the centre of
   "Salva" is "Salva", and one `POST /areas` follows the click.

## Consequences

- The sheet covers the tab bar and the sidebar on every platform; nothing behind it is
  pressable.
- On the web react-native-web's `Modal` wraps the sheet in its own `role="dialog"`. Task 04-07:
  `FormSheet` gives that wrapper the title as `aria-label` and, when the `Modal` ref is a DOM node,
  removes the dialog role, `aria-modal` and name from the inner panel, so there is exactly one
  named dialog (no `aria-hidden`; Esc, focus and scrim unchanged). In Jest the `Modal` is a mock,
  so the panel remains the dialog. Tests find the sheet by role and name or by `form-sheet`.
- Task 04-09: the Modal dialog behaviour lives in one hook, `useModalDialog` (`src/components/`),
  used by `FormSheet` and `ReservationDetailScreen` (single named dialog, focus in and back, Esc).
  Esc is a capture-phase `document` listener, because react-native-web's `TextInput` stops the
  bubbling of `keydown`; only the topmost open dialog (a module-level stack) reacts, so one Esc
  closes only a confirmation opened over the detail. The hook does not latch: a dialog that stays
  open (request in flight) closes on a later Esc; the detail screen keeps its own `closed` guard.
- A second `Modal`-based dialog exists: the reservation detail panel / sheet (`ReservationDetailScreen`,
  task 04-04), with the same single-dialog / Esc / focus pattern; see docs/architecture.md
  Responsive shell.
- `Modal` on iOS and Android has not been run on a device (v1 is web only): the Android back
  button closing the sheet and the safe area under a transparent `Modal` must be checked when
  native builds start.
- RNTL renders `Modal` children in place, so `FormSheet.test.tsx` did not change; the
  stacking problem can only be seen in a browser (Playwright).
