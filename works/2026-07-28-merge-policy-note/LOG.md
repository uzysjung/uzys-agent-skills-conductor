# Execution log — 2026-07-28-merge-policy-note

<!--
  APPEND ONLY. Never edit or delete an entry.
-->

## 2026-07-28T05:32:05Z — E1 — intake — -
command: `-`
exit: 0
result: INFO
notes: Two operating facts from the previous work exist only in a commit message: squash-merging here erases the commits eleven governed documents cite as provenance, and the repository now deletes head branches on merge. Neither is enforced by anything, and the first is silent when violated.

## 2026-07-28T05:33:00Z — E2 — classify — -
command: `node skills/goal-to-pr-execution/scripts/validate-work-records.js --freeze 2026-07-28-merge-policy-note`
exit: 0
result: PASS
notes: MICRO, risk total 0 — the first MICRO record in this repository, so the light path of the classifier is finally exercised end-to-end rather than only unit-tested. Three sections, two runnable criteria, no ceremony. That is the point of having the size at all.

## 2026-07-28T05:35:00Z — E3 — build — -
command: `bash works/2026-07-28-merge-policy-note/verify-provenance.sh`
exit: 0
result: PASS
notes: 11 provenance citations, all resolving and all reachable from origin/main. Written as a proof fixture because check-docs.js warns when a verified_at_sha fails to resolve but cannot see reachability at all — a commit orphaned by a squash merge still resolves in a clone that fetched it beforehand. This is the check that would have caught the trap the document now describes.

## 2026-07-28T05:38:00Z — E4 — docs — -
command: `-`
exit: 0
result: INFO
notes: UPSTREAM-SYNC.md gains a "Merging in this repository" section: never squash, rebase merges equally unsafe, head branches auto-deleted so anything else must point at a tag rather than a branch, and the skills CLI's ref resolution (branch or tag only, split at the first slash, SHA rejected). Re-stamped at fc40330, the merge commit it was verified against.

## 2026-07-28T05:39:00Z — E5 — verify — AC1
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: PASS
notes: 103 files, 11 governed, 0 errors, 0 warnings.

## 2026-07-28T05:39:10Z — E6 — verify — AC2
command: `bash works/2026-07-28-merge-policy-note/verify-provenance.sh`
exit: 0
result: PASS
notes: 11 citations, every one resolving and reachable from origin/main.
