---
name: goal-to-pr-execution
description: Carries a stated goal all the way to a review-ready pull request in one run, choosing how much process the work deserves instead of applying identical ceremony to a typo and a migration. Use when someone states an outcome and expects the whole arc handled rather than stepping through each phase by hand. Use when you must size a piece of work as micro, standard, or large to pick its workflow. Use when an autonomous run needs explicit stop conditions and a bounded retry budget rather than looping until something feels finished.
---

# Goal to PR Execution

## Overview

One goal in, one review-ready pull request out. This skill is the conductor: it does not re-implement planning, testing, review, or shipping — it routes to the skills that own those, decides **how much** of that machinery a given change earns, and holds the run to stop conditions that are checkable by someone other than the agent that did the work.

Two failure modes it exists to prevent. Applying a full specification ceremony to a typo, so the process gets abandoned the first time it is inconvenient. And running an autonomous loop with "until it looks right" as its exit condition, so the agent declares victory on its own say-so.

## When to Use

Use when:

- Someone states a desired outcome and expects the arc handled — not a phase at a time.
- You are about to start unattended work and need to know where the human gates are.
- You need a defensible answer to "is this small enough to just do?"
- A run needs a retry budget and named stop conditions before it starts.

Do not use when:

- The user asked for one specific phase ("just review this", "just write the tests"). Go straight to the skill that owns it.
- No repository is present, or the goal is a question rather than a change.

## The state machine

Every run moves through these states. A state is left only when its exit condition holds — never because the previous state "seemed done".

```
S0 INTAKE ──→ S1 CLASSIFY ──→ S2 BASELINE ──→ S3 EXECUTE ──→ S4 VERIFY
                                   │                             │
                              [human gate]                       │
                              LARGE only            ┌── fail ────┘
                                                    ↓
                                            S4R RETRY (bounded)
                                                    │
              S8 REPORT ←── S7 PACKAGE ←── S6 DOCS ←┴─ S5 REVIEW
```

| State | Exit condition |
|---|---|
| S0 INTAKE | Every acceptance criterion names a command that can be run |
| S1 CLASSIFY | All ten risk dimensions scored; size derived, not asserted |
| S2 BASELINE | Work record written and sealed; LARGE additionally has recorded approval |
| S3 EXECUTE | The change exists and the build runs |
| S4 VERIFY | Every acceptance command has been run and its exit code logged |
| S5 REVIEW | An independent pass has returned findings, and BLOCKER/HIGH are resolved |
| S6 DOCS | Every affected document is marked updated, not-needed, or deferred |
| S7 PACKAGE | Branch, commits, and PR body exist |
| S8 REPORT | Residual risk and anything skipped is stated plainly |

## S0 — Normalize the goal

Users rarely arrive with structured input. Restate whatever they said into these six fields, then show the restatement before acting on it:

| Field | What it captures |
|---|---|
| Context | Why this is needed, who consumes the result |
| Inputs | Existing code, documents, external references |
| Instructions | What to actually do |
| Success criteria | How we will know it worked — **as commands** |
| Constraints | Scope, budget, time, risk boundaries |
| Output format | What the deliverable looks like |

Anything you had to invent goes in **Open questions**, not silently into Instructions.

**The gate that matters:** every success criterion must name something runnable — a test command, a build, a linter, a script, a query whose output you can compare. "The reviewer is satisfied" and "it works well" are not acceptance criteria; they are hopes. If a criterion cannot be made runnable, either drop it or record it as an explicitly unverified assumption, and say so at S8.

When the goal is too vague to yield criteria at all, stop and use the `interview-me` skill rather than guessing.

## S1 — Classify the work

Score all ten dimensions 0 (none), 1 (some), 2 (high). Do not classify by file count or diff size alone — a one-line change to a permission check outranks a thousand-line rename.

| Dimension | 2 means |
|---|---|
| change_surface | Many modules or a shared foundation |
| reversibility | Cannot be undone with `git revert` |
| data_loss | Migrations, deletions, destructive writes |
| security | Auth, permissions, secrets, personal data |
| external_contract | Public API, CLI, wire format, published package |
| deployment | Infrastructure, release process, runtime config |
| testability | Cannot be verified automatically |
| requirements_uncertainty | The ask is genuinely ambiguous |
| blast_radius | Failure reaches users or other teams |
| cross_capability | Several independent capabilities in one ask |

Derivation, in this order:

