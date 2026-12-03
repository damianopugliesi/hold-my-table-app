# API notes

Short reference for the manager API (`/api/v1/manager/**`) as used by this app. The source of
truth is `openapi.yaml`; each section names where its facts come from. Where the contract says
nothing, this page says "not specified". Last update: 2026-12-02.

## Authentication (token, refresh, expiry)

Sources: `info.description` → Manager API / Authentication, `components.securitySchemes.BearerAuth`,
`components.responses.Tokens`, `TokenResponse`, ADR 001.

- **Access token:** JWT from `POST /auth/login` or `POST /auth/refresh`, sent as
  `Authorization: Bearer <jwt>`. Body `TokenResponse`: `accessToken`, `tokenType` (`Bearer`),
  `expiresIn` (seconds; 15 minutes per the backend team, ADR 001). The app uses `expiresIn`,
  never decodes the token for expiry. Kept **in memory only** on the web (ADR 001).
- **Refresh token (web):** every request sends `X-Client: web` with `credentials: 'include'`.
  The refresh token is then never in the body: it is the cookie
  `refresh_token` (`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/manager`), read by
  `/auth/**` and `POST /me/password`. Responses that set it also expire the old copy at
  `Path=/api/v1/manager/auth`. Token responses carry `Cache-Control: no-store`.
- **Refresh:** `POST /auth/refresh` with an empty body. Single-use and rotated; re-presenting a
  rotated token revokes the whole family. `401` codes: `UNAUTHORIZED` (missing / unknown),
  `TOKEN_REUSED`, `TOKEN_EXPIRED`. Any of them → Login.
- **Session lifetime:** sliding 30 days, renewed by every refresh (ADR 001, backend answer).
  Also ended by logout, logout-all, password reset (`/auth/password-reset/confirm` revokes every
  session), a disabled user or one without memberships.
- **Logout:** `POST /auth/logout` (current session, `204`), `POST /auth/logout-all` (all
  sessions, `204`). The contract states cookie clearing for web clients only on logout; for
  logout-all it is implied by `info.description` ("every response that sets or clears it").
- **Other auth endpoints** (no credentials; `/auth/**` is rate limited per `info.description`,
  but `429` is documented only on login, refresh, logout, logout-all, register, resend and
  password-reset): `POST /auth/register` (always `201`,
  no account enumeration), `POST /auth/verify-email` (`204`; expired or used link →
  `410 TOKEN_EXPIRED`), `POST /auth/verify-email/resend` (always `202`),
  `POST /auth/password-reset` (always `202`), `POST /auth/password-reset/confirm` (`204` or `410`).
- **Login errors:** `401 INVALID_CREDENTIALS`, `400 VALIDATION_ERROR`, `429 RATE_LIMITED`.
- **Tenant and role:** only from the signed token (`tid`, role), never from the request. Roles
  from `GET /me` → `memberships[].role`. Writes on restaurant settings, API keys, layout and
  schedule need `OWNER`; other roles get `403 FORBIDDEN`. Another tenant's resource is always
  `404 NOT_FOUND`, never `403`.
- Missing, invalid or expired access token on a protected endpoint: `401 UNAUTHORIZED` with
  `WWW-Authenticate: Bearer`.

## Environments (base URLs)

Sources: `servers`, `docs/architecture.md` (Infrastructure), ADR 001, `docs/tasks/devops-web-hosting.md`.

| Environment | App | API base URL | Notes |
|-------------|-----|--------------|-------|
| Local | `http://localhost:5173` | `http://localhost:8080` | backend `local` profile allows only origin `localhost:5173`; port 8081 is the actuator; test in Chrome or Firefox (Safari may drop `Secure` cookies on http) |
| Production | `https://holdmytable.devarchitect.it` | same origin | reverse proxy: `/` web build, `/api/` backend |

All paths in the contract already include `/api/v1/manager` (or `/api/v1/public`), so the base
URL is the origin only. How the base URL reaches the app is recorded in `docs/architecture.md`
(devops, task 01-01).

## Error format

Sources: `info.description` → Errors, `components.schemas.Problem`, `components.responses`.

- Every error is `application/problem+json` (RFC 9457): `type`, `title`, `status`, `detail`,
  `code`, `traceId`, optional `errors[{field, message}]` for `VALIDATION_ERROR`.
- **Branch on `code` only**, never on `title` / `detail` (localised via `Accept-Language`,
  `it` or `en`, default `it`; stated for the public API, "same format" for the manager API).
- Some codes add properties: `PARTY_SIZE_NOT_ALLOWED` → `minPartySize`, `maxPartySize`;
  `OUTSIDE_BOOKING_WINDOW` → `bookingWindowDays`, `lastBookableDate`;
  `ONBOARDING_INCOMPLETE` → `missingSteps`.
