# Execution log — 2026-07-28-portable-enforcement-scripts

<!--
  APPEND ONLY. Never edit or delete an entry.
-->

## 2026-07-28T04:22:00Z — E1 — intake — -
command: `-`
exit: 0
result: INFO
notes: Goal normalized. Success criteria are the eight gate commands in WORK.md; the constraint that decides the shape is that no upstream file may be modified or deleted.

## 2026-07-28T04:28:00Z — E2 — intake — -
command: `npx -y skills@latest add addyosmani/agent-skills --skill idea-refine -y && find .agents/skills/idea-refine -type f`
exit: 0
result: PASS
notes: Load-bearing premise verified before designing anything. The CLI copied skills/idea-refine/scripts/idea-refine.sh into .agents/skills/idea-refine/scripts/ with mode 755 intact. Skill-local subdirectories travel, executable bit survives, and upstream already ships one — so this relocation follows an existing convention rather than inventing one.

## 2026-07-28T04:30:00Z — E3 — intake — -
command: `grep -rn "require(" scripts/conductor/*.js scripts/conductor/lib/*.js`
exit: 0
result: INFO
notes: Require graph is a forest, not a graph. work-record.js is required by validate-work-records.js and work-record-test.js; doc-governance.js by check-docs.js; support-matrix.js by check-support-claims.js. Nothing crosses between the moving set and the retained set, so the split needs no shim.

## 2026-07-28T04:32:19Z — E4 — classify — -
command: `node scripts/conductor/validate-work-records.js --freeze 2026-07-28-portable-enforcement-scripts`
exit: 0
result: PASS
notes: STANDARD, risk total 5, no escalating dimension at 2. external_contract scored 1 rather than 2 because the paths being changed exist only on an unmerged draft pull request — nothing has been released, published, or merged, so no consumer can break. Had they shipped, this would be LARGE and gated.

## 2026-07-28T04:34:00Z — E5 — baseline — -
command: `-`
exit: 0
result: INFO
notes: Baseline sealed at 84cdc74fa9c85abf, status ready. Sealed before any file moves, so the agreement is a precondition of the work rather than a description of it.

## 2026-07-28T04:36:00Z — E6 — build — -
command: `git mv` × 7
exit: 0
result: PASS
notes: Five scripts into skills/goal-to-pr-execution/scripts/, two templates into skills/goal-to-pr-execution/templates/. All seven recorded as renames (R), so git blame and log --follow still reach the original authorship. scripts/conductor/ retains check-support-claims.js and lib/support-matrix.js.

## 2026-07-28T04:37:10Z — E7 — verify — AC1
command: `node --test skills/goal-to-pr-execution/scripts/work-record-test.js`
exit: 0
result: PASS
notes: 35/35 at the new path. The relative require ./lib/work-record survives the move unchanged, which is the whole reason each CLI was kept beside its library.

## 2026-07-28T04:37:40Z — E8 — verify — AC2
command: `node skills/goal-to-pr-execution/scripts/validate-work-records.js`
exit: 0
result: PASS
notes: Both records validate. Root resolution comes from the working directory, not __dirname, so running the validator from inside the skill still targets the repository.

## 2026-07-28T04:38:05Z — E9 — verify — AC3
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 1
result: FAIL
notes: 10 dead anchors across ARCHITECTURE, BACKLOG, GAP-ANALYSIS, INDEX and ADR-0002 — every document that named a moved file. Expected at this point and left failing deliberately: the gate catching its own author's move is the evidence that it works.

## 2026-07-28T04:39:30Z — E10 — build — -
command: `-`
exit: 0
result: INFO
notes: Both CI workflows repointed. doc-governance.json: the two template exemptions dropped, because the templates now sit outside the governed prefix by construction rather than by exception.

## 2026-07-28T04:41:00Z — E11 — build — -
command: `-`
exit: 0
result: INFO
notes: ADR-0006 written. Four alternatives rejected with reasons: status quo plus disclosure, back-compat shims at the old paths, moving the support-claim gate too, and publishing the scripts as an npm dependency.

## 2026-07-28T04:42:00Z — E12 — build — -
command: `-`
exit: 0
result: INFO
notes: portability-test.js written — reproduces the CLI's copy into a scratch git repository and runs the gates from there. Grounded in E2: the CLI's directory-copying behaviour was measured before this test was designed to imitate it.

## 2026-07-28T04:42:40Z — E13 — verify — AC8
command: `node --test skills/goal-to-pr-execution/scripts/portability-test.js`
exit: 1
result: FAIL
notes: 5/8. Three distinct findings, all real. (1) The self-containment scanner matched its own pattern literal and reported only itself. (2) The shipped WORK.md template declares STANDARD against an all-zero risk vector, so copying it as S2 instructs produces a record that fails validation. (3) The starter config governs docs/, which makes docs/INDEX.md a governed document needing its own freshness block — the test had not given it one.

## 2026-07-28T04:44:00Z — E14 — build — -
command: `-`
exit: 0
result: INFO
notes: Finding 1 fixed by assembling the needle at runtime, so the file stays subject to its own rule. Finding 2 kept rather than fixed: an unclassified record must not validate, so the template's contradiction is a forcing function — now documented in the template and in S2, and asserted as fail-then-pass rather than pass. Finding 3 fixed in the test. Also: SKILL.md repointed and its disclosure note inverted; the starter config now drops .agents/ and .claude/ from the walk so vendored skills cannot redden an adopter's build.

