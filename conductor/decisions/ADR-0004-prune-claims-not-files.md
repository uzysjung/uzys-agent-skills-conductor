# ADR-0004 — Remove the support claim, keep the inherited files

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node scripts/conductor/check-support-claims.js
verified_at_sha: efab9a7
anchors:
  - conductor/support-matrix.json
  - scripts/conductor/lib/support-matrix.js
  - scripts/conductor/check-support-claims.js
-->

**Status:** Accepted · 2026-07-28

## Context

Conductor supports four agents. The repository it forks targets a wider set, and ships material for agents outside those four:

| Material | Size |
|---|---|
| `docs/cursor-setup.md`, `docs/copilot-setup.md`, `docs/windsurf-setup.md`, `docs/gemini-cli-setup.md` | 492 lines |
| `.gemini/commands/*.toml` | 229 lines |
| `hooks/` (six scripts and two guides, one event wired, Claude Code only) | 1,137 lines |

The requirement is that Conductor must not claim support it has not verified. "Delete what we do not support" is the intuitive reading. It is the wrong one, and the measurement says why.

**What actually enters an agent's context every session is skill descriptions and nothing else** — 25 descriptions totalling 7,377 characters, roughly 1,844 tokens. Skill bodies load on demand; commands, hooks, and documentation load only when invoked or read. So the 1,858 lines above cost **zero tokens** until someone asks for them.

Meanwhile deletion has a permanent, recurring cost. Objective 4 of this fork is to stay mergeable with upstream indefinitely. A deleted upstream file conflicts on **every** future sync that touches it, forever, and each conflict must be resolved by re-deleting — a decision that has to be re-made and re-justified each time.

Separately, the redundancy case for pruning *skills* was tested and did not hold. The repository's own collision detector errors at ≥75% pairwise description similarity and warns at ≥50%; across all 25 skills it reports **zero warnings**. There is no measurable redundancy to remove. Pruning skills would be taste asserted as engineering.

## Decision

Delete nothing. Remove the *claim* instead, and make the claim machine-checked.

1. `conductor/support-matrix.json` is the single place a support claim may be made.
2. A cell for an agent outside the official four may only be `UNSUPPORTED` or `NOT_TESTED`. CI rejects anything else.
3. `VERIFIED` and `PARTIAL` must cite evidence produced in this repository. An unevidenced claim fails the build.
4. Every inherited agent carries a note recording that its files come from upstream and that Conductor does not test it.
5. Conductor-owned prose is scanned for support verbs near an inherited agent's name. "Conductor-owned prose" means `conductor/`, the skill this fork adds, **and the fork's README in every language it is written in** — `.github/README.md` is what GitHub renders as the front page, so it is the document a stranger actually reads and the worst possible place for a claim nothing checks. A gate that scans the internal documents and skips the public one is aimed away from the target.

Conductor additionally takes no dependency on `hooks/`, for the reasons in [ADR-0001](ADR-0001-enforcement-in-scripts-not-hooks.md) — the dead weight is neutralised by not building on it, not by removing it.

## Alternatives considered

**Delete the unsupported docs, `.gemini/`, and `hooks/`.** The intuitive reading of the requirement. Rejected on three counts: it saves zero runtime context; it creates permanent merge conflicts against Objective 4; and deleting `.gemini/commands/` additionally breaks `scripts/validate-commands.js`, whose three-directory parity check is upstream-owned — so the deletion would force editing a shared upstream script to repair damage the deletion caused.

**Delete only `hooks/`.** Narrower, and the material genuinely is near-dead. Still rejected: same zero saving, same permanent conflict, and upstream actively maintains those files (a recent upstream commit quotes hook paths in the setup docs), so the conflict would be live rather than theoretical.

**Prune low-value skills from the catalogue.** Rejected on evidence — zero collision warnings at the ≥50% threshold across 25 descriptions. No measurable redundancy exists.

**Document the limitation in the README only.** What most forks do. Rejected because prose drifts: the whole failure mode here is a support claim outliving the verification behind it. A claim that CI cannot check will eventually be wrong and nobody will notice.

## Rejected

- Deleting inherited documentation, command adapters, or hooks.
- Pruning skills without a redundancy signal.
- Recording support status only in prose.

## Consequences

Positive: zero upstream file deletions, so sync conflicts from this decision are zero. Positive: support status is now falsifiable — the negative tests confirm the gate fires on an unevidenced `VERIFIED`, on a claim for an inherited agent, and on generated-file drift.

Positive: the matrix draws distinctions prose usually blurs — *files landed in the right place*, *the agent found them*, and *the skill produced the behaviour it prescribes* are three claims, not one. The first is `VERIFIED`, the second `DOCUMENTED_ONLY` for every agent including Claude Code, and the third has its own row: `VERIFIED` on Claude Code from six execution evals, `NOT_TESTED` on the other three. Splitting them is what let a real result be reported without it quietly inflating into a discovery claim it does not support.

Negative: the repository still contains material irrelevant to Conductor's four agents. A reader browsing `docs/` may reasonably wonder what is supported; they are one link from the matrix, but the ambiguity is real.

Negative: the prose scanner is a heuristic, and specifically a **per-language** one. It matches support verbs near an inherited agent's name, in both word orders, with a bounded window either side for disclaimers — so English "does not support Cursor" and Korean "Cursor를 지원하지 않습니다" both read as disclaimers, while both languages' affirmative forms are caught. That coverage is a list, not a rule: a document published in a third language sits inside the scan and is invisible to it until its verbs are added, and constructions further from the name than the window still slip through ("never claimed to support Windsurf" is not caught today). It is a guard rail, not a proof — the authoritative gate is the JSON schema check. Tracked as B16.

That limitation was found the expensive way. The Korean README shipped inside the scanned set with a fixture asserting it was scanned, and the fixture passed — because it appended an *English* sentence to a Korean file. It proved membership in a list and was read as proving protection. The fixture is now a bilingual table with disclaimers on both sides, and it fails when either word order is removed.

Note on the coupling this decision rests on: requiring a citation and *publishing* it are two separate pieces of code, and until the rules were unit-tested nothing held them together. `lintMatrix` refuses a `DOCUMENTED_ONLY` cell with no `source`, while `renderMatrix` decides whether that `source` reaches the page — and a mutation dropping it from the evidence column survived every check. Both halves are now pinned by test, because a gate that enforces a citation into a document that never shows it is enforcing nothing a reader can use.

## Migration implications

None. No file is removed or moved, so nothing that works today stops working. Anyone using the inherited setup guides is unaffected.

## Upstream synchronization implications

The best available outcome: no upstream file is deleted or modified, so no conflict class is created. Should upstream itself drop an agent, the matrix's `inheritedAgents` entry becomes stale — a documentation update, caught by `check-docs.js` drift when `conductor/support-matrix.json` outlives its anchors, not a merge conflict.
