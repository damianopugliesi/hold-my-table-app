---
name: debug
description: Systematic debugging. Use it when a bug is not fixed on the first attempt or a test fails for no obvious reason.
---
1. Reproduce: find the minimal steps that trigger the bug. If you cannot,
   stop and ask for information.
2. Write a failing test that reproduces the bug.
3. Gather evidence: logs, stack traces, state, network calls.
   Do not change code in this phase.
4. Form at most 3 hypotheses, ordered by likelihood,
   each with a way to verify it.
5. Test one hypothesis at a time with the smallest possible change.
6. Fix the cause, not the symptom. The test from step 2 and all
   other tests must pass.
7. After 3 failed attempts, stop: write in docs/progress.md what you
   tried and what you ruled out.
8. Once fixed, record cause and fix in docs/progress.md.
