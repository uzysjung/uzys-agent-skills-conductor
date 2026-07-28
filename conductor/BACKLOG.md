# Known gaps, carried deliberately

<!-- conductor:doc
owner: uzysjung
last_verified: 2026-07-28
verified_by: node --test skills/goal-to-pr-execution/scripts/work-record-test.js && node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js && node --test scripts/conductor/support-matrix-test.js && node skills/goal-to-pr-execution/scripts/check-docs.js
verified_at_sha: c280583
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
| B13 | `LOG.md` cannot record a run that was *expected* to fail: `result: PASS` with a non-zero exit is rejected, so an expected-failure check has to be demoted to `build` / INFO and stops counting as evidence for a criterion | Found immediately — the harness self-check that proves `mutation-proof.sh` can say no exits 1 by design, and there was no honest way to log it as a verification. Harmless here; wrong for any work whose acceptance criterion *is* a non-zero exit, which is most negative testing | Add an `expect:` field, or a `result: PASS-ON-FAIL`, so the log can state the expected exit rather than assuming zero |
| B10 | Policy constants survive mutation — `MICRO_MAX_TOTAL`, `LARGE_MIN_TOTAL`, `MAX_RETRIES_PER_CRITERION` are not pinned, and classification rule 2 (any dimension at 2 and total ≥ 12) has no test | Changing a threshold breaks no test, so the boundary can move unnoticed | Assert each constant's value and add a case per rule. `doc-governance.js` and `support-matrix.js` were done this way in B9; `work-record.js` is the one still open |

## Accepted, not scheduled

These are properties of the design rather than defects, stated so nobody mistakes them for guarantees.

- **Risk scores are self-assessed.** The validator checks internal consistency, not honesty. A deliberately dishonest vector passes; it is visible in review because the record is committed. Owned by [ADR-0002](decisions/ADR-0002-risk-vector-classification.md).
- **The prose support-claim scanner is a heuristic.** It requires a support verb before an agent name within a short window and can be evaded by rephrasing. The authoritative gate is the JSON schema check. Owned by [ADR-0004](decisions/ADR-0004-prune-claims-not-files.md).
- **The documentation gate is inert until a project configures it.** `check-docs.js` exits 0 with "no gate configured" when `conductor/doc-governance.json` is absent, and a pass that checked nothing is the most expensive kind of green. Mitigated rather than closed: the script now prints the command that turns it on and a starter config ships with the skill. Making an unconfigured run *fail* would break every repository that installs the skill for the work-record gate alone.

## Fixed before merge, listed so the record is not read as clean

Every BLOCKER and HIGH, plus several MEDIUM: the CI-vacuous history checks, the self-resealable baseline, `__dirname`-bound validation targets, third-party code executed under `contents:write`, shell injection from upstream filenames, unconsumed `continue-on-error` gate outcomes, `SIGPIPE` on large sync batches, evidence untied to the sealed command, retry counts untied to the log, the four-versus-five dimension contradiction, duplicate-key parser disagreement, empty-value frontmatter truthiness, basename-substring index matching, and the size policy applying to files this fork may not edit.

The narrative, including the three consecutive CI failures the drift gate raised against its own author, is in [`works/2026-07-28-conductor-p0-foundation/LOG.md`](../works/2026-07-28-conductor-p0-foundation/LOG.md).

Fixed during the relocation ([ADR-0006](decisions/ADR-0006-enforcement-ships-inside-the-skill.md)), found by three independent reviewers who returned no BLOCKER and no HIGH between them: quadratic backtracking in the fenced-code stripper, which mattered only once the scripts began running over markdown nobody here reviews — 113 seconds against 1 millisecond on a 500 KB unterminated fence, byte-identical output across all 107 tracked documents; two portability assertions that checked the *shape* of a remediation path instead of whether it existed, so a wrong path would have passed forever, and a presence check that never executed what it found — both now proven to bite by mutating the code they guard; a temp-directory leak on early throw; unscrubbed `GIT_*` inheritance in the only distributed code that writes git state; a `readFileSync` that followed symlinks out of the install; a missing `if: always()` that let a gate failure silently suppress the duplication scan whose absence reads as "none found"; an unguarded `JSON.parse` of an adopter's config; an `indexPath` with no containment check; remediation text anchored at the shell's cwd while the gate is anchored at the repository root; a support-matrix row marked `VERIFIED` on a reproduction rather than on the real installer, since re-run for real; and an unevidenced "23 of 24" that measurement put at 11 of 24. The narrative is in [`works/2026-07-28-portable-enforcement-scripts/LOG.md`](../works/2026-07-28-portable-enforcement-scripts/LOG.md).

**B9 and B12 closed together**, because B12's fix lived in a CLI with no test harness and fixing it first would have replaced one unverified behaviour with another. `doc-governance.js` now has 41 tests and `support-matrix.js` has 25, in the shape `work-record-test.js` established. The index rule moved out of `check-docs.js` into the library so it could be tested at all, and then gained its precondition: with nothing governed it stands down and says so, because an index that guarantees reachability for zero documents is a check with no subject. Both halves are pinned — [`verify-vacuous-index.sh`](../works/2026-07-28-library-tests-and-vacuous-index/verify-vacuous-index.sh) walks a scratch project through *nothing governed → passes*, *one governed document → the missing index fails again*, *index added → passes*, and [`mutation-proof.sh`](../works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh) breaks eleven rules one at a time and requires a test to notice each.

Writing those tests turned up a defect the end-to-end runs could never have shown: `check-docs.js` trimmed the whole `git status --porcelain` output before reading paths out of it, which strips the leading space of **line one only** — so the first dirty file of every run parsed at the wrong offset, matched no anchor, and lost its warning. Always exactly one, always silently, since the gate was written. The dropped warning is the one that says *committing these anchors without re-stamping turns this into a failure*, so the file it was dropped for is the file whose next commit fails CI with no prior notice. Found by asking why ADR-0001 stayed quiet about an anchor it names that was plainly modified; fixed by parsing the untrimmed output through `parseStatusPaths`, which is now a rule with its own tests rather than four lines inside a CLI. [`verify-dirty-anchor-warning.sh`](../works/2026-07-28-library-tests-and-vacuous-index/verify-dirty-anchor-warning.sh) reproduces it in a scratch repository whose single dirty file *is* line one, and fails before the fix. The narrative is in [`works/2026-07-28-library-tests-and-vacuous-index/LOG.md`](../works/2026-07-28-library-tests-and-vacuous-index/LOG.md).
