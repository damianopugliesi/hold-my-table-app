# Chapter 05: New reservation

- Due date: 2026-12-10
- Branch: `chapter/05-new-reservation`
- Phase: 1

## Scope

Spec 10: booking or walk-in, party, date, time slots from the shifts, area by kind, guest,
notes, optional table; "Forza le regole" after a 422. Reached from the "+" of Oggi.

## Definition of done

- Common DoD of chapter 01.
- A phone booking and a walk-in appear in Oggi without reload.
- Slots computed from rolling and fixed shifts in the restaurant time zone, correct across
  the daylight saving change (unit tests).
- Phone in E.164 with country code; `409 SLOT_TAKEN` explained; `422` offers "Forza le
  regole" and retries with `force`; real seat capacity is never forced.
- Unsaved-form guard on navigation and browser close; FAB < 1024 px, header button ≥ 1024 px.
