# Task 05b-09: iOS-style switch

- Chapter: 05b-fixes (user feedback 2026-12-09 after close)
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Design: no switch in `stitch_design/`; iOS switch proportions; `docs/design/tokens.md`
  (radius `full` "switches", colours, motion)
- Patterns to reuse: `SegmentedControl` (web `aria-*` next to `accessibilityState`, ADR 008)

## Goal

On the web the Regole switch (05b-04) renders as a grey 44 px block with a dark dot in the
top-left corner (screenshot of the user): the 44 px touch-target style is applied to React
Native Web's `Switch` itself, which stretches the track; the thumb (`surfaceContainerLowest`) is
dark on a grey track. Replace it with a shared iOS-style switch drawn by the app, the same on
every platform.

## Acceptance criteria

1. New `src/components/ToggleSwitch.tsx`: props `value`, `onValueChange`, `disabled`,
   `accessibilityLabel`, `testID`. Track 51 × 31, radius `full`; thumb 27 px circle, white
   (`colors.surfaceContainerLowest` in light, a white token in dark: pick the token that is
   white in both, else ask), soft shadow, 2 px inset; on: track `colors.primary`, thumb right;
   off: track `colors.surfaceContainerHighest` (visible against `surfaceContainerLowest` cards in
   both themes, check), thumb left; the thumb slides with the motion token duration, no motion
   when the OS asks for reduced motion.
2. Touch target ≥ `sizes.touchTarget` (44) around the 51 × 31 track, the track never stretched.
3. Accessibility: role `switch`, the name from `accessibilityLabel`, checked and disabled state
   through `accessibilityState` and, on the web, `aria-checked` / `aria-disabled`; exactly one
   element with role switch (no nested switch, cf. 934dcdb). Space / Enter toggle on the web.
4. Disabled: 38 % opacity (or the token used for disabled controls), no `onValueChange`.
5. `RulesScreen` uses `ToggleSwitch` (testID `rules-auto-confirm` kept); behaviour of 05b-04
   unchanged (saves at once, rollback, status announcement).
6. Web check at 375 and 1280 px, light and dark, on and off, disabled (offline): screenshots
   opened. Lint, typecheck, `npm test` green; e2e `e2e/setupSheets.spec.ts` switch test green.

## Files

`src/components/ToggleSwitch.tsx` (new), `src/features/settings/RulesScreen.tsx`.

## Backend check

None beyond 05b-04 (same `PUT /restaurant/booking-settings`).

## Result (lead)

Tests `13c701a`, implementation `bf547ef`, docs `164f21f`, architecture sentence `fc4d202` (lead). Backend check: one PUT 200 per toggle, kept after reload. Review note left open: in dark the white thumb on the primary track is about 1.7:1 (WCAG 1.4.11 asks 3:1); asked to the user. Lead on the branch: lint 0 errors, typecheck, Jest 2522, `E2E: 885 passed / 885 total` (all exit 0).
