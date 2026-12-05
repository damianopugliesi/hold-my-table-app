# ADR 009: One shared API problem error for the setup features

- Date: 2026-12-03
- Status: accepted (chapter 03, tasks 03-08b, 03-09, 03-10, 03-10b, enforced by 03-11)

## Context

The first setup tasks each wrapped a non-2xx answer of the API in their own error type:
`ApiProblemError` in `src/features/floor/api.ts`, `OnboardingApiError` in
`src/features/onboarding/api.ts`, and the settings files imported the floor one
("until a shared one is extracted"). The reviews of 03-04, 03-05 and 03-06 flagged the
duplication; a screen checking `instanceof` against the wrong class would treat an API
answer as a network failure. RFC 9457 parsing (`parseProblem`, `problemCode`,
`fieldErrors`) already lives in `src/features/auth/`.

## Decision

1. `src/features/setup/apiProblem.ts` holds the only `ApiProblemError` (status, `code`,
   `traceId`, field `errors`, `missingSteps` of the onboarding checklist), `isNetworkError`
   and `traceIdOf`. It reuses `problemCode` and `fieldErrors` from `src/features/auth/`;
   no second parser.
   It also exposes the rest of the problem body as a read-only `extras` (e.g. `minPartySize`
   of a `422`), so a classifier can read endpoint-specific fields without a new parser.
2. Any error that is not an `ApiProblemError` is a network failure for the setup screens (the
   fetch layer rejected, there is no answer to read): `OfflineBanner`, input kept.
3. `@/features/setup/apiProblem` is the only import source: feature api files do not
   re-export it (removed in 03-10b). ESLint (`no-restricted-syntax` in `eslint.config.js`,
   tests included) fails on an import or re-export of the three names from anywhere else
   (`./apiProblem` inside `setup/` allowed).

## Consequences

- One `instanceof` check everywhere; a new setup feature imports from one place, and lint
  stops a re-export from coming back.
- `src/features/setup/` is a feature folder without screens; it holds code shared by
  onboarding, floor and settings only. Shared code for chapter 04 features (reservations,
  today) should decide whether to reuse it or move it to a wider home before copying it.
- The auth screens keep their own handling (`problem.ts`, `rateLimit.ts`): they need the
  `429` cooldown, which setup endpoints do not have.
