# Gap analysis — upstream vs Conductor

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node skills/goal-to-pr-execution/scripts/check-docs.js && node scripts/conductor/check-support-claims.js
verified_at_sha: faea23b
anchors:
  - scripts/conductor/check-support-claims.js
  - skills/goal-to-pr-execution/SKILL.md
  - skills/goal-to-pr-execution/scripts/lib/work-record.js
  - conductor/support-matrix.json
-->

Baseline: this fork was at **exactly** `7829ffd90d973b6325f5f12f1b1226dcace74443`, identical to `upstream/main` — 0 ahead, 0 behind, empty `git diff`. Every local file was therefore a valid primary source for upstream's state.

Findings are split four ways: **Fact** (verified from source, docs, or a command that was run), **Gap** (verified absent or insufficient), **Hypothesis** (needs an experiment), **Rejected** (considered and not adopted).

## Facts

| # | Fact | Evidence |
|---|---|---|
| F1 | `/build auto` already runs a whole plan without stopping between tasks | `.claude/commands/build.md:27-42` — requires a spec at a known path, single approval checkpoint, one commit per task |
| F2 | `/build auto` starts from a plan, never reaches a PR, and has no size routing or bounded retry | Same file: no PR step, no classification, stop conditions are qualitative |
| F3 | Upstream has no `package.json` and ships no installer | `gh api .../contents/package.json` → 404; `npm test` documented as "not applicable" |
| F4 | The advertised `npx` installer is third-party (`vercel-labs/skills`), not upstream-controlled | README.md:45-57; maintainer confirms in issue #361 |
| F5 | The skills CLI installs `skills/<name>/` and nothing outside it | Ran `npx skills@latest add addyosmani/agent-skills --all` in an empty repo: commands 0, personas 0, hooks 0, `references/` 0 |
| F5b | It does install everything *inside* it: nested subdirectories, sibling subdirectories, and the executable bit | Two installs, both with the real CLI. Upstream's `idea-refine` alone → `.agents/skills/idea-refine/scripts/idea-refine.sh` at mode 755 beside its three loose `.md` files, which is what shows the convention is upstream's already. Then this fork's own `goal-to-pr-execution` from tag `portability-evidence-2026-07-28` → all 10 files, including `scripts/lib/` at depth 2 and `templates/` as a second sibling directory. The first install alone would not have shown either shape survives. The ref is a tag rather than a branch so the command stays runnable after the branch it was tested on is gone; a commit SHA would have been better still, but the CLI rejects one |
| F6 | Consequently, skill links to `references/*.md` are dead after install | `security-and-hardening/SKILL.md` links it at lines 77, 303, 427; `find . -name security-checklist.md` → 0 hits |
| F7 | The CLI overwrites modified user files with no backup under `-y` | Wrote sentinel text into an installed SKILL.md, re-ran install, first line became `---` |
| F8 | Uninstall leaves empty directories and a stale `skills-lock.json` | `npx skills remove --all` exit 0, residue confirmed by `find` |
| F9 | Re-install is idempotent | Second identical run: exit 0, still exactly 24 entries |
| F10 | `.agents/skills/` is read by Codex, OpenCode, and Antigravity; Claude Code needs `.claude/skills/` | `codex-rs/core-skills/src/loader.rs:139-143`; `packages/opencode/src/skill/index.ts:21-23`; antigravity.google/docs/skills. The CLI symlinks `.claude/skills/<n>` → `../../.agents/skills/<n>` |
| F11 | Claude Code merged custom slash commands into skills | code.claude.com/docs/en/skills.md — the slash-commands page is byte-identical (same md5, 72905 bytes) |
| F12 | Antigravity's workflow file format and on-disk path are undocumented | Neither `/docs/rules-workflows` nor `/docs/ide/workflows` states a path; they are created through the IDE panel |
| F13 | OpenCode **does** scan `.opencode/command(s)/**/*.md` | `packages/opencode/src/config/command.ts:13-24` — upstream's `AGENTS.md:36` states the opposite |
| F14 | `.codex-plugin/plugin.json` is Codex's first discoverable manifest path, and `.claude-plugin/plugin.json` is also accepted | `codex-rs/exec-server-protocol/src/protocol.rs:46-50` |
| F15 | Only one CI workflow exists, and it is the repository's highest-collision file | `.github/workflows/test-plugin-install.yml`, 4 jobs; PR #424 and PR #362 both touch CI concurrently |
| F16 | No skill descriptions are redundant | The repo's own collision check errors at ≥75% and warns at ≥50% similarity; across 25 skills it reports **0 warnings** |
| F17 | Only skill descriptions enter context every session — 7,377 chars (~1,844 tokens) across 25 skills | Measured by summing `description:` frontmatter; bodies load on demand per `docs/skill-anatomy.md` |
| F18 | Upstream is actively maintained and busy | 86 commits in the trailing 30 days; ~60+ open PRs, 49 open issues |

