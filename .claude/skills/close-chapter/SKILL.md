---
name: close-chapter
description: Closes a chapter. Updates docs and changelog and prepares the PR
disable-model-invocation: true
argument-hint: [chapter number]
---
Close chapter $ARGUMENTS.

1. Check that every task of the chapter in docs/tasks/ is done and approved
   by the reviewer. If anything is missing, list it and stop.
2. Run lint, typecheck and tests. If they fail, stop.
2a. Run the backend QA pass in docs/backend-testing.md: show me the test plan
   first, then run the chapter journey in the app and the QA areas the chapter
   touches against the real local backend. If the preflight fails, stop and ask me.
   Record defects in docs/notes/backend-defects.md and give me the summary.
3. Update docs/architecture.md with what actually changed.
4. For every decision taken but not documented, create an ADR in docs/adr/.
5. In docs/progress.md write the chapter summary: what was done,
   differences from the plan, technical debt left behind.
6. Add the entry to CHANGELOG.md.
7. Draft the PR description (what changes, how to test it on a device,
   risks) and show it to me. Do not merge.
