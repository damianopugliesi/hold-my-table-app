# Backend defects and ambiguous specs

Found while testing the app against the real local backend (`docs/backend-testing.md`).
The user forwards them to the backend team. One agent writes here at a time (the lead
serialises). Never paste whole passwords or tokens (truncate: `eyJhbGci…`).

## Entry format

```markdown
### BD-<nn> <short title>

- Date, found by: 2026-12-03, frontend-dev (task 03-02) | lead (chapter 03 QA pass)
- Kind: defect | ambiguous spec
- Severity: critical | high | medium | low
- Area and AC: 2 Restaurant setup, E7-4
- Steps (copyable curl):
  curl -s -X PATCH localhost:8080/api/v1/manager/restaurant ...
- Expected (with reference): ... (backlog E7-4: "...")
- Actual: status, body (relevant part)
- traceId: ...
- Reproduced twice: yes
- Impact on the app: none | workaround needed (ask the user) | blocks task <id>
- Status: open | sent to backend | fixed in backend <commit/PR> | won't fix
```

## Open

### BD-02 Deleting an area silently deletes its tables and shifts

- Date, found by: 2026-12-03, lead (chapter 03 QA pass)
- Kind: defect (contract mismatch) and ambiguous spec
- Severity: medium (configuration lost without warning; no reservation data lost)
- Area and AC: 3 Layout, E3-1
- Steps (copyable curl):
  ```bash
  curl -s -X POST localhost:8080/api/v1/manager/areas -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{"name":"Bancone","kind":"COUNTER"}'
  # add a COUNTER table and a shift with areaId = that area, no reservations
  curl -s -X DELETE localhost:8080/api/v1/manager/areas/$AREA -H "Authorization: Bearer $T"
  curl -s localhost:8080/api/v1/manager/tables -H "Authorization: Bearer $T"   # the table is gone
  curl -s localhost:8080/api/v1/manager/shifts -H "Authorization: Bearer $T"   # the shift is gone
  ```
- Expected (with reference): our contract copy, `DELETE /areas/{id}` 409: "The area still has
  tables or shifts (`AREA_IN_USE`)". Backlog E3-1 only says `409 AREA_IN_USE` when the area
  "contiene tavoli con prenotazioni future attive". The two sources disagree.
- Actual: `204`; the area's tables and shifts are deleted with it. With a future reservation
  on one of its tables: `409 AREA_IN_USE` (as E3-1).
- traceId: none (204)
- Reproduced twice: yes (area with one table; counter area with a counter and a FIXED shift)
- Impact on the app: the delete confirmation says only "L'operazione non si può annullare":
  the owner is not told that tables and shifts go too. Needs a decision: backend follows the
  contract, or the contract and the app confirmation change (ask the user).
- Decision (user, 2026-12-07): keep the cascade (backlog E3-1 wins). The backend fixes the
  `DELETE /areas/{id}` `409` description in its `docs/openapi.yaml` (409 only with future active
  reservations); the app's delete confirmation states how many tables and shifts go with the area.
- Status: open (decided; to send to backend)

### BD-03 PATCH cannot clear `durationMin` / `maxCovers` of a shift; `null` bumps the version

- Date, found by: 2026-12-03, lead (chapter 03 QA pass)
- Kind: ambiguous spec
- Severity: medium (an owner cannot remove a covers limit once set)
- Area and AC: 4 Opening hours, E4-3, E4-4 ("`max_covers` nullo: il limite è dato solo dai tavoli")
- Steps:
  ```bash
  curl -s -X PATCH localhost:8080/api/v1/manager/shifts/$S -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{"durationMin":null,"maxCovers":null,"version":0}'
  ```
- Expected (with reference): E4-4 allows a shift without `max_covers`, so there should be a way
  back to it. The contract does not say whether `null` in a PATCH means "clear" or "absent".
- Actual: `200`, values unchanged (75, 20), `version` 0 → 1.
- traceId: 0895ce7c59b9a305627665cd490fc731
- Reproduced twice: yes (two tenants)
- Impact on the app: ShiftForm leaves an emptied field out of the PATCH, so the save looks
  successful and the old value stays. Same for `PatchTableRequest.maxPartySize`.
