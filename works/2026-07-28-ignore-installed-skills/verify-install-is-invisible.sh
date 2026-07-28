#!/usr/bin/env bash
# Installing a skill must leave this repository's own state untouched.
#
# Two ways it did not, before this change. `git add -A` would have committed a
# second copy of code that already lives here, and the documentation gate walked
# the installed files — link-checking documents the project did not write.
#
# Run from the repository root. Exit 0 = an install is invisible to both.

set -uo pipefail

[ -f skills/goal-to-pr-execution/scripts/check-docs.js ] || {
  echo "run this from the root of the repository that contains skills/goal-to-pr-execution/"; exit 1; }

fail=0
count() { node skills/goal-to-pr-execution/scripts/check-docs.js 2>/dev/null | grep -oE '^[0-9]+ markdown' | grep -oE '^[0-9]+'; }

BEFORE_FILES="$(count)"
BEFORE_STATUS="$(git status --porcelain | wc -l | tr -d ' ')"

# Simulate an install rather than performing one: same paths, no network.
mkdir -p .agents/skills/probe-skill .claude/skills
printf -- '---\nname: probe-skill\ndescription: scratch\n---\n\n# Probe\n\n[dangling](./nowhere.md)\n' \
  > .agents/skills/probe-skill/SKILL.md
ln -sfn ../../.agents/skills/probe-skill .claude/skills/probe-skill
printf '{"version":1,"skills":{}}\n' > skills-lock.json
cleanup() { rm -rf .agents/skills/probe-skill .claude/skills/probe-skill skills-lock.json; }
trap cleanup EXIT

AFTER_FILES="$(count)"
AFTER_STATUS="$(git status --porcelain | wc -l | tr -d ' ')"

if [ "$AFTER_STATUS" != "$BEFORE_STATUS" ]; then
  echo "  FAILED    an install shows up in git status ($BEFORE_STATUS -> $AFTER_STATUS entries)"
  git status --porcelain | grep -E '\.agents|\.claude/skills|skills-lock' | sed 's/^/            /'
  fail=1
else
  echo "  ok        an install is invisible to git"
fi

if [ "$AFTER_FILES" != "$BEFORE_FILES" ]; then
  echo "  FAILED    the documentation gate walked the install ($BEFORE_FILES -> $AFTER_FILES files)"
  fail=1
else
  echo "  ok        the documentation gate checks the same $BEFORE_FILES files it did before"
fi

# The probe SKILL.md carries a dangling link on purpose: if the gate were still
# walking installed skills, this would be an error, not just a larger count.
if ! node skills/goal-to-pr-execution/scripts/check-docs.js >/dev/null 2>&1; then
  echo "  FAILED    a broken link inside an installed skill failed this project's build"
  fail=1
else
  echo "  ok        someone else's broken link does not fail this project's build"
fi

echo ""
[ "$fail" -eq 0 ] && echo "installing a skill changes nothing here — PASSED" || echo "FAILED"
exit "$fail"
