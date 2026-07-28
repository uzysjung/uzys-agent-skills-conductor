# Known gaps, carried deliberately

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node --test skills/goal-to-pr-execution/scripts/work-record-test.js && node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js && node --test scripts/conductor/support-matrix-test.js && node skills/goal-to-pr-execution/scripts/check-docs.js
verified_at_sha: 288b30e
anchors:
  - skills/goal-to-pr-execution/scripts/lib/work-record.js
  - skills/goal-to-pr-execution/scripts/lib/doc-governance.js
  - skills/goal-to-pr-execution/scripts/work-record-test.js
  - skills/goal-to-pr-execution/scripts/doc-governance-test.js
  - scripts/conductor/lib/support-matrix.js
  - scripts/conductor/support-matrix-test.js
-->

Findings from the independent review that were **confirmed real** and deliberately not fixed in the P0 foundation. None is a BLOCKER or HIGH — those were all closed before merge. Recorded here because deferred work that lives only in a reviewer's head is indistinguishable from work nobody noticed.

Method: six independent read-only reviewers, each finding handed to a separate agent instructed to refute it. 79 raw → 62 serious → 30 confirmed, 32 refuted. What follows is the confirmed set that survives in the code today.

Later work adds to this list rather than starting its own. B11 and B12 came from [ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md) and not from that review; anything a change knowingly leaves open belongs here, or it is a limitation only its author knows about.

## Enforcement can still be walked around

| # | Gap | Why it matters | What would close it |
|---|---|---|---|
| B1 | `parseTable` splits on every `|`, so a criterion or verify command containing a pipe is corrupted — and it is corrupted *inside the sealed block* | A perfectly ordinary command (`npm test \| tee log`) silently changes what the baseline sealed | Honour `\|` escaping, or move commands to a fenced block outside the table |
| B2 | Copying or renaming a `works/<id>/` directory resets every history-dependent check | The append-only and re-seal rules both compare against the previous commit *of that path*. A fresh path has no history, so both pass vacuously | Bind the record to its identity — carry the first-commit SHA in the frontmatter and verify the directory has continuous history |
| B3 | A whitespace-only commit to a governed document clears its drift | Drift is commit recency, so touching a document "refreshes" it without re-verifying anything | Compare content hashes rather than commit times, or require `last_verified` to advance |
| B4 | Sections outside `FROZEN_SECTIONS` — Affected documentation, Rollback, Migration strategy — can be edited after the seal without breaking it | The required-section check still catches deletion, but silent rewriting of a rollback plan is invisible | Extend the seal, or add a second seal over the obligations |
| B5 | Log ordering is a lexicographic compare over a timestamp regex that accepts impossible times (`2026-13-45T99:99:99Z`) | Ordering can be gamed with a malformed but accepted timestamp | Parse and validate as a real date, then compare numerically |

## Claims are less pinned than they look

| # | Gap | Why it matters | What would close it |
|---|---|---|---|
| B6 | "Exactly four official agents" is pinned nowhere, and `evidence` is validated only by string length | A fifth agent could be added as `VERIFIED` with twelve characters of plausible-looking text and CI would pass | Pin the expected official set in the linter; require evidence to name a command or a `path:line` |
| B7 | The prose scanner does not read `SUPPORT-MATRIX.md`, and the free text inside `support-matrix.json` is never scanned | A false claim written into an `evidence` or `note` field renders into the published table with CI green | Scan the rendered output too, exempting only the section that lists inherited agents by design |

## Duplication and test coverage

