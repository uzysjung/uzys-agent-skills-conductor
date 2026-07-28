#!/usr/bin/env node
/**
 * work-record-test.js — unit tests for the work-record rules.
 *
 * Run: node --test skills/goal-to-pr-execution/scripts/work-record-test.js
 *
 * Ships beside the rules it tests, so an installed skill can prove its own
 * gate works rather than asking the reader to trust it. See ADR-0006.
 *
 * These tests are the executable form of the invariants stated in
 * conductor/ARCHITECTURE.md. Each one names the invariant it protects, so a
 * failure says which guarantee broke rather than which line changed.
 *
 * Zero dependencies — node:test only.
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');

const {
  classify,
  computeBaselineHash,
  parseWorkRecord,
  parseLog,
  lintWorkRecord,
  MAX_RETRIES_PER_CRITERION,
} = require('./lib/work-record');

// ─── Fixture builders ────────────────────────────────────────────────────────

const ZERO_RISK = {
  change_surface: 0,
  reversibility: 0,
  data_loss: 0,
  security: 0,
  external_contract: 0,
  deployment: 0,
  testability: 0,
  requirements_uncertainty: 0,
  blast_radius: 0,
  cross_capability: 0,
};

function riskBlock(risk) {
  return Object.entries({ ...ZERO_RISK, ...risk })
    .map(([k, v]) => `  ${k}: ${v}`)
    .join('\n');
}

/** Build a WORK.md string. Pass `hash: 'auto'` to seal it correctly. */
function workRecord(opts = {}) {
  const {
    id = '2026-07-28-sample-goal',
    status = 'draft',
    size = 'MICRO',
    risk = {},
    approval = null,
    frozenAt = null,
    hash = null,
    intent = 'Fix the typo in the installation heading.',
    inScope = '- README.md heading',
    outOfScope = '- Everything else',
    openQuestions = null,
    acceptance = [{ id: 'AC1', criterion: 'Skill validation passes', command: 'node scripts/validate-skills.js', status: 'pending', attempts: 0 }],
    constraints = '- No behaviour changes',
    affectedDocs = null,
    migration = null,
    rollback = 'git revert the single commit',
    scopeChanges = null,
    extraSections = '',
  } = opts;

  const fmLines = [
    '---',
    `id: ${id}`,
    `status: ${status}`,
    `size: ${size}`,
    'owner: uzysjung',
    'opened: 2026-07-28',
  ];
  if (frozenAt) fmLines.push(`baseline_frozen_at: ${frozenAt}`);
  if (hash && hash !== 'auto') fmLines.push(`baseline_hash: ${hash}`);
  if (approval) {
    fmLines.push('approval:');
    for (const [k, v] of Object.entries(approval)) fmLines.push(`  ${k}: ${v === null ? 'null' : v}`);
  }
  fmLines.push('risk:');
  fmLines.push(riskBlock(risk));
  fmLines.push('---');

  const acRows = acceptance
    .map(a => `| ${a.id} | ${a.criterion} | \`${a.command}\` | ${a.status} | ${a.attempts ?? 0} |`)
    .join('\n');

  const body = [
    '',
    '## Intent',
    intent,
    '',
    '## In scope',
    inScope,
    '',
    '## Out of scope',
    outOfScope,
    '',
    ...(openQuestions ? ['## Open questions', openQuestions, ''] : []),
    '## Acceptance criteria',
    '',
    '| id | criterion | verify command | status | attempts |',
    '|----|-----------|----------------|--------|----------|',
    acRows,
    '',
    '## Non-negotiable constraints',
    constraints,
    '',
    ...(affectedDocs ? ['## Affected documentation', '', affectedDocs, ''] : []),
    ...(migration ? ['## Migration strategy', migration, ''] : []),
    '## Rollback',
    rollback,
    '',
    ...(scopeChanges ? ['## Scope changes', '', scopeChanges, ''] : []),
    extraSections,
  ].join('\n');

  let content = fmLines.join('\n') + '\n' + body;

  if (hash === 'auto') {
    const seal = computeBaselineHash(parseWorkRecord(content));
    content = content.replace(/^---\n/, `---\nbaseline_hash: ${seal}\n`);
  }
  return content;
}

