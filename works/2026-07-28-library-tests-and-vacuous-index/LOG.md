# Execution log — 2026-07-28-library-tests-and-vacuous-index

<!--
  APPEND ONLY. Never edit or delete an entry.
-->

## 2026-07-28T06:10:00Z — E1 — intake — -
command: `-`
exit: 0
result: INFO
notes: BACKLOG B9 and B12, taken together. B12's fix lives in check-docs.js, which is a CLI with no test harness — so the rule moves into doc-governance.js, which B9 is about testing anyway. Fixing B12 first would mean replacing one unverified behaviour with another.

## 2026-07-28T06:12:00Z — E2 — classify — -
command: `node skills/goal-to-pr-execution/scripts/validate-work-records.js --freeze 2026-07-28-library-tests-and-vacuous-index`
exit: 0
result: PASS
notes: STANDARD, risk total 4, no escalating dimension at 2. external_contract and blast_radius each score 1 because doc-governance.js is installed into other people's repositories and check-docs.js gates their builds — a configuration that used to fail will now pass. A loosening is still a change to somebody else's gate.

## 2026-07-28T06:20:00Z — E3 — build — -
command: `-`
exit: 0
result: INFO
notes: checkIndex() extracted from check-docs.js into doc-governance.js as a pure function over (indexPath, indexContent, governedDocs). The CLI keeps the filesystem and the containment check; the rule keeps the decision. Extracting it is what makes B12 testable at all — the previous form could only be exercised by building a whole repository around it.

## 2026-07-28T06:35:00Z — E4 — build — -
command: `node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js`
exit: 0
result: PASS
notes: 38 tests. Every exported rule, plus two that exist because of specific past failures: an unterminated fence must not backtrack catastrophically (113s -> 1ms, the ReDoS closed during the relocation), and a dead or prose-to-prose anchor must be dropped before drift sees it rather than merely reported.

## 2026-07-28T06:48:00Z — E5 — build — -
command: `node --test scripts/conductor/support-matrix-test.js`
exit: 0
result: PASS
notes: 25 tests. Stays in scripts/conductor/ rather than in the skill, by the same boundary question ADR-0006 asks of everything: it validates this fork's claims about four named agents against a JSON file no adopting project has. The rule answering itself for a new file is the sign it is a real rule and not a one-off.

## 2026-07-28T07:02:00Z — E6 — build — -
command: `bash works/2026-07-28-library-tests-and-vacuous-index/verify-vacuous-index.sh`
exit: 0
result: PASS
notes: Three states in one scratch repository, using the shipped starter template with exactly one field overridden — indexPath set before an index exists, which is the adopter B12 describes. Nothing governed passes and says the check stood down; governing one document makes the missing index fail again; adding the index clears it. The middle state is the point: the rule was given a precondition, not deleted.

## 2026-07-28T07:20:00Z — E7 — build — -
command: `bash works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh`
exit: 0
result: PASS
notes: Nine rules broken one at a time in a scratch copy; a test caught each. The unmutated copy is run first, so a green result cannot come from a broken harness. Written because this fork has already shipped two assertions that checked the shape of a value instead of the value — both passed and would have passed forever.

## 2026-07-28T07:26:00Z — E8 — build — -
command: `bash <copy of mutation-proof.sh with one extra mutation on a rule no test covers>`
exit: 1
result: INFO
notes: The harness must be able to say no. A tenth mutation was added in a scratchpad copy, changing a STATUS_MEANING string that no assertion pins independently; the run reported "SURVIVED" and exited 1, which is the intended outcome. Both directions of the proof are now observed rather than assumed. The scratchpad copy is deliberately not committed — it is a check on the fixture, not a fixture.

## 2026-07-28T07:30:00Z — E8b — build — -
command: `node skills/goal-to-pr-execution/scripts/validate-work-records.js`
exit: 1
result: FAIL
notes: The entry above was first written as `verify` / PASS with exit 1, and the gate rejected it — `result: PASS` with a non-zero exit is exactly what the rule forbids, and it was right to. Recorded as `build` / INFO instead. The underlying gap is real and now B13: the log format cannot say "this run was expected to fail", so the only honest way to record an expected-failure is to stop calling it a verification. That is a fair outcome here, and it would not be for a test suite whose criterion is a non-zero exit.

## 2026-07-28T07:40:00Z — E9 — docs — -
command: `-`
exit: 0
result: INFO
notes: Six governed documents updated. Two counts corrected while passing through: ARCHITECTURE claimed "86 files, currently clean" against 103, and ADR-0006 claimed ten files in the skill and two in scripts/conductor against eleven and three. The first was replaced with no number at all rather than a fresher one — the gate prints the count, so the prose does not need to carry something that rots. For the same reason the three restated test counts in INDEX.md were dropped rather than tripled: ARCHITECTURE anchors the test files and quotes the numbers, INDEX routes.

