'use strict';
/**
 * support-matrix.js — support-claim rules and rendering, as a shared library.
 *
 * Conductor officially supports exactly four agents. The catalogue it is forked
 * from ships adapters and setup guides for several more. Those files are not
 * deleted — deleting upstream-owned files buys nothing at runtime (they cost no
 * agent context until invoked) and costs a merge conflict on every future sync.
 * What is removed instead is the *claim*: this module makes "supported" a
 * machine-checked assertion rather than a sentence in a README.
 *
 * The rule with teeth: a cell may only say VERIFIED if it names the evidence —
 * a command that was run or a path that was inspected. An unevidenced VERIFIED
 * fails CI. That is what stops a support matrix from drifting into marketing.
 *
 * Fork-owned file. No upstream equivalent, so it never conflicts on merge.
 *
 * Zero dependencies.
 */

/** The closed vocabulary. Nothing outside this list may appear in a cell. */
const STATUSES = ['VERIFIED', 'PARTIAL', 'DOCUMENTED_ONLY', 'UNSUPPORTED', 'NOT_TESTED'];

/** Statuses that assert something works and therefore must cite evidence. */
const EVIDENCE_REQUIRED = ['VERIFIED', 'PARTIAL'];

const STATUS_MEANING = {
  VERIFIED: 'Executed here and observed to work; evidence cited.',
  PARTIAL: 'Works with a stated limitation; evidence cites what was and was not observed.',
  DOCUMENTED_ONLY: "The vendor's documentation describes it; Conductor has not executed it.",
  UNSUPPORTED: 'Known not to work, or deliberately out of scope.',
  NOT_TESTED: 'No claim. Not executed, not inferred.',
};

// ─── Validation ──────────────────────────────────────────────────────────────

/**
 * Validate the canonical matrix.
 * @returns {{errors: string[], warnings: string[]}}
 */
function lintMatrix(m) {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(m.officialAgents) || m.officialAgents.length === 0) {
    errors.push('officialAgents must be a non-empty array');
    return { errors, warnings };
  }

  const official = new Set(m.officialAgents);
  const inherited = new Set(Object.keys(m.inheritedAgents || {}));

  for (const a of official) {
    if (inherited.has(a)) errors.push(`agent "${a}" is listed as both official and inherited`);
  }

  for (const [agent, note] of Object.entries(m.inheritedAgents || {})) {
    if (!note || String(note).trim().length < 20) {
      errors.push(
        `inherited agent "${agent}" needs a note saying where its files come from and that ` +
        `Conductor does not support it`
      );
    }
  }

  if (!Array.isArray(m.capabilities) || m.capabilities.length === 0) {
    errors.push('capabilities must be a non-empty array');
    return { errors, warnings };
  }

  const seen = new Set();
  for (const cap of m.capabilities) {
    if (!cap.id) { errors.push('a capability has no id'); continue; }
    if (seen.has(cap.id)) errors.push(`duplicate capability id "${cap.id}"`);
    seen.add(cap.id);

    if (!cap.label) errors.push(`capability "${cap.id}" has no label`);

    const cells = cap.cells || {};

    // Every official agent must have an explicit cell. Silence is not a status:
    // a missing cell reads as "fine" to a reader and as "unknown" to the author.
    for (const agent of official) {
      if (!cells[agent]) {
        errors.push(`capability "${cap.id}" has no cell for official agent "${agent}"`);
      }
    }

    for (const [agent, cell] of Object.entries(cells)) {
      const where = `capability "${cap.id}" / agent "${agent}"`;

      if (!official.has(agent) && !inherited.has(agent)) {
        errors.push(`${where}: unknown agent — add it to officialAgents or inheritedAgents`);
      }
      if (!official.has(agent) && cell.status !== 'UNSUPPORTED' && cell.status !== 'NOT_TESTED') {
        errors.push(
          `${where}: a non-official agent may only be UNSUPPORTED or NOT_TESTED, not ` +
          `${cell.status}. Conductor supports four agents; claiming more is the failure ` +
          `mode this file exists to prevent.`
        );
      }
      if (!STATUSES.includes(cell.status)) {
        errors.push(`${where}: status "${cell.status}" is not one of ${STATUSES.join(', ')}`);
        continue;
      }
      if (EVIDENCE_REQUIRED.includes(cell.status)) {
        const ev = (cell.evidence || '').trim();
        if (!ev) {
          errors.push(
            `${where}: status ${cell.status} with no evidence. Cite the command that was run ` +
            `or the path that was inspected, or downgrade to DOCUMENTED_ONLY / NOT_TESTED.`
          );
        } else if (ev.length < 12) {
          errors.push(`${where}: evidence "${ev}" is too short to be checkable`);
        }
      }
      if (cell.status === 'DOCUMENTED_ONLY' && !(cell.source || '').trim()) {
        errors.push(`${where}: DOCUMENTED_ONLY must cite the documentation source it relies on`);
      }
    }
  }

  return { errors, warnings };
}

