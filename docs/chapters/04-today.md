# Chapter 04: Today and reservation detail

- Due date: 2026-12-09
- Branch: `chapter/04-today`
- Phase: 1

## Scope

Oggi (spec 6) and reservation detail (spec 7) with every status action.

## Definition of done

- Common DoD of chapter 01.
- Shift selector built from the API shifts, including "Fuori turno"; KPIs, requests to
  confirm, omakase counter card, timeline in time order with table and area, "In ritardo" tag.
- Refresh every 30 s while visible, "Aggiornato alle …".
- Detail at `/reservations/[code]` survives reload (sheet < 1024 px, side panel ≥ 1024 px).
- Every action by status (confirm, reject, seat, unseat, complete, no-show, cancel) with
  confirmation, optional reason and "avvisa l'ospite"; optimistic update with rollback;
  `409 INVALID_STATE_TRANSITION` handled; actions disabled offline.
