#!/usr/bin/env bash
# BACKLOG B12, end to end, in the situation it was found in.
#
# The unit tests pin checkIndex() as a rule. This pins the rule as a *build
# outcome*, in a scratch repository that adopted the gate exactly the way the
# tool tells people to — because B12 was not found by reading the rule, it was
# found by following the printed instruction into a project with no docs/
# directory and watching the build go red for a check that had nothing to check.
#
# Three states, in order, so the fix is shown to be conditional rather than a
# rule that was deleted:
#
#   A  nothing governed, index absent          -> PASS  (the guarantee is vacuous)
#   B  one governed document, index absent     -> FAIL  (the guarantee has a subject)
#   C  one governed document, index present    -> PASS
#
# Run from the repository root. Exit 0 = all three behaved; 1 = at least one did not.

set -uo pipefail

GATE="$PWD/skills/goal-to-pr-execution/scripts/check-docs.js"
TEMPLATE="$PWD/skills/goal-to-pr-execution/templates/doc-governance.json"
[ -f "$GATE" ] && [ -f "$TEMPLATE" ] || {
  echo "run this from the root of the repository that contains skills/goal-to-pr-execution/"
  exit 1
}

# The scratch repository must not inherit this one's git state. Anything left in
# GIT_DIR / GIT_WORK_TREE / GIT_INDEX_FILE would silently redirect every command
# below at the caller's checkout.
for v in $(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p'); do unset "$v"; done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

git -C "$TMP" init -q
git -C "$TMP" config user.name  'conductor-fixture'
git -C "$TMP" config user.email 'conductor@example.invalid'

fail=0

# ── The project a newcomer actually has ──────────────────────────────────────
# The shipped starter config, changed in exactly one field: indexPath set before
# an index exists. That is the adopter B12 describes — the field is documented
# as something you set "once you have an index to enforce", and setting it early
# must not be a trap.
mkdir -p "$TMP/conductor"
sed 's|"indexPath": null|"indexPath": "docs/INDEX.md"|' "$TEMPLATE" > "$TMP/conductor/doc-governance.json"
grep -q '"indexPath": "docs/INDEX.md"' "$TMP/conductor/doc-governance.json" || {
  echo "  SETUP FAILED  the starter template no longer carries an indexPath field to override"
  exit 1
}

printf '# Scratch project\n\nNothing governed yet.\n' > "$TMP/README.md"
git -C "$TMP" add -A
git -C "$TMP" commit -qm 'adopt the documentation gate'
BASE_SHA="$(git -C "$TMP" rev-parse --short HEAD)"

run_gate() {
  OUT="$(node "$GATE" --root "$TMP" 2>&1)"
  CODE=$?
}

expect() {
  local label="$1" want_code="$2" want_text="$3"
  if [ "$CODE" != "$want_code" ]; then
    echo "  FAILED    $label — expected exit $want_code, got $CODE"
    echo "$OUT" | sed 's/^/            /'
    fail=1
  elif ! printf '%s' "$OUT" | grep -qF "$want_text"; then
    echo "  FAILED    $label — exit $CODE was right but the report never said \"$want_text\""
    echo "$OUT" | sed 's/^/            /'
    fail=1
  else
    echo "  ok        $label"
  fi
}

# ── A: nothing governed ──────────────────────────────────────────────────────
run_gate
expect 'A  nothing governed, index absent  -> passes, and says the check stood down' \
       0 'index check skipped'

# ── B: one governed document, still no index ─────────────────────────────────
mkdir -p "$TMP/src" "$TMP/docs"
printf 'module.exports = 1;\n' > "$TMP/src/thing.js"
cat > "$TMP/docs/thing.md" <<DOC
# Thing

<!-- conductor:doc
owner: someone
last_verified: 2026-07-28
verified_by: node -e "process.exit(0)"
verified_at_sha: ${BASE_SHA}
anchors:
  - src/thing.js
-->

What the thing does.
DOC
git -C "$TMP" add -A
git -C "$TMP" commit -qm 'govern one document'

run_gate
expect 'B  one governed document, index absent  -> fails, naming what lost its route' \
       1 'index is missing'

# ── C: the index exists and lists it ─────────────────────────────────────────
cat > "$TMP/docs/INDEX.md" <<DOC
# Documentation index

<!-- conductor:doc
owner: someone
last_verified: 2026-07-28
verified_by: node -e "process.exit(0)"
verified_at_sha: ${BASE_SHA}
anchors:
  - src/thing.js
-->

- [Thing](./thing.md)
DOC
git -C "$TMP" add -A
git -C "$TMP" commit -qm 'add the index'

run_gate
# "— PASSED" and not "PASSED": the bare word also matches "PASSED WITH
# WARNINGS", so a future change that introduced a warning here would slip by.
expect 'C  one governed document, index present -> passes cleanly' \
       0 '0 error(s), 0 warning(s) — PASSED'

echo ""
if [ "$fail" -eq 0 ]; then
  echo "the index rule stands down only where it has nothing to check — PASSED"
else
  echo "the index rule did not behave as specified — FAILED"
fi
exit "$fail"