- Codes the manager app handles (from the manager paths and shared responses):

  | Code | Status | Where |
  |------|--------|-------|
  | `VALIDATION_ERROR` | 400 | any body or query; `errors[].field` |
  | `INVALID_FILE` | 400 | logo upload |
  | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `TOKEN_REUSED` | 401 | auth |
  | `TOKEN_EXPIRED` | 401 on refresh, 410 on one-time links | auth |
  | `FORBIDDEN` | 403 | OWNER-only writes |
  | `NOT_FOUND` | 404 | unknown or other tenant |
  | `UNSUPPORTED_MEDIA_TYPE` | 415 | logo upload |
  | `CONFLICT`, `CONCURRENT_MODIFICATION`, `SLOT_TAKEN`, `INVALID_STATE_TRANSITION`, `SLUG_TAKEN`, `AREA_IN_USE`, `TABLE_HAS_FUTURE_RESERVATIONS`, `COMBINATION_CROSS_AREA`, `COUNTER_NOT_COMBINABLE`, `SEATINGS_OVERLAP`, `SHIFT_OVERLAP` | 409 / see path | layout, schedule, reservations |
  | `PARTY_SIZE_NOT_ALLOWED`, `SLOT_NOT_BOOKABLE`, `OUTSIDE_BOOKING_WINDOW` | 422 | reservations; `force` skips them |
  | `ONBOARDING_INCOMPLETE` | 422 | `POST /restaurant/publish`; `missingSteps` |
  | `NO_SHOW_FEE_NOT_ALLOWED`, `PAYMENTS_NOT_ENABLED` | see path | payments (out of scope in v1 per `docs/spec.md`, Out of scope) |
  | `RATE_LIMITED` | 429 | auth endpoints |
  | `INTERNAL_ERROR` | 500 | anywhere; show `traceId` |

  The exact status of each `code` is in the response list of its path; this table is a map, not
  a replacement. Unknown codes → generic error (architecture, Error handling).
- **Optimistic locking:** `PUT` / `PATCH` bodies carry the `version` read from the resource;
  stale → `409 CONCURRENT_MODIFICATION`.

## Pagination

Sources: `info.description` → Pagination, `GET /reservations`, `components.parameters.Cursor`,
`Limit`.

- Keyset (cursor): `?cursor=&limit=` (1–100, default 50), body
  `{ "items": [...], "nextCursor": "..." | null }`. Pass `nextCursor` back as `cursor` until it
  is `null`. The cursor is opaque and valid only with the same filters; invalid cursor or limit
  → `400 VALIDATION_ERROR` (field `cursor` / `limit`).
- Only `GET /api/v1/manager/reservations` is paginated (`ReservationPage`; filters `from`, `to`,
  `status` repeated or comma-separated, `q` on code, name, e-mail, phone). Every other manager
  collection is returned whole.

## File upload

Sources: `POST /restaurant/logo`, `LogoResponse`.

- `POST /api/v1/manager/restaurant/logo` (OWNER), `multipart/form-data` with one field `file`
  (binary image). Response `200 { logoUrl }`.
- Missing, empty, oversized, unsupported or corrupt file → `400 INVALID_FILE`; wrong content
  type of the request → `415 UNSUPPORTED_MEDIA_TYPE`; non-OWNER → `403 FORBIDDEN`.
- Accepted image types and maximum size: **not specified** in the contract (ask the backend
  before implementing the logo upload, spec screen 13a).

## Rate limits

Sources: `info.description` → Manager API / Authentication and Public API / Rate limits,
`components.responses.AuthRateLimited`.

- Manager API: `/api/v1/manager/auth/**` is limited per IP and per e-mail; over the limit →
  `429 RATE_LIMITED` with `Retry-After` (seconds). The app waits `Retry-After` and tells the user.
- Other manager endpoints: limits **not specified**.
- Public API (not called by this app): 60 requests per minute per key and IP for `pk_` / `pf_`,
  600 for `sk_`, with `RateLimit-*` headers.

## Open items

None. Resolved 2026-12-03: spec Q4 (`ApiKeyView.prefix` fixed by the backend, copy synced) and
spec Q2 (the `profile` step needs name, phone, address line, city and postal code, from the
backend handbook, not from this contract).
- E-mail links (spec Q3): `<MANAGER_APP_BASE_URL>/verify-email?token=` and
  `<MANAGER_APP_BASE_URL>/reset-password?token=`; the restaurant's new-reservation notice links
  to the app root. Guest magic links `/r/{token}` go to the booking page (`MANAGE_BASE_URL`).
