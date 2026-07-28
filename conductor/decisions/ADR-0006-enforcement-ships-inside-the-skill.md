# ADR-0006 — Enforcement that belongs to the skill ships inside the skill

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node --test skills/goal-to-pr-execution/scripts/portability-test.js
verified_at_sha: eba7a32
anchors:
  - skills/goal-to-pr-execution/scripts/validate-work-records.js
  - skills/goal-to-pr-execution/scripts/check-docs.js
  - skills/goal-to-pr-execution/scripts/portability-test.js
  - scripts/conductor/check-support-claims.js
-->

**Status:** Accepted · 2026-07-28 · supersedes nothing; refines [ADR-0001](ADR-0001-enforcement-in-scripts-not-hooks.md)

## Context

ADR-0001 settled *what* enforces Conductor's guarantees: plain Node scripts run by CI, never agent hooks, because a hook binds one of four agents and a policy that binds one agent is not a policy. It did not settle *where those scripts live*, and the answer it inherited turned out to undo part of it.

The skills CLI — the install path the README puts first, and the only one that reaches all four supported agents with one command — copies `skills/<name>/` and nothing else. Measured, not assumed: installing the upstream pack into an empty repository produced 24 skills and zero commands, personas, hooks, or root `references/` (GAP-ANALYSIS F5).

So the skill shipped a Verification section listing four gate commands, followed by a note explaining that the reader almost certainly could not run any of them. For every install path except cloning this repository, `goal-to-pr-execution` was advice about verification rather than verification. A checklist nobody can run still gets its boxes checked.

One fact reopened the question. The CLI does not copy `SKILL.md` alone — it copies the directory. Installing upstream's `idea-refine` produced `.agents/skills/idea-refine/scripts/idea-refine.sh` with mode 755 intact. Skill-local subdirectories travel, the executable bit survives, and upstream already ships one, so this is an existing convention rather than a new one.

## Decision

Enforcement that a project needs in order to *use the skill* ships inside `skills/goal-to-pr-execution/`. Enforcement that governs *this fork's own claims* stays in `scripts/conductor/`.

```
skills/goal-to-pr-execution/
  SKILL.md                          the portable core, unchanged in kind
  scripts/validate-work-records.js  ─┐
  scripts/check-docs.js              │ the gates SKILL.md names
  scripts/work-record-test.js        │ and the tests that prove them
  scripts/doc-governance-test.js     │
  scripts/lib/work-record.js         │
  scripts/lib/doc-governance.js     ─┘
  scripts/portability-test.js       proves the above survives an install
  templates/WORK.md                 ─┐ what S2 tells the reader to copy from
  templates/LOG.md                   │
  templates/doc-governance.json     ─┘ starter config, so the doc gate is not inert

scripts/conductor/
  check-support-claims.js           validates conductor/support-matrix.json,
                                    regenerates SUPPORT-MATRIX.md and diffs it,
                                    and scans this fork's own prose — including
                                    .github/README.md, in English and Korean —
                                    for claims beyond it
  lib/support-matrix.js
  support-matrix-test.js            the rules above, unit-tested
```

The boundary is a question, not a habit: **would a project that installed only this skill need this file?** A work record is the skill's own artifact, so its validator travels. Conductor's claims about which of four agents it has actually tested are meaningless in someone else's repository, so that validator does not.

Every relocated script already resolved its target repository from the working directory rather than from `__dirname` — a property added for a different reason, and the reason the move itself required no logic change. The scripts did change: each gained a `templateHint()` that derives the shipped templates' location from `__dirname`, so the remediation text it prints is correct in all three install shapes rather than in the one the author happened to be standing in.

## Alternatives considered

**Leave the scripts in `scripts/conductor/` and keep documenting the limitation.** Zero risk, zero work, and honest — the disclosure note was accurate. Rejected because accuracy is not the goal. The skill's whole argument is that completion must be checkable by someone other than the agent that did the work; shipping it without the checker inverts that for every user who did not clone the repository. Documenting a hole is what you do when you cannot close it.

**Keep the old paths as thin shims that `require` the new ones.** The usual courtesy for a moved interface. Rejected because there is nobody to be courteous to: these paths exist only on an unmerged draft pull request — no release, no publish, no consumer. A shim would buy compatibility nobody needs and pay for it permanently, with two paths to one rule and no way for a reader to tell which is authoritative. The repository's own rule against duplicating content between skills applies with more force to duplicated executables.

**Move everything, including the support-claim gate.** Simplest boundary — one directory, no judgment call. Rejected because `check-support-claims.js` reads `conductor/support-matrix.json`, and a project installing the skill has no such file. It would install a gate that can only pass vacuously, which is worse than not installing it: a green check that never had anything to check.