- Decision (user, 2026-12-07): JSON Merge Patch semantics. An explicit `null` clears the field
  (`durationMin`, `maxCovers`, `maxPartySize`); an absent field is left unchanged. The backend
  implements it and documents it in `docs/openapi.yaml`; after the fix the app sends `null`
  when the user empties the field.
- Status: open (decided; to send to backend)

### BD-04 Duplicate table label returns `409 CONFLICT`, not in the contract

- Date, found by: 2026-12-03, lead (chapter 03 QA pass)
- Kind: ambiguous spec (contract gap)
- Severity: low
- Area and AC: 3 Layout, E3-2 ("`label` univoca nel locale")
- Steps: `POST /api/v1/manager/tables` twice with `"label":"T1"` in the same restaurant.
- Expected (with reference): contract lists only `400` for `POST /tables`; E3-2 requires the
  uniqueness but gives no code.
- Actual: `409 CONFLICT`, `errors: [{"field":"label","message":"already in use"}]`.
- traceId: db8005bc159672eb31970fc1289565d7
- Reproduced twice: yes (curl and the app)
- Impact on the app: TableForm shows the generic error with traceId instead of the message on
  the label field (it maps field errors only on `400`). Small app change once the code is
  confirmed.
- Status: open

### BD-05 Publish with an unverified e-mail: `422`, not `403 EMAIL_NOT_VERIFIED`

- Date, found by: 2026-12-03, lead (chapter 03 QA pass)
- Kind: ambiguous spec
- Severity: low
- Area and AC: 2 Restaurant setup, E1-2, E2-4
- Steps: fresh tenant, e-mail not verified, profile + table + shift done, then
  `POST /api/v1/manager/restaurant/publish`.
- Expected (with reference): E1-2 says `403 EMAIL_NOT_VERIFIED`; our contract says
  `422 ONBOARDING_INCOMPLETE` with `missingSteps`.
- Actual: `422 ONBOARDING_INCOMPLETE`, `missingSteps: ["emailVerified"]` (matches the contract).
- traceId: 25193a157472a2b5800f5fb9abde7dd7
- Reproduced twice: no (one tenant; deterministic)
- Impact on the app: none (both are handled). The backlog story should be aligned.
- Status: open

### BD-06 FIXED shift accepts `slotInterval` and drops it; ROLLING with `seatings` is rejected

- Date, found by: 2026-12-03, lead (chapter 03 QA pass)
- Kind: ambiguous spec
- Severity: low
- Area and AC: 4 Opening hours, E4-1, E4-2
- Steps: `POST /shifts` with `seatingMode: FIXED`, `seatings: ["12:00"]` and `slotInterval: 15`;
  then `seatingMode: ROLLING` with `slotInterval: 15` and `seatings: ["12:00"]`.
- Expected (with reference): the same rule both ways (contract: interval only for ROLLING,
  seatings only for FIXED).
- Actual: FIXED → `201`, `slotInterval` stored as `null`; ROLLING → `400 VALIDATION_ERROR` on
  `seatings` ("only allowed for FIXED").
- traceId: e3276ebfb7907a96019beefdddea436b (ROLLING case)
- Reproduced twice: no (deterministic)
- Impact on the app: none (the app never sends both).
- Status: open

### BD-07 Forced table deactivation: no "to reassign" flag on the reservation

- Date, found by: 2026-12-03, lead (chapter 03 QA pass)
- Kind: ambiguous spec
- Severity: low (to recheck in chapter 04, reservation list)
- Area and AC: 3 Layout, E3-2 ("`force=true` le mette in stato 'da riassegnare' (flag visibile
  in dashboard)")
- Steps: phone booking on T1, `PATCH /tables/T1?force=true` `{"active":false}` → `200`; then
  `GET /reservations?from=<date>`.
- Expected (with reference): E3-2, a flag the dashboard can show.
- Actual: the reservation has no such field (`code, endAt, guest, guestNotes, id,
  internalNotes, partySize, source, startAt, status, tables, version`); status stays
  `CONFIRMED` with the inactive table.
- traceId: none (200)
- Reproduced twice: no
- Impact on the app: chapter 04 (Today list) cannot show reservations to reassign.
- Rechecked 2026-12-04 (chapter 04 QA pass): the item still has no such field.
- Status: open

