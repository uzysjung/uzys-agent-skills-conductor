# ADR-0002 — Work size is derived from a ten-dimension risk vector, not from diff size

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node --test skills/goal-to-pr-execution/scripts/work-record-test.js
verified_at_sha: c280583
anchors:
  - skills/goal-to-pr-execution/scripts/lib/work-record.js
  - skills/goal-to-pr-execution/scripts/work-record-test.js
-->

**Status:** Accepted · 2026-07-28

## Context

Conductor routes work down one of three paths — MICRO, STANDARD, LARGE — so that a typo does not pay for a specification and a migration does not skip one. The routing decision has to be made *before* the work starts, has to be reproducible, and has to be auditable by someone who was not there.

The obvious inputs are the ones a tool can measure directly: number of files touched, lines changed, number of modules. All of them measure effort. None of them measures consequence, and consequence is the only thing the human-approval gate exists to protect.

The counterexample is not hypothetical. Raising a refund authorization ceiling is one line. Renaming a private helper across forty files is forty files. Only the first can lose money.

## Decision

Size is **derived**, never declared, from ten dimensions each scored 0, 1, or 2:

`change_surface` · `reversibility` · `data_loss` · `security` · `external_contract` · `deployment` · `testability` · `requirements_uncertainty` · `blast_radius` · `cross_capability`

Derivation order:

1. Any of `reversibility`, `data_loss`, `security`, `external_contract`, `deployment`, `cross_capability` at 2 → **LARGE**
2. Any dimension at 2 and total ≥ 12 → **LARGE**
3. Total ≤ 3, nothing at 2, `requirements_uncertainty` = 0 → **MICRO**
4. Otherwise → **STANDARD**

The first five escalating dimensions also set **HIGH-RISK**, which requires a recorded human approval before execution.

`validate-work-records.js` recomputes the class and **errors when the declared size disagrees** with the vector. An author cannot write `size: MICRO` over a vector that says LARGE.

## Alternatives considered

**A weighted sum with a threshold.** Simpler to explain and to tune. Rejected on a concrete failure: a change with `security: 2` and every other dimension 0 sums to 2, which any sane threshold classifies as trivial. Averaging is precisely the mechanism by which a dangerous change gets waved through, so rule 1 exists to defeat it. `work-record-test.js` asserts this by name.

**Let the agent judge the size in prose.** Cheapest, and how most agent workflows do it. Rejected because it is unauditable and unstable: the same change classifies differently across runs, and there is nothing for a reviewer to disagree with.

**Diff-size heuristics (files touched, lines changed).** Rejected as above — measures effort, not consequence.

**Fewer dimensions (three or four).** Tempting, and would reduce form-filling. Rejected because the dimensions that collapse are the escalating ones, and those are exactly the ones carrying the gate. The cost is bounded: ten small integers, and MICRO records skip the prose sections instead.

## Rejected

- Weighted sum with a single threshold.
- Agent-judged size.
- Diff-size heuristics.

## Consequences

Positive: classification is reproducible and reviewable. A reviewer can disagree with `security: 1` — a concrete, arguable claim — rather than with "this felt medium-sized".

Positive: the HIGH-RISK gate cannot be averaged away. This is the property that keeps "autonomous" from meaning "unsupervised".

Negative: ten scores is real friction on genuinely trivial work. Mitigated by making MICRO's *prose* requirements small — three sections instead of nine — while keeping the vector, because the vector is what proves the work is trivial. Skipping it means guessing.

Negative: the scores are self-assessed. The validator checks internal consistency, not honesty. A deliberately dishonest vector passes. This is accepted: the record is committed and reviewable, so dishonesty is visible in review rather than prevented at write time.

## Migration implications

None — no prior classification scheme existed. Records created before this ADR do not exist.

## Upstream synchronization implications

None. The rules live entirely in `skills/goal-to-pr-execution/scripts/lib/work-record.js`, a fork-owned file with no upstream counterpart. Upstream has no notion of work size, so there is nothing to conflict with, and nothing upstream can change that alters this derivation.
