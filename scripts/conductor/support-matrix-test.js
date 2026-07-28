#!/usr/bin/env node
/**
 * support-matrix-test.js — unit tests for the support-claim rules.
 *
 * Run: node --test scripts/conductor/support-matrix-test.js
 *
 * This library decides what this fork is allowed to say about the agents it
 * supports. Its whole value is that a status is not a sentence somebody typed:
 * VERIFIED and PARTIAL must cite evidence, and an agent outside the official
 * four may not claim either. Until this file existed those rules were exercised
 * only by running check-support-claims.js over the one matrix in this
 * repository, which proves that this matrix passes and nothing about what a
 * wrong one would do.
 *
 * Stays in scripts/conductor/ rather than inside the skill, for the same reason
 * the gate it tests does: it validates *this fork's* claims about four named
 * agents against conductor/support-matrix.json, a file no adopting project has.
 * See ADR-0006.
 *
 * Zero dependencies — node:test only.
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');

const {
  STATUSES,
  EVIDENCE_REQUIRED,
  STATUS_MEANING,
  lintMatrix,
  renderMatrix,
} = require('./lib/support-matrix');

// ─── Fixture builders ────────────────────────────────────────────────────────

const OFFICIAL = ['claude-code', 'codex', 'opencode', 'antigravity'];

const INHERITED_NOTE = 'Inherited from the upstream catalogue; not supported here.';

/** A cell for every official agent, all of them making no claim. */
function silentCells(overrides = {}) {
  const cells = {};
  for (const a of OFFICIAL) cells[a] = { status: 'NOT_TESTED' };
  return { ...cells, ...overrides };
}

function matrix(overrides = {}) {
  return {
    officialAgents: [...OFFICIAL],
    inheritedAgents: { cursor: INHERITED_NOTE },
    capabilities: [{ id: 'work-records', label: 'Work records', cells: silentCells() }],
    ...overrides,
  };
}

/** A matrix whose single capability carries exactly the cells given. */
function withCells(cells, capOverrides = {}) {
  return matrix({
    capabilities: [{ id: 'work-records', label: 'Work records', cells, ...capOverrides }],
  });
}

const joined = arr => arr.join(' | ');
const lint = m => lintMatrix(m);

// ─── The vocabulary is closed ────────────────────────────────────────────────

test('the status vocabulary is fixed, and every status has a stated meaning', () => {
  // Pinned rather than inferred: adding a status is a policy change, and a
  // policy change that no test notices is how "supported" starts meaning less.
  assert.deepStrictEqual(STATUSES, [
    'VERIFIED',
    'PARTIAL',
    'DOCUMENTED_ONLY',
    'UNSUPPORTED',
    'NOT_TESTED',
  ]);
  assert.deepStrictEqual(EVIDENCE_REQUIRED, ['VERIFIED', 'PARTIAL']);
  assert.deepStrictEqual(Object.keys(STATUS_MEANING).sort(), [...STATUSES].sort());
});

test('exactly the statuses that assert something working require evidence', () => {
  // The rule with teeth. If DOCUMENTED_ONLY or NOT_TESTED ever joined this list
  // the gate would demand evidence for a deliberate non-claim; if VERIFIED ever
  // left it, the matrix becomes marketing.
  for (const s of STATUSES) {
    const asserts = s === 'VERIFIED' || s === 'PARTIAL';
    assert.strictEqual(EVIDENCE_REQUIRED.includes(s), asserts, `${s} is on the wrong side`);
  }
});

// ─── Shape ───────────────────────────────────────────────────────────────────

test('a well-formed matrix produces no errors', () => {
  const { errors, warnings } = lint(matrix());
  assert.deepStrictEqual(errors, [], joined(errors));
  assert.deepStrictEqual(warnings, [], joined(warnings));
});

test('with no official agents nothing else is worth reporting', () => {
  // Every downstream rule is phrased in terms of the official set, so checking
  // cells against an empty one produces a page of errors with one real cause.
  const { errors } = lint({ officialAgents: [], capabilities: [] });
  assert.strictEqual(errors.length, 1, joined(errors));
  assert.match(errors[0], /officialAgents must be a non-empty array/);
});

test('with no capabilities the matrix claims nothing and is rejected', () => {
  const { errors } = lint(matrix({ capabilities: [] }));
  assert.ok(errors.some(e => /capabilities must be a non-empty array/.test(e)), joined(errors));
});

test('an agent cannot be both officially supported and merely inherited', () => {
  const { errors } = lint(matrix({ inheritedAgents: { codex: INHERITED_NOTE } }));
  assert.ok(errors.some(e => /both official and inherited/.test(e)), joined(errors));
});

