#!/usr/bin/env bash
# The whole reason the fork README lives in .github/ is that the root README.md
# is upstream-owned, and this fork's central guarantee is that no upstream file
# is modified or deleted.
#
# That guarantee is checked repository-wide before every merge, but this file is
# the specific one under pressure: it is the obvious place to put a fork README,
# and it will be the obvious place again the next time somebody wants the front
# page to say something. So it gets its own assertion, byte for byte against the
# commit this fork branched from.
#
# Run from the repository root. Exit 0 = the root README is upstream's, unchanged.

set -uo pipefail

BASE="${1:-7829ffd90d973b6325f5f12f1b1226dcace74443}"

if ! git cat-file -e "${BASE}^{commit}" 2>/dev/null; then
  echo "  SKIPPED   fork point ${BASE} is not in this clone (shallow?) — cannot compare"
  exit 1
fi

fail=0

if git diff --quiet "$BASE" -- README.md; then
  echo "  ok        README.md is byte-identical to the fork point"
else
  echo "  FAILED    README.md differs from upstream's:"
  git diff --stat "$BASE" -- README.md | sed 's/^/            /'
  fail=1
fi

# And the front page is genuinely somewhere else, rather than simply absent.
if [ -f .github/README.md ]; then
  echo "  ok        the fork README is at .github/README.md, which GitHub renders first"
else
  echo "  FAILED    .github/README.md is missing — the front page is upstream's by default"
  fail=1
fi

echo ""
if [ "$fail" -eq 0 ]; then
  echo "the fork has a front page and upstream's README is untouched — PASSED"
else
  echo "FAILED"
fi
exit "$fail"
