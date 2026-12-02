# Task 01-08: fill docs/api-contract/notes.md (docs)

- Chapter: 01-foundations
- Owner: lead (docs only, no TDD); reviewer checks it against the contract
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/api-contract/openapi.yaml` (info.description, security schemes, responses),
  `docs/adr/001-web-session-token-storage.md`, `docs/architecture.md` (Infrastructure)

## Goal

Fill the six sections of `docs/api-contract/notes.md` with the facts the app needs, so
agents read one short page instead of the 5,700-line contract.

## Files to create or change

- `docs/api-contract/notes.md` (this is a notes file, not the contract: no ADR needed)

## Endpoints used

- Authentication: `POST /api/v1/manager/auth/login`, `/auth/refresh`, `/auth/logout`,
  `/auth/logout-all`, `/auth/register`, `/auth/verify-email`, `/auth/verify-email/resend`;
  `GET /api/v1/manager/me`
- Pagination: `GET /api/v1/manager/reservations` (`cursor`, `limit`, `nextCursor`)
- File upload: `POST /api/v1/manager/restaurant/logo`
- Errors and rate limits: `Problem` schema, `AuthRateLimited` and `429` responses

## Acceptance criteria

- Sections filled: Authentication (access token 15 min in memory, refresh cookie name, path,
  flags, `X-Client: web`, rotation and `TOKEN_REUSED`, sliding 30-day session), Environments
  (local `http://localhost:8080`, app on 5173, production same origin), Error format (RFC 9457
  fields, branch on `code`, foreign resources are 404, list of codes the app handles),
  Pagination, File upload (content types and size limit as in the contract), Rate limits.
- Every statement points to the contract section or ADR it comes from; nothing invented: where
  the contract is silent it says "not specified".
- Records the open items: spec Q4 (`ApiKeyView.prefix` defect) and Q2 (`profile` step fields).

## Out of scope

- Any change to `openapi.yaml`.

## Dependencies

None (can run in parallel with 01-01).
