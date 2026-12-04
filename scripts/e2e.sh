#!/usr/bin/env bash
# Runs the whole Playwright suite (arguments are passed through) and prints one final line:
#   E2E: <passed> passed / <total> total
# Exits non-zero unless every listed test passed (failed, flaky, skipped and not-run tests all
# make the two numbers differ). The time zone comes from playwright.config.ts (timezoneId).
set -euo pipefail

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
json="$tmp/report.json"

# Total number of tests the same arguments select ("Total: N tests in M files").
total="$(npx playwright test --list "$@" | sed -n 's/^Total: \([0-9][0-9]*\) test.*/\1/p' | tail -n 1)"
if [ -z "$total" ]; then
  echo "ERROR: could not read the test total from 'playwright test --list'." >&2
  exit 1
fi

if [ -n "${CI:-}" ]; then
  reporters="github,html,json"
else
  reporters="list,json"
fi

status=0
PLAYWRIGHT_JSON_OUTPUT_NAME="$json" npx playwright test --reporter="$reporters" "$@" || status=$?

passed=0
if [ -s "$json" ]; then
  passed="$(node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).stats;console.log(s.expected)' "$json")"
fi

echo "E2E: $passed passed / $total total"

if [ "$status" -ne 0 ] || [ "$passed" -ne "$total" ]; then
  exit 1
fi