## 2026-07-28T04:44:30Z — E15 — verify — AC8
command: `node --test skills/goal-to-pr-execution/scripts/portability-test.js`
exit: 0
result: PASS
notes: 8/8. Proves presence, runnability through both .agents/skills/ and the .claude/skills symlink, that the gates report on the host project rather than on Conductor, and that the shipped starter config makes the documentation gate bite and then pass.

## 2026-07-28T04:45:00Z — E16 — docs — -
command: `-`
exit: 0
result: INFO
notes: Nine documents repointed. GAP-ANALYSIS gains F5b (the CLI copies skill subdirectories, executable bit intact) — the fact this whole change rests on. support-matrix.json gains a fourteenth capability, enforcement-travels-with-skill, evidenced by the portability test rather than by argument. BACKLOG closes the skills-CLI limitation and opens B11: this test reproduces the CLI, it does not run it.

## 2026-07-28T04:45:20Z — E17 — verify — AC4
command: `node scripts/conductor/check-support-claims.js`
exit: 0
result: PASS
notes: 14 capabilities, 56 cells, every claim evidenced; SUPPORT-MATRIX.md regenerated with --write and re-verified clean. The retained gate was unaffected by the split, which is what its staying behind was supposed to demonstrate.

## 2026-07-28T04:45:35Z — E18 — verify — AC3
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: PASS
notes: 103 files, 11 governed, 0 errors. Ten warnings remain, all "anchor has uncommitted edits" — they clear when document and anchor land in one commit, which is exactly the behaviour the drift rule rewards.

## 2026-07-28T04:45:38Z — E19 — verify — AC1
command: `node --test skills/goal-to-pr-execution/scripts/work-record-test.js`
exit: 0
result: PASS
notes: 35/35 after all edits.

## 2026-07-28T04:45:40Z — E20 — verify — AC2
command: `node skills/goal-to-pr-execution/scripts/validate-work-records.js`
exit: 0
result: PASS
notes: 2 records, 0 errors.

## 2026-07-28T04:45:42Z — E21 — verify — AC6
command: `node scripts/validate-skills.js`
exit: 0
result: PASS
notes: 25 skills, 0 errors, 0 warnings. Upstream's validator reads SKILL.md and ignores sibling files, and upstream's own idea-refine already ships four of them.

## 2026-07-28T04:45:44Z — E22 — verify — AC7
command: `node scripts/run-evals.js --min-rank1 80`
exit: 0
result: PASS
notes: 131 checks, rank-1 88% (70/80) — unchanged from before this work. Expected: routing is computed from descriptions, and no description changed.

## 2026-07-28T04:45:50Z — E23 — verify — AC5
command: `grep -rn --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=works -e scripts/conductor/validate-work-records -e scripts/conductor/check-docs -e scripts/conductor/work-record-test -e scripts/conductor/lib/ . ; test $? -eq 1`
exit: 1
result: FAIL
notes: Three matches, and all three are correct. The pattern scripts/conductor/lib/ also catches lib/support-matrix.js, which deliberately did not move. The criterion was miswritten, not the tree — a criterion that fails on the right answer is a bug in the criterion.

## 2026-07-28T04:46:10Z — E24 — baseline — -
command: `node skills/goal-to-pr-execution/scripts/validate-work-records.js --freeze 2026-07-28-portable-enforcement-scripts`
exit: 0
result: PASS
notes: AC5's pattern narrowed to the two libraries that actually moved, recorded as a Scope changes row, and re-sealed from 84cdc74fa9c85abf to e9b417f94676b6f2. Editing the criterion silently would have left no trace that the bar moved; the row is the trace.

## 2026-07-28T04:46:30Z — E25 — verify — AC5
command: `grep -rn --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=works -e scripts/conductor/validate-work-records -e scripts/conductor/check-docs -e scripts/conductor/work-record-test -e scripts/conductor/lib/work-record -e scripts/conductor/lib/doc-governance . ; test $? -eq 1`
exit: 0
result: PASS
notes: No live reference points at a moved script's old path.

## 2026-07-28T04:49:00Z — E26 — verify — AC3
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 1
result: FAIL
notes: Passed before the commit and failed after it — the same local-pass/CI-fail shape as the P0 run. ADR-0003 anchors SKILL.md and ADR-0004 anchors support-matrix.json; both anchors moved in b6fce73 while the ADRs did not, so an uncommitted-anchor warning became a committed-anchor error. The gate had warned about exactly these two documents beforehand. It was not missed by the tool; it was missed by me, among nine other warnings.

## 2026-07-28T04:51:00Z — E27 — retry — AC3
command: `node scripts/validate-commands.js && node scripts/run-evals.js --min-rank1 80 && node scripts/conductor/check-support-claims.js`
exit: 0
result: PASS
notes: Triggered by E26. Re-ran each stale document's own verified_by command rather than editing the SHA to silence it — ADR-0003 still holds (8 commands, no new one added) and ADR-0004 still holds (no inherited file deleted, one evidenced claim added), so both were re-verified at b6fce73 and stamped. Also widened the dirty-anchor warning to state its consequence, since a warning that does not say it will become a failure reads as noise. That edit touches doc-governance.js, so ARCHITECTURE.md and BACKLOG.md — which anchor it — are re-verified in the same commit.
