# ADR-0003 — The skill is the entry point; Conductor adds no slash command

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node scripts/validate-commands.js && node scripts/run-evals.js --min-rank1 80
verified_at_sha: 7829ffd
anchors:
  - skills/goal-to-pr-execution/SKILL.md
  - evals/cases/goal-to-pr-execution.json
  - scripts/validate-commands.js
-->

**Status:** Accepted · 2026-07-28

## Context

A user should be able to start goal-to-PR work with a single natural-language goal *or* a single command. The command form is the obvious ergonomic win, and the inherited repository already ships eight commands, so adding a ninth looks routine.

It is not, for two independent reasons discovered by inspection rather than assumption.

**Command parity is enforced upstream.** `scripts/validate-commands.js` requires every command to exist in all three of `.claude/commands/*.md`, `.gemini/commands/*.toml`, and `commands/*.toml`, with identical descriptions, and it errors otherwise. Adding one Conductor command therefore forces authoring an adapter for Gemini CLI — an agent outside Conductor's supported four. The alternative, editing `validate-commands.js` to carve out an exception, means modifying a widely shared upstream script, which the repository's own contribution guidance warns against.

**The four agents do not share a command mechanism.** Verified per agent:

| Agent | Command mechanism | Status |
|---|---|---|
| Claude Code | Custom commands have been *merged into skills*; `.claude/commands/x.md` and `.claude/skills/x/SKILL.md` both produce `/x` | documented |
| Codex | Skills invoked by `$` mention or the `/skills` picker; no repository-defined slash-command directory | documented |
| OpenCode | `.opencode/command/**/*.md` and `.opencode/commands/**/*.md` are scanned | documented |
| Antigravity | Workflows, created through the IDE Customizations panel; **no on-disk path or file format is documented** | unknown |

Antigravity is decisive: an adapter cannot be written against a contract that is not published. Any command shipped for it would be a guess presented as support.

## Decision

Conductor ships no new slash command. `skills/goal-to-pr-execution/SKILL.md` is the entry point on all four agents, reached by stating a goal in natural language. All four select skills from the `description` frontmatter field, which is the one mechanism they genuinely share.

Routing quality is measured rather than asserted: `evals/cases/goal-to-pr-execution.json` carries four positive prompts and three negatives with declared owners, and `node scripts/run-evals.js` confirms all four positives rank the skill first.

## Alternatives considered

**Ship the command in all three upstream directories.** Satisfies parity with no script change. Rejected because it means authoring an adapter for an agent Conductor does not test, which is the exact overclaiming the support matrix exists to prevent.

**Patch `validate-commands.js` to exempt Conductor commands.** Rejected: it modifies a shared upstream script — the highest-collision file class in the repository — to buy ergonomics available another way.

**Ship a command only for Claude Code and OpenCode, where the path is known.** Genuinely defensible, and the closest call here. Rejected for this change because it breaks upstream parity CI anyway (the check is directory-based, not agent-based) and because it would give two of four agents a second entry point, making the documentation say "one command, except on half your tools". Reconsider if upstream's parity rule ever becomes opt-in.

**Add an `.opencode/command/conduct.md` only.** Does not trip parity, since the check only looks at the three directories it knows. Deferred rather than rejected: it is additive and safe, but it delivers a second entry point for one agent before the first one has been exercised in practice.

## Rejected

- Authoring a Gemini CLI command adapter.
- Editing `scripts/validate-commands.js`.
- Guessing at Antigravity's workflow file format.

## Consequences

Positive: one entry point, identical on four agents, with zero adapter drift and zero upstream file changes. `node scripts/validate-commands.js` still passes unchanged at 8 commands.

Positive: the entry point improves with the description rather than with four separate files. Adding the skill measurably *improved* catalogue routing — rank-1 went from 86% to 88%.

Negative: no `/conduct`-style shortcut. Users type a goal instead. Discoverability is lower than a command in the palette.

Negative: invocation depends on description matching, which is probabilistic. Mitigated by eval coverage, and bounded by the fact that a user can always name the skill explicitly.

## Migration implications

None. No command is added, renamed, or removed, so no existing invocation changes. If a command is added later it will be additive, and this ADR should be superseded rather than edited.

## Upstream synchronization implications

Strongly positive — this is much of the point. Untouched: `.claude/commands/`, `.gemini/commands/`, `commands/`, and `scripts/validate-commands.js`. Upstream may add, remove, or restructure its commands freely and Conductor will merge cleanly, because Conductor has no opinion in that directory at all.
