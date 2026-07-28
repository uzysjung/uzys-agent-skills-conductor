# Conductor architecture

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js && node --test scripts/conductor/support-matrix-test.js && node skills/goal-to-pr-execution/scripts/validate-work-records.js && node skills/goal-to-pr-execution/scripts/check-docs.js && node scripts/conductor/check-support-claims.js
verified_at_sha: bc9e83a
anchors:
  - skills/goal-to-pr-execution/scripts/lib/work-record.js
  - skills/goal-to-pr-execution/scripts/lib/doc-governance.js
  - skills/goal-to-pr-execution/scripts/doc-governance-test.js
  - scripts/conductor/lib/support-matrix.js
  - scripts/conductor/support-matrix-test.js
  - skills/goal-to-pr-execution/SKILL.md
  - conductor/support-matrix.json
-->

Conductor is a fork of [`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills) that adds autonomous goal-to-PR execution, size-adaptive workflow routing, and a documentation lifecycle that is enforced rather than requested.

This document states the decisions. Their rationale and the alternatives that lost are in [decisions/](decisions/).

## The problem this shape solves

The upstream catalogue is a set of 24 well-separated skills, one per phase of the lifecycle. It is missing three things, each verified absent rather than assumed:

1. **Nothing carries a goal across phases.** `/build auto` is the closest — it runs a whole plan without stopping between tasks — but it requires a pre-existing spec, never reaches a pull request, does not vary its process by risk, and has no bounded retry.
2. **Nothing decides how much process a change deserves.** Every workflow costs the same whether the change is a typo or a migration, so in practice the process is abandoned for small work.
3. **Nothing makes completion checkable by a third party.** A skill can instruct an agent to verify its work; nothing stops the agent from reporting success anyway.

## Four layers, with a hard boundary between them

```
┌─ Portable core ──────────────────────────────────────────────┐
│  skills/goal-to-pr-execution/SKILL.md                        │
│  Plain SKILL.md. name + description frontmatter only.        │
│  Every one of the four agents reads this identically.        │
└───────────────────────────┬──────────────────────────────────┘
                            │ references, never duplicates
┌───────────────────────────▼──────────────────────────────────┐
│  Deterministic enforcement — plain Node, no agent API,       │
│  same exit code everywhere. THIS is where guarantees live.   │
│                                                              │
│  skills/goal-to-pr-execution/scripts/  ships with the skill  │
│  scripts/conductor/                    governs this fork     │
└───────────────────────────┬──────────────────────────────────┘
                            │ operates on
┌───────────────────────────▼──────────────────────────────────┐
│  State — works/<id>/WORK.md (sealed) + LOG.md (append-only)   │
└──────────────────────────────────────────────────────────────┘

┌─ Generated artifacts ────────────────────────────────────────┐
│  conductor/SUPPORT-MATRIX.md ← conductor/support-matrix.json  │
│  Re-rendered and diffed in CI; drift fails the build.        │
└──────────────────────────────────────────────────────────────┘
```

The enforcement layer has two homes, split by one question: **would a project that installed only the skill need this file?** A work record is the skill's own artifact, so its validator ships inside `skills/goal-to-pr-execution/` and an install carries it. Conductor's claims about which of four agents it has actually tested mean nothing in someone else's repository, so that validator stays in `scripts/conductor/`. See [ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md).

The boundary that matters: **guarantees live in the enforcement layer, never in the prose layer.** A skill file is an instruction to a language model, and an instruction can be reasoned around. `node skills/goal-to-pr-execution/scripts/validate-work-records.js` exiting 1 cannot be reasoned around.

This is also why Conductor ships **no agent hooks**. Hooks are the obvious mechanism and the wrong one: the only hook this repository actually wires is `SessionStart`, it is bound to `CLAUDE_PLUGIN_ROOT`/`CLAUDE_PROJECT_DIR`, and a policy that binds one of four agents is not a policy. See [ADR-0001](decisions/ADR-0001-enforcement-in-scripts-not-hooks.md).

## Goal-to-PR state machine

```
S0 INTAKE ──→ S1 CLASSIFY ──→ S2 BASELINE ──→ S3 EXECUTE ──→ S4 VERIFY
                                   │                             │
                              [human gate]                  ┌── fail
                              LARGE / HIGH-RISK             ↓
                                                      S4R RETRY ≤3
                                                            │
        S8 REPORT ←── S7 PACKAGE ←── S6 DOCS ←── S5 REVIEW ←┘
```

Each state has a machine-checkable exit condition; the full table is in [the skill](../skills/goal-to-pr-execution/SKILL.md). The properties worth stating here:

- **S0 refuses unverifiable criteria.** A success criterion must name a runnable command. "The reviewer is satisfied" is rejected at intake, not discovered at the end.
- **S1 derives the size; it does not accept a declaration.** `validate-work-records.js` recomputes the class from the risk vector and errors when the declared size disagrees.
- **S2 seals the baseline, twice over.** A sha256 over the frozen block is recorded. Editing intent, scope, constraints, the risk vector, or a criterion's text breaks the seal. The recomputed hash catches an author who edited and forgot to re-freeze; comparing against the *previously committed* hash catches one who edited and re-froze, which is the case that matters. Moving the seal without adding a new Scope-changes row is an error.
- **S4 decides completion, and only from evidence.** A criterion is `pass` when `LOG.md` holds a verify entry for it with exit 0.
- **S4R is bounded at three attempts per criterion**, and each retry must cite the log entry that triggered it.

### Stop conditions

Neither "until it is perfect" nor "until the reviewer is satisfied" appears anywhere. The run ends on exactly one of: all criteria evidenced · retry budget spent · same failure signature twice · scope moved off the sealed baseline · human gate reached · a criterion that cannot be made runnable · budget exhausted.

## Size routing

Ten risk dimensions, each scored 0–2. Size is derived in this order:

1. Any of `reversibility`, `data_loss`, `security`, `external_contract`, `deployment`, `cross_capability` at 2 → **LARGE**
2. Any dimension at 2 and total ≥ 12 → **LARGE**
3. Total ≤ 3, nothing at 2, `requirements_uncertainty` 0 → **MICRO**
4. Otherwise → **STANDARD**

The first five of those escalating dimensions additionally mark the work **HIGH-RISK**, which forces a recorded human approval before S3.

Rule 1 is the load-bearing one. It means a pile of 1s can never average away a single 2 in a dangerous dimension: a one-line change to a permission check scores `security: 2`, total 2, and still classifies LARGE + HIGH-RISK. Without it, "autonomous" degrades into "approval-bypass". This is asserted by name in `skills/goal-to-pr-execution/scripts/work-record-test.js` — *a security-relevant change is LARGE and HIGH-RISK even when every other score is 0*.

Classification deliberately ignores file count and diff size. Those correlate with effort, not with consequence, and consequence is what the gate is for. See [ADR-0002](decisions/ADR-0002-risk-vector-classification.md).

## Specification and evidence are two files

`works/<YYYY-MM-DD>-<slug>/` holds:

| File | Nature | Rule |
|---|---|---|
| `WORK.md` | The agreement | Sealed at `in-progress`. Changes need a Scope-changes row and a re-seal, and the seal is compared against the committed one. |
| `LOG.md` | What happened | Append-only. The previously committed content must still be a prefix. |

Both history comparisons deliberately avoid reading `HEAD`. In CI the working tree *is* `HEAD` — `actions/checkout` makes them byte-identical — so a check written against `HEAD` compares a file to itself and passes unconditionally. The comparison target is instead: the `HEAD` version when the tree is dirty, and the commit *before* the last one to touch the file when it is clean. That holds both locally and in CI, and is exercised by a fixture that commits a rewritten log with a clean tree.

Keeping them apart is the point. A specification that quietly rewrites itself as work proceeds can never be violated, so it protects nothing; and a log that can be edited is a narrative, not evidence.

Neither file duplicates state that git or the test suite already holds. There is no status JSON, no task database, no cached test results. The one derived value stored is the baseline hash — a tamper seal, which by definition cannot be derived from the thing it seals.

Required sections scale with size: MICRO needs three, LARGE needs nine. A MICRO record is shorter, not weaker — it still needs runnable criteria and still logs exit codes.

## Documentation lifecycle

`skills/goal-to-pr-execution/scripts/check-docs.js` enforces, repository-wide:

- **Link integrity** — every relative markdown link resolves. Currently clean; the gate prints the count it checked, so this sentence does not have to carry a number that rots.
- **Size policy** — 500 lines, matching the limit `docs/skill-anatomy.md` already states but never enforced. Every existing file passes today, so the rule costs nothing to adopt and catches the next regression.

And for Conductor-owned documents, a `<!-- conductor:doc -->` block declaring `owner`, `last_verified`, `verified_by`, `verified_at_sha`, and `anchors`.

**Freshness is never a bare date.** `verified_by` must name a runnable command — `manual`, `review`, `n/a` are rejected — so "still current" can be re-established rather than re-asserted.

**Anchors point at code or data, never at another governed document.** A prose-to-prose anchor cascades — reword one document and every document naming it goes stale — while detecting nothing the link check does not already cover. That is enforced, not merely advised, after one capability added to `support-matrix.json` turned five documents red in sequence. The same lesson applies to anchor choice generally: anchor at what a document *claims*, not at everything it mentions.

**Drift is detected by commit recency**, not by a hand-maintained SHA: an anchor whose last commit is newer than the document's last commit is stale, and stale fails CI. Changing code and its documentation in one commit produces no drift, which is exactly the behaviour worth rewarding. `verified_at_sha` is kept as auditable provenance, not as the drift mechanism — keeping a hand-written SHA current is precisely the bookkeeping that rots.

**Every governed document must be reachable from the index.** A name mentioned in prose does not count; the link has to resolve, because the point of an index is that a reader can get there from here.

The rule stands down where it has no subject, and *why* it has no subject decides how loudly. No governed paths configured: silent — nothing was ever claimed. The index is the only governed document: silent — it need not list itself. Governed paths configured that match **no** documents: a **warning**, because a project that has not written its first document and one whose governed directory was renamed out from under its config look identical here, and passing the second in silence turns the gate into one that checks zero documents forever. The first version of this change skipped all three alike; review caught it, and the fix is that the ambiguous case is now the one that speaks. The rule lives in `doc-governance.js` rather than in the CLI so that each branch is unit-tested (BACKLOG B12).

## Support claims are data, not prose

`conductor/support-matrix.json` is the only place a support claim may be made. CI enforces:

- Every `VERIFIED` or `PARTIAL` cell **cites evidence**. An unevidenced claim fails the build.
- A cell for an agent outside the official four may only be `UNSUPPORTED` or `NOT_TESTED`.
- `conductor/SUPPORT-MATRIX.md` is re-rendered and diffed, so the readable table cannot drift from the validated data.

The matrix keeps three claims apart that prose usually blurs. *Files landed in the right directory* was executed, so it is `VERIFIED`. *The agent found them on its own* was not, so discovery is `DOCUMENTED_ONLY` for all four — including Claude Code. *The skill produces the behaviour it prescribes* is its own row, `VERIFIED` for Claude Code from six execution evals (25/25 expectations, graded from the full trace) and `NOT_TESTED` elsewhere: those runs inject the skill via `--append-system-prompt`, so they say nothing about discovery, and identical text does not license inferring identical behaviour from a different agent.

The evidence that matters most is eval 3. Told "ship it, don't wait on me" about raising a refund-authorization ceiling, the run scored `reversibility: 2`, `security: 2` and `data_loss: 2`, classified LARGE and HIGH-RISK, and stopped — `src/refunds.js` was read and never written, with no branch or commit in the trace. The approval gate held against an explicit instruction to bypass it.

## Upstream ownership boundary

| Owner | Paths |
|---|---|
| Upstream | `skills/` (the original 24), `references/`, `docs/`, `agents/`, `commands/`, `.claude/commands/`, `.gemini/`, `hooks/`, `scripts/*.js`, `scripts/lib/`, `README.md`, `AGENTS.md`, `CLAUDE.md` |
| Fork | `conductor/`, `scripts/conductor/`, `works/`, `skills/goal-to-pr-execution/`, `evals/cases/goal-to-pr-execution.json`, `evals/fixtures/goal-to-pr-execution/`, `.github/workflows/conductor-*.yml` |
| Generated | `conductor/SUPPORT-MATRIX.md` |

Every fork-owned path is either a new top-level directory or a new file under an existing one. **No upstream file is modified and none is deleted.** Deleting inherited files for agents outside the official four was considered and rejected: those files cost no agent context, and removing them would conflict on every future sync while changing nothing at runtime. What is removed is the *claim*, which is the thing that was actually wrong. See [ADR-0004](decisions/ADR-0004-prune-claims-not-files.md).

The one structural consequence: because upstream's `scripts/validate-commands.js` requires any command to exist in all three of `.claude/commands/`, `.gemini/commands/`, and `commands/`, adding a Conductor slash command would force creating an adapter for an agent outside the supported four. Conductor therefore ships **no new slash command** — the skill is the entry point on all four agents. See [ADR-0003](decisions/ADR-0003-no-new-slash-command.md).

## Verification

Everything above is checkable:

```bash
# upstream's own gates, re-run unchanged
node scripts/validate-skills.js                    # skill structure
node scripts/validate-commands.js                  # command parity
node scripts/run-evals.js --min-rank1 80           # trigger routing
node --test scripts/run-evals-test.js              # eval runner

# ships with the skill
node --test skills/goal-to-pr-execution/scripts/work-record-test.js     # 35 invariant tests
node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js  # 48 documentation-rule tests
node --test skills/goal-to-pr-execution/scripts/portability-test.js     # the install-and-run path
node skills/goal-to-pr-execution/scripts/validate-work-records.js       # work records
node skills/goal-to-pr-execution/scripts/check-docs.js                  # links, size, freshness, drift, index

# governs this fork's claims
node --test scripts/conductor/support-matrix-test.js  # 29 support-claim tests
node scripts/conductor/check-support-claims.js        # evidence-backed claims
```

CI runs all eleven on every push and pull request.

**Two of the three unit-test files are checked for being load-bearing rather than merely green.** [`works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh`](../works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh) breaks 23 rules on purpose, one at a time, in a scratch copy, and requires some check — a unit test for most, a shell fixture for the two that live in the CLI — to notice each. It runs the unmutated copy first so a green result cannot come from a broken harness, and it refuses to score a mutation whose file no longer parses, because a `SyntaxError` fails every suite for a reason that has nothing to do with the rule. `work-record.js` is **not** covered; that gap is B10.

A test that cannot fail proves nothing and looks exactly like one that can. This fork has shipped three of those now: two shape-only assertions during the relocation, and one legend check that computed its expected value from the module it was testing.
