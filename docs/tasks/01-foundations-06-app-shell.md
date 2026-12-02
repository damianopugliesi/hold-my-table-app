# Task 01-06: AppShell (tab bar and sidebar)

- Chapter: 01-foundations
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved after one rejection)
- Sources: `docs/architecture.md` (Responsive shell), `docs/spec.md` (Layouts and breakpoints),
  chapter plan (Left to the builder: phase 1 tab entries), `stitch_design/` (tab bar and
  sidebar screens)

## Goal

Build the responsive shell of the `(app)` group: bottom tab bar below 1024 px and a 240 px
left sidebar from 1024 px, with the phase 1 entries only.

## Files to create or change

- `src/components/AppShell.tsx`
- `src/components/TabBar.tsx`
- `src/components/Sidebar.tsx`
- `src/components/navItems.ts` (phase 1 entries: Oggi `/`, Sala `/layout`, Impostazioni
  `/settings`; optional Onboarding entry `/onboarding` shown when a `showOnboarding` flag is
  true)
- `app/(app)/_layout.tsx` (renders AppShell around the stack; no guard yet)

## Endpoints used

None (the onboarding flag is wired to `GET /api/v1/manager/restaurant/onboarding` in chapter 03).

## Acceptance criteria

- At 1023 px the tab bar is shown and the sidebar is not; at 1024 px the opposite.
- Entries are Oggi, Sala, Impostazioni in this order; Onboarding appears only when the flag is
  true. No Prenotazioni or Calendario entry.
- The active entry follows the current route (including nested routes such as
  `/settings/rules`), with an accessible selected state.
- Pressing an entry navigates to its route.
- The sidebar has room for user and logout (slot, filled in chapter 02).
- Labels from `common`, icons from `MaterialIcons`, touch targets ≥ 44 pt, keyboard focus ring
  on web, safe-area insets on phones; compact content centred with max width 600 px.
- Lint, typecheck and tests green.

## Out of scope

- FAB / "+" new reservation button (chapter 04/05).
- Logout and user info (chapter 02).
- Session guard (chapter 02).

## Dependencies

01-02, 01-03, 01-05.
