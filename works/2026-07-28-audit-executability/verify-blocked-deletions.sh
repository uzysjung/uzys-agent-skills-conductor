#!/usr/bin/env bash
# Two of the necessity audit's deletion cases cannot be carried out. This shows
# it rather than asserting it, so nobody has to rediscover the wall.
#
# All edits happen in a scratch clone. This repository is only read from.
#
# Run from the repository root. Exit 0 = both cases are confirmed blocked.

set -uo pipefail

[ -f skills/goal-to-pr-execution/scripts/validate-work-records.js ] || {
  echo "run this from the root of the repository that contains skills/goal-to-pr-execution/"; exit 1; }

for v in $(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p'); do unset "$v"; done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
git clone -q --no-hardlinks . "$TMP/repo" 2>/dev/null

fail=0
GATE="node skills/goal-to-pr-execution/scripts/validate-work-records.js"

# ── D1: trimming prose from a committed log entry ────────────────────────────
( cd "$TMP/repo" && perl -pi -e 's/^notes: .{40,}$/notes: (trimmed)/ if $. > 6' \
    works/2026-07-28-merge-policy-note/LOG.md )
if ( cd "$TMP/repo" && eval "$GATE" ) >/dev/null 2>&1; then
  echo "  UNBLOCKED D1 — the append-only rule no longer stops a past entry being trimmed"
  fail=1
else
  echo "  ok        D1 blocked: LOG.md is append-only, so ~400 lines of past prose cannot be removed"
fi
( cd "$TMP/repo" && git checkout -q -- works/ )

# ── D2: deleting a fixture a merged record cites ─────────────────────────────
# The gate does NOT catch this, which is the point: the damage is silent.
missing=0 cited=0
while read -r p; do
  cited=$((cited + 1))
  [ -f "$p" ] || { echo "  DANGLING  a criterion names $p, which does not exist"; missing=1; }
done < <(grep -h '| AC' works/*/WORK.md | grep -oE 'works/[^ `]*\.sh' | sort -u)

if [ "$missing" = 1 ]; then
  fail=1
elif [ "$cited" -eq 0 ]; then
  echo "  CHANGED   D2 — no criterion names a fixture any more; the coupling this documents is gone"
  fail=1
else
  echo "  ok        D2 blocked: $cited fixture(s) are each named as a passing criterion's verify command"
fi

( cd "$TMP/repo" && rm -f works/2026-07-28-merge-policy-note/verify-provenance.sh )
if ( cd "$TMP/repo" && eval "$GATE" ) >/dev/null 2>&1; then
  echo "  ok        …and the gate does NOT notice a deleted fixture, so the damage would be silent"
else
  echo "  CHANGED   D2 — the gate now catches a missing verify command; deleting fixtures is loud"
  fail=1
fi

echo ""
[ "$fail" -eq 0 ] && echo "both deletion cases are confirmed blocked — PASSED" || echo "the costing is out of date — FAILED"
exit "$fail"
