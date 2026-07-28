---
id: 2026-07-28-fork-readme
status: in-progress
size: MICRO
owner: uzysjung
opened: 2026-07-28
baseline_frozen_at: 2026-07-28T11:20:00Z
baseline_hash: 649733dbf892fda8
approval:
  required: false
  granted_by:
  granted_at:
# Two new documents and four lines in one scanner. external_contract 1 and
# blast_radius 1 because this is the repository's public front page — the one
# document a stranger reads — and because the scanner change runs in CI.
# Nothing is irreversible, no data moves, and the request was explicit.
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
  cross_capability: 0
---

## Intent

A stranger landing on this repository reads upstream's README: upstream's
branding, upstream's badge, upstream's author. Nothing says what this fork is,
why it exists, or what it changed. Everything that answers those questions is in
`conductor/`, which nobody finds without being told.

The root `README.md` is upstream-owned, and replacing it would break the one
guarantee this fork is built on — no upstream file modified — for the sake of a
front page. GitHub resolves a README from `.github/` **before** the root, so a
fork README goes there instead: same front page, zero conflict surface, root
`README.md` still byte-identical to upstream.

One thing has to move with it. The support-claim scanner reads `conductor/**/*.md`
and the skill, and nothing else — so the most-read document in the repository
would be the one place a false support claim could land uncaught. It is added to
the scanned set in the same change that creates it.

## Acceptance criteria

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | Both READMEs exist, every internal link resolves, and the size policy passes | `node skills/goal-to-pr-execution/scripts/check-docs.js` | pending | 0 |
| AC2 | The support-claim gate reads them and finds nothing to object to | `node scripts/conductor/check-support-claims.js` | pending | 0 |
| AC3 | A false support claim placed in either README fails that gate, so AC2 is not a pass that checked nothing | `bash works/2026-07-28-fork-readme/verify-readme-is-scanned.sh` | pending | 0 |
| AC4 | The root README.md is still byte-identical to upstream's | `bash works/2026-07-28-fork-readme/verify-root-readme-untouched.sh` | pending | 0 |

## Rollback

`git revert` the merge commit with `-m 1`. Two new files and four lines in one
scanner; no existing document links to them, so nothing dangles. The repository
front page reverts to upstream's README, which is the state this change is
leaving.
