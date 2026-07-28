---
id: 2026-07-28-conductor-p0-foundation
status: in-progress
size: STANDARD
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T02:10:00Z
baseline_hash: 9e1c1959794323c1
approval:
  required: false
  granted_by:
  granted_at:
risk:
  change_surface: 2
  reversibility: 0
  data_loss: 0
  security: 0
  external_contract: 1
  deployment: 1
  testability: 0
  requirements_uncertainty: 1
  blast_radius: 1
  cross_capability: 1
---

## Intent

Turn this fork from a byte-identical copy of `addyosmani/agent-skills` into Conductor: a harness that carries a stated goal to a review-ready pull request, sizes work before choosing how much process it earns, and proves completion with execution evidence instead of self-report. This record covers the P0 foundation — the portable skill, the enforcement layer, and the governance that makes both checkable.

## In scope

- `skills/goal-to-pr-execution/SKILL.md` — the portable entry point, plus its eval case and fixture
- `scripts/conductor/` — work-record rules, documentation governance, support-claim validation, and their CLIs
- `conductor/` — architecture, gap analysis, five ADRs, upstream-sync policy, index, templates, and the support matrix with its generator
- `.github/workflows/conductor-checks.yml` and `conductor-upstream-sync.yml`
- This work record, as the first exercise of the format

## Out of scope

Deliberately deferred; each is recorded in `conductor/GAP-ANALYSIS.md` under Hypotheses.

- **A first-party bootstrap installer** (H4). Justified — the skills CLI cannot install repo-root `references/`, so 23 of 24 skills ship dead links — but it needs an npm package name and a publish decision, both of which belong to the repository owner.
- **Runtime verification on Codex, OpenCode, and Antigravity** (H1). None can be installed in this environment, so every runtime claim stays `DOCUMENTED_ONLY`.
- **An Antigravity command adapter** (H2). Blocked: no on-disk workflow format is published.
- **An `.opencode/command/` entry point** (H5). Possible and safe, but it would give one of four agents a second entry point before the first has been exercised.
- **Decomposition note.** The original goal spanned five independent objectives, which scores `cross_capability: 2` and classifies LARGE. It was split, and this record covers only the coupled foundation — the skill, the enforcement layer, and the governance that binds them. The installer, the one genuinely separable capability, is a follow-up. That is why this record scores `cross_capability: 1`.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | Upstream skill structure still validates, including the new skill | `node scripts/validate-skills.js` | pass | 1 |
| AC2 | Command parity is untouched at 8 commands | `node scripts/validate-commands.js` | pass | 1 |
| AC3 | The upstream eval runner still passes its own tests | `node --test scripts/run-evals-test.js` | pass | 1 |
| AC4 | Trigger routing holds the floor with no regression from the new skill | `node scripts/run-evals.js --min-rank1 80` | pass | 3 |
| AC5 | Every work-record invariant is asserted by a test | `node --test scripts/conductor/work-record-test.js` | pass | 1 |
| AC6 | Work records validate, including this one | `node scripts/conductor/validate-work-records.js` | pass | 1 |
| AC7 | Documentation links, size, freshness, and drift all pass | `node scripts/conductor/check-docs.js` | pass | 1 |
| AC8 | No support claim is unevidenced, and the matrix is not stale | `node scripts/conductor/check-support-claims.js` | pass | 2 |
| AC9 | No upstream-owned file is modified or deleted | `test -z "$(git diff --diff-filter=MD --name-only 7829ffd)"` | pass | 1 |

## Non-negotiable constraints

- No upstream file is modified or deleted, so the fork stays mergeable (AC9).
- No guarantee may rest on an agent hook or on prose.
- No support is claimed for an agent that was not verified here.
- No force push, no merge to the default branch, no npm publish, no release.

## Affected documentation

| document | status | note |
|---|---|---|
| conductor/ARCHITECTURE.md | updated | created — states the layering and the ownership boundary |
| conductor/GAP-ANALYSIS.md | updated | created — Fact / Gap / Hypothesis / Rejected, with upstream collision check |
| conductor/SUPPORT-MATRIX.md | updated | generated from support-matrix.json; drift-checked in CI |
| conductor/UPSTREAM-SYNC.md | updated | created — merge policy, conflict handling, rollback |
| conductor/INDEX.md | updated | created — index consistency is CI-enforced |
| conductor/decisions/ADR-0001..0005 | updated | created — five decisions with rejected alternatives |
| README.md | deferred | Conductor's entry section belongs with the installer work; the README currently describes upstream accurately, and editing it would modify an upstream-owned file (AC9) |
| AGENTS.md | not-needed | upstream-owned; Conductor adds no rule that belongs there |
| docs/ | not-needed | upstream-owned setup guides; unchanged and still accurate for what they cover |

## Migration strategy

None required. Every change is additive: no existing path is moved, renamed, or removed, and nothing that worked before behaves differently.

## Rollback

The whole change is one branch of additive commits. `git revert` the range, or delete the branch. No upstream file was touched, so reverting restores exactly the pre-change tree. The two new workflow files are inert until merged to the default branch; the scheduled sync will not fire from a feature branch.

## Scope changes

| date | what changed | why | approved by |
|---|---|---|---|
