# ADR 012: New reservation: client-side slots, one forced retry, and the unsaved-form guard

- Date: 2026-12-07
- Status: accepted (chapter 05; BD-11 workaround and inline table list decided by the user on
  2026-12-05 and 2026-12-07)

## Context

Chapter 05 adds the manager's new reservation (phone booking or walk-in). Four choices were
made along the way, and none of them is written down anywhere except in task files:

- The manager needs the times of the day before choosing a table. The contract has no
  manager-side availability endpoint on the local backend (BD-10). The public availability
  endpoint needs an API key and hides slots that the manager may still force.
- The backend answers `422` for business rules (party size, booking window, slot not bookable)
  and `409 SLOT_TAKEN` for physical capacity. `force: true` lifts only the first (E8-7).
- `preferredArea: COUNTER` without a table gives `409` on a free counter (BD-11).
- Leaving the form must not lose input (spec, Web requirements). The tab bar and the sidebar
  change route with `router.navigate`, which pushes, so `usePreventRemove` never sees those exits.

## Decision

1. **Slots are computed in the app** from the shifts (`slotsForDay`: ROLLING every
   `slotInterval`, FIXED `seatings`, after-midnight times on the next day, DST by `TZDate` in
   the restaurant zone, past times of today dropped and refreshed every minute). The QA pass
   checked that they are the same times as the public availability.
2. **One forced retry, never automatic.** A `422` shows its reason and the button "Forza le
   regole", which resends the same body plus `force: true` once. Any field change removes the
   offer. A `409` is never forceable. The failure is tied to the time it was sent with, so a
   time removed by the clock drops the offer.
3. **BD-11 workaround** (user decision): with area "Bancone" and no table chosen, the form sends
   the counter's id in `tableIds` together with `preferredArea: COUNTER`. It must be removed when
   the backend fixes BD-11.
4. **The table choice is an optional inline list** after the area (user decision, 2026-12-07),
   not the design's "Scegli un altro tavolo" button. "Assegna automaticamente" is the default.
   Tables that do not fit the party are disabled and never sent.
5. **Unsaved-form guard** with three parts:
   - `usePreventRemove` for every exit that removes the route: back, Annulla, Esc, scrim, close
     and browser back;
   - a `beforeunload` listener (`useBeforeUnload.web.ts`, a no-op on native) for reload and tab
     close;
   - a **navigation guard registry** (`src/components/navigationGuard.ts`).
     - `AppShell` calls `requestNavigation(route, go)` before `router.navigate`.
     - A screen with unsaved work calls `registerNavigationGuard` while it is armed. The last
       registered guard wins, and unregistering a guard that is no longer current does nothing.
     - Patching `router.navigate`, the first implementation in task 05-06, was replaced because a
       module-level patch can stay installed after an out-of-order cleanup.

## Consequences

- The slot rules are duplicated from the backend. If the backend changes them (new seating
  modes, other closure rules), `slotsForDay` must follow. A manager availability endpoint
  (BD-10) would remove the copy.
- The guard covers the shell entries only. A future `Link` or `router.push` to another tab must
  go through `requestNavigation`. Any other form that needs a guard reuses the registry.
- The BD-11 workaround is debt with an exit condition. It is tracked in
  `docs/notes/backend-defects.md`.
