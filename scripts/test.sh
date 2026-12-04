#!/usr/bin/env bash
# Runs Jest (arguments are passed through) and fails when a worker did not exit by itself.
#
# Jest only warns ("A worker process has failed to exit gracefully", "Jest did not exit one
# second after the test run has completed") when a test leaks a timer, socket or other handle.
# The warning does not change the exit code, so this wrapper turns it into a failure.
# `--forceExit` is never used: it would hide the leak instead of fixing it.
set -euo pipefail

# Fixed device time zone: neither UTC nor the restaurant zone (Europe/Rome), so a test that
# silently assumes either one fails on every machine (docs/testing-traps.md).
export TZ=America/New_York

log="$(mktemp)"
trap 'rm -f "$log"' EXIT

status=0
npx jest "$@" 2>&1 | tee "$log" || status=$?

if grep -qE "failed to exit gracefully|Jest did not exit one second after" "$log"; then
  echo "" >&2
  echo "ERROR: Jest reported an open handle (see the warning above). Find it with" >&2
  echo "  npx jest --detectOpenHandles <path>   and fix the leak in the test or its helper." >&2
  exit 1
fi

exit "$status"
