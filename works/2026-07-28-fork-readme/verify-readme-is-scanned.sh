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

# Each probe: expected exit · file · sentence.
#
# The claims are written in the language of the file they go into, which is the
# whole point. An earlier version of this fixture appended an ENGLISH claim to
# README.ko.md and passed — proving only that the file was in the scanned set,
# while a reader took it to mean the Korean document was guarded. It was not:
# the matcher looked for a support verb BEFORE the agent name, and Korean puts
# the verb last. The audit that found it is why the probes below are a table
# rather than one sentence, and why the disclaimers are here too — a gate that
# flags honest disclaimers gets worked around, which is the same failure as one
# that misses claims.
PROBES="
1|.github/README.md|Conductor fully supports Cursor for every capability in this table.
1|.github/README.md|Cursor is fully supported here.
1|.github/README.md|Tested on Windsurf as well.
0|.github/README.md|Conductor does not support Cursor.
0|.github/README.md|Cursor is not supported.
1|.github/README.ko.md|Conductor는 Cursor를 완전히 지원합니다.
1|.github/README.ko.md|Windsurf와 호환됩니다.
1|.github/README.ko.md|Copilot에서 검증되었습니다.
0|.github/README.ko.md|Conductor는 Cursor를 지원하지 않습니다.
0|.github/README.ko.md|Cursor는 미지원입니다.
"

printf '%s\n' "$PROBES" | while IFS='|' read -r want file sentence; do
  [ -n "${want:-}" ] || continue

  cp "$TMP/$file" "$TMP/keep.md"
  printf '\n%s\n' "$sentence" >> "$TMP/$file"

  OUT="$( cd "$TMP" && node "$TMP/scripts/conductor/check-support-claims.js" 2>&1 )"
  CODE=$?
  cp "$TMP/keep.md" "$TMP/$file"

  if [ "$want" = 1 ] && [ "$CODE" = 0 ]; then
    echo "  FAILED    a false claim was published unchecked: $sentence"
    echo "fail" >> "$TMP/failures"
  elif [ "$want" = 1 ] && ! printf '%s' "$OUT" | grep -qF "$file"; then
    echo "  FAILED    the gate fired but never named $file: $sentence"
    echo "fail" >> "$TMP/failures"
  elif [ "$want" = 0 ] && [ "$CODE" != 0 ]; then
    echo "  FAILED    an honest disclaimer was flagged as a claim: $sentence"
    echo "fail" >> "$TMP/failures"
  else
    [ "$want" = 1 ] && verb='caught' || verb='allowed'
    printf '  ok        %-7s %s\n' "$verb" "$sentence"
  fi
done

[ -f "$TMP/failures" ] && fail=1

echo ""
if [ "$fail" -eq 0 ]; then
  echo "the fork's front page is inside the support-claim gate — PASSED"
else
  echo "a support claim could be published unchecked — FAILED"
fi
exit "$fail"
