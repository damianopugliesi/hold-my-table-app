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
   object (for example `type WebAriaProps = { "aria-checked"?: boolean; "aria-disabled"?:
   boolean }`) spread on the element, so the React Native prop types stay strict and native
   receives nothing new.
3. Such states are asserted in Playwright with `toHaveAttribute` (e.g.
   `e2e/setupSheets.spec.ts`, Regole radios), not in Jest, which cannot see the DOM
   attribute. The rule is in `docs/testing-traps.md`.

Applied in chapter 03: `SegmentedControl` (`aria-checked`, `aria-disabled`), `ShiftForm` day
checkboxes (`aria-checked`) and area radios (`aria-checked`, `aria-disabled` when editing).

## Consequences

- `TabBar` and `Sidebar` still expose the current entry only through `accessibilityState`,
  so the current tab is not announced on the web: chapter 04 fix-up (`aria-current` or
  `aria-selected`).
- Every new component with a state needs the web props too; reviewers check it on new
  radios, checkboxes, tabs and toggles.
- Revisit when react-native-web maps `accessibilityState` (or when the app moves to the
  `aria-*` props React Native itself accepts): the duplication can then go.
