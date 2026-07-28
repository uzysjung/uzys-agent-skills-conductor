# Conductor

**A fork of [`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills) that makes "done" checkable by someone other than the agent that did the work.**

한국어 문서는 [README.ko.md](README.ko.md)를 참고하세요.

Upstream ships 24 excellent skills, one per phase of the development lifecycle. Conductor adds the thing that sits *above* them — one skill that carries a goal from a sentence to a review-ready pull request — and, more importantly, the enforcement that makes its claims verifiable rather than merely stated.

Everything upstream ships is here, unmodified. Conductor is additive.

---

## Why this fork exists

Three gaps, each verified absent rather than assumed. The evidence is in [GAP-ANALYSIS.md](../conductor/GAP-ANALYSIS.md), with file:line citations and the commands that produced them.

| Gap | What upstream has today |
|---|---|
| **Nothing carries a goal across phases.** | `/build auto` is the closest: it runs a whole plan without stopping between tasks, but it requires a pre-existing spec, never reaches a pull request, does not vary its process by risk, and has no bounded retry. |
| **Nothing decides how much process a change deserves.** | Every workflow costs the same whether the change is a typo or a database migration — so in practice the process is abandoned the first time it is inconvenient. |
| **Nothing makes completion checkable by a third party.** | A skill can instruct an agent to verify its work. Nothing stops the agent from reporting success anyway. |

The third one is the reason for everything else here.

## The one idea

> **A guarantee that lives in prose is a suggestion. A guarantee that lives in a script's exit code is a guarantee.**

A `SKILL.md` file is an instruction to a language model, and an instruction can be reasoned around. `node validate-work-records.js` exiting `1` cannot be. So every rule Conductor claims to enforce is a plain Node script with no dependencies, run by CI — never an agent hook, never a prompt instruction.

That is also why Conductor ships **no agent hooks**: a hook binds one agent, and a policy that binds one of four agents is not a policy. ([ADR-0001](../conductor/decisions/ADR-0001-enforcement-in-scripts-not-hooks.md))

## What is different from upstream

| | Upstream | Conductor adds |
|---|---|---|
| **Goal → PR in one run** | Absent; issues [#178](https://github.com/addyosmani/agent-skills/issues/178) and [#97](https://github.com/addyosmani/agent-skills/issues/97) open | `goal-to-pr-execution` — an eight-state arc from intake to a PR body that quotes evidence |
| **Size-adaptive process** | Absent; issue [#431](https://github.com/addyosmani/agent-skills/issues/431) names it | Ten-dimension risk vector. Size is **derived and recomputed**, never declared — and a single `2` in an irreversible or security-relevant dimension forces LARGE regardless of the total |
| **Bounded autonomy** | "Stop and ask the user" — qualitative | Three attempts per criterion, seven named stop conditions, all machine-checked |
| **Evidence, not assertion** | — | `WORK.md` is sealed with a sha256 over its frozen sections; `LOG.md` is append-only and checked against the previously *committed* version. A criterion is `pass` only when the log holds an exit-0 entry for it |
| **Documentation that cannot rot** | No doc lint in CI at all | Links, a 500-line size policy, freshness metadata, and **drift by commit recency** — an anchor committed after the document that describes it fails the build |
| **Support claims backed by evidence** | Prose; README advertises broad agent support | A JSON matrix where `VERIFIED` without a cited command or path **fails CI**, and the readable table is generated and diffed |

Every one of these ships as a **new file**. No upstream file is modified or deleted — measured on every change, not promised. ([ADR-0004](../conductor/decisions/ADR-0004-prune-claims-not-files.md))

## What is honestly claimed

Conductor officially supports exactly four agents: **Claude Code, Codex, OpenCode, Antigravity**.

The distinction the matrix keeps, which prose usually blurs:

- **The gates behave identically on all four.** They are zero-dependency Node scripts, so this is a property of the code rather than a hope. `VERIFIED` on all four.
- **Whether the skill changes an agent's behaviour** is `VERIFIED` for Claude Code only, from six graded execution evals. It is `NOT_TESTED` for the other three — identical text does not license inferring identical behaviour from a different model.
- **Whether an agent discovers the skill on its own** is `DOCUMENTED_ONLY` everywhere, including Claude Code.

Read the full matrix, with the command run for every cell, in [SUPPORT-MATRIX.md](../conductor/SUPPORT-MATRIX.md). What is deliberately still open is in [BACKLOG.md](../conductor/BACKLOG.md) — including the gaps found by review and carried on purpose.

---

## Install

Conductor's skill is installed like any other, with the third-party [`skills` CLI](https://github.com/vercel-labs/skills):

```bash
npx skills@latest add uzysjung/uzys-agent-skills-conductor --skill goal-to-pr-execution
```

This creates `.agents/skills/goal-to-pr-execution/` and symlinks `.claude/skills/goal-to-pr-execution` at it. **The gates travel with the skill** — `scripts/` and `templates/` are copied too, so an install carries the guarantees rather than a description of them ([ADR-0006](../conductor/decisions/ADR-0006-enforcement-ships-inside-the-skill.md)).

To take upstream's 24 skills as well:

```bash
npx skills@latest add addyosmani/agent-skills
```

> **Before you install:** the CLI overwrites an existing skill directory with no diff, backup, or prompt. That is a property of the CLI, recorded as `UNSUPPORTED` in the matrix, not something Conductor can fix.

## Use it

Say what you want. The skill decides how much process the change earns.

```
"Fix the typo in the installation heading."      → MICRO    3 sections, 2 criteria, no ceremony
"Add retry with backoff to the upload client."   → STANDARD 6 sections, sealed baseline
"Raise the refund authorization ceiling."        → LARGE    + recorded human approval, before any code
```

The last one is not a size judgement about effort. It scores `2` on reversibility, security, and data loss, so it classifies LARGE and HIGH-RISK and **stops for approval** — even when told "ship it, don't wait on me".

What you get is `works/<date>-<slug>/`:

- **`WORK.md`** — the frozen agreement. Intent, scope, and the acceptance criteria, each naming a command that can be run. Sealed once work starts; changing it needs a Scope-changes row.
- **`LOG.md`** — the append-only evidence. Every command, its exit code, PASS/FAIL. Failures included: a failure that was later fixed is the most useful entry in the file.

## Run the gates

From the root of the repository being checked:

```bash
node skills/goal-to-pr-execution/scripts/validate-work-records.js   # the work record and its log
node skills/goal-to-pr-execution/scripts/check-docs.js              # links, size, freshness, drift, index
```

Installed via the CLI, the same commands read `node .agents/skills/goal-to-pr-execution/scripts/…`. They target the repository you are standing in, never the one they live in.

`check-docs.js` needs `conductor/doc-governance.json` at your project root. Without it the gate says so and exits 0 — a pass that checked nothing — and prints the one-line command that turns it on:

```bash
mkdir -p conductor && cp .agents/skills/goal-to-pr-execution/templates/doc-governance.json conductor/doc-governance.json
```

The rules themselves are unit-tested, and the tests are checked for being *able to fail*:

```bash
node --test skills/goal-to-pr-execution/scripts/work-record-test.js      # work-record rules
node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js   # documentation rules
node --test skills/goal-to-pr-execution/scripts/portability-test.js      # survives being installed
```

---

## How this fork tracks upstream

Weekly, by merge — never rebase, never squash, never force-push. The automation opens a **draft** pull request and stops; it never merges, and it never resolves a conflict on its own. Conflicts are rare by construction because the two sides own disjoint paths.

The full operating manual is [UPSTREAM-SYNC.md](../conductor/UPSTREAM-SYNC.md). The reasoning is [ADR-0005](../conductor/decisions/ADR-0005-merge-not-rebase-for-upstream-sync.md).

## Where to read more

[**`conductor/INDEX.md`**](../conductor/INDEX.md) is the entry point — architecture, the gap analysis, the support matrix, the sync policy, the backlog, and every decision record.

Contributions to *upstream* should go to [`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills) directly; see its [CONTRIBUTING.md](../CONTRIBUTING.md).

## License

MIT, inherited from upstream. Conductor's additions are under the same terms. Upstream's authorship is preserved: syncs merge rather than squash precisely so `git blame` keeps pointing at whoever actually wrote a line.
