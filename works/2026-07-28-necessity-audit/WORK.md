---
id: 2026-07-28-necessity-audit
status: done
size: MICRO
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T13:20:00Z
baseline_hash: 15cc7d07a8f7e78b
approval:
  required: false
  granted_by:
  granted_at:
# Recording findings, not acting on them. One section appended to one document.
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

An adversarial necessity audit asked whether everything this fork adds on top of
upstream is strictly necessary. It produced a ranked set of deletion cases and
one factual correction. Acting on them is separate work; **losing them is the
risk right now**, because they exist only in a conversation and the repository
has no record that the question was ever asked.

BACKLOG.md is where this fork keeps what it knows and has not fixed. The audit's
output belongs there for the same reason every other finding does: deferred work
that lives only in a reviewer's head is indistinguishable from work nobody noticed.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | The findings are in BACKLOG.md, and links, freshness and drift still pass | `node skills/goal-to-pr-execution/scripts/check-docs.js` | pass | 1 |

## Rollback

`git revert`. One section of one document; nothing reads it but a person.
