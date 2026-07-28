# Execution log — 2026-07-28-fork-readme

<!--
  APPEND ONLY. Never edit or delete an entry.
-->

## 2026-07-28T11:15:00Z — E1 — intake — -
command: `-`
exit: 0
result: INFO
notes: Asked for a README in English and Korean saying why this fork exists, what it changed against upstream, and how to use it. The obvious target is the root README.md, which is upstream-owned — writing there would break the no-upstream-file-modified guarantee that ARCHITECTURE.md states and every sync depends on.

## 2026-07-28T11:18:00Z — E2 — intake — -
command: `-`
exit: 0
result: INFO
notes: Checked rather than assumed: GitHub's documentation states it resolves a README from the .github directory, then the repository root, then docs. So .github/README.md is the front page and the root file stays untouched. Confirmed with the user before writing, because the alternative — replacing the root README — would have needed an ADR and a change to the ownership table, and that is their call rather than mine.

## 2026-07-28T11:35:00Z — E3 — build — -
command: `-`
exit: 0
result: INFO
notes: .github/README.md and .github/README.ko.md, 136 lines each. Deliberately not a translation pair by sentence — the same claims, written natively in each language. Neither restates a support status: both link to SUPPORT-MATRIX.md instead, because a status copied into prose is a status that will outlive its evidence.

## 2026-07-28T11:38:00Z — E4 — build — -
command: `bash works/2026-07-28-fork-readme/verify-readme-is-scanned.sh`
exit: 0
result: PASS
notes: The scanner read conductor/ and the skill and nothing else, so the fork's front page would have been the one document where a false support claim could be published with CI green — the shape of gap B7. Added to the scanned set in the same change that created the files, and proven by putting "Conductor fully supports Cursor" in each one and requiring the gate to fail and name the file. 13 documents scanned before, 15 after.

## 2026-07-28T11:41:00Z — E5 — build — -
command: `bash works/2026-07-28-fork-readme/verify-root-readme-untouched.sh`
exit: 0
result: PASS
notes: The root README.md is byte-identical to 7829ffd. Given its own fixture rather than leaning on the repository-wide check, because it is the specific file under pressure: it is the obvious place to put a fork README, and it will be the obvious place again next time.

## 2026-07-28T11:50:00Z — E6 — verify — -
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 1
result: FAIL
notes: Two stale documents after committing the scanner change. Four documents anchor check-support-claims.js; I read the gate's output through `tail` and acted on the last two, so GAP-ANALYSIS.md and INDEX.md were committed one commit behind their anchor. The gate had warned about all four before the commit. The strengthened wording — "committing the anchors without it turns this warning into a failure" — described exactly what then happened, which is the second time this session that reading a truncated report cost a red build.

## 2026-07-28T11:58:00Z — E7 — verify — AC1
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: PASS
notes: 105 files, 11 governed, 0 errors, 0 warnings. Two more markdown files than before and no new governed document, which is the intended shape — the READMEs are public prose, not governed documentation.

## 2026-07-28T11:58:10Z — E8 — verify — AC2
command: `node scripts/conductor/check-support-claims.js`
exit: 0
result: PASS
notes: 15 Conductor-owned documents scanned, up from 13. No support claimed beyond the official four.

## 2026-07-28T11:58:20Z — E9 — verify — AC3
command: `bash works/2026-07-28-fork-readme/verify-readme-is-scanned.sh`
exit: 0
result: PASS
notes: A false claim appended to each README makes the gate fail and name the file. Without this, AC2 would be a pass that proved only that two unscanned files contain no claims.

## 2026-07-28T11:58:30Z — E10 — verify — AC4
command: `bash works/2026-07-28-fork-readme/verify-root-readme-untouched.sh`
exit: 0
result: PASS
notes: README.md byte-identical to 7829ffd, and the fork's front page exists at .github/README.md.

## 2026-07-28T12:40:00Z — E11 — review — -
command: `-`
exit: 0
result: FAIL
notes: An adversarial necessity audit of the whole fork returned a finding against this record: the support-claim scanner matches an English verb BEFORE the agent name, and Korean puts the verb last. Verified directly — "Conductor는 Cursor를 완전히 지원합니다." appended to README.ko.md produced 0 error(s), PASSED. AC3 passed because its fixture appended an English sentence to a Korean file, so it proved the file was in the scanned set and was read as proving the file was guarded. Membership in a list is not protection.

## 2026-07-28T12:52:00Z — E12 — build — -
command: `bash works/2026-07-28-fork-readme/verify-readme-is-scanned.sh`
exit: 0
result: PASS
notes: Matcher now tries both word orders, with Korean verbs and negations added. The negation window needed a lead as well as a tail, and finding that exposed a pre-existing false positive: "Conductor does not support Cursor" was flagged, because the negation sits before the verb and the lazy match starts at it. That is the single most common honest disclaimer in this repository, and a gate that flags honest disclaimers gets worked around. Fixture rewritten as a bilingual table with disclaimers on both sides — 10 probes.

## 2026-07-28T12:58:00Z — E13 — verify — AC3
command: `bash works/2026-07-28-fork-readme/verify-readme-is-scanned.sh`
exit: 0
result: PASS
notes: 10/10. Proven to bite by mutation rather than asserted: dropping the name-then-verb direction fails 4 probes (every Korean claim), dropping the negation lead fails 1 (the English disclaimer). One case is deliberately left failing and recorded as B16 rather than tuned away — "never claimed to support Windsurf" puts its negation 27 characters from the name, and widening the window until my own examples pass is how a heuristic ends up working only on its own examples.
