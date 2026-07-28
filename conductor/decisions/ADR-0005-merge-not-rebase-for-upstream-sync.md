# ADR-0005 — Sync with upstream by merging, never by rebasing

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node scripts/conductor/check-docs.js
verified_at_sha: 7829ffd
anchors:
  - .github/workflows/conductor-upstream-sync.yml
  - conductor/UPSTREAM-SYNC.md
-->

**Status:** Accepted · 2026-07-28

## Context

Conductor is a public, long-lived fork that must keep absorbing upstream improvements indefinitely. Upstream is busy — 86 commits in the trailing 30 days, roughly 60–79 open pull requests — so syncs will be frequent and some will conflict.

The fork's own contribution constraints forbid force-pushing. That single fact eliminates most of the design space before the trade-offs are even weighed, but the remaining reasons matter independently.

## Decision

Upstream is integrated with `git merge --no-ff` onto a dedicated `conductor/upstream-sync-<sha>` branch, and the result is opened as a **draft** pull request. The automation never merges to the default branch, never force-pushes, and never resolves a conflict on its own.

`rerere.enabled` is switched on in the sync job so a conflict resolved once is replayed automatically on later syncs.

## Alternatives considered

**Rebase the fork's commits onto upstream.** Produces the cleanest history — fork work always sits on top, and `git log` reads as a linear story. Rejected for three independent reasons, any one of which is sufficient:

1. Rebasing rewrites published commits, which requires a force push. Force-pushing is forbidden here, and on a public fork it also breaks every clone and open pull request downstream.
2. Rebase replays each fork commit against a moving base, so the *same* conflict is presented once per commit. Merge presents it once per sync. With a fork that will accumulate many commits, that difference compounds badly.
3. `rerere` works with rebase, but the repeated replay means resolutions are re-applied per commit rather than once — more opportunities for a subtly wrong replay to slip through.

**Squash upstream into a single commit per sync.** Simple, and keeps the fork's history short. Rejected because it destroys upstream attribution: individual authors disappear behind a robot commit, and `git log --author` and `git blame` stop pointing at whoever actually wrote a line. For a fork of someone else's MIT-licensed work, preserving authorship is not merely polite.

**Cherry-pick selected upstream commits.** Maximum control, and appealing when upstream lands something the fork does not want. Rejected as the default: it silently diverges the trees, so `git merge-base` stops being meaningful and every later sync gets harder. Available as a deliberate one-off when upstream ships something genuinely incompatible.

**Vendor upstream as a subtree or submodule.** Cleanest ownership boundary of all. Rejected because the fork's value depends on its files sitting at the same paths upstream uses — `skills/`, `evals/cases/`, `scripts/` — so that agents and upstream's own validators find them. A subtree would move everything.

## Rejected

- Rebase (force push forbidden; repeated conflict replay).
- Squash merge (destroys upstream attribution).
- Cherry-pick as the default strategy.
- Subtree or submodule vendoring.

## Consequences

Positive: no force push, ever. Downstream clones and open pull requests stay valid.

Positive: upstream authorship, dates, and commit messages survive intact, so `git blame` on an upstream-owned file still names the upstream author.

Positive: conflicts are presented once per sync, and `rerere` means a file the fork has already reconciled tends to reconcile itself next time.

Negative: history becomes a lattice of merge commits rather than a line. Mitigated by `--no-ff`, which makes each sync exactly one identifiable merge commit, and by the sync branch naming the upstream SHA it carries.

Negative: `git log` on the default branch interleaves upstream and fork work. Mitigated by the ownership table in the architecture document — fork-owned paths are disjoint from upstream-owned paths, so `git log -- conductor/` shows fork history cleanly.

## Migration implications

None. The fork is currently at exactly upstream's HEAD with an empty diff, so the first merge is a fast-forward and no history is rewritten.

## Upstream synchronization implications

This ADR *is* the synchronization policy; the operational detail is in [UPSTREAM-SYNC.md](../UPSTREAM-SYNC.md).

One property worth stating: because no upstream file is modified or deleted by Conductor (see ADR-0003 and ADR-0004), the expected conflict rate is near zero by construction. Conflicts should only arise if upstream creates a file at a path Conductor already claimed — `conductor/`, `scripts/conductor/`, `works/`, `skills/goal-to-pr-execution/`, or a `conductor-*` workflow. The sync job watches for exactly that with its duplication check.