test('an inherited agent needs a note explaining why its files are here', () => {
  // Files for unsupported agents sit in this repository because deleting
  // upstream-owned files buys nothing and conflicts forever. Without a note the
  // reader sees the files and reasonably concludes they are supported.
  const { errors } = lint(matrix({ inheritedAgents: { cursor: 'legacy' } }));
  assert.ok(errors.some(e => /needs a note/.test(e)), joined(errors));
});

test('capabilities need an id and a label, and ids may not repeat', () => {
  const noId = lint(matrix({ capabilities: [{ label: 'X', cells: silentCells() }] }));
  assert.ok(noId.errors.some(e => /has no id/.test(e)), joined(noId.errors));

  const noLabel = lint(matrix({ capabilities: [{ id: 'x', cells: silentCells() }] }));
  assert.ok(noLabel.errors.some(e => /has no label/.test(e)), joined(noLabel.errors));

  const dup = lint(matrix({
    capabilities: [
      { id: 'x', label: 'X', cells: silentCells() },
      { id: 'x', label: 'X again', cells: silentCells() },
    ],
  }));
  assert.ok(dup.errors.some(e => /duplicate capability id "x"/.test(e)), joined(dup.errors));
});

// ─── Silence is not a status ─────────────────────────────────────────────────

test('every official agent needs an explicit cell in every capability', () => {
  // A missing cell reads as "fine" to a reader and as "unknown" to the author.
  // Those are not the same thing, so the matrix refuses to leave it blank.
  const cells = silentCells();
  delete cells.opencode;
  const { errors } = lint(withCells(cells));
  assert.strictEqual(errors.length, 1, joined(errors));
  assert.match(errors[0], /has no cell for official agent "opencode"/);
});

test('a cell for an agent that appears nowhere in the roster is rejected', () => {
  const { errors } = lint(withCells(silentCells({ aider: { status: 'NOT_TESTED' } })));
  assert.ok(errors.some(e => /unknown agent/.test(e)), joined(errors));
});

// ─── Four agents, and no more ────────────────────────────────────────────────

test('a non-official agent may only be UNSUPPORTED or NOT_TESTED', () => {
  // The failure mode this file exists to prevent: an inherited agent quietly
  // acquiring a status that reads as support.
  for (const status of ['VERIFIED', 'PARTIAL', 'DOCUMENTED_ONLY']) {
    const { errors } = lint(withCells(silentCells({
      cursor: { status, evidence: 'ran it locally today', source: 'vendor docs' },
    })));
    assert.ok(
      errors.some(e => /may only be UNSUPPORTED or NOT_TESTED/.test(e)),
      `${status} was accepted for an inherited agent: ${joined(errors)}`
    );
  }
});

test('an inherited agent stating no claim is fine', () => {
  for (const status of ['UNSUPPORTED', 'NOT_TESTED']) {
    const { errors } = lint(withCells(silentCells({ cursor: { status } })));
    assert.deepStrictEqual(errors, [], `${status}: ${joined(errors)}`);
  }
});

// ─── Evidence ────────────────────────────────────────────────────────────────

test('a status outside the vocabulary is reported once, not compounded', () => {
  // The unknown status short-circuits the evidence checks: a cell saying
  // "WORKS_FINE" has one problem, and listing three tells the reader less.
  const { errors } = lint(withCells(silentCells({
    'claude-code': { status: 'WORKS_FINE' },
  })));
  assert.strictEqual(errors.length, 1, joined(errors));
  assert.match(errors[0], /status "WORKS_FINE" is not one of/);
});

test('claiming something works without citing evidence fails', () => {
  for (const status of EVIDENCE_REQUIRED) {
    for (const evidence of [undefined, '', '   ']) {
      const { errors } = lint(withCells(silentCells({
        'claude-code': { status, evidence },
      })));
      assert.ok(
        errors.some(e => /with no evidence/.test(e)),
        `${status} with evidence ${JSON.stringify(evidence)} was accepted: ${joined(errors)}`
      );
      // The remedy is named, so the author is not left choosing between lying
      // and deleting the row.
      assert.ok(errors.some(e => /downgrade to DOCUMENTED_ONLY \/ NOT_TESTED/.test(e)));
    }
  }
});

test('evidence too short to name a command or a path is not evidence', () => {
  for (const status of EVIDENCE_REQUIRED) {
    const tooShort = lint(withCells(silentCells({
      'claude-code': { status, evidence: 'node a.js -' },   // 11 characters
    })));
    assert.ok(tooShort.errors.some(e => /too short to be checkable/.test(e)), joined(tooShort.errors));

    const longEnough = lint(withCells(silentCells({
      'claude-code': { status, evidence: 'node a.js -x' },  // 12 characters
    })));
    assert.deepStrictEqual(longEnough.errors, [], joined(longEnough.errors));
  }
});