function logEntry({ ts = '2026-07-28T11:00:00Z', entryId = 'E1', phase = 'verify', criterion = 'AC1', command = 'node scripts/validate-skills.js', exit = 0, result = 'PASS' }) {
  return [
    `## ${ts} — ${entryId} — ${phase} — ${criterion}`,
    `command: \`${command}\``,
    `exit: ${exit}`,
    `result: ${result}`,
    '',
  ].join('\n');
}

const LOG_HEADER = '# Execution log\n\n<!-- APPEND ONLY -->\n\n';

function lint(work, log = '', extra = {}) {
  return lintWorkRecord({
    id: '2026-07-28-sample-goal',
    content: work,
    logContent: log,
    ...extra,
  });
}

const hasError = (res, needle) => res.errors.some(e => e.includes(needle));

// ─── Classification ──────────────────────────────────────────────────────────

test('classification: a trivial, certain, reversible change is MICRO', () => {
  const c = classify(ZERO_RISK);
  assert.strictEqual(c.size, 'MICRO');
  assert.strictEqual(c.highRisk, false);
});

test('classification: any requirements uncertainty disqualifies MICRO', () => {
  const c = classify({ ...ZERO_RISK, requirements_uncertainty: 1 });
  assert.strictEqual(c.size, 'STANDARD', 'uncertain requirements need at least the define step');
});

test('classification: a security-relevant change is LARGE and HIGH-RISK even when every other score is 0', () => {
  const c = classify({ ...ZERO_RISK, security: 2 });
  assert.strictEqual(c.size, 'LARGE');
  assert.strictEqual(c.highRisk, true);
  assert.strictEqual(c.total, 2, 'a low total must not average away an escalating dimension');
});

test('classification: each escalating dimension independently forces LARGE', () => {
  for (const dim of ['reversibility', 'data_loss', 'security', 'external_contract', 'deployment', 'cross_capability']) {
    const c = classify({ ...ZERO_RISK, [dim]: 2 });
    assert.strictEqual(c.size, 'LARGE', `${dim}=2 must force LARGE`);
  }
});

test('classification: cross-capability work is LARGE but not by itself HIGH-RISK', () => {
  const c = classify({ ...ZERO_RISK, cross_capability: 2 });
  assert.strictEqual(c.size, 'LARGE');
  assert.strictEqual(c.highRisk, false, 'needing decomposition is not the same as being dangerous');
});

test('classification: a broad but safe refactor is STANDARD, not LARGE', () => {
  const c = classify({ ...ZERO_RISK, change_surface: 2, testability: 1, blast_radius: 1 });
  assert.strictEqual(c.size, 'STANDARD');
});

test('classification: a malformed risk vector yields no size rather than defaulting to MICRO', () => {
  const missing = classify({ change_surface: 1 });
  assert.strictEqual(missing.size, null);
  assert.ok(missing.errors.length > 0);

  const outOfRange = classify({ ...ZERO_RISK, security: 5 });
  assert.strictEqual(outOfRange.size, null);
  assert.ok(outOfRange.errors.some(e => e.includes('security')));
});

test('classification is derived, not asserted: a mismatched declaration is an error', () => {
  const res = lint(workRecord({ size: 'MICRO', risk: { security: 2 } }));
  assert.ok(hasError(res, 'contradicts the risk vector'));
});

// ─── Approval gate ───────────────────────────────────────────────────────────

test('HIGH-RISK work must declare that approval is required', () => {
  const res = lint(workRecord({ size: 'LARGE', risk: { security: 2 } }));
  assert.ok(hasError(res, 'approval.required: true'));
});

test('HIGH-RISK work cannot enter in-progress without a recorded approver', () => {
  const res = lint(workRecord({
    status: 'in-progress',
    size: 'LARGE',
    risk: { data_loss: 2 },
    approval: { required: true, granted_by: null, granted_at: null },
    frozenAt: '2026-07-28T10:00:00Z',
    hash: 'auto',
    openQuestions: '- [x] resolved',
    affectedDocs: '| document | status |\n|---|---|\n| README.md | updated |',
    migration: 'None required.',
  }, ''), LOG_HEADER + logEntry({}));
  assert.ok(hasError(res, 'approval.granted_by is empty'));
});

// ─── Baseline freeze ─────────────────────────────────────────────────────────