// ─── Rendering ───────────────────────────────────────────────────────────────

const AGENT_LABELS = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  antigravity: 'Antigravity',
};

function agentLabel(a) {
  return AGENT_LABELS[a] || a;
}

/**
 * Render the canonical matrix to markdown. The rendered file is a generated
 * artifact — check-support-claims.js re-renders and diffs it, so the table can
 * never drift from the JSON that CI actually validates.
 */
function renderMatrix(m, { generatedBy }) {
  const official = m.officialAgents;
  const out = [];

  out.push('# Conductor support matrix');
  out.push('');
  out.push('<!-- GENERATED FILE — do not edit by hand.');
  out.push(`     Source: conductor/support-matrix.json`);
  out.push(`     Regenerate: ${generatedBy} --write`);
  out.push('     CI re-renders this file and fails if it differs. -->');
  out.push('');
  out.push(
    'Conductor officially supports four agents. Every other agent whose files appear in this ' +
    'repository is inherited from the upstream catalogue and is **not** supported here — see ' +
    '[Inherited, not supported](#inherited-not-supported).'
  );
  out.push('');

  out.push('## What the statuses mean');
  out.push('');
  out.push('| Status | Meaning |');
  out.push('|---|---|');
  for (const s of STATUSES) out.push(`| \`${s}\` | ${STATUS_MEANING[s]} |`);
  out.push('');
  out.push(
    '`VERIFIED` and `PARTIAL` cells must cite evidence; CI rejects them otherwise. ' +
    'That constraint is the whole point of this file — it is why a status here is worth reading.'
  );
  out.push('');

  out.push('## Capabilities');
  out.push('');
  out.push(`| Capability | ${official.map(agentLabel).join(' | ')} |`);
  out.push(`|---|${official.map(() => '---').join('|')}|`);
  for (const cap of m.capabilities) {
    // `cap.cells || {}` for the same reason lintMatrix does it: a capability
    // with no cells at all is a shape the linter reports politely, and the
    // renderer must not be the thing that crashes on it instead.
    const cells = official.map(a => `\`${((cap.cells || {})[a] || {}).status || 'NOT_TESTED'}\``);
    out.push(`| ${cap.label} | ${cells.join(' | ')} |`);
  }
  out.push('');

  out.push('## Evidence');
  out.push('');
  for (const cap of m.capabilities) {
    out.push(`### ${cap.label}`);
    out.push('');
    if (cap.note) { out.push(cap.note); out.push(''); }
    out.push('| Agent | Status | Evidence or source |');
    out.push('|---|---|---|');
    for (const a of official) {
      const c = (cap.cells || {})[a] || { status: 'NOT_TESTED' };
      const detail = c.evidence || c.source || c.note || '—';
      out.push(`| ${agentLabel(a)} | \`${c.status}\` | ${detail} |`);
    }
    out.push('');
  }

  out.push('## Inherited, not supported');
  out.push('');
  out.push(
    'These agents have files in this repository because it is a fork of a catalogue that ' +
    'targets a wider set of tools. Conductor does not test them, does not adapt to them, and ' +
    'makes no claim about them. Their files are kept rather than deleted: they cost nothing at ' +
    'runtime, and removing upstream-owned files would conflict on every future sync.'
  );
  out.push('');
  out.push('| Agent | Why its files are here |');
  out.push('|---|---|');
  for (const [agent, note] of Object.entries(m.inheritedAgents || {})) {
    out.push(`| ${agentLabel(agent)} | ${note} |`);
  }
  out.push('');

  return out.join('\n') + '\n';
}

module.exports = {
  STATUSES,
  EVIDENCE_REQUIRED,
  STATUS_MEANING,
  lintMatrix,
  renderMatrix,
};