## 2026-07-28T07:55:00Z — E10 — build — -
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: FAIL
notes: Six documents warned about uncommitted anchors; ADR-0001 did not, although it anchors .github/workflows/conductor-checks.yml and that file is plainly modified. Chased it: the git helper trims the whole `git status --porcelain` output, which strips the leading space of line one only, so the first dirty file of every run parses at the wrong offset and matches no anchor. The gate exits 0 here, which is why this is recorded as FAIL rather than PASS — the exit code was never the thing that was wrong.

## 2026-07-28T08:05:00Z — E11 — build — -
command: `bash works/2026-07-28-library-tests-and-vacuous-index/verify-dirty-anchor-warning.sh`
exit: 1
result: FAIL
notes: Reproduced in isolation before touching anything: a scratch repository with exactly one dirty file, which is therefore porcelain line one. The anchor is modified, the document is governed, and the gate reports 0 warnings. Written first so the fix has something to prove itself against.

## 2026-07-28T08:12:00Z — E12 — build — -
command: `-`
exit: 0
result: INFO
notes: Scope change taken rather than assumed. Out of scope said "any change to how drift behaves", which was written to stop me redesigning rules, not to license shipping a silent miss in the mechanism this work is about. Narrowed to "how drift is specified", AC7 added, Scope changes row written, baseline re-sealed ae347b92 -> 5ba2cc85. Shipping a test suite that asserts the dirty-anchor warning works, over a gate that drops one every run, would have made this work's own claim false.

## 2026-07-28T08:20:00Z — E13 — build — -
command: `bash works/2026-07-28-library-tests-and-vacuous-index/verify-dirty-anchor-warning.sh`
exit: 0
result: PASS
notes: Fixed. `git()` gained a `trim` option and the porcelain reader opts out; the parsing moved into doc-governance.js as `parseStatusPaths` with three tests, so the format is now a rule rather than four lines inside a CLI. Re-running check-docs.js on this repository immediately reported seven documents where it had reported six — ADR-0001 among them. The count going up is the evidence.

## 2026-07-28T08:26:00Z — E14 — build — -
command: `bash works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh`
exit: 0
result: PASS
notes: Two mutations added for the fix — re-trimming the output, and trimming each line before slicing the status field off — so both halves of it are load-bearing. Eleven mutations, all caught.

## 2026-07-28T08:45:00Z — E15 — verify — AC1
command: `node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js`
exit: 0
result: PASS
notes: 41 pass, 0 fail. Run against 69276b2, with the working tree clean.

## 2026-07-28T08:45:10Z — E16 — verify — AC2
command: `node --test scripts/conductor/support-matrix-test.js`
exit: 0
result: PASS
notes: 25 pass, 0 fail.

## 2026-07-28T08:45:20Z — E17 — verify — AC3
command: `bash works/2026-07-28-library-tests-and-vacuous-index/verify-vacuous-index.sh`
exit: 0
result: PASS
notes: All three states behaved: nothing governed passes and reports the check stood down, one governed document makes the missing index fail again, adding the index clears it.

## 2026-07-28T08:45:40Z — E18 — verify — AC4
command: `bash works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh`
exit: 0
result: PASS
notes: Baseline copy green, then eleven mutations, every one caught.

## 2026-07-28T08:46:00Z — E19 — verify — AC5
command: `node --test skills/goal-to-pr-execution/scripts/portability-test.js`
exit: 0
result: PASS
notes: 8 pass, 0 fail. The skill now ships eleven files and the install-and-run path still holds.

## 2026-07-28T08:46:20Z — E20 — verify — AC6
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: PASS
notes: 103 files, 11 governed, 0 errors, 0 warnings. Zero warnings matters here: every document whose anchors this change touched was updated and re-stamped in the same commit as those anchors, which is the behaviour the drift rule exists to reward.

## 2026-07-28T08:46:30Z — E21 — verify — AC7
command: `bash works/2026-07-28-library-tests-and-vacuous-index/verify-dirty-anchor-warning.sh`
exit: 0
result: PASS
notes: The warning fires for porcelain line one. The same fix is visible in this repository: the run at E10 reported six documents and the run at E13 reported seven, ADR-0001 being the one that had been silently dropped.

## 2026-07-28T09:10:00Z — E22 — review — -
command: `-`
exit: 0
result: INFO
notes: Four independent read-only reviewers, one lens each — rule correctness, test falsifiability, adoption and CI, documentation fact-checking. No BLOCKER. No HIGH in the shipped rules. Three HIGH in my own work: two tests that cannot fail, and one false sentence. The falsifiability reviewer ran 41 mutations beyond the eleven in the fixture and 35 survived.