### BD-08 `notifyGuest: false` is ignored by `confirm` and `reject`

- Date, found by: 2026-12-04, lead (chapter 04 QA pass)
- Kind: ambiguous spec
- Severity: medium
- Area and AC: 7 Manager reservation flow, E8-4, E8-6; contract `applyReservationAction`
- Steps: a public booking in MANUAL mode (PENDING), then
  `curl -s -X POST localhost:8080/api/v1/manager/reservations/<id>/reject -H "Authorization: Bearer eyJ…" -H 'Content-Type: application/json' -d '{"notifyGuest":false}'`;
  read Mailpit for the guest.
- Expected (with reference): our contract copy (`docs/api-contract/openapi.yaml`,
  `applyReservationAction`): "`confirm`, `reject` and `cancel` e-mail the guest unless
  `notifyGuest` is `false`".
- Actual: `200 REJECTED`, the guest still gets "Prenotazione non accettata"; the event payload
  says `guestNotified: true`. `cancel` with `false` sends nothing (correct). The backend code
  (`ManagerReservationActionRequest`) documents `notifyGuest` as "only for `cancel`", which
  matches the backlog (E8-4 has no opt-out, E8-6 has one): the contract copy and the backend
  disagree.
- traceId: none (200)
- Reproduced twice: yes (curl twice, then from the app's Rifiuta sheet with the switch off)
- Impact on the app: the confirmation sheet shows "Avvisa l'ospite via e-mail" for Conferma and
  Rifiuta too, and turning it off has no effect. Waiting for the user: either the backend honours
  the flag, or the app shows the switch only for Cancella (contract copy fixed by ADR).
- Decision (user, 2026-12-07): the backend honours `notifyGuest: false` on `confirm` and
  `reject` too, as our contract copy says (reason: a phone booking or a walk-in may not want, or
  have, a guest e-mail). Backlog E8-4 to be aligned by the backend team. The app keeps the switch
  on Conferma, Rifiuta and Cancella.
- Status: open (decided; to send to backend)

### BD-09 A cancelled counter booking moves to another shift in the dashboard

- Date, found by: 2026-12-04, lead (chapter 04 QA pass)
- Kind: ambiguous spec
- Severity: low
- Area and AC: 7 Manager reservation flow, E8-1 ("per turno")
- Steps: seeded tenant (`scripts/seed-local.sh`), phone booking at 19:00 with
  `preferredArea: COUNTER` (listed under Omakase), then `POST /reservations/<id>/cancel`, then
  `GET /dashboard/today`.
- Expected (with reference): the booking stays in the Omakase group (its shift), as before the
  cancel.
- Actual: it is listed under "Cena" (the Sala dinner shift starting at the same time); its tables
  are released, so the grouping seems to fall back to the start time only.
- traceId: none (200)
- Reproduced twice: no (seen once in the API and once on Oggi)
- Impact on the app: Oggi shows a cancelled counter row in the dinner timeline. Cosmetic.
- Status: open

### BD-10 Manager availability and reservation history are not on the local backend

- Date, found by: 2026-12-04, lead (chapter 04 QA pass)
- Kind: defect
- Severity: low (no app chapter uses them yet; needed by chapter 05)
- Area and AC: 5 Availability E8-10, 7 E8-11 (backend ADR 0002, 0003)
- Steps: `GET /api/v1/manager/availability?date=2026-12-04&partySize=2` and
  `GET /api/v1/manager/reservations/<id>/events` with a valid token.
- Expected (with reference): `200` (backlog E8-10, E8-11, release 1.0); every reservation item
  has `createdAt` (E8-11).
- Actual: `404 NOT_FOUND` and `405`; items have no `createdAt`. The backend checkout is at
  `46741be` (2026-12-03), our contract copy does not have these endpoints either.
- traceId: none recorded
- Reproduced twice: yes
- Impact on the app: none in chapter 04; chapter 05 plans without it (design review B1a).
- Status: open

### BD-11 `preferredArea: COUNTER` gives `409 SLOT_TAKEN` on a free counter

- Date, found by: 2026-12-05, lead (task 05-02 backend check)
- Kind: defect
- Severity: medium (a phone booking for the omakase counter cannot use automatic assignment)
- Area and AC: 7 Manager reservation flow, 5 Availability; E7-2, E6-3, E8-7
- Steps (seeded tenant, `scripts/seed-local.sh`; counter "Bancone" 10 seats, max 4, FIXED
  omakase 19:00 / 21:15 on Sunday):
  curl -s -X POST localhost:8080/api/v1/manager/reservations -H "Authorization: Bearer eyJhbGci…"
  -H 'Content-Type: application/json' -d '{"startAt":"2026-12-06T21:15:00+01:00","partySize":2,
  "preferredArea":"COUNTER","guest":{"fullName":"K2"}}'
