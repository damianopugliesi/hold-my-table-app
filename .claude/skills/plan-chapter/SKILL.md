---
name: plan-chapter
description: Plans a chapter. Reads the project docs and writes the tasks in docs/tasks/
disable-model-invocation: true
argument-hint: [chapter number]
---
Plan chapter $ARGUMENTS.

1. Read CLAUDE.md, docs/spec.md, docs/architecture.md, chapter $ARGUMENTS
   in docs/chapters/ and docs/progress.md.
2. Look at the existing code the chapter touches. Do not change anything.
3. If progress.md shows differences from the plan, list them and tell me
   whether they change the chapter.
4. Write 3 to 8 tasks in docs/tasks/<chapter>-<nn>-<slug>.md, each with:
   - Goal (one sentence)
   - Files to create or change
   - Endpoints used, taken from docs/api-contract/openapi.yaml
   - Verifiable acceptance criteria
   - Backend check (tasks that call the API): what to verify against the real
     local backend (docs/backend-testing.md) and the backend AC IDs it relies on
   - Out of scope
   - Dependencies on other tasks
5. Each task must fit in one session: if it touches more than 5 source files, split it.
   Test files, i18n JSON and one-line route files do not count. Plan at most 4,
   counting existing files the change forces you to touch.
   UI tasks name their design files (stitch_design/...) and the approved patterns
   to reuse (docs/architecture.md, Error handling).
5a. Add a "Shared conventions" section to the chapter file: i18n key names, testID
   naming, error mapping and rate-limit pattern, test helpers to reuse. Tasks
   point to it instead of leaving the contract to the test-engineer.
6. Show me the list and wait for my approval before delegating.
