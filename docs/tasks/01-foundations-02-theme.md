# Task 01-02: theme tokens, ThemeProvider and useBreakpoint

- Chapter: 01-foundations
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/design/tokens.md`, `docs/architecture.md` (Theme), `docs/spec.md`
  (Layouts and breakpoints)

## Goal

Implement every token of `docs/design/tokens.md` in light and dark, a theme that follows the
system colour scheme, and `useBreakpoint()` returning `compact` (< 1024 px) or `expanded`
(≥ 1024 px).

## Files to create or change

- `src/theme/tokens.ts` (colors light/dark incl. reservation status colours, typography,
  spacing, sizes, radii, shadows, motion)
- `src/theme/ThemeProvider.tsx`
- `src/theme/useTheme.ts`
- `src/theme/useBreakpoint.ts`
- `src/theme/index.ts`

Tests next to the sources (`*.test.ts(x)`).

## Endpoints used

None.

## Acceptance criteria

- Every token in `docs/design/tokens.md` exists in `tokens.ts` with the same value, for both
  schemes (test compares a sample of each group, including `scrim` and the `[added]` sizes).
- With the system scheme `dark`, `useTheme()` returns the dark palette; with `light`, the light
  one; changing the system scheme at run time updates the theme.
- `useBreakpoint()` returns `compact` at 1023 px and `expanded` at 1024 px, and updates on
  window resize.
- Typography tokens use the three font families named in `tokens.md` (Alata, Instrument Sans,
  Spline Sans Mono) with only the weights the tokens use.
- No hard-coded colour or size outside `tokens.ts`.
- Lint, typecheck and tests green.

## Out of scope

- Manual theme override stored locally (architecture mentions it as optional: not in phase 1).
- Font loading (task 01-05).
- Any component using the theme.

## Dependencies

01-01.
