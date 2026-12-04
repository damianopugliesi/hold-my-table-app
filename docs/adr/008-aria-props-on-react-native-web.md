# ADR 008: `aria-*` props for states on react-native-web

- Date: 2026-12-03
- Status: accepted (chapter 03, task 03-13 and its review fix-up `00e9881`)

## Context

Components set selection and disabled states with `accessibilityState` (`checked`,
`selected`, `disabled`), which VoiceOver and TalkBack read on native. The chapter 03 backend
QA pass found (A-2) that the `SegmentedControl` radios on the web have `role="radio"` but no
`aria-checked`: react-native-web 0.21 does not turn `accessibilityState` into ARIA
attributes, so a screen reader cannot tell which option is selected. The same holds for the
`ShiftForm` day checkboxes and area radios (found in the recheck after 03-13) and for
`TabBar` / `Sidebar` (`accessibilityState.selected`, ADR 004 point 2). RNTL in Jest reads
`accessibilityState`, so Jest tests stayed green while the web output was wrong.

## Decision

1. A state that a screen reader must hear on the web (checked, selected, current, disabled)
   is passed as an `aria-*` prop as well, next to `accessibilityState`, which stays for
   native.
2. The `aria-*` props are added only when `Platform.OS === "web"`, through a small typed
   object spread on the element (`WebAriaProps` in `ShiftForm.tsx`, with optional
   `aria-checked` and `aria-disabled`), so the React Native prop types stay strict and native
   receives nothing new.
3. Such states are asserted in Playwright with `toHaveAttribute` (e.g.
   `e2e/setupSheets.spec.ts`, Regole radios), not in Jest, which cannot see the DOM
   attribute. The rule is in `docs/testing-traps.md`.

Applied in chapter 04 (task 04-07): `TabBar` and `Sidebar` (`aria-current="page"`).

Applied in chapter 03: `SegmentedControl` (`aria-checked`, `aria-disabled`), `ShiftForm` day
checkboxes (`aria-checked`) and area radios (`aria-checked`, `aria-disabled` when editing).

## Consequences

- Task 04-07 (chapter 04) applied the ADR to `TabBar` and `Sidebar`: on the web the active
  entry also gets `aria-current="page"` (through the typed `webCurrent` helper in
  `navItems.ts`, task 04-10; the React Native prop types do not declare it), next to `accessibilityState`, which stays for native.
- Every new component with a state needs the web props too; reviewers check it on new
  radios, checkboxes, tabs and toggles.
- Revisit when react-native-web maps `accessibilityState` (or when the app moves to the
  `aria-*` props React Native itself accepts): the duplication can then go.