## Gaps

Each row: what is missing, what exists today, what Conductor does, and how likely it is to collide with upstream.

| Capability | Upstream state | Conductor change | Collision risk |
|---|---|---|---|
| **Goal normalization** | `interview-me` and `idea-refine` elicit intent; nothing converts a goal into runnable acceptance criteria | S0 INTAKE, with the gate that every criterion must name a command | **None** — new file |
| **Autonomous bounded loop** | `/build auto` (F1) is plan-first and unbounded in retries | S3–S4R with three attempts per criterion and seven named stop conditions | **None** — new file |
| **Task-size adaptive workflow** | Absent. Issue **#431** (opened 2026-07-27) names it precisely; no maintainer reply | Ten-dimension risk vector, size derived not declared, escalating dimensions force LARGE | **None** — new file |
| **PR-level end-to-end execution** | Absent. Issues **#178** (commit/PR step) and **#97** (autonomous loop) open and unresolved | S7 PACKAGE produces branch, commits, and a PR body quoting evidence | **None** — new file |
| **Independent verification** | `code-review-and-quality` and `doubt-driven-development` prescribe fresh-context review; nothing checks it happened | S5, plus `done` requiring exit-0 evidence per criterion | **None** — new file |
| **Retry / stop policy** | Qualitative ("stop and ask the user") | `attempts` column capped at 3, enforced by the validator | **None** — new file |
| **Work-state persistence** | Three competing PRs — **#237** handoff, **#331** session-quality-gate, **#429** repository-memory — **deliberately blocked** by the maintainer pending one unified design | `works/<id>/WORK.md` + `LOG.md`, fork-owned | **None on files; near-zero upstream acceptance** — see Hypotheses |
| **Spec freeze / evolution** | `spec-driven-development` has no baseline seal. PR **#383** adds delta-spec guidance and is the largest collision surface in this area | sha256 seal over the frozen block; Scope-changes row required to amend | **None** — Conductor does not edit `spec-driven-development` |
| **Append-only evidence log** | Absent | `LOG.md`, enforced against the previously committed version as a prefix | **None** — new file |
| **Documentation drift detection** | No doc-lint in CI at all. PR **#426** added Markdown link/anchor validation and was **closed** as disproportionate maintenance | `check-docs.js`: links, 500-line size policy, freshness metadata, commit-recency drift | **None on files.** Precedent says upstream would decline it; that is why it ships fork-owned |
| **Machine-checked support matrix** | Prose only. Issue **#370** asked for one; PR **#384** implemented a docs version and was **closed** because a second hand-maintained structure would itself drift | JSON as the single source, markdown **generated** and diffed in CI, `VERIFIED` requires evidence | **None on files.** The generated-artifact design answers exactly the objection that closed #384 |
| **Verified four-agent support** | CI exercises Claude Code only; README advertises "70+ agents" | Discovery stays `DOCUMENTED_ONLY` everywhere; a separate row records that the skill's *behaviour* is `VERIFIED` on Claude Code (6 evals, 25/25) and `NOT_TESTED` elsewhere | **None** — new file |
| **npx installation** | Delegated to a third-party CLI with the defects in F5–F8; issue **#361** open, maintainer has chosen not to patch around it | Documented honestly; the gap is named rather than papered over | **None** |
| **Skill behaviour eval** | Strong: 3 tiers, CI-enforced minimums, routing floor | Reused unchanged; one new case file with six behavioural scenarios | **None** — new case file |

## Hypotheses

Things that need an experiment before they can be asserted.

