# ADR-0001 — Enforcement lives in scripts and CI, not in agent hooks

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node skills/goal-to-pr-execution/scripts/check-docs.js
verified_at_sha: c280583
anchors:
  - hooks/hooks.json
  - .claude-plugin/plugin.json
  - .github/workflows/conductor-checks.yml
-->

**Status:** Accepted · 2026-07-28

## Context

Conductor must hold the same guarantees under four agents: Claude Code, Codex, OpenCode, and Antigravity. There are three places a policy could live.

The inherited repository already demonstrates the trap. `hooks/` contains 1,137 lines across six shell scripts and two guides, but:

- `hooks/hooks.json` wires exactly one event, `SessionStart`, to `session-start.sh`.
- That command is bound to `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PROJECT_DIR` — Claude Code environment variables.
- `sdd-cache-*.sh` (241 lines) and `simplify-ignore*.sh` (555 lines) are not wired at all; they are opt-in and installed by hand.
- `.claude-plugin/plugin.json` does not reference `hooks` at any key, so even a plugin install ships no active hook.

So the mechanism most people reach for first already fails for three of four targets, and mostly fails for the fourth.

## Decision

Every Conductor guarantee is implemented as a zero-dependency Node script, invoked by CI and runnable by hand. Conductor adds **no agent hooks at all**, and no Conductor guarantee may depend on one.

Which directory those scripts live in is a separate question, settled later by [ADR-0006](ADR-0006-enforcement-ships-inside-the-skill.md): the gates a project needs in order to use the skill ship inside `skills/goal-to-pr-execution/scripts/`, and the gate that validates this fork's own support claims stays in `scripts/conductor/`. Nothing in this decision depends on the answer — a script is a script wherever it sits.

Where an agent-specific hook would improve the experience, it may be added later strictly as *fast feedback* for a rule that a script already enforces — never as the rule itself.

## Alternatives considered

**Claude Code hooks (`PreToolUse` / `Stop`).** Genuinely the best feedback loop: it can block a bad write at the moment it happens. Rejected as the enforcement layer because it binds one agent out of four. Nothing stops it being added later as an accelerator on top of the scripts.

**Git hooks (`pre-commit`).** Agent-independent and local, which is attractive. Rejected as the primary mechanism because git hooks are not installed by cloning — every contributor must opt in, and any contributor can `--no-verify`. Suitable as a convenience wrapper over the same scripts; not suitable as the guarantee.

**Instructions in `AGENTS.md` / `CLAUDE.md`.** Zero implementation cost, works everywhere, and is what most skill catalogues do. Rejected because it is not enforcement: an instruction to a language model is advice that a sufficiently confident model will reason around, which is the exact failure this project exists to prevent.

**A per-agent adapter implementing the same policy four times.** Rejected: four implementations of one rule is four opportunities to drift, and the drift would be silent.

## Rejected

- Hooks as the enforcement layer.
- Prose as the enforcement layer.
- Duplicating one policy across four agent adapters.

## Consequences

Positive: the guarantees are genuinely agent-independent — `validate-work-records.js` reads files and runs git and never calls an agent, so agent identity cannot change its exit code. That is why the *Deterministic enforcement* row of the support matrix is uniformly `VERIFIED` while every runtime row is not. The rules are unit-testable without an agent in the loop; `work-record-test.js` runs 35 invariant tests in about 100ms.

Negative: feedback arrives later than a hook would give. An agent can write an invalid work record and only learn at the next validation run. This is an accepted trade — correctness of the guarantee beats latency of the warning.

Negative: Node is now a hard requirement for the enforcement layer. The repository already requires it for `validate-skills.js` and the eval runner, so this adds no new dependency.

## Migration implications

None. No existing behaviour changes; the scripts are additive. Existing `hooks/` files are untouched and keep working exactly as before for anyone using them.

## Upstream synchronization implications

This ADR anchors the *evidence* for its claim — the one wired hook, the plugin manifest that ships none, and the workflow that runs the scripts — rather than the scripts themselves. Editing a script's internals does not weaken "enforcement lives in scripts", so anchoring at them would have reported drift on every unrelated change.

Minimal by construction. All new code sits under `scripts/conductor/` or `skills/goal-to-pr-execution/scripts/`, neither of which upstream has. No upstream script is modified, so an upstream change to `scripts/validate-skills.js` or `scripts/lib/skill-lint.js` merges without conflict.

The one coupling: CI. Conductor's checks are added as a **separate workflow file** (`.github/workflows/conductor-checks.yml`) rather than as steps inside upstream's `test-plugin-install.yml`, so upstream edits to its own workflow never conflict with ours.
