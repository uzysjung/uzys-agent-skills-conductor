---
id: 2026-07-28-merge-policy-note
status: done
size: MICRO
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T05:33:00Z
baseline_hash: 30a586cda1de10a1
approval:
  required: false
  granted_by:
  granted_at:
# Every dimension 0. Two paragraphs added to one operating manual: nothing to
# undo, nothing to lose, no interface, no deployment, no ambiguity about what
# is wanted. If MICRO does not fit this, it fits nothing.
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

Eleven governed documents record a `verified_at_sha` as their verification
provenance. Squash-merging a pull request here erases every one of those commits,
so the provenance breaks silently — no gate detects it, because `verified_at_sha`
resolving to nothing is a warning about a shallow clone, not an error. That trap
was navigated once by choosing a merge commit deliberately; the reasoning lives
only in a commit message, where nobody will look before merging. Write it into
the operating manual, together with the repository setting that now deletes head
branches automatically.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | The manual states the merge policy, and links, freshness and drift all still pass | `node skills/goal-to-pr-execution/scripts/check-docs.js` | pass | 1 |
| AC2 | Every SHA cited as provenance still resolves on the default branch | `bash works/2026-07-28-merge-policy-note/verify-provenance.sh` | pass | 1 |

## Rollback

`git revert` the commit. Two paragraphs of prose in one document and a stamp on
its freshness block; nothing else in the repository reads them.
