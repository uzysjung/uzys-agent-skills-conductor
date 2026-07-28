# Upstream synchronization policy

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node skills/goal-to-pr-execution/scripts/check-docs.js
verified_at_sha: fc40330
anchors:
  - .github/workflows/conductor-checks.yml
  - .github/workflows/conductor-upstream-sync.yml
-->

Conductor tracks [`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills) indefinitely. This document is the operating manual; the reasoning behind merge-over-rebase is in [ADR-0005](decisions/ADR-0005-merge-not-rebase-for-upstream-sync.md).

## Remotes

```
origin    https://github.com/uzysjung/uzys-agent-skills-conductor.git   (this fork)
upstream  https://github.com/addyosmani/agent-skills.git                (read-only in practice)
```

**`gh` resolves to upstream here, not to this fork.** `gh repo set-default --view` reports `addyosmani/agent-skills`, so a bare `gh pr view 1` reads *upstream's* pull request #1 and answers confidently about the wrong repository. Pass `--repo uzysjung/uzys-agent-skills-conductor` to every `gh pr` and `gh run` call, or the state you read is someone else's.

Baseline at the time this policy was written: fork and upstream were identical at `7829ffd90d973b6325f5f12f1b1226dcace74443` — 0 ahead, 0 behind, empty diff.

## Merging in this repository

**Never squash.** Eleven governed documents record a `verified_at_sha` as their verification provenance — the commit their `verified_by` command was actually re-run against. Squashing a pull request replaces those commits with one new commit, so every citation dangles at once. Nothing catches it: `check-docs.js` treats an unresolvable SHA as a *warning*, because the ordinary cause is a shallow clone rather than a rewritten history. Merge commits, always. [`works/2026-07-28-merge-policy-note/verify-provenance.sh`](../works/2026-07-28-merge-policy-note/verify-provenance.sh) checks every citation still resolves and is reachable from the default branch; run it after any history-altering operation.

Rebase merges are equally unsafe, for the same reason and for the reasons in [ADR-0005](decisions/ADR-0005-merge-not-rebase-for-upstream-sync.md).

**Head branches are deleted automatically on merge** (`deleteBranchOnMerge`). That is right for sync branches, which ADR-0005 calls disposable, and for feature branches whose commits survive in the merge. It is wrong for a branch something *else* points at — a tag, a document, an evidence citation. Pin such a state with an annotated tag before merging, never with a branch: `portability-evidence-2026-07-28` exists for exactly that reason. Note that the skills CLI resolves `/tree/<ref>` only for branch and tag names, splitting at the first slash, and rejects a commit SHA outright — so a tag is the only durable ref it will install from.

## How a sync runs

`.github/workflows/conductor-upstream-sync.yml`, weekly on Mondays 06:00 UTC and on demand via `workflow_dispatch` (with a `dry_run` input).

1. Fetch `upstream/main`, record its SHA, the merge base, and the ahead/behind counts.
2. Exit quietly when behind is 0.
3. Create `conductor/upstream-sync-<upstream-sha-12>`.
4. `git merge --no-ff` with `rerere.enabled`.
5. On conflict, **commit the conflict markers** so the pull request shows exactly what collided, rather than discarding one side.
6. Run every gate — upstream's four and Conductor's seven — each with `continue-on-error` so the report is complete rather than truncated at the first failure. The `Gate verdict` step then consumes all eleven outcomes and fails the job, because `continue-on-error` exists to make the report complete, not to make failures optional.
7. Scan upstream's new content for capabilities that now duplicate Conductor's.
8. Push the branch and open a **draft** pull request carrying the SHAs, the commit list, the changed-file summary, and a review checklist.
9. Stop. No merge, no force push.

Manual equivalent:

```bash
git fetch upstream main
git switch -c conductor/upstream-sync-$(git rev-parse --short=12 upstream/main)
git -c rerere.enabled=true merge --no-ff upstream/main
node scripts/validate-skills.js && node scripts/validate-commands.js
node --test scripts/run-evals-test.js && node scripts/run-evals.js --min-rank1 80
node --test skills/goal-to-pr-execution/scripts/work-record-test.js
node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js
node --test scripts/conductor/support-matrix-test.js
node --test skills/goal-to-pr-execution/scripts/portability-test.js
node skills/goal-to-pr-execution/scripts/validate-work-records.js
node skills/goal-to-pr-execution/scripts/check-docs.js
node scripts/conductor/check-support-claims.js
```

## Ownership boundary

Conflicts are rare by construction because the two sides touch disjoint paths.

| Owner | Paths | Sync rule |
|---|---|---|
| Upstream | `skills/` (the original 24), `references/`, `docs/`, `agents/`, `commands/`, `.claude/`, `.gemini/`, `hooks/`, `scripts/*.js`, `scripts/lib/`, `evals/` (except the Conductor case and fixture), `README.md`, `AGENTS.md`, `CLAUDE.md`, `.github/workflows/test-plugin-install.yml` | **Always take upstream.** Conductor modifies none of these, so there is nothing to preserve |
| Fork | `conductor/`, `scripts/conductor/`, `works/`, `skills/goal-to-pr-execution/`, `evals/cases/goal-to-pr-execution.json`, `evals/fixtures/goal-to-pr-execution/`, `.github/workflows/conductor-*.yml` | **Always keep ours.** Upstream has no file at any of these paths |
| Generated | `conductor/SUPPORT-MATRIX.md` | Never resolve by hand — re-run `check-support-claims.js --write` |

`skills/goal-to-pr-execution/` is fork-owned in full, `scripts/` and `templates/` included: since [ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md) the skill carries the gates it names. Upstream owns every *other* directory under `skills/`, so the boundary inside that tree is one directory name — which is also the only way upstream could collide here, by creating a skill of the same name. The duplication scan watches for it.

## The seven outcomes, and what to do

| Outcome | Signal | Action |
|---|---|---|
| **Clean sync** | merge succeeds, all gates pass | Review the commit list, merge the draft PR |
| **Conflict** | `conflicts=true`, markers committed | Resolve by the ownership table. `rerere` will remember it for next time |
| **Upstream breaking change** | an upstream gate fails on upstream's own files | Not the fork's bug. Hold the sync, or pin (below) and report upstream |
| **Duplicate capability** | the duplication scan flags a pattern | Decide deliberately: retire the Conductor version, or record in an ADR why it stays. Do not carry two |
| **Removal** | a file or command Conductor references disappears | `check-docs.js` catches it as a broken link or a dead anchor. Follow upstream and update the reference |
| **Eval regression** | rank-1 falls below 80% | Diagnose before merging. A dropped floor is a real routing regression, never a threshold to lower |
| **Generated drift** | `SUPPORT-MATRIX.md` differs from its JSON | Regenerate; never hand-edit |

## Pinning and rollback

There is no vendored copy to pin, so "pinning" means *not merging* — the fork simply stays at its current merge base until the upstream problem is resolved. The sync branch is disposable; deleting it costs nothing.

After a bad sync has landed:

```bash
git revert -m 1 <merge-commit-sha>   # keep the fork's side, undo the merge
```

`-m 1` is required: a merge commit has two parents, and mainline 1 is the fork.

Because merges are `--no-ff`, every sync is exactly one revertable commit. No force push is needed, which is what makes rollback safe on a public fork.

## What is deliberately not automated

- **Merging.** The workflow stops at a validated draft proposal.
- **Conflict resolution.** Markers are committed for a human; `rerere` only replays resolutions a human already made.
- **Lowering the eval floor.** A regression is diagnosed, never accommodated.
- **Retiring a Conductor capability.** Duplication is flagged, and a person decides.

## Contributing back upstream

Conductor's components are fork-owned by evidence, not by preference. Upstream has closed lifecycle-orchestrator skills as duplicating `using-agent-skills` (PRs #326, #250), closed a Markdown link validator as disproportionate maintenance (#426), closed a compatibility-matrix PR because a second hand-maintained structure would itself drift (#384), and is deliberately holding three work-record proposals pending one unified design (#237, #331, #429).

Anything sent upstream should therefore be a small, self-contained fix rather than a slice of this harness — for example the finding that `AGENTS.md:36` states OpenCode has no slash commands while `packages/opencode/src/config/command.ts:13-24` scans `.opencode/command(s)/**/*.md`. Run the pre-flight overlap check in [CONTRIBUTING.md](../CONTRIBUTING.md) first; maintainers close the smaller of two overlapping pull requests.
