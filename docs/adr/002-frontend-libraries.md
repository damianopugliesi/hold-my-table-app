# ADR 002: Frontend libraries (API client, i18n, dates, forms, end-to-end tests)

- Date: 2026-12-02
- Status: accepted (2026-12-02)

## Context

`docs/architecture.md` leaves five choices open. They shape the first chapter (login, session,
API layer) and every chapter after it. Constraints that apply to all of them:

- v1 is a web app (React Native Web) but the code must stay ready for native builds
  (Hermes engine) without a rewrite.
- OpenAPI contract is **3.1** (`type: [string, 'null']`, not `nullable`).
- Server data only through TanStack Query and the generated client; tests mock the API at
  network level with MSW (CLAUDE.md).
- ADR 001 needs request middleware: `X-Client: web`, `credentials: 'include'`, bearer token,
  single-flight refresh on `401`, one retry.
- Few dependencies, each one justified; small bundle for phone browsers.
- Every new dependency is installed by the devops agent after this ADR is accepted.

## 1. API client generator (`npm run api:generate`)

| | A. openapi-typescript + openapi-fetch + openapi-react-query | B. @hey-api/openapi-ts (SDK + TanStack Query plugin) | C. Orval (hooks + MSW mocks) |
|---|---|---|---|
| What is generated | types only (`src/api/schema.d.ts`); runtime is a ~2 kB typed `fetch` wrapper | SDK functions, types, query options (optionally zod schemas) | full hooks, types, MSW mock handlers |
| OpenAPI 3.1 | first-class (designed around 3.1 / JSON Schema) | supported | supported, but open issues on 3.1 array / null cases |
| Auth middleware (ADR 001) | built-in middleware (`onRequest` / `onResponse`) | interceptors | custom mutator function |
| TanStack Query | `$api.useQuery('get', '/api/v1/manager/...')` or our own hooks with `queryOptions` | generated `queryOptions` / `mutationOptions` | generated hooks |
| Typed MSW handlers for tests | `openapi-msw` (uses the same generated types) | write by hand | generated, but random data by default |
| Maturity / churn | stable, small surface | pre-1.0, changes often | mature, large config surface |
| Risk | hooks written by hand (a few lines each) | breaking changes between minor versions | generated code is large; 3.1 edge cases |

**Recommendation: A**, plus `openapi-msw` for typed MSW handlers. It is the lightest at
runtime, follows the 3.1 contract exactly, has the middleware ADR 001 needs, and generates only
types, so "never edit `src/api/` by hand" is trivial to respect. Query hooks live in each
feature, as `docs/architecture.md` already plans.

Packages: `openapi-typescript` (dev), `openapi-fetch`, `openapi-react-query`,
`@tanstack/react-query`, `openapi-msw` (dev), `msw` (dev).

**Contract defect found while checking:** in `docs/api-contract/openapi.yaml`, schema
`ApiKeyView.prefix`, the description is split over two lines and the second one is parsed as an
extra key (`e.g. \`pk_live_ab12\`.: null`). Generators may warn or fail on it. It is a contract
change, so it goes back to the backend team (the fix is quoting the description); the app must
not patch the file.

## 2. i18n (Italian and English)

| | A. i18next + react-i18next | B. Lingui | C. Typed in-house dictionary |
|---|---|---|---|
| RN Web + native | yes | yes (needs a compile step / macro) | yes |
| Typed keys | yes (TypeScript resources declaration) | yes (message extraction) | yes |
| Plurals, interpolation | yes (uses `Intl.PluralRules`) | yes (ICU) | to build |
| Language switch at runtime (`me.locale`) | yes | yes | to build |
| Bundle | medium (~15 kB gz both) | small at runtime, more tooling | none |
| Testing | simple (init in test setup) | needs Babel macro in Jest | simple |

**Recommendation: A.** Two languages and a few hundred strings do not need ICU tooling, but
plurals ("1 persona / 4 persone"), interpolation and a runtime language switch are needed from
the first screen; i18next is the most widely used option with RN and Jest, and keys are typed.
Dates and numbers are formatted with `Intl` (see 3), not with i18next plugins.

Packages: `i18next`, `react-i18next`.

## 3. Dates in the restaurant time zone

Times must be shown and entered in `restaurant.timezone` (e.g. `Europe/Rome`), not in the
browser's zone; the API sends ISO-8601 timestamps with offset and expects them back.

