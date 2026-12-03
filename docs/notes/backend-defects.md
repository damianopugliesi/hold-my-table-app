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
- Status: open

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
- Status: open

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
- Status: open

## Closed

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

