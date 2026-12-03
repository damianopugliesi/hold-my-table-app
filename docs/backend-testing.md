# Testing against the real backend

How every agent checks app features against the real HoldMyTable backend running on the
developer's Mac. Based on the QA guide the backend team gave us on 2026-12-03 (decision in
ADR 006, point 5).

## Test layers

| Layer | Runs against | Who | When |
|-------|--------------|-----|------|
| Jest + RNTL | MSW (`src/test/`) | test-engineer writes, frontend-dev makes green | every task, CI |
| Playwright e2e | mocked API (ADR 006, `e2e/support/mockApi.ts`) | test-engineer, frontend-dev | every task that touches a flow, CI |
| **Backend check** (this file) | real local backend + Mailpit | frontend-dev | every task that calls the API |
| **Backend QA pass** (this file) | real local backend + Mailpit | lead | `/close-chapter`, for the areas the chapter touches |

Automated tests (Jest, Playwright, CI) never call the real backend. The backend check and QA
pass are done by hand or with throwaway scripts, never committed.

## Sources of truth

The backend repository is checked out next to this one, at `../hold-my-table-backend`.
Read it, never change it (no commits, branches, files, Flyway migrations).

| File (backend repo) | What it holds |
|---------------------|---------------|
| `docs/backlog.md` | stories and acceptance criteria with IDs (`E7-1`, `E8-4`, …): **the expected behaviour** |
| `docs/flowcharts.md` | booking flow, auth flow, reservation state machine |
| `docs/database.md` | DB invariants and DB error → HTTP mapping |
| `docs/handbook/08-run-and-test-locally.md` | local run and a guided test session (8.5 A–F), DB queries (8.6) |
| `docs/handbook/10-api-reference.md` | API reference |
| `docs/handbook/02-…` to `07-…` | security, restaurant setup, availability, booking lifecycle, e-mail, DB |
| `docs/openapi.yaml`, `http://localhost:8080/docs` | OpenAPI of the **public** API only (the manager API is not there on purpose) |
| `scripts/smoke-test.sh` | working example of every call (headers, bodies, reading Mailpit) |
| `CLAUDE.md` | API conventions: error format, pagination, idempotency, error codes |

For the app, our copy of the manager contract stays `docs/api-contract/openapi.yaml` and
`notes.md`. Never invent expected behaviour: every check cites an AC ID or a document. If a
spec is ambiguous or two sources disagree (including our contract copy vs the backend docs),
record it as "ambiguous spec" (see Reporting); do not pick an answer yourself.

## Environment

Everything runs locally on the Mac:

| Service | Address | Notes |
|---------|---------|-------|
| Backend (`local` profile) | `http://localhost:8080` | started by the user with `./mvnw spring-boot:run -Dspring-boot.run.profiles=local` in the backend repo |
| PostgreSQL 16 | `localhost:5432`, db/user/password `reservations` | `docker compose` container `postgres` (backend repo) |
| Mailpit | UI `http://localhost:8025`, API `http://localhost:8025/api/v1/...`, SMTP `:1025` | receives **every** e-mail the backend sends |
| App (web) | `http://localhost:5173` (`npm run web`) | the only origin the backend `local` profile allows (CORS); use Chromium or Firefox (Safari may drop `Secure` cookies on http) |

### Preflight (always first)

```bash
curl -s localhost:8080/actuator/health/readiness   # expected: {"status":"UP"}
curl -s localhost:8025/api/v1/info                 # Mailpit reachable
(cd ../hold-my-table-backend && docker compose ps) # postgres healthy, mailpit up
```

If the backend does not answer, **do not start it** and do not touch the containers: stop and
ask the user. Report the check as "blocked", never as passed.

### Quirks of the `local` profile

- **Ephemeral JWT keys**: every backend restart invalidates all tokens. Log in again (in the
  app too: an existing session ends with `401`).
- **Captcha** always valid (fake verifier).
- **API keys** are `pk_test_` / `sk_test_`; `http://localhost` origins are accepted.
- **CORS** for the manager API: only `http://localhost:5173`.
- **In-memory rate limits**: unexpected `429` means you used them up. Do not restart the
  backend: ask the user, or use a different e-mail, IP or key.
- E-mails reach Mailpit within about 5–10 s (outbox worker): poll with a timeout, never read
  once.
- Without `MANAGE_TOKEN_KEY` reminders carry no magic link: normal locally.
- Links in e-mails (verify e-mail, password reset, magic link) point at
  `http://localhost:5173`, so they open the app (spec Q3 for the path).

## Authentication

### Manager API (`/api/v1/manager/**`, JWT Bearer)

Unauthenticated routes under `/api/v1/manager/auth/`: `register`, `verify-email`,
`verify-email/resend`, `password-reset`, `password-reset/confirm`, `login`, `refresh`,
`logout`, `logout-all`.

1. `POST /api/v1/manager/auth/register` with `email`, `password`, `fullName`,
   `restaurantName`, `locale` (or sign up through the app when that is the feature under test).