1. Any of **reversibility, data_loss, security, external_contract, deployment, cross_capability** at 2 → **LARGE**.
2. Otherwise any dimension at 2 and total ≥ 12 → **LARGE**.
3. Otherwise total ≤ 3, nothing at 2, and requirements_uncertainty 0 → **MICRO**.
4. Otherwise → **STANDARD**.

Five of those escalating dimensions — reversibility, data_loss, security, external_contract, deployment — also mark the work **HIGH-RISK**, which requires human approval regardless of size. `cross_capability` makes work LARGE because it needs decomposition, not because it is dangerous.

A pile of 1s must never average away a single 2 in an escalating dimension. That property is what stops autonomy from becoming approval-bypass.

Verify the derivation instead of trusting it:

```
node skills/goal-to-pr-execution/scripts/validate-work-records.js --freeze <work-id>
```

## S2 — Baseline, sized to the work

Write `works/<YYYY-MM-DD>-<slug>/WORK.md` from `skills/goal-to-pr-execution/templates/WORK.md`, and open `LOG.md` beside it from the template next to it. The record is the frozen agreement; the log is the append-only evidence. They are never the same document — a specification that rewrites itself as work proceeds cannot be violated, so it cannot protect anything.

The template ships declaring `STANDARD` against an all-zero risk vector, which is a contradiction the validator rejects. That is deliberate: a record you have not classified will not validate, so the first thing the copy forces you to do is score the work.

| | MICRO | STANDARD | LARGE |
|---|---|---|---|
| Sections | Intent, criteria, rollback | + scope, affected docs | + open questions, constraints, migration |
| Human gate | none | only at genuine forks | **required before S3** |
| Review | self-review | independent | independent, per capability |
| Decomposition | none | task plan | one work record per capability |

MICRO is a shorter record, not a weaker one: it still needs runnable criteria, still logs exit codes, still gets reviewed. What it skips is ceremony, not verification.

For LARGE work, use the `spec-driven-development` skill for the baseline and the `planning-and-task-breakdown` skill to split it. If the split yields independent capabilities, open one work record each and run them as separate pull requests — do not carry several capabilities in one branch.

Seal the record before leaving this state. After sealing, changing Intent, scope, constraints, the risk vector, or a criterion's text requires a **Scope changes** row and a re-seal. The validator detects a silent edit; it cannot detect a dishonest one, which is why the row exists.

## S3–S4 — Execute and verify

Execution belongs to the existing skills. Follow the `incremental-implementation` skill for slicing, the `test-driven-development` skill for behaviour changes, and the `source-driven-development` skill when an unfamiliar API is involved. MICRO work may collapse this to a single slice; it may not collapse it to zero tests when behaviour changed.

Verification is where completion is actually decided. For each acceptance criterion, run its command and append the result:

```
## 2026-07-28T14:22:31Z — E7 — verify — AC3
command: `npm test -- --run`
exit: 1
result: FAIL
notes: 2 failures in cart totals — rounding
```

Rules that make the log worth having:

- **Append only.** Never edit or delete an entry. A failure that was later fixed is the most useful entry in the file.
- **Exit codes, not adjectives.** `result: PASS` with a non-zero exit is a contradiction, and the validator treats it as one.
- **The command is quoted verbatim**, so a reviewer can re-run it.

Completion is proven by the log, not announced by you. A criterion is `pass` when the log holds a verify entry for it with exit 0 — nothing else counts.

## S4R — Retry, bounded

A retry is legitimate only when it is triggered by observable evidence:

a failed acceptance command · a failing test · a broken build · a lint or type error · wrong runtime behaviour · a security or performance threshold missed · a visual difference · a specific reviewer finding · documentation that no longer matches the code

Each retry cites the log entry that triggered it and changes something specific. Fix only the criterion that failed; re-running everything hides which change mattered.

**Three attempts per criterion, then stop.** On the third failure, write the failing criterion, the observed evidence, what you tried, the suspected root cause, the residual risk, and a recommended follow-up — then hand back. A fourth attempt on the same criterion is not diligence; it is a loop with no exit.

## Stop conditions

The run ends when one of these is true. None of them is "when it looks finished".

1. **Done** — every criterion has a passing verify entry, review findings are resolved, documentation is decided.
2. **Retry budget spent** — a criterion failed three times.
3. **No progress** — the same failure signature twice consecutively. Repeating a fix that did not work will not work again.
4. **Scope moved** — the work no longer matches the sealed baseline. Amend and re-seal, or open a delta work record.
5. **Human gate reached** — HIGH-RISK or LARGE work has no recorded approval.
6. **Unverifiable criterion** — S0 could not make a criterion runnable.
7. **Budget exhausted** — the declared token, time, or subagent limit is reached.

