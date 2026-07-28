# Conductor documentation index

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node skills/goal-to-pr-execution/scripts/check-docs.js
verified_at_sha: effafd9
anchors:
  - skills/goal-to-pr-execution/scripts/check-docs.js
  - skills/goal-to-pr-execution/scripts/validate-work-records.js
  - scripts/conductor/check-support-claims.js
  - conductor/doc-governance.json
-->

Conductor is a fork of [`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills) that adds autonomous goal-to-PR execution, size-adaptive workflow routing, and an enforced documentation lifecycle.

`check-docs.js` fails when a governed document is missing from this index, so this file cannot silently fall behind. Where the rule has no subject it stands down and prints why — and where "no subject" is ambiguous, because the configured governed paths match nothing at all, it warns instead of passing quietly.

## Start here

| Document | What it answers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the pieces fit, where the guarantees live, what is owned by whom |
| [GAP-ANALYSIS.md](GAP-ANALYSIS.md) | What upstream already does, what it does not, and the evidence for each |
| [SUPPORT-MATRIX.md](SUPPORT-MATRIX.md) | Which agents are supported, to what degree, backed by what evidence — **generated** |
| [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md) | How upstream changes get in, and what to do when they conflict |
| [BACKLOG.md](BACKLOG.md) | Confirmed review findings carried deliberately, and what would close each |

## Decisions

| ADR | Decision |
|---|---|
| [ADR-0001](decisions/ADR-0001-enforcement-in-scripts-not-hooks.md) | Enforcement lives in scripts and CI, not in agent hooks |
| [ADR-0002](decisions/ADR-0002-risk-vector-classification.md) | Work size is derived from a ten-dimension risk vector, not diff size |
| [ADR-0003](decisions/ADR-0003-no-new-slash-command.md) | The skill is the entry point; no new slash command |
| [ADR-0004](decisions/ADR-0004-prune-claims-not-files.md) | Remove the support claim, keep the inherited files |
| [ADR-0005](decisions/ADR-0005-merge-not-rebase-for-upstream-sync.md) | Sync by merging, never by rebasing |
| [ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md) | Enforcement the skill needs ships inside the skill; claims about this fork stay out |

## Machine-readable sources

These are validated by CI and are authoritative over any prose that describes them.

| File | Role |
|---|---|
| `support-matrix.json` | The only place a support claim may be made. `SUPPORT-MATRIX.md` is rendered from it and diffed |
| `doc-governance.json` | Scope and thresholds for the documentation gate. Excludes `.agents/skills/` and `.claude/skills/`, where the skills CLI installs other people's work — their documents are not this project's to fix, and their broken links are not this project's to fail on |

## The skill

[`skills/goal-to-pr-execution/`](../skills/goal-to-pr-execution/SKILL.md) — the portable core, and since [ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md) the gates it names. `SKILL.md` carries only `name` and `description` frontmatter, so all four supported agents read it identically; `scripts/` and `templates/` travel with it, so an install carries the guarantees rather than a description of them.

| Path | Role |
|---|---|
| `scripts/validate-work-records.js` | Work-record gate, and `--freeze` for classification |
| `scripts/check-docs.js` | Documentation gate — links, size, freshness, drift, index |
| `scripts/work-record-test.js` | Invariant tests for the work-record rules |
| `scripts/doc-governance-test.js` | Invariant tests for the documentation rules |
| `scripts/portability-test.js` | Reproduces a skills-CLI install into a scratch repository and runs the gates there. It imitates the CLI rather than invoking it — see B11 |
| `templates/WORK.md`, `templates/LOG.md` | Baseline and append-only evidence-log templates |
| `templates/doc-governance.json` | Starter config, so the documentation gate is not inert in a fresh project |

## Running the gates

```bash
node --test skills/goal-to-pr-execution/scripts/work-record-test.js      # work-record rules
node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js  # documentation rules
node --test scripts/conductor/support-matrix-test.js                    # support-claim rules
node --test skills/goal-to-pr-execution/scripts/portability-test.js     # install-and-run path
node skills/goal-to-pr-execution/scripts/validate-work-records.js       # work records under works/
node skills/goal-to-pr-execution/scripts/check-docs.js                  # links, size, freshness, drift, index
node scripts/conductor/check-support-claims.js                          # evidence-backed claims, front page included
```

The fork's front page is [`.github/README.md`](../.github/README.md) ([한국어](../.github/README.ko.md)), not the root `README.md` — GitHub resolves `.github/` first, so upstream's README stays byte-identical and this fork still has something to say on arrival. Both are inside the support-claim scan, which reads English and Korean — see [ADR-0004](decisions/ADR-0004-prune-claims-not-files.md) for why that is a list rather than a rule, and B16 for what it still misses.

Upstream's own gates still apply and are re-run in `.github/workflows/conductor-checks.yml`:

```bash
node scripts/validate-skills.js
node scripts/validate-commands.js
node --test scripts/run-evals-test.js
node scripts/run-evals.js --min-rank1 80
```

## Document policy

- 500 lines maximum, repository-wide. Over that, split, index, or archive — do not summarise the content away.
- Governed documents carry a `<!-- conductor:doc -->` block naming an owner, a **runnable** verification command, the commit verified against, and the code paths they describe.
- Drift is detected by commit recency: an anchor last committed after its document is stale, and stale fails CI. Updating code and prose in one commit produces no drift.
- Every governed document must be reachable from this index by a link that resolves — a name mentioned in prose is not a route. The rule stands down where it would guarantee reachability for nobody: no governed paths configured, or the index being the only governed document. When governed paths *are* configured and match nothing, it warns rather than standing down silently — that case cannot be told apart from a config whose paths were renamed away.