**Publish the scripts as an npm package the skill depends on.** The conventional answer, and it would let other skills reuse the libraries. Rejected on three counts. It ends the skill's self-containment — installation would need a second step and a network fetch, and the four agents' install paths do not run package managers. It trades a zero-dependency guarantee, which is exactly what makes the gates behave identically under all four agents, for a version-resolution problem. And it is blocked on a package name and a publish decision that belong to the repository owner.

**Duplicate the scripts into both locations.** Rejected without argument. Two copies of a rule is how the rule stops being one.

## Rejected

- Status quo plus a disclosure note.
- Backward-compatibility shims at the old paths.
- Moving the support-claim gate as well.
- Distributing the enforcement as an npm dependency.
- Keeping a copy in both places.

## Consequences

Positive: an install carries the guarantees rather than a description of them. Verified two ways, because neither alone is enough. Once with the real CLI against this fork — all 10 files the skill held at the time installed, gates run from the copy, 35/35 from the install. And on every CI run by `portability-test.js`, which *reproduces* the copy into a scratch repository rather than performing it.

The distinction is the coverage boundary. A change made **here** that breaks the install-and-run path fails CI. A change made **in the skills CLI** to how it copies a skill breaks installs while the test stays green, because the test imitates the CLI rather than invoking it. That gap is tracked as B11 in [BACKLOG.md](../BACKLOG.md) and closing it needs a scheduled job that installs from the network.

Positive: the skill is now self-contained in the sense that matters — the commands `SKILL.md` names, and the templates it tells the reader to copy from, are present wherever `SKILL.md` is.

Positive: `check-docs.js` used to exit 0 with "no gate configured" in exactly the situation this ADR addresses. It now prints the copy-paste command that turns it on, computed from `__dirname` so the path is right whether the skill was cloned, installed as a plugin, or copied into `.agents/skills/`.

Negative: the skill directory grows from one file to eleven. Upstream's `idea-refine` already carries three supporting documents and a script, and the repository convention permits supporting files once content exceeds 100 lines, so this is within the existing shape — but it is more to review, and a reader looking for the prose now has to skip past the machinery.

Negative: enforcement now has two homes, so every future script needs the boundary question answered rather than a default followed. Stated as a rule above, and as a row in the ownership table, so the answer is written down rather than remembered.

Neutral: `scripts/conductor/` is now three files — the support-claim gate, its rules, and the unit tests for those rules. Small, but it is the right size for what it does: it governs this fork's claims, and this fork's claims are a small thing.

The boundary question answered itself for the test file, which is the sign the rule is a real one. Note *which* answer, though: `support-matrix-test.js` reads no file and needs no `conductor/` directory — it builds every fixture in memory and passes in a bare directory that is not even a git repository. It stays out of the skill because the **policy it tests** is fork-owned: "Conductor supports exactly these four agents, and a claim about any of them must cite evidence" is a rule about this repository, so a project that installed only the skill would be running a gate over a policy it has not adopted. The rule is "would a project that installed only this skill *need* this file", not "does the file open one of ours" — the first review of this change misread the second for the first, and the misreading survives only in ADRs, where it becomes the precedent for the next boundary call.

## Migration implications

The change is `git mv` plus text edits, recorded as renames so `git blame` and `git log --follow` still reach the original authorship. It is not free inside this repository, and the cost is worth naming because it recurs whenever a governed path moves: every document anchoring a relocated file goes stale the moment the move is committed, and each one must have its own `verified_by` command re-run and its provenance re-stamped. Eleven documents needed that here, and the first attempt caught only nine — the two that were missed failed CI, which is the gate working rather than a surprise.

For an installation that already copied the skill: nothing breaks, because it holds its own copy at the paths it was installed with. Re-running `npx skills add` replaces the directory silently — the skills CLI overwrites without diff, backup, or prompt, which is recorded as `UNSUPPORTED` for existing-file protection in [SUPPORT-MATRIX.md](../SUPPORT-MATRIX.md) and is a property of the CLI, not of this change.

## Upstream synchronization implications

Unchanged, and unchanged for a specific reason. Both destinations — `skills/goal-to-pr-execution/` and `scripts/conductor/` — were already fork-owned rows in the ownership table, and upstream has no file at either. No upstream file is modified or deleted by this move, so the near-zero conflict rate established in [ADR-0005](ADR-0005-merge-not-rebase-for-upstream-sync.md) still holds.

The one conflict this shape could produce is upstream creating a skill named `goal-to-pr-execution`. That risk existed the moment `SKILL.md` was placed there and is not increased by adding files beneath it; the sync job's duplication scan already watches for it.
