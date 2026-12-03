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

None.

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

