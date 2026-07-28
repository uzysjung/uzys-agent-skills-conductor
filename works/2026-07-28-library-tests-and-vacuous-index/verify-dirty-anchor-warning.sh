#!/usr/bin/env bash
# The dirty-anchor warning must fire for the *first* file git reports, not only
# for the rest of them.
#
# `git status --porcelain` prefixes every entry with a two-character status
# field, so an unstaged modification arrives as " M path". check-docs.js reads
# paths at offset 3 — correct — but its git helper trimmed the whole output
# first, which strips the leading space of entry one only. That entry then
# parsed from the wrong offset: " M .github/workflows/…" was read as
# "github/workflows/…", matched no anchor, and its warning was silently
# dropped. Every other entry was unaffected, which is why the gate looked like
# it worked. A run whose leading entry is *staged* loses nothing, and neither
# does any CI run, since CI checks out a clean tree — so this was a defect
# nothing but a local run could ever have shown.
#
# That warning is the one that says "committing the anchors without re-stamping
# turns this into a failure" — so the file it was dropped for is exactly the file
# whose next commit fails CI with no prior notice. It was found while checking
# why ADR-0001 stayed quiet about an anchor it names that was plainly modified.
#
# The scratch repository below has exactly one dirty file, and it is unstaged,
# so that file *is* entry one and the bug reproduces with nothing in the way.
#
# Run from the repository root. Exit 0 = the warning fired.

set -uo pipefail

GATE="$PWD/skills/goal-to-pr-execution/scripts/check-docs.js"
[ -f "$GATE" ] || { echo "run this from the root of the repository that contains skills/goal-to-pr-execution/"; exit 1; }

for v in $(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p'); do unset "$v"; done

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

git -C "$TMP" init -q
git -C "$TMP" config user.name  'conductor-fixture'
git -C "$TMP" config user.email 'conductor@example.invalid'

mkdir -p "$TMP/conductor" "$TMP/docs" "$TMP/src"
cat > "$TMP/conductor/doc-governance.json" <<'CFG'
{
  "maxLines": 500,
  "governed": ["docs/"],
  "forkOwned": ["docs/"],
  "linkCheckExclude": ["node_modules/", ".git/"],
  "indexPath": null
}
CFG
printf 'module.exports = 1;\n' > "$TMP/src/thing.js"
printf '# Placeholder\n' > "$TMP/docs/thing.md"
git -C "$TMP" add -A
git -C "$TMP" commit -qm 'initial'
BASE_SHA="$(git -C "$TMP" rev-parse --short HEAD)"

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
git -C "$TMP" commit -qm 'govern the document'

# The only dirty file in the repository, and therefore line one of the porcelain
# output — the position the parser used to lose.
printf 'module.exports = 2;\n' > "$TMP/src/thing.js"

FIRST="$(git -C "$TMP" status --porcelain=v1 -uall | head -1)"
case "$FIRST" in
  ' M src/thing.js') ;;
  *) echo "  SETUP FAILED  expected ' M src/thing.js' as porcelain line one, got: '$FIRST'"; exit 1 ;;
esac

OUT="$(node "$GATE" --root "$TMP" 2>&1)"
CODE=$?

fail=0
if [ "$CODE" != 0 ]; then
  echo "  FAILED    the gate errored where only a warning was due (exit $CODE)"
  fail=1
elif ! printf '%s' "$OUT" | grep -q 'uncommitted edits'; then
  echo "  FAILED    the anchor is modified and is porcelain line one, and no warning was raised"
  echo "$OUT" | sed 's/^/            /'
  fail=1
else
  echo "  ok        the dirty-anchor warning fires for the first file git reports"
fi

echo ""
if [ "$fail" -eq 0 ]; then
  echo "porcelain line one is parsed like every other line — PASSED"
else
  echo "the first dirty file is still being dropped — FAILED"
fi
exit "$fail"