Halting is a legitimate outcome. Reporting a partial result with named residual risk beats reporting a complete one that is not true.

## S5–S7 — Review, documentation, packaging

Review runs in a **fresh context** — a subagent where the agent supports one, otherwise a separate session. The context that wrote the code is the worst judge of it: it already believes the code is correct. Use the `code-review-and-quality` skill; for anything HIGH-RISK also use the `security-and-hardening` skill. Reviewers are read-only and return findings. BLOCKER and HIGH are fixed and re-verified before packaging; MEDIUM is fixed or given a written reason to defer.

Documentation is decided, never assumed. Every entry in **Affected documentation** ends as `updated`, `not-needed`, or `deferred`. Use the `documentation-and-adrs` skill when a decision — not just behaviour — changed. The gate is enforced by:

```
node skills/goal-to-pr-execution/scripts/check-docs.js
```

Packaging follows the `git-workflow-and-versioning` skill. Commits stay atomic and stage only the files their task touched. The pull-request body carries: problem, design summary, files changed, **validation evidence copied from the log**, deferred work, and rollback. Never force-push, never merge to the default branch, never publish a release as part of this run.

## Common Rationalizations

| Rationalization | Reality |
|---|---|
| "This is obviously small, skip the record." | The record for MICRO is three sections. The classification is what tells you it is small — skipping it means you guessed. |
| "The tests pass, so it is done." | Done means every acceptance criterion has a logged exit code. Passing tests are one criterion, not all of them. |
| "I will note the failure once it is fixed." | Then the log shows a clean run that never happened. Append the failure, then append the fix. |
| "The spec was wrong, so I updated it." | Editing a sealed baseline erases the disagreement. Add a Scope changes row so the change is visible. |
| "One more attempt and I will have it." | That is what the previous two attempts concluded. Three is the budget; report and hand back. |
| "It is high-risk, but the change is tiny." | Blast radius is not proportional to diff size. One line in an auth check is still an auth change. |
| "I reviewed it myself carefully." | The context that wrote it cannot falsify it. Review from a fresh context. |
| "Docs can follow in a separate PR." | That is a legitimate choice — record it as `deferred` with a reason. Silence is not a choice. |
| "The user wants speed, not process." | MICRO exists for exactly that. Speed comes from choosing the right size, not from skipping verification. |

## Red Flags

- An acceptance criterion with no command, or with "N/A" in the command column.
- `status: done` while any criterion is `pending`, or with no verify entry backing a `pass`.
- A log entry edited or removed rather than superseded by a later entry.
- The baseline hash changed with no Scope changes row.
- LARGE or HIGH-RISK work in progress with `approval.granted_by` empty.
- A fourth attempt against a criterion that already failed three times.
- The same code path re-implemented here that an existing skill already owns.
- Claiming a supported agent that was never actually run.
- Several unrelated capabilities landing in one branch.

## Verification

> **Where the checked boxes come from.** The commands below ship with this skill, in `scripts/` beside this file, so they are present wherever it is. Paths here are written from a repository root that contains `skills/goal-to-pr-execution/`; if a skills CLI installed it, the same commands read `node .agents/skills/goal-to-pr-execution/scripts/…`. They target the repository you are standing in, never the one they live in. `check-docs.js` needs `conductor/doc-governance.json` at the project root — it prints the one-line copy command when that file is missing, and until then it checks nothing and says so.

Before reporting the run complete, confirm:

- [ ] Every acceptance criterion names a runnable command
- [ ] `node skills/goal-to-pr-execution/scripts/validate-work-records.js` exits 0
- [ ] `node skills/goal-to-pr-execution/scripts/check-docs.js` exits 0
- [ ] Every criterion marked `pass` has a verify entry with exit 0 in `LOG.md`
- [ ] No criterion exceeded three attempts
- [ ] The baseline hash matches, or every change to it has a Scope changes row
- [ ] LARGE or HIGH-RISK work records who approved it and when
- [ ] An independent review ran, and no BLOCKER or HIGH finding is open
- [ ] Every affected document is `updated`, `not-needed`, or `deferred`
- [ ] The pull-request body quotes validation evidence from the log, not a summary of it
- [ ] Residual risk, deferred work, and unverified assumptions are stated