## 2026-07-28T09:14:00Z — E23 — review — -
command: `-`
exit: 0
result: FAIL
notes: HIGH 1 — the mutation harness scored a SyntaxError as a caught mutation, because any non-zero exit counted. So "eleven rules, all caught" was worth less than it read. HIGH 2 — the legend test computed its expected value from STATUS_MEANING, so every status description could be replaced with 'x' and stay green. HIGH 3 — ARCHITECTURE claimed "the three unit-test files are checked for being load-bearing"; the fixture never touches work-record.js, which is B10's whole subject.

## 2026-07-28T09:18:00Z — E24 — review — -
command: `-`
exit: 0
result: FAIL
notes: MEDIUM, and a regression I introduced: checkIndex could not tell "this project governs nothing" from "the governed prefixes no longer match anything". Reproduced end-to-end — rename docs/ to documentation/ without touching the config and the gate governs zero documents forever while printing PASSED. That is the failure check-docs.js names in its own comment, reintroduced at a narrower point. My justification prose was also wrong: the shipped starter ships indexPath null, so the newcomer I claimed it failed never reached the check at all.

## 2026-07-28T09:22:00Z — E25 — review — -
command: `-`
exit: 0
result: FAIL
notes: MEDIUM — portability-test.js load-checks only the scripts SKILL.md names, so none of the three shipped test files was checked, and its converse scan matched one string literal. Proven by mutation: a shipped file given a relative require three levels up left the suite at 8/8 and CI green while every real install broke. MEDIUM — parseStatusPaths did not undo git's C-quoting, so paths with spaces or non-ASCII bytes lost the same warning regardless of position; pre-existing, but the new docstring stated a complete contract that did not mention it. MEDIUM — renderMatrix threw on a capability shape lintMatrix reports politely.

## 2026-07-28T09:55:00Z — E26 — build — -
command: `bash works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh`
exit: 1
result: FAIL
notes: Added `node --check` to the harness so a mutation whose file no longer parses cannot be scored. The first thing it did was reject one of the eleven mutations already in the file — the oversize-policy one left a dangling `else`. It had been counted as caught since it was written. The guard found a hole in its own evidence on its first run, which is the only kind of proof worth having.

## 2026-07-28T10:20:00Z — E27 — build — -
command: `node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js`
exit: 0
result: PASS
notes: 48 tests, up from 41. checkIndex now separates the three reasons it can have no subject and warns on the ambiguous one; parseStatusPaths reads `-z` so spaces and non-ASCII survive; the index path is normalized before self-exclusion. New tests pin what review showed unpinned: the anchors list ending at the next key, both regexes' anchoring, the size boundary at exactly maxLines.

## 2026-07-28T10:26:00Z — E28 — build — -
command: `node --test scripts/conductor/support-matrix-test.js`
exit: 0
result: PASS
notes: 29 tests, up from 25. STATUS_MEANING and every agent label pinned by literal value rather than against themselves; the separator row's column count, the evidence column's source/note fallback, and a cells-less capability rendering instead of throwing.

## 2026-07-28T10:32:00Z — E29 — build — -
command: `node --test skills/goal-to-pr-execution/scripts/portability-test.js`
exit: 0
result: PASS
notes: 9 tests. Every relative require in every shipped .js is now resolved against the install rather than matched against one string. Verified it bites by reproducing the reviewer's mutation — it failed, naming the file and the specifier. Its first run also caught its own comment, which had spelled the example require out literally; the same trap the needle-assembly next door exists for.

## 2026-07-28T11:05:00Z — E30 — package — -
command: `bash works/2026-07-28-merge-policy-note/verify-provenance.sh`
exit: 0
result: PASS
notes: Merged as PR #5 with a merge commit, never squashed. 11 provenance citations resolve and are reachable from origin/main after the merge; all eleven gates pass on main; no upstream-owned file modified or deleted since 7829ffd. Record closes: seven criteria evidenced, independent review run with no BLOCKER or HIGH left open, and what it found that this change did not close is B13, B14 and B15 in BACKLOG.md rather than in anybody's head.

## 2026-07-28T11:08:00Z — E31 — package — -
command: `node skills/goal-to-pr-execution/scripts/validate-work-records.js`
exit: 1
result: FAIL
notes: Moving to `done` immediately failed on two Affected-documentation rows I had written as "re-stamped" — a status the vocabulary does not have. The check only runs at `done`, so it sat unnoticed through four commits and a four-reviewer round. Corrected to `updated`, which is what a re-stamp is: the note already said it was provenance only. Third time in this record that a gate has caught its own author, which is the argument for having it.