- **H1 — Runtime discovery on Codex, OpenCode, and Antigravity.** File placement is verified (F5, F10); the agents reading those files is documented, not executed. Needs a container per agent running a real invocation. Until then the matrix says `DOCUMENTED_ONLY`, including for Claude Code — the behavioural evals inject the skill rather than letting it be discovered, so they do not close this.
- **H1b — Behaviour on Codex, OpenCode, and Antigravity.** Now measured on Claude Code: six execution evals, 25/25 expectations, including the HIGH-RISK case halting against an explicit "don't wait on me". The same six cases need running under `codex exec`, `opencode run` and `agy -p` before the row moves off `NOT_TESTED` for them.
- **H2 — Antigravity command adapter.** Blocked by F12: no published on-disk contract. Any adapter written today would be a guess. Needs Antigravity docs to publish a workflow file format.
- **H3 — Upstream acceptance of any of this.** The rejection record is consistent: lifecycle-orchestrator skills closed as duplicating `using-agent-skills` (**#326**, **#250**), maintainer position "orchestration lives in commands here" (**#57**), doc-validator closed (**#426**), support matrix closed (**#384**), work-record proposals frozen (**#237**). **The evidence says every major Conductor component would be declined upstream today.** Conductor is therefore a fork-owned harness, and this PR targets the fork.
- **H4 — A first-party bootstrap installer.** Justified by F5–F8: the CLI cannot install repo-root `references/`, and **11 of the 24 upstream skills reference a file there**, so those links are dead after install (`grep -rlE "references/[A-Za-z0-9_-]+\.md" skills/` → 11 directories). Needs an npm package name and a publish decision, both of which are the repository owner's to make. Deferred, not rejected. Its scope shrank once F5b was measured: Conductor's own gates and templates now travel inside the skill (ADR-0006), so an installer would exist to repair *upstream's* skills, not this one.
- **H5 — An `.opencode/command/` entry point.** F13 shows the path is real and F11 shows Claude Code would accept one too. Deferred: it would give two of four agents a second entry point before the first has been exercised.

## Rejected

| Considered | Why not |
|---|---|
| Extend `/build auto` instead of adding a skill | It is a Claude/Gemini/Antigravity **command** in three files. Extending it means editing three upstream files plus their parity check, for a capability that has to work on Codex and OpenCode too, where those commands do not exist |
| Add a `/conduct` slash command | `validate-commands.js` enforces three-directory parity, so one command forces an adapter for an agent outside the supported four — see ADR-0003 |
| Delete inherited docs, `.gemini/`, and `hooks/` | Zero context saving (F17), permanent merge conflicts, and deleting `.gemini/commands/` would break upstream's own parity check — see ADR-0004 |
| Prune "redundant" skills | F16: zero collision warnings across 25 descriptions. No measurable redundancy exists |
| Enforce policy through agent hooks | Only `SessionStart` is wired, bound to Claude Code env vars, and the plugin manifest does not ship hooks — see ADR-0001 |
| Add Conductor jobs to `test-plugin-install.yml` | F15: highest-collision file, two concurrent PRs touching CI. A separate workflow file conflicts with nothing |
| Store run state in a status JSON | Git and the test suite already hold it. The only derived value kept is the baseline seal, which cannot be derived from what it seals |
| Propose this upstream now | H3. Three work-record PRs are already frozen pending a unified design; a fourth arrival would be closed on the maintainer's stated overlap policy |

## Collision check against live upstream work

Conductor touches **no file** that any flagged open PR touches.

| Open PR | Files it touches | Conductor overlap |
|---|---|---|
| #383 spec evolution | `spec-driven-development`, `planning-and-task-breakdown`, their eval case, all three command dirs | none |
| #380 orchestration rules | `AGENTS.md`, `references/orchestration-patterns.md` | none |
| #428, #424 lint rules | `scripts/lib/skill-lint.js` + test, CI workflow | none |
| #362 duplicate-skill CI | new `.github/workflows/duplicate-skill-label.yml` | none — Conductor adds differently-named workflow files |
| #426 link validator (closed) | would have added a doc validator | none — different file, fork-owned |

Every Conductor path is new: `conductor/`, `scripts/conductor/`, `works/`, `skills/goal-to-pr-execution/`, `evals/cases/goal-to-pr-execution.json`, `evals/fixtures/goal-to-pr-execution/`, `.github/workflows/conductor-*.yml`. No upstream file is modified or deleted.
