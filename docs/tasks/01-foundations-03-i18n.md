# Task 01-03: i18n setup and phase 1 namespaces

- Chapter: 01-foundations
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/architecture.md` (Libraries: i18next + react-i18next, typed keys, `Intl`),
  `docs/spec.md` (Languages), chapter plan (one namespace file per feature)

## Goal

Set up i18next with typed keys, Italian as default and English complete, and one namespace
per phase 1 feature, so later chapters only add strings to their own files.

## Files to create or change

Code:
- `src/i18n/index.ts` (init, resources, `it` default and fallback, `setLanguage()` for chapter 02)
- `src/i18n/i18next.d.ts` (typed keys from the Italian resources)
- `src/i18n/format.ts` (`Intl` helpers: 24-hour time and date in a given time zone)

Data (one JSON per namespace and language, `src/i18n/locales/{it,en}/<ns>.json`):
`common` (navigation labels, state components, generic errors), `auth`, `onboarding`,
`today`, `reservations`, `floor`, `settings`. Feature namespaces start with the screen
titles used by the route placeholders (task 01-07).

**Exception to the 5-file rule:** 3 code files + 14 small JSON data files. Splitting the JSON
stubs into another task would add review overhead without reducing risk.

## Endpoints used

None (the user locale from `GET /api/v1/manager/me` → `locale` is wired in chapter 02).

## Acceptance criteria

- `t('common:…')` returns Italian by default; after `setLanguage('en')` it returns English.
- Every key in an `it` file exists in the matching `en` file and vice versa (test walks all
  namespaces).
- A missing key is a TypeScript error (typed keys).
- `format.ts` formats a time in `Europe/Rome` as `HH:mm` (24 h) and a date in the active
  language.
- No UI string outside `src/i18n/`.
- Lint, typecheck and tests green.

## Out of scope

- Language picker in Account (phase 2).
- Error-code messages for every API `code` (added by the chapters that handle them; `common`
  holds only the generic error and offline texts).

## Dependencies

01-01.