2. Read the "confirm your email address" e-mail from Mailpit and take the token from
   `verify-email?token=…`: `GET /api/v1/search?query=to:"<email>"`, then
   `GET /api/v1/message/<id>` (as `scripts/smoke-test.sh` does).
3. `POST /api/v1/manager/auth/verify-email` with `{"token": "…"}` (or open the link in the
   app).
4. `POST /api/v1/manager/auth/login` → `accessToken` (15 min) + refresh token.
5. Every other call: `Authorization: Bearer <accessToken>`.

Manager resources: `/me`, `/restaurant`, `/areas`, `/tables`, `/table-combinations`,
`/shifts`, `/closures`, `/reservations`, `/reservations/{id}/...` (confirm, seat, complete,
cancel, no-show, …), `/api-keys`.

### Public API (`/api/v1/public/**`, API key)

Not called by this app, but used to create guest bookings that the app must show.

1. As manager, create a key with `/api/v1/manager/api-keys` (kind `SECRET` or `PUBLISHABLE`,
   see the smoke test).
2. Header `X-Api-Key: <key>`. `POST` calls accept `Idempotency-Key`.
3. The restaurant must be **published** (onboarding checklist complete) to be visible.

### Shortcut

`../hold-my-table-backend/scripts/smoke-test.sh` creates a complete, published restaurant on
every run and prints the slug and owner credentials at the end. Use it for ready data, but
also test sign-up from scratch when the feature touches access.

## Seed script (local, devops)

`scripts/seed-local.sh` (needs `bash`, `curl`, `jq`) creates a new owner (unique `@example.test`
e-mail) and a published restaurant like the first real one: profile data, area "Sala" with 5
tables, "Bancone" counter (10 seats, max 4 per party), "Aperitivo" with one table, Tuesday to
Sunday shifts (dinner ROLLING 19:00-22:00 every 15 min on Sala, FIXED omakase 19:00 and 21:15 on
the counter, aperitivo ROLLING 17:30-18:30 on its area), confirmation mode MANUAL. It reads the
verification link from Mailpit, runs the preflight first (stops with a message and creates
nothing if the backend or Mailpit is down; it never starts anything) and prints e-mail, password
and slug once at the end. Every run is an independent tenant. Run it from the repo root after the
preflight: `scripts/seed-local.sh`. Override the addresses with `API_BASE` and `MAILPIT_BASE`.
Never run it in CI or against production.

## Data isolation

- **Every scenario uses a new tenant** (e-mail and restaurant name with a unique suffix, for
  example a timestamp). Never reuse other tests' restaurants or depend on existing data.
- Only `@example.test` addresses.
- Passwords and tokens are throwaway test values: never commit them, never print them whole
  in reports (truncate: `eyJhbGci…`).
- The DB may be **read** (`docker compose exec postgres psql -U reservations -d reservations`
  in the backend repo, queries in handbook 8.6) to check states, events and the outbox.
  **Never write to it**, except the anti-double-booking invariant test of handbook 8.6, and
  only on a tenant you created.
- Never `docker compose down -v` or any command that deletes data.

## Backend check (frontend-dev, every task that calls the API)

After lint, typecheck and tests are green:

1. Run the preflight. If it fails, write "Backend check: blocked (reason)" in the report and go on.
2. Prepare a fresh tenant (curl or `smoke-test.sh`) in the state the task needs.
3. Run `npm run web` and use the feature in the browser at `http://localhost:5173` against the
   real backend: happy path, the error codes the task handles (provoke them with curl when
   the UI cannot, e.g. a stale `version`, a used verify link), loading and empty states.
4. For e-mail flows, open the e-mail in Mailpit and follow its link into the app.
5. Report a section **Backend check** in the task report: tenant suffix, steps, AC or
   document cited, result per step, and any backend defect or ambiguous spec (see Reporting).

## Backend QA pass (lead, `/close-chapter`)

The lead runs the full user journey of the chapter in the app against the real backend, then
the QA areas below that the chapter touches. For each area: read the backlog stories, derive
cases from every AC (positive, limits, errors), run them with `curl` + `jq` (and the app where
it has a screen), compare with the expected result.

| Chapter | Areas |
|---------|-------|
| 02 access | 1, 9, 11, 12, 13 |
| 03 setup | 2, 3, 4, 9, 11, 12, 13 |
| 04 today | 5, 7, 9, 11, 12, 13 |
| 05 new reservation | 5, 6, 7, 8, 9, 10, 11, 12, 13 |
| 06 release | all |

1. **Authentication and sessions**: sign-up (also repeated: no account enumeration), password
   policy, e-mail verification (single-use link → `410` on second use), wrong login and rate
   limit (`429` + `Retry-After`), refresh with rotation, **reuse of an already rotated refresh
   token → `401 TOKEN_REUSED` and the whole family revoked**, logout, logout-all, password
   reset (sessions revoked after reset), expired or malformed token.
