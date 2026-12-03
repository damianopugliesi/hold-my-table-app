# ADR 010: Jest must exit by itself, enforced by a wrapper script

- Date: 2026-12-03
- Status: accepted (chapter 03, task 03-11; leak fixed in `2159157`)

## Context

Jest printed "A worker process has failed to exit gracefully" in chapter 02, again in
chapter 03 (the 03 cloud runs used `--forceExit`). Jest only warns: the exit code stays 0, so
CI stays green while a test leaks a timer, socket or handle, and the leak can hide unfinished
work and slow or hang later runs. `--detectOpenHandles` did not report the chapter 03 handle.
Task 03-11 found it with an `async_hooks` hook on `Timeout` in a `-i` run: TanStack Query
mutations have their own 5-minute `gcTime`, so a `QueryClient` without
`mutations: { gcTime: Infinity }` leaves one timer per mutation after the test.

Options: `--forceExit` (hides the leak), Jest config alone (no option turns the warning into
a failure), or a wrapper that reads Jest's output.

## Decision

1. `npm test` runs `scripts/test.sh`: it passes its arguments to Jest, keeps Jest's exit
   code, and fails when the output contains "failed to exit gracefully" or "Jest did not exit
   one second after", with a hint on how to find the handle.
2. `--forceExit` is never used, locally or in CI.
3. CI runs `npm test` (so the gate) and `shellcheck scripts/test.sh`.
4. Every `QueryClient` built for a test sets `mutations: { gcTime: Infinity }` (and
   `retry: false`), or uses the helpers in `src/test/` that do; recorded in
   `docs/testing-traps.md`.

## Consequences

- A leak fails the run where it appears, in the task that adds it, instead of a later
  chapter.
- `npm test -- <path>` keeps working (arguments are passed through); running `npx jest`
  directly skips the gate, so agents and CI use `npm test`.
- The check matches Jest's warning text: a Jest upgrade that rewords it would silently
  disable the gate. Re-check the two strings on every Jest upgrade (devops).
- The script needs `bash` (on Windows: Git Bash or WSL).
