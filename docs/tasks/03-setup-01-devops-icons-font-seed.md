# Task 03-01: Material Symbols Outlined font and local seed script (devops)

- Chapter: 03-setup
- Owner: devops
- Status: planned
- Design: icons of `stitch_design/*` (Material Symbols Outlined, ADR 004 point 4 amended)

## Goal

Make the Material Symbols Outlined font available to the app, and add a local script that
creates a configured restaurant like the first real one on the local backend.

## Files to create or change

- `package.json`, `package-lock.json`: the font package (new dependency, flag it in the
  report with name, version, size and licence).
- The font asset and its glyph map, wherever the package puts them; prefer a package that
  works with `createIconSet` from `@expo/vector-icons` so the font loads like the current
  icons and `app/_layout.tsx` needs no change. If it does need a change, say so and do not
  make it (frontend-dev does it in 03-02).
- `scripts/seed-local.sh` (new; or `.mjs` if clearer): signs up an owner with a unique
  `@example.test` e-mail, reads the verification link from Mailpit, verifies, logs in, then
  creates: restaurant data (name, phone, address, city, postal code), area "Sala" (INDOOR)
  with 5 tables, area "Bancone" (COUNTER) with a shared counter (10 seats, max 4 per party),
  area "Aperitivo" with one table, weekly dinner shifts (ROLLING, Tue–Sun 19:00–22:00 every
  15 min), FIXED omakase shifts on the counter area (19:00 and 21:15), an aperitivo shift
  limited to the aperitivo area, confirmation mode MANUAL; publishes; prints e-mail, password
  and slug at the end.
- `docs/backend-testing.md`: one paragraph on how to run the seed script.

## Endpoints used

`POST /auth/register`, `POST /auth/verify-email`, `POST /auth/login`, `GET` + `PUT
/restaurant`, `GET` + `PUT /restaurant/booking-settings`, `POST /areas`, `POST /tables`,
`POST /shifts`, `POST /restaurant/publish`; Mailpit `GET /api/v1/search`, `GET
/api/v1/message/{id}`. Use `../hold-my-table-backend/scripts/smoke-test.sh` as the reference
for headers and bodies.

## Acceptance criteria

- Every glyph used by the app and the chapter designs exists in the new font (list checked by
  a script or test, including `checklist`, `table_restaurant`, `countertops`, `deck`,
  `schedule`, `tune`, `storefront`, `lock`, `close`, `add`, `more_vert`, `delete`,
  `expand_more`, `chevron_right`, `check_circle`, `radio_button_unchecked`); report the names
  that differ from `MaterialIcons` (kebab vs snake case).
- `npm ci`, lint, typecheck, Jest green; `npm audit --audit-level=high` passes.
- The seed script runs twice in a row on the local backend and creates two independent
  published restaurants (unique suffix); it fails fast with a clear message if the preflight
  of `docs/backend-testing.md` fails; it never starts the backend or touches containers.
- No credentials or tokens committed; the script prints the password only once at the end.
- One line in `docs/progress.md`.

## Backend check

The seed script itself is the check: run it against the local backend and verify with
`GET /restaurant/onboarding` that `published` is `true` and all steps are done. Backlog
stories: E1-1, E1-2, E2-1, E2-3, E2-4, E3-1, E3-2, E3-3, E4-1, E4-2. If the backend is not
running: "blocked", ask the user.

## Out of scope

- The `Icon` wrapper and replacing `MaterialIcons` in the app (03-02, 03-03, 03-08).
- CI changes (the seed script is local only, never run in CI).
- Table combinations, closures, API keys in the seed.

## Dependencies

None. 03-02 waits for the font part.