test('a frozen baseline cannot change silently', () => {
  const original = workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' });
  const clean = lint(original, LOG_HEADER + logEntry({ result: 'PASS' }));
  assert.strictEqual(clean.errors.length, 0, `expected a clean record, got: ${clean.errors.join(' | ')}`);

  const tampered = original.replace('Fix the typo in the installation heading.', 'Rewrite the whole installer.');
  const res = lint(tampered, LOG_HEADER + logEntry({}));
  assert.ok(hasError(res, 'baseline changed after freeze'));
  assert.ok(hasError(res, 'Scope changes'), 'the error must tell the author how to amend legally');
});

test('changing an acceptance criterion breaks the seal, but changing its status column does not', () => {
  const base = workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' });
  const statusOnly = base.replace('| pending | 0 |', '| pass | 1 |');
  const res = lint(statusOnly, LOG_HEADER + logEntry({}));
  assert.ok(!hasError(res, 'baseline changed'), 'execution progress must not be treated as scope change');

  const criterionChanged = base.replace('Skill validation passes', 'Something entirely different');
  const res2 = lint(criterionChanged, LOG_HEADER + logEntry({}));
  assert.ok(hasError(res2, 'baseline changed after freeze'));
});

test('a draft record needs no seal', () => {
  const res = lint(workRecord({ status: 'draft' }));
  assert.ok(!hasError(res, 'baseline_hash'));
});

// Recomputing the hash from the same file only catches an author who edited the
// baseline and forgot to re-freeze. Someone who edits *and* re-seals produces a
// self-consistent file, so the committed hash has to be compared too.
test('re-sealing a changed baseline without recording why is caught', () => {
  const tampered = workRecord({
    status: 'in-progress',
    frozenAt: '2026-07-28T10:00:00Z',
    hash: 'auto',
    intent: 'Delete the users table.',
  });
  const res = lint(tampered, LOG_HEADER + logEntry({}), {
    prevBaselineHash: 'aaaaaaaaaaaaaaaa',
    prevScopeChangeCount: 0,
  });
  assert.ok(hasError(res, 're-sealed'), `expected a re-seal error, got: ${res.errors.join(' | ')}`);
  assert.ok(hasError(res, 'Scope changes'));
});

test('re-sealing is allowed when a new scope-change row records it', () => {
  const amended = workRecord({
    status: 'in-progress',
    frozenAt: '2026-07-28T10:00:00Z',
    hash: 'auto',
    intent: 'Delete the users table.',
    scopeChanges: '| date | what changed | why | approved by |\n|---|---|---|---|\n| 2026-07-28 | intent widened | user asked | uzysjung |',
  });
  const res = lint(amended, LOG_HEADER + logEntry({}), {
    prevBaselineHash: 'aaaaaaaaaaaaaaaa',
    prevScopeChangeCount: 0,
  });
  assert.ok(!hasError(res, 're-sealed'), `amendment should be legal, got: ${res.errors.join(' | ')}`);
});

test('an unchanged seal needs no scope-change row', () => {
  const record = workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' });
  const currentHash = record.match(/^baseline_hash: (\S+)$/m)[1];
  const res = lint(record, LOG_HEADER + logEntry({}), {
    prevBaselineHash: currentHash,
    prevScopeChangeCount: 0,
  });
  assert.ok(!hasError(res, 're-sealed'));
});

test('reusing an old scope-change row does not license a second re-seal', () => {
  const res = lint(
    workRecord({
      status: 'in-progress',
      frozenAt: '2026-07-28T10:00:00Z',
      hash: 'auto',
      intent: 'Something else entirely.',
      scopeChanges: '| date | what changed | why | approved by |\n|---|---|---|---|\n| 2026-07-01 | an earlier, unrelated amendment | … | uzysjung |',
    }),
    LOG_HEADER + logEntry({}),
    { prevBaselineHash: 'aaaaaaaaaaaaaaaa', prevScopeChangeCount: 1 }
  );
  assert.ok(hasError(res, 're-sealed'), 'the row must be NEW, not merely present');
});

// ─── Acceptance criteria ─────────────────────────────────────────────────────

test('an acceptance criterion without a runnable command is rejected', () => {
  const res = lint(workRecord({
    acceptance: [{ id: 'AC1', criterion: 'The reviewer is satisfied', command: '', status: 'pending', attempts: 0 }],
  }));
  assert.ok(hasError(res, 'no verification command'));
});

test('"N/A" does not count as a verification command', () => {
  const res = lint(workRecord({
    acceptance: [{ id: 'AC1', criterion: 'Looks good', command: 'N/A', status: 'pending', attempts: 0 }],
  }));
  assert.ok(hasError(res, 'no verification command'));
});