- Expected (with reference): `201` on the counter (backlog E6-3 "preferredArea=COUNTER: only the
  counter seats are considered"; E7-2: `409` only when the preferred area is full).
- Actual: `409 SLOT_TAKEN` with the counter empty at 21:15 (also at 19:00 for 4 people, first
  booking of the day). The same booking with `"tableIds":["<counter id>"]` instead of
  `preferredArea` gives `201` on "Bancone"; `preferredArea: INDOOR` works.
- traceId: `537dd237a8c90d13bd030ac7804e857d`, `5d153c9df11a6858a00c12544c9b8691`
- Reproduced twice: yes (two tenants)
- Impact on the app: workaround applied (user decision 2026-12-05): with area "Bancone" and no
  table chosen the new reservation form sends the counter's id in `tableIds` (with
  `preferredArea: COUNTER`, checked: `201`); to remove when fixed.
- Re-checked 2026-12-07 (lead, chapter 05 QA pass, new tenant, Tuesday 19:00, party 2): still
  `409 SLOT_TAKEN`.
- Status: open

### BD-12 Same `Idempotency-Key` in parallel: the others get an undocumented `409 CONFLICT`

- Date, found by: 2026-12-07, lead (chapter 05 QA pass)
- Kind: ambiguous spec
- Severity: low
- Area and AC: 10 Concurrency, 6 Public booking; backlog D12, `Idempotency-Key` AC ("the same
  response as the first, same `id`, no second reservation")
- Steps (secret key `sk_test_…`, published MANUAL tenant, 8 requests at once with one key):
  seq 1 8 | xargs -P 8 -I{} curl -s -X POST localhost:8080/api/v1/public/restaurants/<slug>/reservations
  -H 'X-Api-Key: sk_test_…' -H 'Idempotency-Key: <one uuid>' -H 'Content-Type: application/json'
  -d '{"startAt":"2026-12-13T20:00:00+01:00","partySize":2,"guest":{"fullName":"Idem2 QA",
  "email":"idem2.qa05@example.test","phone":"+393339998888"},"locale":"en","privacyAccepted":true}'
- Expected (with reference): one reservation; the contract documents a replay as "the same
  reservation" and a different body as `IDEMPOTENCY_KEY_REUSED`, but says nothing about a replay
  that arrives while the first request is still running.
