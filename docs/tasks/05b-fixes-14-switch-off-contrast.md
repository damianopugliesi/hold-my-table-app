# Task 05b-14: Switch off-state contrast in light

- Chapter: 05b-fixes (review note on 05b-13; user decision 2026-12-09: strengthen it)
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: `docs/design/tokens.md` (`outline`, meant for component boundaries)

## Goal

Light theme, switch off: white thumb on `surfaceContainerHighest` #E3E2E4 is 1.29:1, and the
track on the white card is 1.29:1 too (WCAG 1.4.11 asks 3:1). Dark off is fine (white thumb on
the #090A0D card, 19.8:1), so it stays as is.

## Acceptance criteria

1. Light, off: track `colors.outline` (#72787C): white thumb 4.47:1, track on the card 4.47:1.
2. Dark, off: unchanged, track `surfaceContainerHighest`, thumb `onPrimaryContainer`.
3. On (both themes) unchanged (05b-13). Disabled keeps its opacity.
4. The theme scheme comes from `useTheme().scheme`; no new token.
5. Web check: Regole at 375 px light off, on, and offline-disabled; dark off; screenshots opened.
6. Lint, typecheck, `npm test` green.

## Files

`src/components/ToggleSwitch.tsx`.