test('a record with no acceptance criteria at all is rejected', () => {
  const res = lint(workRecord({ acceptance: [] }));
  assert.ok(hasError(res, 'no rows'));
});

// ─── Retry bound ─────────────────────────────────────────────────────────────

test(`retries against one criterion are capped at ${MAX_RETRIES_PER_CRITERION}`, () => {
  const ok = lint(workRecord({
    acceptance: [{ id: 'AC1', criterion: 'x', command: 'npm test', status: 'fail', attempts: MAX_RETRIES_PER_CRITERION }],
  }));
  assert.ok(!hasError(ok, 'over the limit'));

  const over = lint(workRecord({
    acceptance: [{ id: 'AC1', criterion: 'x', command: 'npm test', status: 'fail', attempts: MAX_RETRIES_PER_CRITERION + 1 }],
  }));
  assert.ok(hasError(over, 'over the limit'));
  assert.ok(hasError(over, 'Stop and report'));
});

// ─── Evidence and completion ─────────────────────────────────────────────────

test('done requires execution evidence, not a self-report', () => {
  const work = workRecord({
    status: 'done',
    frozenAt: '2026-07-28T10:00:00Z',
    hash: 'auto',
    acceptance: [{ id: 'AC1', criterion: 'validation passes', command: 'node scripts/validate-skills.js', status: 'pass', attempts: 1 }],
    affectedDocs: '| document | status |\n|---|---|\n| README.md | not-needed |',
  });
  const noEvidence = lint(work, LOG_HEADER + logEntry({ phase: 'build', criterion: '-', result: 'INFO' }));
  assert.ok(hasError(noEvidence, 'has no verify entry for it'));

  const withEvidence = lint(work, LOG_HEADER + logEntry({ criterion: 'AC1', exit: 0, result: 'PASS' }));
  assert.strictEqual(withEvidence.errors.length, 0, `expected clean, got: ${withEvidence.errors.join(' | ')}`);
});

test('a PASS claimed against a non-zero exit code is rejected', () => {
  const res = lint(
    workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' }),
    LOG_HEADER + logEntry({ exit: 1, result: 'PASS' })
  );
  assert.ok(hasError(res, 'claims PASS but records exit 1'));
});

