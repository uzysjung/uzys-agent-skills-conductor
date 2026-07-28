# Execution log — 2026-07-28-necessity-audit

<!--
  APPEND ONLY. Never edit or delete an entry.
-->

## 2026-07-28T13:15:00Z — E1 — intake — -
command: `-`
exit: 0
result: INFO
notes: Four adversarial auditors and a synthesiser judged whether each slice of the fork earns its place, from pre-measured facts. Recording the output before acting on any of it — the findings are worth more than my memory of them, and a compaction would end that memory.

## 2026-07-28T13:16:00Z — E2 — intake — -
command: `-`
exit: 0
result: FAIL
notes: The first attempt at this audit never produced anything. Its journal held 30 `started` events and 0 completions: six slices retried four to six times over five and a half hours, every agent killed mid-work. Cause was mine — each prompt asked one agent to measure, verify and return a strict schema, so they explored for an hour and were cut. The measurements are deterministic and take seconds, so the second attempt did them in the main loop and left the agents only the judgement. Four minutes, five agents, zero errors.

## 2026-07-28T13:25:00Z — E3 — docs — -
command: `-`
exit: 0
result: INFO
notes: Seven deletion cases recorded in BACKLOG.md with what each would cost, plus one factual correction to the audit's own reasoning — it claimed every escalating risk dimension is 0 in every record, when four of five carry external_contract at 1. The conclusion it drew (the approval gate has never fired) survives; the evidence it cited does not, and a case is worth less than the measurement under it. Also recorded: the deletion of README.ko.md was proposed and is rejected — no gate read it, which argued for adding Korean verbs to the scanner rather than for dropping an audience.

## 2026-07-28T13:27:00Z — E4 — verify — AC1
command: `node skills/goal-to-pr-execution/scripts/check-docs.js`
exit: 0
result: PASS
notes: 105 files, 11 governed, 0 errors, 0 warnings. BACKLOG.md at 99 lines, well inside the 500-line policy.
