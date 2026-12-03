# Task 03-12: Slim agent files (lead)

- Chapter: 03-setup
- Owner: lead
- Status: planned

## Goal

Remove from `.claude/agents/*.md` every rule that 03-11 now enforces, move the RNTL /
jest-expo / expo-router traps to `docs/testing-traps.md`, and keep each agent under about
40 lines.

## Files to create or change

- `.claude/agents/test-engineer.md`, `frontend-dev.md`, `reviewer.md`, `devops.md`
- `docs/testing-traps.md` (new)
- `CLAUDE.md`: Tests section points to `docs/testing-traps.md`; retrospective rule: a rule
  added to an agent removes or automates another.

## Acceptance criteria

- No rule removed unless a check enforces it or it moved to a doc the agent is told to read.
- Reviewer does not repeat frontend-dev rules: it points to them.

## Dependencies

03-11.
