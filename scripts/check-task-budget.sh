#!/usr/bin/env bash
# Fails when a file in docs/tasks/ declares more than 4 source files ("Source (n):" with n > 4)
# and has no "budget-exception:" line saying who accepted it and why.
# Usage: scripts/check-task-budget.sh [directory]   (default: docs/tasks)
set -euo pipefail

dir="${1:-docs/tasks}"
max=4
failed=0

shopt -s nullglob
for file in "$dir"/*.md; do
  n="$(sed -n 's/^[[:space:]]*Source (\([0-9][0-9]*\).*/\1/p' "$file" | head -n 1)"
  [ -n "$n" ] || continue
  if [ "$n" -gt "$max" ] && ! grep -q '^budget-exception:' "$file"; then
    echo "ERROR: $file declares $n source files (maximum $max)." >&2
    echo "  Split the task, or add a line 'budget-exception: <who accepted it and why>'." >&2
    failed=1
  fi
done

exit "$failed"