- Actual: one `201` (`PENDING`, one e-mail), seven `409` `code: CONFLICT` ("L'operazione è in
  conflitto con lo stato attuale della risorsa."); a replay after the burst returns `201` with
  the same reservation. The invariant (one reservation) holds; the `409` and its `code` are not
  in the contract.
- traceId: `0064ef2b22e6029a37d3bb485b1fcc0d`, `58262757abeeb491ea020bea4060dc3e`
- Reproduced twice: yes (three bursts, 10, 10 and 8 requests)
- Impact on the app: none (the manager app does not send `Idempotency-Key`); clients of the
  public API should treat this `409` as "retry later". Ask the backend to document it (e.g. a
  specific code such as `IDEMPOTENCY_IN_PROGRESS` with `Retry-After`).
- Status: open

### BD-14 Deleting a table with past reservations: undocumented generic `409 CONFLICT`

- Date, found by: 2026-12-09, lead (user report: "non riuscivo mai a cancellare tavoli e sale")
- Kind: defect (contract mismatch) and ambiguous spec
- Severity: medium (layout cleanup impossible once a table was used; no data lost)
- Area and AC: 3 Layout, E3-1, E3-2
- Steps: seeded tenant; walk-in on T2 (`force`), `POST /reservations/{id}/complete`; then
  `curl -s -X DELETE localhost:8080/api/v1/manager/tables/$T2 -H "Authorization: Bearer $T"`;
  then `DELETE /areas/$SALA`.
- Expected (with reference): our contract copy lists only `409 TABLE_HAS_FUTURE_RESERVATIONS`
  for `DELETE /tables/{id}`; backlog E3-2 speaks of deactivating a table with reservations but
  says nothing about deleting one with history.
- Actual: `409` `code: CONFLICT`, "L'operazione è in conflitto con lo stato attuale della
  risorsa." (likely a foreign key from past reservations). `DELETE /areas` on its area:
  `409 AREA_IN_USE` "L'area ha tavoli con prenotazioni future o con storico prenotazioni.
  Disattiva i tavoli o sospendi la prenotazione online." — still `409` after every table is
  deactivated, so an area that was ever used can never be deleted.
- traceId: `2bb739b137b2f5d2a752f7f30ce75756`
- Reproduced twice: yes (API and app)
- Impact on the app: handled by task 05b-12 (explain and offer "Disattiva tavolo"). Ask the
  backend for a specific code (e.g. `TABLE_HAS_HISTORY`) in the contract, and whether an area
  whose tables are all inactive should become deletable (archiving the history).
- Status: open

## Closed

### BD-13 `POST /me/password` `429` documented in the backlog, not in the contract

- Date, found by: 2026-12-09, lead (chapter 05b planning)
- Kind: ambiguous spec
- Severity: low (the app handles a `429` anyway)
- Area and AC: Profile; E1-7
- Steps: 2026-12-09, frontend-dev (task 05b-06), throwaway verified account, curl with
  `X-Client: web` and a cookie jar per session: 5 wrong current passwords in a row, then more.
- Expected (with reference): backlog E1-7 technical note "5 errori in 15 minuti per utente →
  `429`"; our contract copy (`docs/api-contract/openapi.yaml`, `changePassword`) lists only
  `204`, `400`, `401`, `500`.
- Actual: the first 5 wrong attempts answer `400 VALIDATION_ERROR` on `currentPassword`, the
  6th and 7th answer `429 RATE_LIMITED` with `Retry-After: 900` (15 minutes). So the backlog
  behaviour is confirmed and `Retry-After` is present; only our contract copy lacks the `429`.
  Also checked: weak new password -> `400` on `newPassword` (min 10 characters); correct change
  -> `204`; the changing session still refreshes (`200`); a second session gets `401` at refresh
  (`TOKEN_REUSED`, E1-7).
- Impact on the app: task 05b-06 handles `429` with the auth rate-limit pattern; no change to
  the contract copy here.
- Status: open

### BD-01 Broken YAML in `ApiKeyView.prefix` description

- Date, found by: 2026-12-02, lead (ADR 002); still present 2026-12-03
- Kind: defect
- Severity: low
- Area and AC: 12 API conventions (contract), no AC
- Steps: open `docs/openapi.yaml` in the backend repository, lines 4308-4311
  (schema `ApiKeyView`, property `prefix`):
  ```yaml
  prefix:
    type: string
    description: Non-secret visible prefix
    e.g. `pk_live_ab12`.: null
  ```
- Expected (with reference): `description` is one string,
  "Non-secret visible prefix, e.g. `pk_live_ab12`." (the second line has the same indentation
  as `description`, so YAML reads it as a new key of `prefix` instead of a continuation).
- Actual: the YAML parses, but `prefix` gets an extra key `` e.g. `pk_live_ab12`. `` with
  value `null` and the description is cut. Strict validators (e.g. Redocly lint) flag an
  unknown property in the Schema Object.
- Fix proposed: quote the value or use a block scalar, e.g.
  `description: "Non-secret visible prefix, e.g. `pk_live_ab12`."`
- traceId: n/a (document defect)
- Reproduced twice: yes (same lines in the backend repo and in our copy
  `docs/api-contract/openapi.yaml:4308`)
- Impact on the app: none today (`api:generate` produces `prefix: string`); our copy is
  updated from the backend after the fix (never edited here, CLAUDE.md).
- Status: fixed in backend PR 42 (commit `46741be`, with a lint test on `docs/openapi.yaml`);
  our copy synced and `src/api/schema.d.ts` regenerated on 2026-12-03

