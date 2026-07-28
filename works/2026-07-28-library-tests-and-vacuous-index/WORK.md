---
id: 2026-07-28-library-tests-and-vacuous-index
status: in-progress
size: STANDARD
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T08:12:00Z
baseline_hash: 5ba2cc8522e36e3f
approval:
  required: false
  granted_by:
  granted_at:
# change_surface 1: two new test files, one new exported rule, one CLI rewired,
#   two CI steps, two documents. external_contract 1: doc-governance.js is
#   installed into other people's repositories, and a configuration that used to
#   fail now passes — a loosening, but still an observable change to a gate
#   someone else's build depends on. blast_radius 1: check-docs.js is a merge
#   gate here and wherever the skill is installed. cross_capability 1: two
#   independent libraries in one record. Nothing is irreversible, nothing
#   touches data or credentials, and the requirement is written down in
#   BACKLOG.md rather than inferred.
risk:
  change_surface: 1
  reversibility: 0
  data_loss: 0
  security: 0
  external_contract: 1
  deployment: 0
  testability: 0
  requirements_uncertainty: 0
  blast_radius: 1
  cross_capability: 1
---

## Intent

Two known gaps, taken together because the second cannot be verified without the
first. **B9**: `doc-governance.js` and `support-matrix.js` have no unit tests.
They hold the documentation guarantee and the support-claim guarantee — the two
things this fork asks a reader to believe — while `work-record.js` beside them
has 35 tests. **B12**: `check-docs.js` fails with "documentation index is
missing" even when nothing is governed, so an adopter who copies the starter
configuration exactly as the tool instructs gets a red build from a rule that
could not have caught anything. Fixing B12 without a test for the rule would
replace one unverified behaviour with another, so the rule moves into the
library, gains a test, and only then changes.

## In scope

- Unit tests for `doc-governance.js`, covering every rule it exports, including
  the ReDoS regression the fenced-code stripper was hardened against.
- Unit tests for `scripts/conductor/lib/support-matrix.js`, covering the
  validation vocabulary, the evidence requirement, the four-official-agents
  rule, and rendering.
- Extracting the documentation-index rule out of `check-docs.js` into
  `doc-governance.js` so it is testable at all, then making it skip when the
  governed set is empty.
- An end-to-end fixture reproducing the adopter scenario B12 was found in, and
  a mutation fixture proving the new tests fail when the rules they guard break.
- Wiring both test files into CI, in `conductor-checks.yml` and in the upstream
  sync workflow's gate verdict.

## Out of scope

- **B10** (pinning the policy constants of `work-record.js`) — a different file
  with a different owner, and the mutation fixture here does not extend to it.
- **B6** (pinning "exactly four official agents" in the linter, and requiring
  evidence to name a command or a `path:line`). Tests here pin the behaviour
  that exists; changing what counts as evidence is its own change.
- **B7**, **B11**, and every other backlog entry.
- Any change to how drift, freshness, or link resolution are *specified*. The
  tests record the current rules; where a test looks like it disagrees with the
  code, the code wins and the test is wrong. A defect that makes the code
  disagree with its own specification is not covered by this line — see the
  Scope changes row of 2026-07-28.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | Every rule `doc-governance.js` exports has a unit test, and they pass | `node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js` | pass | 1 |
| AC2 | Every rule `support-matrix.js` exports has a unit test, and they pass | `node --test scripts/conductor/support-matrix-test.js` | pass | 1 |
| AC3 | A project with nothing governed passes the gate; governing one document makes the missing index fail again, and adding the index clears it | `bash works/2026-07-28-library-tests-and-vacuous-index/verify-vacuous-index.sh` | pass | 1 |
| AC4 | Breaking any rule the new tests guard makes those tests fail | `bash works/2026-07-28-library-tests-and-vacuous-index/mutation-proof.sh` | pass | 1 |
| AC5 | The install proof still holds with the new files present | `node --test skills/goal-to-pr-execution/scripts/portability-test.js` | pass | 1 |
| AC6 | Documentation links, size, freshness, and drift still pass | `node skills/goal-to-pr-execution/scripts/check-docs.js` | pass | 1 |
| AC7 | The dirty-anchor warning fires for the first file `git status` reports, not only for the rest | `bash works/2026-07-28-library-tests-and-vacuous-index/verify-dirty-anchor-warning.sh` | pass | 1 |

## Affected documentation

| document | status | note |
|---|---|---|
| conductor/BACKLOG.md | updated | B9 and B12 moved out of the open tables into the closed narrative, with the evidence linked. B10 gained a line saying which of its three libraries is still open |
| conductor/ARCHITECTURE.md | updated | the index rule and its precondition stated; the two new test files added to the verification block and to the anchors, and `verified_by` extended so the test counts it quotes are re-establishable |
| conductor/INDEX.md | updated | no new governed document, as expected. The skill file table and the gate list grew; the three restated test counts were dropped rather than tripled, since ARCHITECTURE anchors them and this file does not |
| conductor/UPSTREAM-SYNC.md | updated | the manual gate sequence and the "upstream's four and Conductor's seven / eleven outcomes" count |
| conductor/decisions/ADR-0006-…md | updated | the two file counts it states (ten → eleven in the skill, two → three in `scripts/conductor/`), and the boundary rule answering itself for the new test file |
| conductor/decisions/ADR-0005-…md | re-stamped | anchors `conductor-upstream-sync.yml`, which gained two gate steps. Nothing it argues changed; provenance re-run and re-recorded |
| conductor/decisions/ADR-0001-…md | re-stamped | anchors `conductor-checks.yml`, which gained two gate steps. It is also the document that exposed the porcelain defect: it stayed quiet about that anchor when every other document spoke up |
| skills/goal-to-pr-execution/SKILL.md | not-needed | its Verification section is the checklist a reader runs to close a work record. Unit tests are not on it — `work-record-test.js` is not either — so adding one would change what the reader is told to do |
| skills/…/templates/doc-governance.json | updated | after review: its `$indexPathComment` told adopters that setting `indexPath` early turns the build red, which this change made untrue. That file is copied into their repository and is exactly where they decide |

## Rollback

`git revert` the merge commit with `-m 1`. The library gains two exports —
`checkIndex` and `parseStatusPaths` — and only `check-docs.js` calls either, so
nothing outside this change reads them; the two test files are additive.

Reverting gives back both defects, not just the feature: builds with nothing
governed fail again, and the first dirty file of every run loses its warning
again. Neither is a hazard, so a revert is cheap. The one thing to note is that
reverting the tests with them is what makes that safe to say — the tests are
what would tell you the old behaviour had returned.

## Scope changes

| date | what changed | why | approved by |
|---|---|---|---|
| 2026-07-28 | Out of scope narrowed from "any change to how drift behaves" to "any change to how drift is *specified*", and AC7 added | Writing the drift tests turned up a defect in the mechanism, not a disagreement about the rule: `check-docs.js` trims the whole `git status --porcelain` output before reading it, which strips the leading space of entry one only, so a leading **unstaged** entry parses as a path that matches nothing and its warning is dropped. Reproduced in isolation in `verify-dirty-anchor-warning.sh`, which fails before the fix. Shipping a test suite that asserts "the dirty-anchor warning works" over a gate that drops one of them would make this work's own claim false — and the dropped warning is precisely the one that says the next commit will fail CI | uzysjung |