2. **Restaurant setup**: profile, booking settings, translations, logo upload (2 MB limit,
   file types), onboarding checklist and publishing, duplicate slug (`409 SLUG_TAKEN`),
   `PATCH` with a stale `version` (`409 CONCURRENT_MODIFICATION`).
3. **Layout**: areas, tables, counter, table combinations (cross-area →
   `400 COMBINATION_CROSS_AREA`, counter not combinable), deleting an area or table in use
   (`AREA_IN_USE`, `TABLE_HAS_FUTURE_RESERVATIONS`).
4. **Opening hours**: ROLLING/FIXED shifts, shifts limited to areas, seatings, closures; shifts
   across midnight; `Europe/Rome` DST days (last Sunday of March and of October).
5. **Availability**: day calendar and slots for `partySize`, closures and shifts respected,
   best-fit / combination / counter allocation, slots that disappear after a booking.
6. **Public booking**: AUTO (`CONFIRMED`) and MANUAL (`PENDING`) modes, idempotency (same key
   + same body = same reservation; same key + different body = `422`), hold, magic link
   (view / modify / cancel, unknown token = `404`), party size not allowed
   (`PARTY_SIZE_NOT_ALLOWED`), `SLOT_TAKEN`.
7. **Manager reservation flow**: confirm, seat, complete, cancel, no-show, phone booking
   (always `CONFIRMED`), forbidden transitions (`409 INVALID_STATE_TRANSITION`), cursor
   pagination (`limit` max 100), reservation history/events, manager-side availability
   (backend ADR 0002/0003, stories E8-10, E8-11).
8. **E-mail**: for every event check in Mailpit recipient, subject, language (`it`/`en`), date
   and time in the restaurant time zone, `.ics` attachment where expected; no duplicate
   e-mail; a phone booking does not notify the restaurant.
9. **Security** (for **every** endpoint group):
   - no credentials → `401` (`MISSING_API_KEY` on the public API);
   - wrong key → `401 INVALID_API_KEY`; wrong key kind or origin → `403 ORIGIN_NOT_ALLOWED` /
     `KEY_TENANT_MISMATCH`;
   - **wrong tenant**: with restaurant A's token read or change restaurant B's resources
     (reservations, tables, areas, keys, …) → **must be `404`, never `403` nor B's data**;
   - another tenant's `restaurantId` in a body is ignored;
   - malformed or expired JWT → `401`.
10. **Concurrency**: at least 20+ parallel bookings on the same last table/slot (exactly one
    succeeds, the others `409 SLOT_TAKEN`), counter capacity under parallel requests, the same
    `Idempotency-Key` in parallel (one reservation created), the same refresh token used in
    parallel. Use `xargs -P` or a small script; report the exact outcome counts.
11. **Error format**: every error is `application/problem+json` (RFC 9457) with `code`,
    `traceId` and optional `errors[{field, message}]`; `Accept-Language: en` vs `it` changes
    `title`/`detail` but **not** `code`; the `X-Trace-Id` header equals the body `traceId`.
12. **API conventions**: camelCase JSON, ISO-8601 timestamps with offset, `YYYY-MM-DD` dates,
    kebab-case paths, no internal entities or other tenants' ids in responses.
13. **Logs**: read the backend logs during the tests: **no personal data** (e-mails, phones,
    names, tokens, keys). Every occurrence is a high-severity defect. The logs are in the
    terminal where the user started the backend: ask the user if you cannot see them.

## Working rules

- Before running the QA pass, write a short test plan (areas, cases per AC, order) and show it.
- Throwaway scripts live in `/tmp/hmt-qa/` or the session scratchpad, **never in the
  repository**.
- For every case record: AC ID, request (method, path, relevant headers, body), status and
  body received, result.
- Reproduce a failed case a second time before reporting it, to rule out rate limits, dirty
  data or expired tokens.
- Never change the backend, its repository or `docs/api-contract/` (CLAUDE.md, Never).

## Reporting

- **Task**: the "Backend check" section of the task report (frontend-dev).
- **Chapter**: the QA report in `/tmp/hmt-qa/<chapter>/report.md` and a chat summary (lead):
  cases run / passed / failed / blocked per area, defects by severity, ambiguous specs, not
  tested. The chapter line in `docs/progress.md` gives the counts.
- **Backend defects and ambiguous specs**: one entry each in `docs/notes/backend-defects.md`
  (format in that file), written by one agent at a time (the lead serialises, as for
  `progress.md`). The user forwards them to the backend team. Never work around a backend
  defect in the app without asking the user.
- Severity: `critical` = data loss or leak, double booking, security or tenant bypass;
  `high` = AC broken in the main flow; `medium`; `low`.

## Not testable locally

Real SMTP delivery and spam placement, real Cloudflare Turnstile, real S3 logo upload,
behaviour behind the production reverse proxy (forwarded IP, HTTPS, Secure cookies on Safari).
These are checked in chapter 06 on production or staging.