| # | Gap | Why it matters | What would close it |
|---|---|---|---|
| B8 | The classification rules are restated in five places — `work-record.js`, `ARCHITECTURE.md`, ADR-0002, `SKILL.md`, `templates/WORK.md` — and had **already drifted** (the skill said four HIGH-RISK dimensions; the code says five) | Restatement is how documentation lies. The drift was found by review, not by a check | Generate the prose table from the constants, or add a check that the numbers agree |
| B11 | `portability-test.js` reproduces what the skills CLI does; it does not run the skills CLI, and it copies from the working tree rather than from what git ships | If the CLI changes how it copies a skill, the test keeps passing and installs keep breaking. Separately, an untracked or ignored file under the skill makes the test green locally while a real install lacks it — CI's clean checkout catches that one. The reproduction was checked against a real install of *this* skill (F5b), so it is faithful today, not permanently | A scheduled job that installs this fork with the real CLI and runs the gates from the result |
| B16 | The support-claim prose scanner is **per-language by enumeration**, and window-bounded. English and Korean verbs and negations are listed; a document published in a third language is inside the scan and invisible to it. Negations further from the agent name than 16 characters before or 12 after are missed — `never claimed to support Windsurf` is not caught | Found the expensive way: `README.ko.md` shipped inside the scanned set with a fixture asserting it was scanned, and the fixture passed because it appended an *English* sentence to a Korean file. Membership in a list read as protection | Two candidates, neither obviously right. Add verbs per language as translations land, and fail loudly when a scanned file's language has no verb list. Or drop the heuristic and rely on the JSON schema check alone, which ADR-0004 already calls the authoritative one — the prose scanner then stops being a second thing to maintain |
| B14 | **`check-docs.js`'s own logic has no unit tests** — only the library it calls does. Its drift mechanism and its config handling are reachable solely through a real git repository, and both survive mutation: deleting the `anchorSha === docSha` exemption (the "changed together is not drift" rule the architecture calls the behaviour worth rewarding), the `docEntry === ''` early return for an uncommitted document, the `indexPath` containment check, and the `governedExempt` / `maxLinesExempt` / `linkCheckExclude` config filters | Every one of those is a rule this fork states in prose and enforces nowhere a test can see. The two shell fixtures cover two paths through the CLI; they were written to prove two specific behaviours, not to cover it | Make `makeDrift` take an injected `lastCommit` and dirty set so it is testable in-process, and give the config filters a fixture each. Found by the mutation audit in the review of B9 |
| B15 | Branch coverage in the two newly tested libraries is not complete: a second HTML comment in a document, blank and colon-less lines inside a governance block, a whitespace-only `source` satisfying the citation rule, a matrix with no `inheritedAgents` key, the legend's row order, and the truncation suffixes on drift messages all survive mutation | None is load-bearing on its own; together they are the difference between "every export is touched" and "every rule is pinned" | Work through the branch list in the review's coverage table. Lower priority than B14, which covers rules nothing tests at all |
| B13 | `LOG.md` cannot record a run that was *expected* to fail: `result: PASS` with a non-zero exit is rejected, so an expected-failure check has to be demoted to `build` / INFO and stops counting as evidence for a criterion | Found immediately — the harness self-check that proves `mutation-proof.sh` can say no exits 1 by design, and there was no honest way to log it as a verification. Harmless here; wrong for any work whose acceptance criterion *is* a non-zero exit, which is most negative testing | Add an `expect:` field, or a `result: PASS-ON-FAIL`, so the log can state the expected exit rather than assuming zero |
| B10 | Policy constants survive mutation — `MICRO_MAX_TOTAL`, `LARGE_MIN_TOTAL`, `MAX_RETRIES_PER_CRITERION` are not pinned, and classification rule 2 (any dimension at 2 and total ≥ 12) has no test | Changing a threshold breaks no test, so the boundary can move unnoticed | Assert each constant's value and add a case per rule. `doc-governance.js`'s `REQUIRED_META_FIELDS` and `support-matrix.js`'s `STATUSES`, `EVIDENCE_REQUIRED`, `STATUS_MEANING` and agent labels are pinned by value in B9; `work-record.js` is the one still open, and its constants are also the only ones `mutation-proof.sh` does not cover |

## Deletion cases from the necessity audit

Four adversarial auditors were asked whether everything this fork adds on top of upstream is strictly necessary, and were given the measurements up front so they could spend their effort judging rather than counting. **Of 9,203 added lines across 55 files, roughly 7,250 (79%) survived; the sustained deletion cases total about 1,950 lines.** None of them removes a guarantee that has ever fired.

These are cases, not decisions. Each is recorded with what would be lost, so that acting on one is a judgement made against a stated cost rather than a tidy-up.

