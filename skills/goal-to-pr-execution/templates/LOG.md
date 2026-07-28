# Execution log — YYYY-MM-DD-short-slug

<!--
  APPEND ONLY. Never edit or delete an entry.

  A failure that was later fixed is the most useful entry in this file: it is
  what distinguishes work that was verified from work that was asserted. CI
  checks the previously committed version of this file is still a prefix of it.

  Entry format — one `## ` heading per entry:

    ## <ISO8601 UTC> — <entry-id> — <phase> — <criterion-id or ->
    command: `<the exact command, so a reviewer can re-run it>`
    exit: <integer exit code>
    result: PASS | FAIL | INFO
    notes: <optional, one line>

  Phases: intake · classify · baseline · build · verify · retry · review · docs · package

  `verify` entries carry the weight. Each one needs a command, an exit code, and
  PASS or FAIL. `result: PASS` with a non-zero exit is rejected. A criterion
  counts as passing only when this file holds a verify entry for it with exit 0.
-->

## 2026-01-01T00:00:00Z — E1 — intake — -
command: `-`
exit: 0
result: INFO
notes: Replace this example with the first real entry.
