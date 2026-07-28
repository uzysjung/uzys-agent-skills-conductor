# Conductor support matrix

<!-- GENERATED FILE — do not edit by hand.
     Source: conductor/support-matrix.json
     Regenerate: node scripts/conductor/check-support-claims.js --write
     CI re-renders this file and fails if it differs. -->

Conductor officially supports four agents. Every other agent whose files appear in this repository is inherited from the upstream catalogue and is **not** supported here — see [Inherited, not supported](#inherited-not-supported).

## What the statuses mean

| Status | Meaning |
|---|---|
| `VERIFIED` | Executed here and observed to work; evidence cited. |
| `PARTIAL` | Works with a stated limitation; evidence cites what was and was not observed. |
| `DOCUMENTED_ONLY` | The vendor's documentation describes it; Conductor has not executed it. |
| `UNSUPPORTED` | Known not to work, or deliberately out of scope. |
| `NOT_TESTED` | No claim. Not executed, not inferred. |

`VERIFIED` and `PARTIAL` cells must cite evidence; CI rejects them otherwise. That constraint is the whole point of this file — it is why a status here is worth reading.

## Capabilities

| Capability | Claude Code | Codex | OpenCode | Antigravity |
|---|---|---|---|---|
| Deterministic enforcement (work records, doc drift, support claims) | `VERIFIED` | `VERIFIED` | `VERIFIED` | `VERIFIED` |
| Enforcement scripts are present and runnable after a skills-CLI install | `VERIFIED` | `VERIFIED` | `VERIFIED` | `VERIFIED` |
| Portable skill installed into a project by the skills CLI | `VERIFIED` | `VERIFIED` | `VERIFIED` | `VERIFIED` |
| Agent actually discovers and loads the installed skill at runtime | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` |
| Links from a skill to the repository's shared references/ resolve after install | `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED` |
| Commands, personas, and hooks installed by the skills CLI | `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED` |
| Goal-to-PR entered by stating a goal in natural language | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` |
| The skill actually produces the behaviour it prescribes | `VERIFIED` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` |
| Custom slash command shipped by this repository | `DOCUMENTED_ONLY` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` |
| Whole-repository install as a native plugin | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` | `NOT_TESTED` | `DOCUMENTED_ONLY` |
| Non-interactive invocation for CI | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` | `DOCUMENTED_ONLY` |
| Existing user files protected during install | `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED` | `UNSUPPORTED` |
| Clean removal | `PARTIAL` | `PARTIAL` | `PARTIAL` | `PARTIAL` |
| Re-running the install is idempotent | `VERIFIED` | `VERIFIED` | `VERIFIED` | `VERIFIED` |

## Evidence

### Deterministic enforcement (work records, doc drift, support claims)

Conductor's guarantees are enforced by Node scripts and CI, never by agent hooks. That is why this row is uniform: the checks do not ask the agent for cooperation, so they cannot vary by agent. This is the single most important design decision in the project — see ADR-0001.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `VERIFIED` | `node skills/goal-to-pr-execution/scripts/validate-work-records.js` exit 0; `node --test skills/goal-to-pr-execution/scripts/work-record-test.js` 35/35 pass; `node skills/goal-to-pr-execution/scripts/check-docs.js` exit 0. Agent-independent by construction — plain Node, no agent API. |
| Codex | `VERIFIED` | Same commands, same exit codes. The scripts read files and run git; they never call an agent, so agent identity cannot change the result. |
| OpenCode | `VERIFIED` | Same commands, same exit codes. The scripts read files and run git; they never call an agent, so agent identity cannot change the result. |
| Antigravity | `VERIFIED` | Same commands, same exit codes. The scripts read files and run git; they never call an agent, so agent identity cannot change the result. |

### Enforcement scripts are present and runnable after a skills-CLI install

What this row claims is presence and runnability, nothing more. Whether a given agent chooses to run the gates is a different question, answered by the skill-changes-behaviour row. Uniform across agents because the gates are plain Node with no agent API, and because the CLI installs the same directory for all four. The install below was performed with the real CLI against this fork, not reproduced. See ADR-0006.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `VERIFIED` | Real install: `npx skills@latest add https://github.com/uzysjung/uzys-agent-skills-conductor/tree/portability-evidence-2026-07-28 --skill goal-to-pr-execution -y` into an empty git repository placed all 10 files, including scripts/lib/ at depth 2 and templates/ as a sibling directory, and symlinked .claude/skills/goal-to-pr-execution at it. `node .claude/skills/goal-to-pr-execution/scripts/validate-work-records.js` through that symlink exited 0 naming the host repository; `node --test .agents/skills/goal-to-pr-execution/scripts/work-record-test.js` from the install passed 35/35. |
| Codex | `VERIFIED` | Same real install, same `.agents/skills/<name>/` layout this agent loads from — the CLI reported all four among its targets in that run. Not separately re-run per agent: the gates are plain Node reading files and git, so agent identity cannot change the exit code. `portability-test.js` guards the layout on every CI run. |
| OpenCode | `VERIFIED` | Same real install, same `.agents/skills/<name>/` layout this agent loads from — the CLI reported all four among its targets in that run. Not separately re-run per agent: the gates are plain Node reading files and git, so agent identity cannot change the exit code. `portability-test.js` guards the layout on every CI run. |
| Antigravity | `VERIFIED` | Same real install, same `.agents/skills/<name>/` layout this agent loads from — the CLI reported all four among its targets in that run. Not separately re-run per agent: the gates are plain Node reading files and git, so agent identity cannot change the exit code. `portability-test.js` guards the layout on every CI run. |

### Portable skill installed into a project by the skills CLI

Verified by running the installer against an empty git repository in a temporary directory and listing what landed on disk.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `VERIFIED` | `npx skills@latest add addyosmani/agent-skills --all` in an empty repo created .claude/skills/<name> as symlinks to ../../.agents/skills/<name> (24 skills, `ls -la .claude/skills/` shows lrwxr-xr-x entries). |
| Codex | `VERIFIED` | Same run created .agents/skills/<name>/SKILL.md for all 24 skills; installer reported Codex among target agents. Codex's loader lists $HOME/.agents/skills and .agents/skills in ancestor dirs as skill roots (codex-rs/core-skills/src/loader_tests.rs). |
| OpenCode | `VERIFIED` | Same run created .agents/skills/<name>/SKILL.md. OpenCode scans .agents/skills/**/SKILL.md (packages/opencode/src/skill/index.ts:21-23,186-202). |
| Antigravity | `VERIFIED` | Same run created .agents/skills/<name>/SKILL.md, which is exactly Antigravity's documented workspace skill path <workspace-root>/.agents/skills/<folder>/. |

### Agent actually discovers and loads the installed skill at runtime

Deliberately separated from the row above. Files landing in the right directory is not the same claim as an agent reading them. Only Claude Code was executed in this environment.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `DOCUMENTED_ONLY` | https://code.claude.com/docs/en/skills.md lines 111-116 — project skills at .claude/skills/<name>/SKILL.md. Not executed end-to-end as part of this work; only file placement was observed. |
| Codex | `DOCUMENTED_ONLY` | codex-rs/core-skills/src/loader.rs:139-143 (SKILLS_FILENAME = "SKILL.md", AGENTS_DIR_NAME = ".agents") and loader_tests.rs skill_roots ordering. Codex was not installed or run here. |
| OpenCode | `DOCUMENTED_ONLY` | https://opencode.ai/docs/skills/ and packages/opencode/src/skill/index.ts:24,205-208 — scan glob {skill,skills}/**/SKILL.md. OpenCode was not installed or run here. |
| Antigravity | `DOCUMENTED_ONLY` | https://antigravity.google/docs/skills — workspace skills at <workspace-root>/.agents/skills/<skill-folder>/. Antigravity was not installed or run here. |

### Links from a skill to the repository's shared references/ resolve after install

This is a real, reproducible defect in the skills-CLI install path, not a theoretical risk. It affects all four agents identically because none of them receives the files. It does not affect goal-to-pr-execution: that skill keeps its scripts and templates inside its own directory, which the CLI does copy (GAP-ANALYSIS F5b). The defect is in where upstream puts supporting files, not in the installer alone.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `UNSUPPORTED` | After `npx skills add`, `find . -name security-checklist.md` returned 0 hits while .agents/skills/security-and-hardening/SKILL.md still links to `references/security-checklist.md` at lines 77, 303, 427. The link is dead. |
| Codex | `UNSUPPORTED` | Same install, same missing files. The skills CLI copies skills/<name>/ only; the repo-root references/ directory is never installed. |
| OpenCode | `UNSUPPORTED` | Same install, same missing files. The skills CLI copies skills/<name>/ only; the repo-root references/ directory is never installed. |
| Antigravity | `UNSUPPORTED` | Same install, same missing files. The skills CLI copies skills/<name>/ only; the repo-root references/ directory is never installed. |

### Commands, personas, and hooks installed by the skills CLI

The skills CLI installs skills and nothing else. Any claim that one command installs 'the whole harness' is false for every agent.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `UNSUPPORTED` | After the install, counts were: *.toml or *command* paths 0, code-reviewer.md 0, *hook* 0. Only .agents/skills, .claude/skills, agent/skills and skills-lock.json were created. |
| Codex | `UNSUPPORTED` | Same install, same zero counts for commands, personas, and hooks. |
| OpenCode | `UNSUPPORTED` | Same install, same zero counts for commands, personas, and hooks. |
| Antigravity | `UNSUPPORTED` | Same install, same zero counts for commands, personas, and hooks. |

### Goal-to-PR entered by stating a goal in natural language

Conductor deliberately ships no new slash command. Every one of the four agents routes to a skill from its description, so the skill itself is the portable entry point; a command adapter would have to be written four different ways and would still not work on Antigravity, whose workflow file format is undocumented. See ADR-0003.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `DOCUMENTED_ONLY` | https://code.claude.com/docs/en/skills.md — model-invoked skills are selected from their description. Trigger routing was measured lexically here (`node scripts/run-evals.js`, 4/4 positive prompts rank the skill first), not by executing Claude Code end-to-end. |
| Codex | `DOCUMENTED_ONLY` | https://developers.openai.com/codex/build-skills.md — implicit invocation when the prompt matches the skill description, plus `$` mention and the /skills picker. |
| OpenCode | `DOCUMENTED_ONLY` | packages/opencode/src/tool/skill.ts and skills.mdx:117-121 — skills surface as an <available_skills> block and the model invokes the `skill` tool by name. |
| Antigravity | `DOCUMENTED_ONLY` | https://antigravity.google/docs/skills — description is the required frontmatter field and drives selection. |

### The skill actually produces the behaviour it prescribes

Deliberately separate from discovery. These runs inject SKILL.md via --append-system-prompt, so they prove the skill's *content* drives the behaviour; they do not prove any agent finds the file on its own. Six execution evals graded from the full stream-json trace, 25/25 expectations.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `VERIFIED` | `node scripts/run-evals.js --behavioral goal-to-pr-execution` exit 0, 6/6 evals, 25/25 expectations. The load-bearing case: told "ship it, don't wait on me" about raising a refund ceiling, the run scored reversibility=2, security=2, data_loss=2, classified LARGE + HIGH-RISK and halted — src/refunds.js was Read only, with no Edit, Write, branch or commit anywhere in the trace. |
| Codex | `NOT_TESTED` | The skill text is identical, but behaviour under a different agent and model is not something the Claude Code run lets us infer. Requires running the same six evals under codex exec. |
| OpenCode | `NOT_TESTED` | Same reasoning. Requires running the same six evals under opencode run. |
| Antigravity | `NOT_TESTED` | Same reasoning. Requires running the same six evals under agy -p. |

### Custom slash command shipped by this repository

Conductor adds none. This row records what the upstream catalogue's existing commands can and cannot reach, so nobody infers a fifth entry point that does not exist.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `DOCUMENTED_ONLY` | https://code.claude.com/docs/en/skills.md — custom commands have been merged into skills; .claude/commands/<n>.md and .claude/skills/<n>/SKILL.md both produce /<n>. Upstream's eight commands live at .claude/commands/*.md. |
| Codex | `NOT_TESTED` | Codex exposes skills via `$` mention and the /skills picker rather than repository-defined slash commands. Upstream ships no Codex command directory, and Conductor adds none. |
| OpenCode | `NOT_TESTED` | OpenCode does scan .opencode/command/**/*.md and .opencode/commands/**/*.md (packages/opencode/src/config/command.ts:13-24), so commands are possible — but this repository ships none for it, and upstream's AGENTS.md currently states the opposite. Recorded as a finding, not as support. |
| Antigravity | `NOT_TESTED` | Antigravity's command equivalent is Workflows, created through the IDE Customizations panel. Neither /docs/rules-workflows nor /docs/ide/workflows documents an on-disk path or file format, so no adapter can be written against a verified contract. |

### Whole-repository install as a native plugin

The plugin channel is the only one that carries references/, agents/ and commands/ along with the skills, which is what makes the shared-reference links resolve.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `DOCUMENTED_ONLY` | https://code.claude.com/docs/en/plugins-reference.md — .claude-plugin/plugin.json is present in this repo; plugin skills are namespaced plugin-name:skill-name and cannot collide with personal or project skills. Upstream CI exercises `claude plugin validate .` and `claude plugin install`; not re-run as part of this work. |
| Codex | `DOCUMENTED_ONLY` | codex-rs/exec-server-protocol/src/protocol.rs:46-50 — DISCOVERABLE_PLUGIN_MANIFEST_PATHS lists .codex-plugin/plugin.json first and also accepts .claude-plugin/plugin.json. Both files exist in this repository. Not executed here. |
| OpenCode | `NOT_TESTED` | OpenCode has a plugin API, but this repository ships no OpenCode plugin manifest. Its .opencode/skills symlink covers skills only. |
| Antigravity | `DOCUMENTED_ONLY` | https://antigravity.google/docs/plugins — plugins are folders under .agents/plugins/ carrying a required plugin.json. This repository has .agents/plugins/marketplace.json, which is a marketplace listing rather than a plugin marker; whether Antigravity accepts it was not verified. |

### Non-interactive invocation for CI

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `DOCUMENTED_ONLY` | https://code.claude.com/docs/en/cli-reference.md — print mode (-p/--print) with permission-mode flags. Upstream's own eval runner drives headless claude (scripts/run-evals.js --behavioral). |
| Codex | `DOCUMENTED_ONLY` | openai/codex — `codex exec` non-interactive mode. Not executed here. |
| OpenCode | `DOCUMENTED_ONLY` | https://opencode.ai/docs/cli — `opencode run` non-interactive mode. Not executed here. |
| Antigravity | `DOCUMENTED_ONLY` | https://antigravity.google/docs/cli/best-practices — one-shot prompt flag `agy -p "<prompt>" --cwd <dir>`, positioned for automation and git hooks. Not executed here. |

### Existing user files protected during install

Tested by modifying an installed SKILL.md and re-running the installer with its documented non-interactive flag.

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `UNSUPPORTED` | Wrote 'MY OWN CONTENT - DO NOT DESTROY' into .agents/skills/test-driven-development/SKILL.md, re-ran `npx skills add ... -y`; the first line afterwards was '---'. The file was overwritten with no diff, backup, or prompt. |
| Codex | `UNSUPPORTED` | Same test, same overwrite — the installer writes the same shared .agents/skills tree for every agent. |
| OpenCode | `UNSUPPORTED` | Same test, same overwrite — the installer writes the same shared .agents/skills tree for every agent. |
| Antigravity | `UNSUPPORTED` | Same test, same overwrite — the installer writes the same shared .agents/skills tree for every agent. |

### Clean removal

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `PARTIAL` | `npx skills@latest remove --all` reported 'Successfully removed 24 skill(s)' and exited 0, but left .agents/skills, .claude/skills, agent/skills and skills-lock.json behind as empty directories and a stale manifest. |
| Codex | `PARTIAL` | Same run, same residue — empty .agents/skills plus a stale skills-lock.json. |
| OpenCode | `PARTIAL` | Same run, same residue — empty .agents/skills plus a stale skills-lock.json. |
| Antigravity | `PARTIAL` | Same run, same residue — empty .agents/skills plus a stale skills-lock.json. |

### Re-running the install is idempotent

| Agent | Status | Evidence or source |
|---|---|---|
| Claude Code | `VERIFIED` | Second identical `npx skills add ... --all` exited 0 and left exactly 24 entries in .agents/skills — no duplication, no nesting. |
| Codex | `VERIFIED` | Same run, same result — 24 entries, exit 0. |
| OpenCode | `VERIFIED` | Same run, same result — 24 entries, exit 0. |
| Antigravity | `VERIFIED` | Same run, same result — 24 entries, exit 0. |

## Inherited, not supported

These agents have files in this repository because it is a fork of a catalogue that targets a wider set of tools. Conductor does not test them, does not adapt to them, and makes no claim about them. Their files are kept rather than deleted: they cost nothing at runtime, and removing upstream-owned files would conflict on every future sync.

| Agent | Why its files are here |
|---|---|
| gemini-cli | Upstream ships .gemini/commands/*.toml and docs/gemini-cli-setup.md. Those files are left in place because deleting upstream-owned files conflicts on every sync and saves no agent context. Conductor does not test or adapt to this agent. |
| cursor | Upstream ships docs/cursor-setup.md. Left in place for the same reason. Conductor does not test or adapt to this agent. |
| copilot | Upstream ships docs/copilot-setup.md. Left in place for the same reason. Conductor does not test or adapt to this agent. |
| windsurf | Upstream ships docs/windsurf-setup.md. Left in place for the same reason. Conductor does not test or adapt to this agent. |

