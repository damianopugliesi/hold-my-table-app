# QA report, chapter 05 new reservation (lead, 2026-12-07)
Tenants A/B from scripts/seed-local.sh (suffixes ...1356815, ...138338). Service day Tue 2026-12-08.

| Area | Run | Pass | Fail | Blocked | Notes |
|---|---|---|---|---|---|
| 0 App journey (1024 px web) | 6 | 6 | 0 | 0 | booking Z9VD6D CONFIRMED T1 20:00-21:45; walk-in RJ5ANP Arrivato in Oggi without reload; 422 OUTSIDE_BOOKING_WINDOW ("ultimo giorno venerdì 5 febbraio") -> Forza -> 2FXXW2; 409 on taken T1 without Forza, input kept; Esc on dirty form -> guard -> Esci senza salvare -> Oggi. 375 px covered by e2e only |
| 5 Availability | 3 | 3 | 0 | 0 | app slots == public availability (18 times Tue); Monday CLOSED (no slots); slot 17:30 OUTDOOR gone after A1 taken |
| 6 Public booking | 6 | 6 | 0 | 0 | MANUAL -> PENDING; same key same body -> same reservation; different body -> 422 IDEMPOTENCY_KEY_REUSED; party 9 -> 422 with range; OUTDOOR on taken A1 -> 409; unknown magic link -> 404 |
| 7 Manager flow | 8 | 7 | 1 | 0 | phone CONFIRMED source MANAGER endAt +105 (shift); party 9 -> 422 with extras, force -> 409 (physical); walk-in SEATED; unknown table 404; Monday 422; BD-11 still open (COUNTER without tableIds 409) |
| 8 E-mail | 4 | 4 | 0 | 0 | it confirmation, 20:00 CET, .ics 19:00Z; en "request received" for public PENDING; no e-mail without address; one e-mail per idempotent burst. Restaurant notification not testable (seed restaurant has no e-mail) |
| 9 Security | 7 | 7 | 0 | 0 | no token / malformed JWT 401; A token + B table 404; restaurantId of B ignored (booking in A, not in B); public no key 401 MISSING_API_KEY, wrong key 401 INVALID_API_KEY, B key on A slug 403 KEY_TENANT_MISMATCH. STAFF role not testable (no user/staff endpoint) |
| 10 Concurrency | 3 | 3 | 0 | 0 | 25 parallel on last table: 1x201 24x409; 20 parallel counter p4: 2x201 (8/10 seats) 18x409; same Idempotency-Key in parallel: 1 reservation (others 409 CONFLICT, BD-12 ambiguous) |
| 11 Error format | 4 | 4 | 0 | 0 | problem+json, X-Trace-Id == traceId, it/en change title not code, 400 errors[guest.phone] |
| 12 API conventions | 2 | 2 | 0 | 0 | camelCase, ISO-8601 with offset, no foreign ids |
| 13 Logs | 0 | 0 | 0 | 1 | backend runs in the user's own terminal: not readable by the lead |
Totals: 43 run, 42 pass, 1 fail (BD-11, known), 1 area blocked. New: BD-12 (ambiguous spec, low).
