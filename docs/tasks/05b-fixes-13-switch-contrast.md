# Task 05b-13: Switch thumb contrast in dark

- Chapter: 05b-fixes (review note on 05b-09; user decision 2026-12-09: raise it)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: `docs/design/tokens.md` (`primary` / `onPrimary` pairing)

## Goal

In dark the white thumb (`onPrimaryContainer`, #FFFFFF) on the `primary` track (#ACCBE0) is
about 1.7:1, below WCAG 1.4.11 (3:1). Use the theme's own pairing: on `primary` the thumb is
`onPrimary`.

## Acceptance criteria

1. On: thumb `colors.onPrimary` (light #FFFFFF on #203E4F; dark #012434 on #ACCBE0, about
   9.5:1). Off: thumb stays `colors.onPrimaryContainer` (white) on `surfaceContainerHighest`.
2. The colour changes with the value; only the position animates (as today); reduced motion
   unchanged.
3. Web check: Regole at 375 px dark and light, on and off; screenshots opened.
4. Lint, typecheck, `npm test` green.

## Files

`src/components/ToggleSwitch.tsx`.

## Result (lead)

Test `8d137cd`, fix `eb33c3e`, docs `a432497`. Contrast on: light 11.27:1, dark 9.49:1 (was
1.70:1). Lead: lint 0 errors, typecheck, Jest 2524, `E2E: 885 passed / 885 total` (all exit 0).
Review note left open: light off, white thumb on `surfaceContainerHighest` #E3E2E4 is 1.29:1
(as on iOS; the thumb shows through its shadow); asked to the user.
