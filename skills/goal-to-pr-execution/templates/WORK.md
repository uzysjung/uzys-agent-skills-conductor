---
id: YYYY-MM-DD-short-slug
status: draft
# STANDARD against the all-zero vector below is a contradiction, and the
# validator rejects it on purpose: a record you have not classified must not
# validate. Score the risk, then set this to whatever `--freeze` derives.
size: STANDARD
owner: your-handle
opened: YYYY-MM-DD
# Set the two fields below when the record enters in-progress.
# `validate-work-records.js --freeze <id>` prints the hash to record.
baseline_frozen_at:
baseline_hash:
approval:
  required: false
  granted_by:
  granted_at:
# Score each 0 (none), 1 (some), 2 (high). Size is DERIVED from these — the
# validator recomputes it and errors if `size:` above disagrees.
# Any of reversibility / data_loss / security / external_contract /
# deployment / cross_capability at 2 forces LARGE.
risk:
  change_surface: 0
  reversibility: 0
  data_loss: 0
  security: 0
  external_contract: 0
  deployment: 0
  testability: 0
  requirements_uncertainty: 0
  blast_radius: 0
  cross_capability: 0
---

<!--
  Sections required by size:
    MICRO     Intent · Acceptance criteria · Rollback
    STANDARD  + In scope · Out of scope · Affected documentation
    LARGE     + Open questions · Non-negotiable constraints · Migration strategy

  Delete the sections your size does not require rather than leaving them empty —
  an empty required section is an error, and an unnecessary one is just noise.
-->

## Intent

What outcome is wanted, and why now. One paragraph.

## In scope

- …

## Out of scope

- …

## Open questions

- [ ] Unresolved question. Anything still unchecked blocks the move out of `draft`.

## Acceptance criteria

Every criterion needs a command that can be run. A criterion with no command is
not a criterion — make it runnable, or move it to Open questions.

| id | criterion | verify command | status | attempts |
|----|-----------|----------------|--------|----------|
| AC1 | What must be true | `npm test` | pending | 0 |

## Non-negotiable constraints

- …

## Affected documentation

Every row ends as `updated`, `not-needed`, or `deferred` before the work closes.

| document | status | note |
|---|---|---|
| README.md | not-needed | no user-visible change |

## Migration strategy

How existing users or data move across. `None required.` is a valid answer.

## Rollback

How to undo this if it turns out wrong.

## Scope changes

Empty until the sealed baseline changes. Every change to Intent, scope,
constraints, the risk vector, or a criterion's text needs a row here and a
re-seal.

| date | what changed | why | approved by |
|---|---|---|---|