test('a verify entry with no exit code is not evidence', () => {
  const log = LOG_HEADER + [
    '## 2026-07-28T11:00:00Z — E1 — verify — AC1',
    'command: `npm test`',
    'result: PASS',
    '',
  ].join('\n');
  const res = lint(workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' }), log);
  assert.ok(hasError(res, 'records no exit code'));
});

test('in-progress work must have at least one evidence entry', () => {
  const res = lint(workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' }), '');
  assert.ok(hasError(res, 'no evidence entries'));
});

// ─── Append-only log ─────────────────────────────────────────────────────────

test('the evidence log is append-only', () => {
  const first = LOG_HEADER + logEntry({ entryId: 'E1' });
  const appended = first + logEntry({ entryId: 'E2', ts: '2026-07-28T12:00:00Z' });
  const work = workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' });

  const ok = lint(work, appended, { prevLog: first });
  assert.ok(!hasError(ok, 'append-only'), 'appending must be allowed');

  const rewritten = LOG_HEADER + logEntry({ entryId: 'E1', exit: 0, result: 'PASS', command: 'echo faked' });
  const bad = lint(work, rewritten, { prevLog: first });
  assert.ok(hasError(bad, 'not append-only'));
});

test('out-of-order evidence timestamps are rejected', () => {
  const log = LOG_HEADER
    + logEntry({ entryId: 'E1', ts: '2026-07-28T12:00:00Z' })
    + logEntry({ entryId: 'E2', ts: '2026-07-28T11:00:00Z' });
  const res = lint(workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' }), log);
  assert.ok(hasError(res, 'out of order'));
});

test('duplicate evidence ids are rejected', () => {
  const log = LOG_HEADER + logEntry({ entryId: 'E1' }) + logEntry({ entryId: 'E1', ts: '2026-07-28T12:00:00Z' });
  const res = lint(workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' }), log);
  assert.ok(hasError(res, 'duplicate LOG.md entry id'));
});

// ─── State transitions ───────────────────────────────────────────────────────

test('status transitions follow the state machine', () => {
  const inProgress = workRecord({ status: 'in-progress', frozenAt: '2026-07-28T10:00:00Z', hash: 'auto' });
  const log = LOG_HEADER + logEntry({});

  const skipped = lint(inProgress, log, { prevStatus: 'draft' });
  assert.ok(hasError(skipped, 'illegal status transition draft -> in-progress'));

  const legal = lint(inProgress, log, { prevStatus: 'ready' });
  assert.ok(!hasError(legal, 'illegal status transition'));

  const reopened = lint(workRecord({ status: 'ready' }), '', { prevStatus: 'done' });
  assert.ok(hasError(reopened, 'illegal status transition done -> ready'));
});

test('unresolved open questions block anything past draft', () => {
  const res = lint(workRecord({ status: 'ready', openQuestions: '- [ ] Which database?' }));
  assert.ok(hasError(res, 'unchecked items'));

  const resolved = lint(workRecord({ status: 'ready', openQuestions: '- [x] Postgres, decided 2026-07-28' }));
  assert.ok(!hasError(resolved, 'unchecked items'));
});

// ─── Size-adaptive required sections ─────────────────────────────────────────

test('MICRO work is not forced to fill in the full template', () => {
  const micro = [
    '---',
    'id: 2026-07-28-sample-goal',
    'status: draft',
    'size: MICRO',
    'owner: uzysjung',
    'opened: 2026-07-28',
    'risk:',
    riskBlock({}),
    '---',
    '',
    '## Intent',
    'Fix a typo.',
    '',
    '## Acceptance criteria',
    '',
    '| id | criterion | verify command | status | attempts |',
    '|----|-----------|----------------|--------|----------|',
    '| AC1 | validation passes | `node scripts/validate-skills.js` | pending | 0 |',
    '',
    '## Rollback',
    'git revert',
    '',
  ].join('\n');

  const res = lint(micro);
  assert.strictEqual(res.errors.length, 0, `MICRO should pass with three sections, got: ${res.errors.join(' | ')}`);
  assert.strictEqual(res.size, 'MICRO');
});

test('LARGE work must carry the sections MICRO is excused from', () => {
  const res = lint(workRecord({
    size: 'LARGE',
    risk: { security: 2 },
    approval: { required: true },
  }));
  assert.ok(hasError(res, '## Open questions'));
  assert.ok(hasError(res, '## Affected documentation'));
  assert.ok(hasError(res, '## Migration strategy'));
});

// ─── Documentation gate ──────────────────────────────────────────────────────

test('closing work leaves no undecided documentation row', () => {
  const build = docs => workRecord({
    status: 'done',
    size: 'STANDARD',
    risk: { change_surface: 1, requirements_uncertainty: 1 },
    frozenAt: '2026-07-28T10:00:00Z',
    hash: 'auto',
    acceptance: [{ id: 'AC1', criterion: 'validation passes', command: 'node scripts/validate-skills.js', status: 'pass', attempts: 1 }],
    affectedDocs: docs,
  });
  const log = LOG_HEADER + logEntry({ criterion: 'AC1' });

  const undecided = lint(build('| document | status |\n|---|---|\n| README.md |  |'), log);
  assert.ok(hasError(undecided, 'has no status'));

  const bogus = lint(build('| document | status |\n|---|---|\n| README.md | probably-fine |'), log);
  assert.ok(hasError(bogus, 'unknown status'));

  const decided = lint(build('| document | status |\n|---|---|\n| README.md | not-needed |'), log);
  assert.strictEqual(decided.errors.length, 0, `expected clean, got: ${decided.errors.join(' | ')}`);
});

// ─── Parsing ─────────────────────────────────────────────────────────────────

test('log parsing recovers command, exit code, and result', () => {
  const entries = parseLog(LOG_HEADER + logEntry({ entryId: 'E7', exit: 2, result: 'FAIL', command: 'npm test -- --ci' }));
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].entryId, 'E7');
  assert.strictEqual(entries[0].exit, 2);
  assert.strictEqual(entries[0].result, 'FAIL');
  assert.strictEqual(entries[0].command, 'npm test -- --ci');
  assert.strictEqual(entries[0].criterionId, 'AC1');
});

test('a record with no frontmatter fails fast instead of throwing', () => {
  const res = lint('# Just a heading\n');
  assert.ok(hasError(res, 'no YAML frontmatter'));
});
