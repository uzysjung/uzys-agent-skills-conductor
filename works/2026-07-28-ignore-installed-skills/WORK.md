---
id: 2026-07-28-ignore-installed-skills
status: done
size: MICRO
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T14:30:00Z
baseline_hash: ad79290f83639ac0
approval:
  required: false
  granted_by:
  granted_at:
risk:
  change_surface: 0
  reversibility: 0
  data_loss: 0
  security: 0
  external_contract: 0
  deployment: 0
  testability: 0
  requirements_uncertainty: 0
  blast_radius: 0
  cross_capability: 0
---

## Intent

Installing a skill with the skills CLI writes `.agents/skills/`, `.claude/skills/`
and `skills-lock.json`. None is ignored, so `git add -A` commits a second copy of
code that already lives in the repository — verified: 13 files, 11 of them
byte-identical to `skills/goal-to-pr-execution/`. Install someone else's pack and
it is their whole tree instead.

The documentation gate has the matching gap. It walked the install (105 files
became 108), so a project would link-check documents it did not write and cannot
fix. The starter config this repository ships to adopters already excludes those
paths, with a comment explaining why; the config this repository uses for itself
does not.

Exclude `.agents/skills/` and `.claude/skills/`, not `.agents/` and `.claude/`
wholesale — the first attempt did the latter and silently dropped upstream's own
eight `.claude/commands/*.md` from the link check.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | An install leaves the working tree clean, and the gate checks the same files it did before | `bash works/2026-07-28-ignore-installed-skills/verify-install-is-invisible.sh` | pass | 1 |
| AC2 | Documentation links, size, freshness and drift still pass | `node skills/goal-to-pr-execution/scripts/check-docs.js` | pass | 1 |

## Rollback

`git revert`. Three lines in `.gitignore` and two in one config file.