| # | Lines | Remove | What is lost |
|---|---|---|---|
| D1 | ~400 | The `notes:` prose on **passing** log entries. Keep it on the 16 `FAIL` entries — they are this fork's only corpus of real defects | Nothing the gate reads: it parses `command`, `exit`, `result` and the criterion id |
| D2 | 302 | The four fixtures that have never fired — `verify-vacuous-index.sh`, `verify-readme-is-scanned.sh`, `verify-root-readme-untouched.sh`, `verify-provenance.sh` | Nothing automatic. **No CI job runs any fixture under `works/`** — the two that *have* caught defects (`mutation-proof.sh`, `verify-dirty-anchor-warning.sh`) are also unwired, which is the more useful half of this finding |
| D3 | ~210 | The ten-dimension risk vector and the state diagram in `SKILL.md` | The pre-declared approval gate for LARGE work. It has never fired: across five records no escalating dimension has ever scored **2**. ADR-0002 records the decision, so this is revertible |
| D4 | 218 | ADR-0005 outright; fold ADR-0001 and ADR-0004 into ARCHITECTURE's ownership table | ADR-0005 weighed nothing — force-pushing is prohibited outright, so the alternative it rejects was never available. The operative hazard is the merge-policy section of UPSTREAM-SYNC.md |
| D5 | ~150 | `doc-governance.js`'s anchor-is-a-governed-document rule and `checkIndex`; `check-docs.js`'s size cap and index rule | Rules that govern only fork-authored prose. Compounds with generating `INDEX.md` instead of writing it |
| D6 | ~110 | Have `conductor-upstream-sync.yml` call `conductor-checks.yml` via `workflow_call`; drop the duplication-detector regex | A second hand-maintained eleven-gate list, which was itself the drift risk |
| D7 | ~140 | Dated facts in GAP-ANALYSIS, restatements in ARCHITECTURE, a generated INDEX, re-narration in BACKLOG | Each is a third statement of a decision already recorded twice |

**Costed afterwards, and four of the seven cannot be carried out.** The audit proposed them without running anything; [`verify-blocked-deletions.sh`](../works/2026-07-28-audit-executability/verify-blocked-deletions.sh) demonstrates the first two rather than asserting them.

| Case | Verdict | Why |
|---|---|---|
| D1 (~400) | **blocked** | `LOG.md` is append-only and the rule is enforced. Trimming a `notes:` line on a committed entry fails `validate-work-records.js`. The largest case is the one that cannot be done at all |
| D2 (302) | **blocked** | Every fixture under `works/` is the verify command of exactly one acceptance criterion. Deleting one leaves a criterion marked `pass` naming a command nobody can run — and the gate does **not** notice, so the damage is silent. That silence is its own gap |
| D3 (210) | **premature** | "The approval gate has never fired" rests on five records, all MICRO or STANDARD. Settle it before removing the gate, not by removing it |
| D5 (150) | **premature** | Removes rules built and tested days earlier, on the same never-fired argument |
| D4 (218) · D6 (110) · D7 (140) | **executable** | ~468 lines total |

So the real headline is **~468 lines removable, not ~1,950**. A deletion list nobody has costed is how the next reader starts the same four dead ends.

**Rejected: deleting `README.ko.md`.** The auditor was right that no gate read it — and that is an argument for the ten lines of Korean verbs now in the scanner, not for dropping an audience. Necessity does not decide reach. See B16.

**One factual correction, recorded because the audit's own reasoning rests on it.** The synthesis states that "every escalating dimension is 0 in every record". It is not: `external_contract` is 1 in four of five records, `deployment` in two, `cross_capability` in two. What has never happened is a **2**, which is what forces LARGE. D3's premise — that the approval gate has never fired — holds; its stated evidence does not.

What the audit could not settle, and what would settle it:

- **Does escalation ever trigger?** Five records, one repository, all MICRO or STANDARD. Settle with ten more records, or one deliberately LARGE-shaped goal. If nothing escalates, D3 stops being a case and becomes a conclusion.
- **35 of 56 matrix cells have no execution behind them.** Settle by running the fixtures under the other three agents.
- **The drift gate has never seen upstream move** — every anchor is fork-owned. Settle by pointing one governed anchor at an upstream file before the next sync.
- **Transferability.** Nobody but the author has completed a work record.

## Accepted, not scheduled

These are properties of the design rather than defects, stated so nobody mistakes them for guarantees.

- **Risk scores are self-assessed.** The validator checks internal consistency, not honesty. A deliberately dishonest vector passes; it is visible in review because the record is committed. Owned by [ADR-0002](decisions/ADR-0002-risk-vector-classification.md).
- **The prose support-claim scanner is a heuristic.** It requires a support verb before an agent name within a short window and can be evaded by rephrasing. The authoritative gate is the JSON schema check. Owned by [ADR-0004](decisions/ADR-0004-prune-claims-not-files.md).
- **The documentation gate is inert until a project configures it.** `check-docs.js` exits 0 with "no gate configured" when `conductor/doc-governance.json` is absent, and a pass that checked nothing is the most expensive kind of green. Mitigated rather than closed: the script now prints the command that turns it on and a starter config ships with the skill. Making an unconfigured run *fail* would break every repository that installs the skill for the work-record gate alone.

## Fixed before merge, listed so the record is not read as clean