test('DOCUMENTED_ONLY must cite the documentation it relies on', () => {
  const missing = lint(withCells(silentCells({
    'claude-code': { status: 'DOCUMENTED_ONLY' },
  })));
  assert.ok(missing.errors.some(e => /must cite the documentation source/.test(e)), joined(missing.errors));

  const cited = lint(withCells(silentCells({
    'claude-code': { status: 'DOCUMENTED_ONLY', source: 'AGENTS.md:36' },
  })));
  assert.deepStrictEqual(cited.errors, [], joined(cited.errors));
});

test('a deliberate non-claim needs nothing at all', () => {
  for (const status of ['UNSUPPORTED', 'NOT_TESTED']) {
    const { errors } = lint(withCells(silentCells({ 'claude-code': { status } })));
    assert.deepStrictEqual(errors, [], `${status}: ${joined(errors)}`);
  }
});

// ─── Rendering ───────────────────────────────────────────────────────────────

const RENDERABLE = matrix({
  capabilities: [
    {
      id: 'work-records',
      label: 'Work records',
      note: 'The frozen baseline and its append-only log.',
      cells: silentCells({
        'claude-code': { status: 'VERIFIED', evidence: 'node validate-work-records.js exits 0' },
      }),
    },
    {
      id: 'doc-gate',
      label: 'Documentation gate',
      cells: { 'claude-code': { status: 'PARTIAL', evidence: 'links only, drift unchecked' } },
    },
  ],
});

const render = (m = RENDERABLE) =>
  renderMatrix(m, { generatedBy: 'node scripts/conductor/check-support-claims.js' });

test('the rendered file says it is generated and names the command that regenerates it', () => {
  const out = render();
  assert.match(out, /GENERATED FILE — do not edit by hand/);
  assert.match(out, /Regenerate: node scripts\/conductor\/check-support-claims\.js --write/);
  assert.match(out, /CI re-renders this file and fails if it differs/);
});

test('the capability table carries one column per official agent, in roster order', () => {
  const out = render();
  const header = out.split('\n').find(l => l.startsWith('| Capability |'));
  assert.strictEqual(header, '| Capability | Claude Code | Codex | OpenCode | Antigravity |');
});

test('a capability with no cell for an agent renders as NOT_TESTED, never as blank', () => {
  // The second capability declares one cell out of four. A blank would read as
  // "nothing to report"; NOT_TESTED reads as "no claim", which is the truth.
  const out = render();
  const row = out.split('\n').find(l => l.startsWith('| Documentation gate |'));
  assert.strictEqual(row, '| Documentation gate | `PARTIAL` | `NOT_TESTED` | `NOT_TESTED` | `NOT_TESTED` |');
});

test('agent ids render as the names people use, and an unknown id renders as itself', () => {
  const out = render();
  assert.match(out, /\| Claude Code \| `VERIFIED` \|/);

  const odd = renderMatrix(
    matrix({
      officialAgents: ['some-new-agent'],
      capabilities: [{ id: 'x', label: 'X', cells: { 'some-new-agent': { status: 'NOT_TESTED' } } }],
    }),
    { generatedBy: 'cmd' }
  );
  assert.match(odd, /\| Capability \| some-new-agent \|/);
});

test('every status appears in the legend with its meaning', () => {
  const out = render();
  for (const s of STATUSES) {
    assert.ok(out.includes(`| \`${s}\` | ${STATUS_MEANING[s]} |`), `${s} is missing from the legend`);
  }
});

test('the evidence section shows the cited evidence, and a dash where there is none', () => {
  const out = render();
  assert.match(out, /\| Claude Code \| `VERIFIED` \| node validate-work-records\.js exits 0 \|/);
  assert.match(out, /\| Codex \| `NOT_TESTED` \| — \|/);
  assert.ok(out.includes('The frozen baseline and its append-only log.'), 'the capability note was dropped');
});

test('inherited agents are listed with the reason their files are here', () => {
  const out = render();
  const section = out.slice(out.indexOf('## Inherited, not supported'));
  assert.match(section, /\| cursor \| Inherited from the upstream catalogue; not supported here\. \|/);
});

test('rendering is deterministic, because CI compares the output byte for byte', () => {
  // check-support-claims.js re-renders and diffs. Any ordering that depends on
  // object iteration luck would turn that gate into a coin flip.
  assert.strictEqual(render(), render());
  assert.ok(render().endsWith('\n'));
  assert.ok(!render().endsWith('\n\n\n'));
});
