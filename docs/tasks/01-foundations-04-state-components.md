# Task 01-04: shared state components

- Chapter: 01-foundations
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/design/review.md` B5 and B6, `docs/architecture.md` (Error handling, Theme),
  `docs/spec.md` (Screens: every screen handles loading, error, empty, offline, permission)

## Goal

Build the five shared state components of design review B5/B6 so every later screen uses
the same patterns.

## Files to create or change

- `src/components/LoadingState.tsx` (skeleton placeholder, accessible "loading" label)
- `src/components/ErrorState.tsx` (message, "Riprova" button, optional `traceId` to quote)
- `src/components/EmptyState.tsx` (icon, title, optional message and action)
- `src/components/OfflineBanner.tsx` (persistent banner while offline)
- `src/components/ReadOnlyNotice.tsx` ("Solo il titolare può modificare")

Tests next to each component.

## Endpoints used

None (no API calls in `src/components/`).

## Acceptance criteria

- `ErrorState` shows the generic message from `common` and calls `onRetry` when "Riprova" is
  pressed; when given a `traceId` it shows it.
- `EmptyState` shows the given title and message; the action button appears only when an
  action is passed and calls it.
- `LoadingState` is announced to screen readers (accessibility label from i18n) and respects
  reduced motion (no animation when reduced motion is on).
- `OfflineBanner` is visible when the network state is offline and hidden when online
  (network state passed as a prop or read from one hook; no direct `navigator` use in the
  component).
- `ReadOnlyNotice` shows the i18n text of design review B6.
- Interactive elements have touch targets ≥ 44 pt and `accessibilityLabel` when they have
  no text; all strings from `src/i18n/`, all styles from theme tokens; both themes render.
- Lint, typecheck and tests green.

## Out of scope

- Toasts, session-expired flow, 409 conflict dialog (chapters 02–04).
- Deciding where each screen shows them.

## Dependencies

01-01, 01-02, 01-03.
