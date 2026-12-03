# Task 03-13: Sheet above the tab bar, checked state on the web (QA A-1, A-2)

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: todo
- Design: none (behaviour fix; the sheet keeps its current look)
- Patterns to reuse: `FormSheet` and `SegmentedControl` (task 03-03), e2e fake API
  `e2e/support/mockApi.ts`, report `docs/chapters/03-setup-qa-report.md` (A-1, A-2)

## Goal

On compact web (< 1024 px) every `FormSheet` covers the whole window, tab bar included, so its
actions can be pressed; selected options of `SegmentedControl` are exposed as `aria-checked`.

## Cause (found in the QA pass, react-native-web 0.21.4)

- A-1: every react-native-web `View` has `z-index: 0`, so each one opens a stacking context.
  `FormSheet` is rendered inside `app-shell-content`; its `position: fixed` and `zIndex: 1000`
  only count inside that context, and the `TabBar`, a later sibling of the content in
  `AppShell`, paints over the bottom of the sheet. `document.elementFromPoint` at the centre of
  "Salva" returns the tab bar. On native the sheet's `absoluteFill` also stops at the content,
  so the tab bar stays visible and pressable under an open sheet.
- A-2: react-native-web 0.21 does not turn `accessibilityState` into ARIA attributes, so the
  radios have `role="radio"` but no `aria-checked`.

## Files to create or change

- test-engineer:
  - `e2e/setupSheets.spec.ts` (new), viewport 375 × 812: on `/layout` open the area sheet
    ("Aggiungi area" or the empty-state action, by role and name), fill the name, press the
    save button by role and name, and expect one `POST /areas`; while the sheet is open the
    tab bar is not the element at the centre of the save button (or: clicking the save button
    with Playwright's actionability check succeeds, which fails today with "intercepts pointer
    events"). Same file: on `/settings/rules` the selected option of the confirmation mode
    radiogroup has `aria-checked="true"`, the other `"false"`, and the value flips after a
    click.
  - `e2e/support/mockApi.ts`: `POST /areas` answers `201` with an `AreaView` built from the body
    and counts calls (`areaCreateCalls`); `GET/PATCH /restaurant/booking-settings` if the rules
    screen needs them. Document both in the header comment.
  - `src/components/FormSheet.test.tsx`: keep every existing behaviour test (scrim, close
    button, Esc, focus moves in and back) green with the new rendering; add none that
    depend on how the portal is built.
- frontend-dev:
  - `src/components/FormSheet.tsx`: render the sheet above the whole app on every platform.
    Preferred: React Native `Modal` (`transparent`, no animation or `slide` on compact,
    `onRequestClose` = `onClose`), which react-native-web renders in a portal on `body` with
    `aria-modal`; keep the Esc handler only if `Modal` does not already close on Esc, never
    two closes. No new dependency. If `Modal` breaks focus return or the tests, stop and
    report before trying another approach (e.g. raising `app-shell-content` above the tab
    bar in `AppShell`).
  - `src/components/SegmentedControl.tsx`: pass `aria-checked={checked}` (and
    `aria-disabled` when disabled) next to `accessibilityState`.
  - `docs/architecture.md`: the `FormSheet` line (how it is mounted) and one line in Error
    handling or the building blocks about `accessibilityState` not reaching the web.
  - `docs/testing-traps.md`: one line: on react-native-web use `aria-*` props, not
    `accessibilityState`, for states a screen reader must hear.

2 source files (3 with `AppShell.tsx` in the fallback).

## Acceptance criteria

- `e2e/setupSheets.spec.ts` passes on the `iphone` and `android` Playwright projects and on
  `chromium` at 375 × 812.
- At 375 × 812 in the browser (lead check, `npm run web`): Sala, Orari, Locale sheets: the
  scrim covers the tab bar; "Salva", "Annulla", "Elimina" are pressable; Esc, scrim and the
  close button still close; focus returns to the opener.
- From 1024 px the dialog looks and behaves as before (1280 × 800 screenshot, lead).
- Radios in Regole, Sala sheets and Orari sheet expose `aria-checked` on the web.
- Lint, typecheck, Jest and Playwright green. One line in `docs/progress.md`.

## Backend check

None (no API change). The lead reruns J5 and J6 at 375 × 812 against the local backend.

## Out of scope

- QA A-3 … A-7 (low): review fix-ups in chapter 04.
- `TabBar` and `Sidebar` use `accessibilityState={{ selected }}` too, so the current tab is
  not announced on the web either: same fix (`aria-current` or `aria-selected`), recorded as
  a fix-up for chapter 04 unless it fits here in one line per file.

## Dependencies

03-12 (done). Last task of the chapter, before the cloud docs step of `/close-chapter`.
