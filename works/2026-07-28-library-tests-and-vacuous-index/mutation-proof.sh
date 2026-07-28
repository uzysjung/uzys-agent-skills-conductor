#!/usr/bin/env bash
# A test that cannot fail proves nothing, and it looks exactly like one that can.
#
# The previous work shipped two assertions that checked the *shape* of a value
# instead of the thing it stood for; both passed for months of a single
# afternoon and would have passed forever. The cure was to break the code on
# purpose and confirm the test noticed. This is that check, kept.
#
# For each rule the new tests guard: copy the library and its test into a scratch
# tree, break exactly that rule, and require the test to fail. Then require the
# unmutated tree to pass, so a failure here means the mutation bit rather than
# the harness being broken.
#
# Nothing is written outside the scratch directory — the repository is only ever
# read from.
#
# Run from the repository root. Exit 0 = every rule is load-bearing.

set -uo pipefail

[ -f skills/goal-to-pr-execution/scripts/lib/doc-governance.js ] || {
  echo "run this from the root of the repository that contains skills/goal-to-pr-execution/"
  exit 1
}

for v in $(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p'); do unset "$v"; done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

SKILL_SCRIPTS='skills/goal-to-pr-execution/scripts'
WORK_DIR='works/2026-07-28-library-tests-and-vacuous-index'

build_tree() {
  local dest="$1"
  rm -rf "$dest"
  mkdir -p "$dest/$SKILL_SCRIPTS/lib" \
           "$dest/skills/goal-to-pr-execution/templates" \
           "$dest/scripts/conductor/lib" \
           "$dest/$WORK_DIR"
  cp "$SKILL_SCRIPTS/lib/doc-governance.js"        "$dest/$SKILL_SCRIPTS/lib/"
  cp "$SKILL_SCRIPTS/doc-governance-test.js"       "$dest/$SKILL_SCRIPTS/"
  cp "$SKILL_SCRIPTS/check-docs.js"                "$dest/$SKILL_SCRIPTS/"
  cp skills/goal-to-pr-execution/templates/doc-governance.json \
     "$dest/skills/goal-to-pr-execution/templates/"
  cp scripts/conductor/lib/support-matrix.js       "$dest/scripts/conductor/lib/"
  cp scripts/conductor/support-matrix-test.js      "$dest/scripts/conductor/"
  cp "$WORK_DIR/verify-vacuous-index.sh"           "$dest/$WORK_DIR/"
  cp "$WORK_DIR/verify-dirty-anchor-warning.sh"    "$dest/$WORK_DIR/"
}

DOC_TEST="node --test $SKILL_SCRIPTS/doc-governance-test.js"
MATRIX_TEST="node --test scripts/conductor/support-matrix-test.js"
VACUOUS="bash $WORK_DIR/verify-vacuous-index.sh"
DIRTY="bash $WORK_DIR/verify-dirty-anchor-warning.sh"

fail=0

# ── The harness itself must be green before any mutation means anything ──────
build_tree "$TMP/baseline"
BASE_OUT="$( (cd "$TMP/baseline" && eval "$DOC_TEST" && eval "$MATRIX_TEST" && eval "$VACUOUS" && eval "$DIRTY") 2>&1 )"
if [ $? -ne 0 ]; then
  echo "  BROKEN    the unmutated copy does not pass — every result below would be meaningless"
  echo "$BASE_OUT" | tail -20 | sed 's/^/            /'
  exit 1
fi
echo "  ok        baseline: the unmutated copy passes"

# ── Each mutation must be noticed ────────────────────────────────────────────
# mutate <label> <file> <perl-expression> <command...>
mutate() {
  local label="$1" file="$2" expr="$3"; shift 3

  build_tree "$TMP/work"
  local target="$TMP/work/$file"

  cp "$target" "$TMP/before.js"
  perl -pi -e "$expr" "$target"
  if cmp -s "$TMP/before.js" "$target"; then
    echo "  BROKEN    $label — the mutation matched nothing, so it proved nothing"
    echo "            (the code it was written against has moved: $expr)"
    fail=1
    return
  fi

  local out code
  out="$( (cd "$TMP/work" && for c in "$@"; do eval "$c" || exit 1; done) 2>&1 )"
  code=$?

  if [ "$code" -eq 0 ]; then
    echo "  SURVIVED  $label — the rule was broken and every check still passed"
    fail=1
  else
    echo "  ok        $label"
  fi
}

mutate 'the index rule no longer stands down when nothing is governed (B12 reverted)' \
  "$SKILL_SCRIPTS/lib/doc-governance.js" \
  's/required\.length === 0/false/' \
  "$DOC_TEST" "$VACUOUS"

mutate 'the porcelain output is trimmed again before its paths are read' \
  "$SKILL_SCRIPTS/check-docs.js" \
  's/\{ trim: false \}/{ trim: true }/' \
  "$DIRTY"

mutate 'the porcelain parser trims each line before slicing the status field off' \
  "$SKILL_SCRIPTS/lib/doc-governance.js" \
  's/const entry = line\.slice\(3\)\.trim\(\);/const entry = line.trim().slice(3).trim();/' \
  "$DOC_TEST"

mutate 'verified_at_sha stops being a required field' \
  "$SKILL_SCRIPTS/lib/doc-governance.js" \
  "s/, 'verified_at_sha'//" \
  "$DOC_TEST"

mutate 'a document may anchor at another governed document again' \
  "$SKILL_SCRIPTS/lib/doc-governance.js" \
  's/isGovernedDoc && isGovernedDoc\(anchor\)/false/' \
  "$DOC_TEST"

mutate 'drift stops failing the build' \
  "$SKILL_SCRIPTS/lib/doc-governance.js" \
  's/d\.stale\.length > 0/false/' \
  "$DOC_TEST"

mutate 'the oversize policy stops distinguishing fork-owned from upstream files' \
  "$SKILL_SCRIPTS/lib/doc-governance.js" \
  's/if \(forkOwned\) errors\.push\(message\);/errors.push(message);/' \
  "$DOC_TEST"

mutate 'an inherited agent may claim VERIFIED' \
  'scripts/conductor/lib/support-matrix.js' \
  "s/cell\.status !== 'UNSUPPORTED' && cell\.status !== 'NOT_TESTED'/false/" \
  "$MATRIX_TEST"

mutate 'evidence no longer has to be long enough to name anything' \
  'scripts/conductor/lib/support-matrix.js' \
  's/ev\.length < 12/false/' \
  "$MATRIX_TEST"

mutate 'a missing cell for an official agent becomes acceptable' \
  'scripts/conductor/lib/support-matrix.js' \
  's/if \(!cells\[agent\]\) \{/if (false) {/' \
  "$MATRIX_TEST"

mutate 'a capability renders a blank cell instead of NOT_TESTED' \
  'scripts/conductor/lib/support-matrix.js' \
  "s/\|\| \{\}\)\.status \|\| 'NOT_TESTED'/|| {}).status || ''/" \
  "$MATRIX_TEST"

echo ""
if [ "$fail" -eq 0 ]; then
  echo "every mutated rule was caught — the tests are load-bearing — PASSED"
else
  echo "at least one rule can be broken without any test noticing — FAILED"
fi
exit "$fail"
