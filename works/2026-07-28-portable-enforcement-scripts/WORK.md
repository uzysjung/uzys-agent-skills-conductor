---
id: 2026-07-28-portable-enforcement-scripts
status: ready
size: STANDARD
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T04:34:00Z
baseline_hash: 84cdc74fa9c85abf
approval:
  required: false
  granted_by:
  granted_at:
# Scoring notes, so a reviewer can disagree with the numbers rather than guess at them:
#   change_surface 2  — five scripts move, two CI workflows, nine documents, one config
#   external_contract 1 — the documented command paths change, but they exist only on an
#                       unmerged draft pull request. No release, no publish, no consumer.
#                       Were these paths already shipped this would be 2, and LARGE.
#   deployment 1      — two workflow files change which paths they invoke
#   blast_radius 1    — a path typo silently disables a gate rather than failing loudly
#   cross_capability 0 — one capability: make the gates travel with the skill
risk:
  change_surface: 2
  reversibility: 0
  data_loss: 0
  security: 0
  external_contract: 1
  deployment: 1
  testability: 0
  requirements_uncertainty: 0
  blast_radius: 1
  cross_capability: 0
---

## Intent

The skill documents its own gates and then tells the reader it cannot run them: install
`goal-to-pr-execution` with the skills CLI and you get the workflow prose but none of the
scripts that make it checkable, because the CLI copies `skills/<name>/` and nothing else.
That reduces the skill to advice for every installation path except cloning this
repository. Move the enforcement that belongs to the skill inside the skill directory, so
an install carries the guarantees rather than a description of them.

## In scope

- Relocate the work-record and documentation-lifecycle enforcement into
  `skills/goal-to-pr-execution/scripts/`, keeping each CLI beside the library it wraps.
- Relocate the work-record and log templates the skill instructs the reader to copy from.
- Repoint every live reference: both CI workflows, the skill, and the Conductor documents.
- Add a portability test that fails if a future change breaks the install-and-run path.
- Record the decision, and the retained-path split, in an ADR.

## Out of scope

- `check-support-claims.js` and `lib/support-matrix.js`. They validate this fork's claims
  about four named agents against `conductor/support-matrix.json`. A project that installs
  the skill has no such file and no such claims, so shipping them would be dead weight.
- Backlog items B1–B10. B9 in particular (unit tests for the two untested libraries) is a
  separate capability and stays where it is.
- Any change to what the gates check. This moves code; it does not alter a rule.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | Every work-record invariant still holds at the new path | `node --test skills/goal-to-pr-execution/scripts/work-record-test.js` | pending | 0 |
| AC2 | Work records validate when the validator is run from inside the skill | `node skills/goal-to-pr-execution/scripts/validate-work-records.js` | pending | 0 |
| AC3 | Links, size, freshness, and anchors pass — every relocated anchor resolves | `node skills/goal-to-pr-execution/scripts/check-docs.js` | pending | 0 |
| AC4 | The retained support-claim gate is unaffected by the split | `node scripts/conductor/check-support-claims.js` | pending | 0 |
| AC5 | No live reference points at a moved script's old path | `grep -rn --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=works -e scripts/conductor/validate-work-records -e scripts/conductor/check-docs -e scripts/conductor/work-record-test -e scripts/conductor/lib/ . ; test $? -eq 1` | pending | 0 |
| AC6 | Upstream's skill validator accepts the enlarged skill directory | `node scripts/validate-skills.js` | pending | 0 |
| AC7 | Routing does not regress below the floor | `node scripts/run-evals.js --min-rank1 80` | pending | 0 |
| AC8 | A skills-CLI install carries the scripts and the gates run there | `node --test skills/goal-to-pr-execution/scripts/portability-test.js` | pending | 0 |

## Affected documentation

| document | status | note |
|---|---|---|
| skills/goal-to-pr-execution/SKILL.md | pending | commands, and the disclosure note now describes the opposite situation |
| conductor/INDEX.md | pending | anchors, gate commands, machine-readable sources |
| conductor/ARCHITECTURE.md | pending | anchors, layer diagram, ownership table, gate commands |
| conductor/GAP-ANALYSIS.md | pending | the relocation hypothesis becomes a fact with evidence |
| conductor/BACKLOG.md | pending | the accepted limitation this work closes |
| conductor/UPSTREAM-SYNC.md | pending | manual gate commands and the ownership table |
| conductor/doc-governance.json | pending | forkOwned and governedExempt paths |
| conductor/decisions/ADR-0001-enforcement-in-scripts-not-hooks.md | pending | the enforcement directory it names |
| conductor/decisions/ADR-0002-risk-vector-classification.md | pending | anchors |
| conductor/decisions/ADR-0006-portable-enforcement.md | pending | new — the decision and the retained-path split |
| conductor/support-matrix.json | pending | evidence re-established at the new paths |
| .github/workflows/conductor-checks.yml | pending | gate invocation paths |
| .github/workflows/conductor-upstream-sync.yml | pending | gate invocation paths |
| works/2026-07-28-conductor-p0-foundation/ | not-needed | sealed history — it records the paths that were actually run then, and editing it would break the seal it exists to hold |
| README.md, CLAUDE.md, docs/ | not-needed | upstream-owned; none mentions a Conductor path |

## Rollback

`git revert` the commit. Every change is a file move plus a text edit — nothing is
consumed, generated, or published, so the revert restores the previous tree exactly.
An installation that already copied the skill keeps working: it holds its own copy.

## Scope changes

| date | what changed | why | approved by |
|---|---|---|---|
