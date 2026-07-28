# Execution log — 2026-07-28-ignore-installed-skills

<!--
  APPEND ONLY. Never edit or delete an entry.
-->

## 2026-07-28T14:25:00Z — E1 — intake — -
command: `npx skills@latest add uzysjung/uzys-agent-skills-conductor --skill goal-to-pr-execution -y`
exit: 0
result: INFO
notes: Installed this repository's own skill into this repository, to find out what an adopter meets. The install works — 11 files, gates run from the copy and target the host. Two gaps showed up in the host rather than in the skill.

## 2026-07-28T14:28:00Z — E2 — build — -
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: FAIL
notes: First attempt excluded `.agents/` and `.claude/` wholesale, copying the starter template's list. File count fell from 105 to 96 — it had dropped upstream's eight `.claude/commands/*.md` from the link check, which nothing asked for. Narrowed to `.agents/skills/` and `.claude/skills/`; back to 105.

## 2026-07-28T14:40:00Z — E3 — build — -
command: `bash works/2026-07-28-ignore-installed-skills/verify-install-is-invisible.sh`
exit: 0
result: PASS
notes: Simulates an install rather than performing one — same three paths, no network — and asserts git status is unchanged, the gate's file count is unchanged, and a deliberately dangling link inside the probe skill does not fail this project's build. Proven to bite: reverting the .gitignore lines fails 2 checks, reverting the config exclusion fails 3.

## 2026-07-28T14:44:00Z — E4 — verify — AC1
command: `bash works/2026-07-28-ignore-installed-skills/verify-install-is-invisible.sh`
exit: 0
result: PASS
notes: 3/3.

## 2026-07-28T14:44:10Z — E5 — verify — AC2
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: PASS
notes: 105 files, 11 governed — the same count as before the install existed.
