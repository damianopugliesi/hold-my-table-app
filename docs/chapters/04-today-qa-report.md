# Chapter 04 Today — backend QA report (2026-12-04)

Tenants: seed A and B (scripts/seed-local.sh), empty C (sign-up by curl). Backend at 46741be.

| Case | AC | Result | Expected | Got |
|---|---|---|---|---|
| 7.1a | E8-1 | PASS | exp 200 Aperitivo,Cena,Omakase, | got 200 Aperitivo,Cena,Omakase, |
| 7.2a | E8-2 | PASS | exp 200 Neri Paolo | got 200 Neri Paolo |
| 7.2b | E8-2 | PASS | exp 200 1 | got 200 1 |
| 7.2c | E8-2 | PASS | exp 200 2 | got 200 2 |
| 7.2d | E8-2 | PASS | exp 200 12 | got 200 12 |
| 7.2e | E8-2 | PASS | exp 400 VALIDATION_ERROR | got 400 VALIDATION_ERROR |
| 7.2f | E8-2 | PASS | exp 200 5 | got 200 5 |
| 7.2g | E8-2 | PASS | exp 200 5 | got 200 5 |
| 7.3a | E8-4 | PASS | exp 200 CONFIRMED | got 200 CONFIRMED |
| 7.3b | E8-4 | PASS | exp 200 REJECTED | got 200 REJECTED |
| 7.4a | E8-4 | PASS | exp 409 INVALID_STATE_TRANSITION | got 409 INVALID_STATE_TRANSITION |
| 7.5a | E8-5 | PASS | exp 200 SEATED | got 200 SEATED |
| 7.5b | contract | PASS | exp 200 CONFIRMED | got 200 CONFIRMED |
| 7.5c | E8-5 | PASS | exp 200 SEATED | got 200 SEATED |
| 7.5d | E8-5 | PASS | exp 200 COMPLETED | got 200 COMPLETED |
| 7.6a | E8-5 | PASS | exp 409 INVALID_STATE_TRANSITION | got 409 INVALID_STATE_TRANSITION |
| 7.6b | E8-5 | PASS | exp 200 NO_SHOW | got 200 NO_SHOW |
| 7.6c | contract | PASS | exp 200 SEATED | got 200 SEATED |
| 7.7a | E8-6 | PASS | exp 200 CANCELLED_BY_RESTAURANT | got 200 CANCELLED_BY_RESTAURANT |
| 7.7b | E8-6 | PASS | exp 200 CANCELLED_BY_RESTAURANT | got 200 CANCELLED_BY_RESTAURANT |
| 7.7c | contract | PASS | exp 409 INVALID_STATE_TRANSITION | got 409 INVALID_STATE_TRANSITION |
| 7.10 | contract | PASS | exp 404 NOT_FOUND | got 404 NOT_FOUND |
| 7.8 | E8-7 | PASS | exp 200 MANAGER/CONFIRMED | got 200 MANAGER/CONFIRMED |
| 7.5e | E8-5 | PASS | complete frees table | period empty (DB) |
| 7.5f | E8-5 | PASS | event per transition with user | STAFF + actor_id (DB) |
| 7.3c | E8-4 | PASS | confirm e-mail | Mailpit 'Prenotazione confermata' |
| 7.7d | E8-6 | PASS | cancel notify true e-mail, false none | Mailpit |
| 7.3d | contract | FAIL | reject notifyGuest false -> no e-mail | e-mail sent (x2, BD-08) |
| 7.9 | E8-11 | BLOCKED | GET /events | 405, not on local backend |
| 9.1 | sec | PASS | exp 401 UNAUTHORIZED | got 401 UNAUTHORIZED |
| 9.2 | sec | PASS | exp 401  | got 401 |
| 9.3 | sec | PASS | exp 401  | got 401 |
| 9.4 | sec | PASS | exp 401  | got 401 |
| 9.5 | tenant | PASS | exp 200 0 | got 200 0 |
| 9.6 | tenant | PASS | exp 404 NOT_FOUND | got 404 NOT_FOUND |
| 9.7 | tenant | PASS | exp 404 NOT_FOUND | got 404 NOT_FOUND |
| 9.8 | tenant | PASS | exp 200 0 | got 200 0 |
| 11.1 | conv | PASS | code same, title by language | - |
| 11.2 | conv | PASS | problem+json | Content-Type: application/problem+json |
| 11.3 | conv | PASS | X-Trace-Id == traceId | 2c38f688dd027b83a3885e9567b0ea50/2c38f688dd027b83a3885e9567b0ea50 |
| 5.1 | E6-3 | PASS | slot 21:45 for 2 shown | true |
| 5.2 | E6-3/E6-3(PENDING holds) | PASS | slot gone when Sala full (PENDING holds count) | false; extra bookings 409 SLOT_TAKEN |
| 5.3 | E8-4 | PASS | reject frees tables, slot back | true |
| 5.4 | E8-10 | BLOCKED | GET /manager/availability | 404, not on local backend |
| 12.1 | conv | PASS | camelCase, ISO offset, YYYY-MM-DD, no snake_case | ok |
| 12.2 | conv | PASS | no other tenant ids | B sees 0 of A |
| 7.1b | E8-1 | PASS | counters per shift = items, null group for out-of-shift | Cena 7/17/2p, Omakase 3/8, null 2 |
| J1a | E8-1 | PASS | Oggi groups Aperitivo/Cena/Omakase/Fuori turno, KPIs = API | 7/20/2/1 = API |
| J1b | E8-1 | PASS | ?shift=<id> and ?shift=none survive reload | ok |
| J1c | E8-1 | PASS | "In ritardo" on CONFIRMED 16:00, table + area names, weekday date | ok |
| J1d | E8-1 | FAIL(plan) | new booking visible within 10 s | app polls every 30 s (chapter decision), backlog says 10 s |
| J2a | E8-4 | PASS | requests card Conferma -> CONFIRMED, card leaves list, e-mail | ok |
| J2b | E8-4 | FAIL | requests card Rifiuta with e-mail switch off -> no e-mail | e-mail sent (BD-08) |
| J3a | E8-5 | PASS | quick Arrivato one press -> SEATED, live region | ok |
| J3b | E8-1 | PASS | counter card after cancel | 4/10 posti |
| J4a | task 04 | PASS | detail from row, reload (one GET ?q=), wrong code -> not found | ok |
| J4b | sec | PASS | tenant B code in A's app -> not found | ok |
| J5a | E8-5 | PASS | Annulla arrivo (sheet), Segna arrivato and Completa (one press) | ok |
| J5b | E8-6 | PASS | Cancella with reason, e-mail with reason and local time | ok |
| J5c | E8-5 | FAIL(app) | No-show on future booking | button offered, 409 shown as "La prenotazione è cambiata nel frattempo" |
| J6 | task 05 | FAIL(app) | stale one-press action -> 409 message | 409 handled, detail refreshed to Cancellata, no message shown |
| J7a | task 08 | PASS | first area: focus in its row | ok |
| J7b | task 08 | PASS | SHIFT_OVERLAP partial failure: alert at top, focused | ok |
| J7c | task 08 | PASS | row buttons unique names | "Azioni area Sala QA", "Modifica Cena, Martedì" |
| 13.1 | logs | BLOCKED | no personal data in backend logs | logs in the user's terminal |
| 4.1 | E4-6 | PASS | last Sunday of March 2027: same local slots, +02:00 | 17:30/19:00/22:00 +02:00 (Sat +01:00) |
| 4.2 | E4-6 | PASS | last Sunday of October 2027: same local slots, +01:00 | 17:30/19:00/22:00 +01:00 (Sat +02:00) |