| | A. `Intl` only | B. date-fns v4 + @date-fns/tz | C. Luxon | D. Day.js + tz plugin |
|---|---|---|---|---|
| Format in a zone | yes (`Intl.DateTimeFormat` `timeZone`) | yes | yes | yes |
| Build a timestamp from "date + 19:30 in Europe/Rome" (DST-safe) | hand-written offset logic | `TZDate` | `DateTime.fromObject(..., { zone })` | plugin, known DST edge cases |
| Month grid, add days, start of week | hand-written | yes, tree-shakeable functions | yes | yes |
| Native later (Hermes) | needs the FormatJS `Intl.DateTimeFormat` polyfill with zone data | same polyfill; @date-fns/tz supports it | same polyfill | same polyfill |
| Bundle | none | small, only what is imported | ~20 kB gz, not tree-shakeable | small + plugins |

**Recommendation: B.** Writing DST-safe "local time in another zone → instant" logic by hand
is the classic source of off-by-one-hour bugs (late March / late October in Italy).
`@date-fns/tz` solves it with a small footprint and tree-shaking; formatting for display still
uses `Intl` through a few helpers in `src/i18n/`. On the web, browsers already ship the full
zone database; the Hermes polyfill is only needed when native builds start.

Packages: `date-fns`, `@date-fns/tz`.

## 4. Forms and validation

| | A. Plain state | B. react-hook-form + zod | C. TanStack Form + zod |
|---|---|---|---|
| Fit for the forms in scope (login, new reservation ~10 fields, rules, shift, table, key) | grows verbose and inconsistent | yes | yes |
| RN / RN Web | yes | yes (`Controller`) | yes |
| Dirty tracking for the unsaved-changes guard | to build | `formState.isDirty` | yes |
| Server field errors (`Problem.errors[]`) | to build | `setError(field, …)` | yes |
| Maturity | — | very widely used | younger |

**Recommendation: B.** It covers dirty state, server-side field errors and validation with
the least code, and is the most common pairing in RN projects. zod schemas live in each
feature and mirror the contract limits (e.g. party 1–100, notes ≤ 1000 characters, E.164
phone).

Packages: `react-hook-form`, `zod`, `@hookform/resolvers`.

## 5. End-to-end tests on the web

| | A. Maestro (as in CLAUDE.md) | B. Playwright |
|---|---|---|
| Web support | Beta, Chromium-based browsers only | stable; Chromium, Firefox and WebKit |
| Safari iOS engine (a primary target in `docs/spec.md`) | no | WebKit + iPhone device emulation |
| Phone viewports | limited | built-in device profiles |
| Cookies, multiple tabs (ADR 001 cross-tab refresh) | limited | yes (contexts, pages, network routing) |
| Native app later | yes (its main use) | no |

**Recommendation: B, Playwright, for v1.** Maestro's web support is still Beta and
Chromium-only, so it cannot test the Safari engine that iPhone users will run, nor the
multi-tab session rules of ADR 001. Maestro stays the choice for native builds later.
CLAUDE.md changes from `maestro test .maestro/` to the Playwright command chosen by devops.

Package: `@playwright/test` (dev).

## Decision

Accepted by the user on 2026-12-02, all five recommendations:

1. API client: `openapi-typescript` (types into `src/api/`) + `openapi-fetch` +
   `openapi-react-query`; `openapi-msw` for typed MSW handlers in tests.
2. i18n: `i18next` + `react-i18next`.
3. Dates: `date-fns` + `@date-fns/tz`; display formatting with `Intl`.
4. Forms: `react-hook-form` + `zod` + `@hookform/resolvers`.
5. End-to-end tests on the web: Playwright; Maestro kept for future native builds.

## Consequences

- New dependencies (after acceptance, installed by devops): `@tanstack/react-query`,
  `openapi-fetch`, `openapi-react-query`, `i18next`, `react-i18next`, `date-fns`,
  `@date-fns/tz`, `react-hook-form`, `zod`, `@hookform/resolvers`; dev: `openapi-typescript`,
  `openapi-msw`, `msw`, `@playwright/test`.
- `npm run api:generate` runs `openapi-typescript` on `docs/api-contract/openapi.yaml`
  into `src/api/`.
- CLAUDE.md: the end-to-end command changes to Playwright.
- `docs/architecture.md`: the "Open decisions" table is replaced by these choices.
- Contract defect in `ApiKeyView.prefix` reported to the backend team.
