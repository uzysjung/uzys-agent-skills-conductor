#!/usr/bin/env bash
# The support-claim gate passing over the READMEs proves nothing unless it would
# also fail over them.
#
# `check-support-claims.js` scans Conductor-owned prose for a support verb near
# the name of an agent this fork does not support. The READMEs were added to
# that scan in the same change that created them, precisely because they are the
# documents a stranger reads — the worst possible place for a claim nothing
# checks. This asserts the scan reaches them, by putting a false claim in each
# one and requiring the gate to fail and to name the file.
#
# Both files are copied aside and restored, and the gate is run with --root
# against a scratch tree rather than against this checkout, so nothing here is
# ever written to. Exit 0 = the gate reaches both READMEs.

set -uo pipefail

GATE="$PWD/scripts/conductor/check-support-claims.js"
[ -f "$GATE" ] || { echo "run this from the root of the repository that contains scripts/conductor/"; exit 1; }

for v in $(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p'); do unset "$v"; done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# A copy of everything the gate reads, so the real tree is untouched.
mkdir -p "$TMP/.github" "$TMP/conductor" "$TMP/scripts/conductor/lib" "$TMP/skills/goal-to-pr-execution"
cp -R conductor/. "$TMP/conductor/"
cp .github/README.md .github/README.ko.md "$TMP/.github/"
cp scripts/conductor/check-support-claims.js "$TMP/scripts/conductor/"
cp scripts/conductor/lib/support-matrix.js "$TMP/scripts/conductor/lib/"
cp skills/goal-to-pr-execution/SKILL.md "$TMP/skills/goal-to-pr-execution/"

fail=0

# Baseline: the copy must pass, or nothing below distinguishes a working scan
# from a broken tree.
if ! ( cd "$TMP" && node "$TMP/scripts/conductor/check-support-claims.js" ) >/dev/null 2>&1; then
  echo "  BROKEN    the unmodified copy does not pass — every result below would be meaningless"
  ( cd "$TMP" && node "$TMP/scripts/conductor/check-support-claims.js" ) 2>&1 | tail -10 | sed 's/^/            /'
  exit 1
fi
echo "  ok        baseline: the unmodified copy passes"

# An agent that is inherited from upstream and explicitly not supported here.
CLAIM='Conductor fully supports Cursor for every capability in this table.'

for f in .github/README.md .github/README.ko.md; do
  cp "$TMP/$f" "$TMP/keep.md"
  printf '\n%s\n' "$CLAIM" >> "$TMP/$f"

  OUT="$( cd "$TMP" && node "$TMP/scripts/conductor/check-support-claims.js" 2>&1 )"
  CODE=$?

  if [ "$CODE" = 0 ]; then
    echo "  FAILED    $f — a false support claim was added and the gate still passed"
    fail=1
  elif ! printf '%s' "$OUT" | grep -qF "$f"; then
    echo "  FAILED    $f — the gate failed but never named this file"
    printf '%s' "$OUT" | sed 's/^/            /'
    fail=1
  else
    echo "  ok        $f is scanned — a false claim in it fails the gate, by name"
  fi

  cp "$TMP/keep.md" "$TMP/$f"
done

echo ""
if [ "$fail" -eq 0 ]; then
  echo "the fork's front page is inside the support-claim gate — PASSED"
else
  echo "a support claim could be published unchecked — FAILED"
fi
exit "$fail"
