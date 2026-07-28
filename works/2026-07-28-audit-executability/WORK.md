---
id: 2026-07-28-audit-executability
status: done
size: MICRO
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T15:10:00Z
baseline_hash: b1ff01c3013ec617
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

The necessity audit's seven deletion cases were recorded without anyone checking
whether they could be carried out. Four cannot, and one of those is the largest:

- **D1 (~400 lines)** is forbidden by this repository's own append-only rule.
  Trimming a `notes:` line on a past log entry fails `validate-work-records.js`.
- **D2 (302)** would orphan four merged records: every fixture under `works/` is
  named as the verify command of exactly one acceptance criterion, so deleting
  one leaves a criterion marked `pass` pointing at a command nobody can run.
- **D3 (210)** and **D5 (150)** remove machinery on the argument that it has never
  fired, from five records — too little evidence, and D5 removes rules built and
  tested days ago.

So the executable total is **~468 lines, not 1,950**. Recording that before acting
on any of it, because a deletion list nobody has costed is how the next person
starts the same four dead ends.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | The costing is in BACKLOG.md beside the cases, and the documentation gate passes | `node skills/goal-to-pr-execution/scripts/check-docs.js` | pass | 1 |
| AC2 | The two blocking rules are demonstrated, not asserted | `bash works/2026-07-28-audit-executability/verify-blocked-deletions.sh` | pass | 1 |

## Rollback

`git revert`. One table in one document.
