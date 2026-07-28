#!/usr/bin/env bash
# Every verified_at_sha in a governed document must resolve to a commit that is
# reachable from the default branch.
#
# check-docs.js already warns when a SHA does not resolve locally, but a warning
# is not a gate, and it cannot see reachability at all — a commit orphaned by a
# squash merge still resolves in a local clone that fetched it before. This is
# the check that would have caught the trap this work exists to document.
#
# Proof fixture for works/2026-07-28-merge-policy-note. Run from the repository
# root. Exit 0 = every citation is anchored; 1 = at least one is dangling.

set -uo pipefail

BASE="${1:-origin/main}"
fail=0
checked=0

while IFS= read -r line; do
  file="${line%%:*}"
  sha="${line##*: }"
  [ -n "$sha" ] || continue
  checked=$((checked + 1))

  if ! git cat-file -e "${sha}^{commit}" 2>/dev/null; then
    echo "  DANGLING  $file -> $sha does not resolve to a commit"
    fail=1
  elif ! git merge-base --is-ancestor "$sha" "$BASE" 2>/dev/null; then
    echo "  ORPHANED  $file -> $sha is not reachable from $BASE"
    fail=1
  else
    echo "  ok        $file -> $sha"
  fi
done < <(grep -rn --include='*.md' '^verified_at_sha: ' conductor/ | sed 's/:[0-9]*:verified_at_sha:/:/')

echo ""
if [ "$checked" -eq 0 ]; then
  echo "no verified_at_sha citations found — the check found nothing to check, which is a failure"
  exit 1
fi
echo "$checked provenance citation(s) checked against $BASE — $([ "$fail" -eq 0 ] && echo PASSED || echo FAILED)"
exit "$fail"