Every BLOCKER and HIGH, plus several MEDIUM: the CI-vacuous history checks, the self-resealable baseline, `__dirname`-bound validation targets, third-party code executed under `contents:write`, shell injection from upstream filenames, unconsumed `continue-on-error` gate outcomes, `SIGPIPE` on large sync batches, evidence untied to the sealed command, retry counts untied to the log, the four-versus-five dimension contradiction, duplicate-key parser disagreement, empty-value frontmatter truthiness, basename-substring index matching, and the size policy applying to files this fork may not edit.

The narrative, including the three consecutive CI failures the drift gate raised against its own author, is in [`works/2026-07-28-conductor-p0-foundation/LOG.md`](../works/2026-07-28-conductor-p0-foundation/LOG.md).

Fixed during the relocation ([ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md)), found by three independent reviewers who returned no BLOCKER and no HIGH between them: quadratic backtracking in the fenced-code stripper, which mattered only once the scripts began running over markdown nobody here reviews — 113 seconds against 1 millisecond on a 500 KB unterminated fence, byte-identical output across all 107 tracked documents; two portability assertions that checked the *shape* of a remediation path instead of whether it existed, so a wrong path would have passed forever, and a presence check that never executed what it found — both now proven to bite by mutating the code they guard; a temp-directory leak on early throw; unscrubbed `GIT_*` inheritance in the only distributed code that writes git state; a `readFileSync` that followed symlinks out of the install; a missing `if: always()` that let a gate failure silently suppress the duplication scan whose absence reads as "none found"; an unguarded `JSON.parse` of an adopter's config; an `indexPath` with no containment check; remediation text anchored at the shell's cwd while the gate is anchored at the repository root; a support-matrix row marked `VERIFIED` on a reproduction rather than on the real installer, since re-run for real; and an unevidenced "23 of 24" that measurement put at 11 of 24. The narrative is in [`works/2026-07-28-portable-enforcement-scripts/LOG.md`](../works/2026-07-28-portable-enforcement-scripts/LOG.md).

**B9 and B12 closed together**, because B12's fix lived in a CLI with no test harness and fixing it first would have replaced one unverified behaviour with another. `doc-governance.js` now has 48 tests and `support-matrix.js` has 29, in the shape `work-record-test.js` established. The index rule moved out of `check-docs.js` into the library so it could be tested at all, and then gained a precondition per reason it might have no subject: silence where nothing was claimed, a warning where the configured governed paths match nothing — that case is indistinguishable from a config whose paths were renamed away, and passing it quietly is how a gate ends up checking zero documents forever. [`verify-vacuous-index.sh`](../works/2026-07-28-library-tests-and-vacuous-index/verify-vacuous-index.sh) walks a scratch project through *nothing governed → passes*, *one governed document → the missing index fails again*, *index added → passes cleanly*, and [`mutation-proof.sh`](../works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh) breaks 23 rules one at a time.

Writing those tests turned up a defect the end-to-end runs could never have shown: `check-docs.js` trimmed the whole `git status --porcelain` output before reading paths out of it, which strips the leading space of **entry one only** — so that file's path parsed at the wrong offset, matched no anchor, and lost its warning. It fired whenever the leading entry was an *unstaged* change, which is most local runs and no CI run, since CI checks out a clean tree. The dropped warning is the one that says *committing these anchors without re-stamping turns this into a failure*, so the file it was dropped for is the file whose next commit fails CI with no prior notice. Found by asking why ADR-0001 stayed quiet about an anchor it names that was plainly modified; fixed by parsing untrimmed `-z` output through `parseStatusPaths`, which is now a rule with its own tests rather than four lines inside a CLI. `-z` rather than `--porcelain` alone because git C-quotes any path with a space or a non-ASCII byte, and a quoted literal never equals an anchor — the same warning was being lost for every such file regardless of position. [`verify-dirty-anchor-warning.sh`](../works/2026-07-28-library-tests-and-vacuous-index/verify-dirty-anchor-warning.sh) reproduces the positional case in a scratch repository whose single dirty file *is* entry one, and fails before the fix. The narrative is in [`works/2026-07-28-library-tests-and-vacuous-index/LOG.md`](../works/2026-07-28-library-tests-and-vacuous-index/LOG.md).

Four independent reviewers then went over the result and returned no BLOCKER and no HIGH in the shipped rules, but three HIGH in the *tests* — including a legend assertion that computed its expected value from the module it was testing, and a mutation harness that scored a `SyntaxError` as a caught mutation. Both are fixed, and the harness now refuses to score a mutation whose file no longer parses; the first thing that guard did was reject one of the eleven mutations already in the file. What the reviewers found and this change did **not** close is B14 and B15 below.
