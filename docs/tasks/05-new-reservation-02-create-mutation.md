# Task 05-02: Create mutation and failure classifier

- Chapter: 05-new-reservation
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1; backend check pending, run by the lead before task 04)
- Design: none (server state); chapter file, Shared conventions (Server state, Error mapping)
- Patterns to reuse: `useReservationAction` and `classifyActionFailure` (chapter 04),
  `ApiProblemError` (ADR 009)

## Goal

`useCreateReservation` posts a manager reservation and refreshes Oggi, and
`classifyCreateFailure` turns every failure into one of the kinds the form shows.

## Files to create or change

Source (3):
- `src/features/reservations/api.ts`: `useCreateReservation()` (`POST /reservations` with the body
  from `toCreateRequest`; throws `ApiProblemError` on a non-2xx; on success writes the item to
  `['reservations','byCode',code]` and invalidates `['dashboard']`, `['reservations']`,
  `['calendar']`; not optimistic).
- `src/features/reservations/createFailure.ts` (new): `classifyCreateFailure(error)` →
  `offline` | `validation` (field errors, contract field names) | `slotTaken` | `rule` (`code`
  one of the three `422` codes, plus `minPartySize` / `maxPartySize` / `lastBookableDate` when
  present) | `forbidden` | `notFound` | `generic` (`traceId`).

- `src/features/setup/apiProblem.ts` (forced touch, found by the test-engineer): `ApiProblemError`
  keeps only `status`, `code`, `traceId`, `errors`, `missingSteps`; it must also expose the rest of
  the problem body (e.g. a readonly `extras`) so the classifier can read the `422` extras. No
  change to the existing fields or callers (ADR 009 updated in a sentence).

Not counted: tests.

## Endpoints used

`POST /api/v1/manager/reservations` (`createManagerReservation`): `201 ReservationItem`, `400`,
`404`, `409 SLOT_TAKEN`, `422 SLOT_NOT_BOOKABLE | PARTY_SIZE_NOT_ALLOWED | OUTSIDE_BOOKING_WINDOW`.

## Acceptance criteria

1. One request per `mutate`, body exactly as given (recorded by `mockCreateReservation`).
2. After `201` the detail query for the new code has the item without a request, and the
   dashboard is refetched (a `mockDashboard` call count rises).
3. Every row of the chapter's Error mapping table maps to its kind; the `422` extras are read
   from the problem body; a non-`ApiProblemError` is `offline`; unknown status / code, `429` and
   `5xx` are `generic` with the `traceId`.
4. A failure leaves every cache untouched.
5. Lint, typecheck, `npm test` green.

## Backend check

Local backend, seeded tenant (`scripts/seed-local.sh`): with curl and the hook's body shape, a
phone booking (`201`, `MANAGER`, `CONFIRMED`, E8-7), a walk-in (`SEATED`, `startAt` ≈ now), a
party above `maxPartySize` (`422 PARTY_SIZE_NOT_ALLOWED` with the range, E2-3 / E6-3) and the same
with `force: true` (`201`), a slot with every table taken (`409 SLOT_TAKEN`, also with `force`,
E7-3 / E8-7), `preferredArea` with that area full (`409`, E7-2). Record the problem bodies (extras
present?). Areas 7, 11.

## Out of scope

UI and messages (tasks 04, 05).

## Dependencies

05-01 (`mockCreateReservation`, `toCreateRequest` types). Can run in parallel with 05-03.

## Result (lead)

Tests `77792fd`, implementation `949b5b5` (`useCreateReservation`, `classifyCreateFailure`,
`ApiProblemError.extras`), docs `541315f`. Reviewer approved round 1. Non-blocking notes: task
status and the chapter's Server state order fixed by the lead; the stale lint remark in the
progress line is history. Backend check blocked (local backend not running): the lead runs it
before task 04 and records whether the `422` bodies carry the extras.
