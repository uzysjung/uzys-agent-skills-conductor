'use strict';
/**
 * work-record.js — the Conductor work-record rules, as a shared library.
 *
 * This is the single source of truth for what makes a `works/<id>/WORK.md`
 * (the frozen work baseline) and its `LOG.md` (the append-only evidence log)
 * valid. The CLI in ./validate-work-records.js (one directory up) is a thin
 * wrapper over it, mirroring the scripts/lib/skill-lint.js + validate-skills.js
 * split so the rules stay importable and unit-testable.
 *
 * Fork-owned file. Upstream (addyosmani/agent-skills) has no equivalent, so
 * this path never collides on an upstream merge.
 *
 * Invariants enforced here (see conductor/ARCHITECTURE.md):
 *   1. A record cannot reach `ready` while open questions remain.
 *   2. Once `in-progress`, the baseline cannot change silently — the recorded
 *      baseline_hash must match the recomputed hash of the frozen block.
 *   3. A baseline change is legal only when accompanied by a Scope-changes row.
 *   4. Every acceptance criterion carries a runnable verification command.
 *   5. `done` requires every criterion to be `pass` AND to have a matching
 *      evidence entry in LOG.md carrying a real exit code.
 *   6. LOG.md is append-only (checked against the previous committed version).
 *   7. Retry attempts per criterion are bounded.
 *   8. LARGE work requires a recorded human approval.
 *
 * Zero dependencies.
 */

const crypto = require('crypto');

// ─── Policy constants ────────────────────────────────────────────────────────

const STATUSES = ['draft', 'ready', 'in-progress', 'done', 'abandoned'];
const SIZES = ['MICRO', 'STANDARD', 'LARGE'];

/**
 * Legal status transitions. Enforced against the previously committed version
 * of the record when git history is available; a fresh (untracked) record may
 * start at any status up to `ready`.
 */
const TRANSITIONS = {
  draft: ['draft', 'ready', 'abandoned'],
  ready: ['ready', 'in-progress', 'abandoned'],
  'in-progress': ['in-progress', 'done', 'abandoned'],
  done: ['done'],
  abandoned: ['abandoned'],
};

/**
 * The ten risk dimensions. Classification deliberately does NOT use a single
 * heuristic such as file count or line count — see ADR-0002.
 * Each dimension is scored 0 (none), 1 (some), or 2 (high).
 */
const RISK_DIMENSIONS = [
  'change_surface',
  'reversibility',
  'data_loss',
  'security',
  'external_contract',
  'deployment',
  'testability',
  'requirements_uncertainty',
  'blast_radius',
  'cross_capability',
];

/**
 * Dimensions where a score of 2 forces LARGE regardless of the total, so that
 * a pile of low scores can never average away an irreversible or
 * security-relevant change. Autonomy must not become approval-bypass.
 */
const ESCALATING = [
  'reversibility',
  'data_loss',
  'security',
  'external_contract',
  'deployment',
  'cross_capability',
];

/**
 * The subset of escalating dimensions that additionally mark the work
 * HIGH-RISK, which requires a human approval gate. `cross_capability` makes
 * work LARGE (it needs decomposition) without by itself making it dangerous.
 */
const HIGH_RISK_DIMENSIONS = [
  'reversibility',
  'data_loss',
  'security',
  'external_contract',
  'deployment',
];

const MICRO_MAX_TOTAL = 3;
const LARGE_MIN_TOTAL = 12;

/** Maximum retry attempts recorded against a single acceptance criterion. */
const MAX_RETRIES_PER_CRITERION = 3;

/**
 * Sections whose text is frozen when the record enters `in-progress`.
 * The acceptance-criteria table is frozen too, but only its criterion and
 * verification-command columns — the status column is expected to change as
 * execution proceeds.
 */
const FROZEN_SECTIONS = [
  'Intent',
  'In scope',
  'Out of scope',
  'Non-negotiable constraints',
];

/** Sections required per size class. MICRO is deliberately shortened. */
const REQUIRED_SECTIONS = {
  MICRO: ['Intent', 'Acceptance criteria', 'Rollback'],
  STANDARD: [
    'Intent',
    'In scope',
    'Out of scope',
    'Acceptance criteria',
    'Affected documentation',
    'Rollback',
  ],
  LARGE: [
    'Intent',
    'In scope',
    'Out of scope',
    'Open questions',
    'Acceptance criteria',
    'Non-negotiable constraints',
    'Affected documentation',
    'Migration strategy',
    'Rollback',
  ],
};

// ─── Frontmatter parsing ─────────────────────────────────────────────────────

/**
 * Parse YAML-ish frontmatter supporting one level of nesting, which is all the
 * work-record schema uses. Returns null when no frontmatter block is present.
 * Values are stripped of surrounding quotes; `null`/empty become null.
 */
function parseFrontmatter(content) {
  const match = content.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return null;

  const result = {};
  let currentKey = null;

  for (const rawLine of match[1].split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;

    const indented = /^[ \t]+/.test(rawLine);
    const line = rawLine.trim();
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim();
    const raw = line.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    const value = raw === '' || raw === 'null' || raw === '~' ? null : raw;

    if (indented && currentKey) {
      // Only now is the parent known to be a mapping. Creating the object
      // eagerly (on any empty value) made `owner:` with nothing after it parse
      // to {}, which is truthy — so a required field left blank passed the
      // presence check.
      if (typeof result[currentKey] !== 'object' || result[currentKey] === null) {
        result[currentKey] = {};
      }
      result[currentKey][key] = value;
    } else {
      currentKey = key;
      result[key] = value;
    }
  }
  return result;
}

/** Body of the document with the frontmatter block removed. */
function stripFrontmatter(content) {
  return content.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '');
}

/**
 * Split markdown into `## Heading` sections.
 * Returns a Map of heading text -> section body (heading line excluded).
 */
function parseSections(body) {
  const sections = new Map();
  const lines = body.split(/\r?\n/);
  let current = null;
  let buffer = [];

  const flush = () => {
    if (current !== null) sections.set(current, buffer.join('\n').trim());
  };

  for (const line of lines) {
    const m = line.match(/^##[ \t]+(.+?)[ \t]*$/);
    if (m) {
      flush();
      current = m[1].trim();
      buffer = [];
    } else if (current !== null) {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

/**
 * Parse a markdown pipe table into an array of row objects keyed by the
 * lowercased header cells. Returns [] when no table is found.
 */
function parseTable(sectionBody) {
  if (!sectionBody) return [];
  const lines = sectionBody.split(/\r?\n/).map(l => l.trim());
  const start = lines.findIndex(l => l.startsWith('|'));
  if (start === -1) return [];

  const cells = l => l.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  const headers = cells(lines[start]).map(h => h.toLowerCase());

  const rows = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith('|')) break;
    if (/^\|[\s:|-]+\|?$/.test(line)) continue; // separator row
    const values = cells(line);
    const row = {};
    headers.forEach((h, idx) => { row[h] = (values[idx] ?? '').trim(); });
    rows.push(row);
  }
  return rows;
}

/** Strip markdown inline-code backticks. */
function unbacktick(s) {
  return String(s || '').replace(/^`+|`+$/g, '').trim();
}

// ─── Classification ──────────────────────────────────────────────────────────

/**
 * Classify work from its risk vector.
 *
 * Returns { size, highRisk, total, escalated, reasons, errors }.
 * `errors` is non-empty when the risk vector itself is malformed, in which case
 * `size` is null — an unclassifiable record must not silently become MICRO.
 */
function classify(risk) {
  const errors = [];
  const scores = {};

  if (!risk || typeof risk !== 'object') {
    return { size: null, highRisk: true, total: null, escalated: [], reasons: [], errors: ['risk vector missing'] };
  }

  for (const dim of RISK_DIMENSIONS) {
    const raw = risk[dim];
    if (raw === undefined || raw === null || raw === '') {
      errors.push(`risk.${dim} is missing`);
      continue;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 2) {
      errors.push(`risk.${dim} must be an integer 0, 1, or 2 (got "${raw}")`);
      continue;
    }
    scores[dim] = n;
  }

  const unknown = Object.keys(risk).filter(k => !RISK_DIMENSIONS.includes(k));
  for (const k of unknown) errors.push(`unknown risk dimension "${k}"`);

  if (errors.length) {
    return { size: null, highRisk: true, total: null, escalated: [], reasons: [], errors };
  }

  const total = RISK_DIMENSIONS.reduce((sum, d) => sum + scores[d], 0);
  const escalated = ESCALATING.filter(d => scores[d] === 2);
  const highRisk = HIGH_RISK_DIMENSIONS.some(d => scores[d] === 2);
  const anyTwo = RISK_DIMENSIONS.some(d => scores[d] === 2);
  const reasons = [];

  let size;
  if (escalated.length > 0) {
    size = 'LARGE';
    reasons.push(`escalating dimension(s) scored 2: ${escalated.join(', ')}`);
  } else if (anyTwo && total >= LARGE_MIN_TOTAL) {
    size = 'LARGE';
    reasons.push(`risk total ${total} >= ${LARGE_MIN_TOTAL} with at least one dimension at 2`);
  } else if (total <= MICRO_MAX_TOTAL && !anyTwo && scores.requirements_uncertainty === 0) {
    size = 'MICRO';
    reasons.push(`risk total ${total} <= ${MICRO_MAX_TOTAL}, no dimension at 2, requirements certain`);
  } else {
    size = 'STANDARD';
    reasons.push(`risk total ${total}, no escalating dimension at 2`);
  }

  if (highRisk) reasons.push('HIGH-RISK: human approval required before execution');

  return { size, highRisk, total, escalated, reasons, errors: [] };
}

// ─── Baseline freeze ─────────────────────────────────────────────────────────

/** Collapse whitespace so cosmetic reflow does not break the seal. */
function normalize(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

/**
 * Compute the baseline seal: a sha256 over the frozen block — the frozen
 * prose sections, the risk vector, and the acceptance-criteria table with its
 * mutable status column removed.
 *
 * This is a tamper seal, not a copy of state: it stores no information that
 * could be derived from git or the test suite, and it works in agents and
 * environments where git history is unavailable.
 */
function computeBaselineHash(parsed) {
  const parts = [];

  for (const name of FROZEN_SECTIONS) {
    parts.push(`§${name}:${normalize(parsed.sections.get(name) || '')}`);
  }

  for (const dim of RISK_DIMENSIONS) {
    parts.push(`risk.${dim}=${(parsed.frontmatter.risk || {})[dim] ?? ''}`);
  }

  for (const row of parsed.acceptance) {
    parts.push(`AC:${normalize(row.id)}|${normalize(row.criterion)}|${normalize(row.command)}`);
  }

  return crypto.createHash('sha256').update(parts.join('\n'), 'utf8').digest('hex').slice(0, 16);
}

// ─── Parsing a whole record ──────────────────────────────────────────────────

/**
 * Parse WORK.md into { frontmatter, sections, acceptance, scopeChanges }.
 * Throws nothing: malformed input yields empty structures the linter reports on.
 */
function parseWorkRecord(content) {
  const frontmatter = parseFrontmatter(content) || {};
  const sections = parseSections(stripFrontmatter(content));

  const acceptance = parseTable(sections.get('Acceptance criteria')).map(r => ({
    id: r.id || '',
    criterion: r.criterion || r.description || '',
    command: unbacktick(r['verify command'] || r.command || r.verification || ''),
    status: (r.status || '').toLowerCase(),
    attempts: r.attempts === undefined || r.attempts === '' ? null : Number(r.attempts),
  }));

  const scopeChanges = parseTable(sections.get('Scope changes'));

  return { frontmatter, sections, acceptance, scopeChanges };
}

/**
 * Parse LOG.md evidence entries.
 *
 * Entry format (one `## ` heading per entry):
 *   ## <ISO8601> — <entryId> — <phase> — <criterionId|->
 *   command: <shell command>
 *   exit: <integer>
 *   result: PASS|FAIL|INFO
 */
function parseLog(content) {
  const entries = [];
  if (!content) return entries;

  const blocks = content.split(/^##[ \t]+/m).slice(1);
  for (const block of blocks) {
    const [headingLine, ...rest] = block.split(/\r?\n/);
    const parts = headingLine.split(/\s+[—-]\s+/).map(p => p.trim());
    const body = rest.join('\n');

    const field = name => {
      const m = body.match(new RegExp(`^${name}:[ \\t]*(.*)$`, 'im'));
      return m ? m[1].trim() : null;
    };

    const exitRaw = field('exit');
    entries.push({
      timestamp: parts[0] || '',
      entryId: parts[1] || '',
      phase: (parts[2] || '').toLowerCase(),
      criterionId: parts[3] && parts[3] !== '-' ? parts[3] : null,
      command: unbacktick(field('command') || ''),
      exit: exitRaw === null || exitRaw === '' ? null : Number(exitRaw),
      result: (field('result') || '').toUpperCase(),
    });
  }
  return entries;
}

// ─── Linter ──────────────────────────────────────────────────────────────────

/**
 * Lint a work record.
 *
 * @param {object} input
 * @param {string} input.id           work id (directory name), e.g. 2026-07-28-my-goal
 * @param {string} input.content      WORK.md contents
 * @param {string} [input.logContent] LOG.md contents ('' when absent)
 * @param {string} [input.prevLog]    LOG.md as previously committed, for the
 *                                    append-only check. null when unavailable.
 * @param {string} [input.prevStatus] status as previously committed, for the
 *                                    transition check. null when unavailable.
 * @param {string} [input.prevBaselineHash] baseline_hash as previously
 *                                    committed. Without this the seal only
 *                                    catches an author who forgot to re-run the
 *                                    freeze step; comparing against the
 *                                    previous commit is what makes a silent
 *                                    re-seal detectable.
 * @param {number} [input.prevScopeChangeCount] number of Scope-changes rows as
 *                                    previously committed.
 * @returns {{errors: string[], warnings: string[], size: string|null, status: string|null}}
 */
function lintWorkRecord({
  id,
  content,
  logContent = '',
  prevLog = null,
  prevStatus = null,
  prevBaselineHash = null,
  prevScopeChangeCount = null,
}) {
  const errors = [];
  const warnings = [];

  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
    errors.push(`work id "${id}" must be <YYYY-MM-DD>-<kebab-slug>`);
  }

  const parsed = parseWorkRecord(content);
  const fm = parsed.frontmatter;

  if (!parseFrontmatter(content)) {
    errors.push('WORK.md has no YAML frontmatter block');
    return { errors, warnings, size: null, status: null };
  }

  // ── Identity, status, size ────────────────────────────────────────────────
  if (fm.id !== id) errors.push(`frontmatter id "${fm.id}" does not match directory name "${id}"`);
  if (!fm.owner) errors.push('frontmatter is missing required field: owner');
  if (!fm.opened) errors.push('frontmatter is missing required field: opened');
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(fm.opened)) errors.push(`opened "${fm.opened}" must be YYYY-MM-DD`);

  const status = fm.status;
  if (!STATUSES.includes(status)) {
    errors.push(`status "${status}" must be one of: ${STATUSES.join(', ')}`);
    return { errors, warnings, size: null, status: null };
  }

  if (prevStatus && STATUSES.includes(prevStatus)) {
    const allowed = TRANSITIONS[prevStatus] || [];
    if (!allowed.includes(status)) {
      errors.push(`illegal status transition ${prevStatus} -> ${status} (allowed: ${allowed.join(', ')})`);
    }
  }

  // ── Classification ────────────────────────────────────────────────────────
  const cls = classify(fm.risk);
  for (const e of cls.errors) errors.push(`risk vector: ${e}`);

  const declaredSize = fm.size;
  if (!SIZES.includes(declaredSize)) {
    errors.push(`size "${declaredSize}" must be one of: ${SIZES.join(', ')}`);
  } else if (cls.size && cls.size !== declaredSize) {
    errors.push(
      `declared size ${declaredSize} contradicts the risk vector, which classifies as ` +
      `${cls.size} (${cls.reasons.join('; ')}). Fix the scores or the declaration — ` +
      `classification is derived, not asserted.`
    );
  }

  const size = SIZES.includes(declaredSize) ? declaredSize : cls.size;

  // ── Required sections for this size ───────────────────────────────────────
  for (const name of REQUIRED_SECTIONS[size] || []) {
    const body = parsed.sections.get(name);
    if (body === undefined) errors.push(`missing required section for ${size} work: ## ${name}`);
    else if (!body.trim()) errors.push(`section ## ${name} is empty`);
  }

  // ── Acceptance criteria ───────────────────────────────────────────────────
  if (parsed.acceptance.length === 0) {
    errors.push('Acceptance criteria table has no rows — completion cannot be proven without criteria');
  }
  const seenAc = new Set();
  for (const row of parsed.acceptance) {
    const label = row.id || '(unnamed)';
    if (!row.id) errors.push('an acceptance-criteria row has no id');
    else if (seenAc.has(row.id)) errors.push(`duplicate acceptance criterion id "${row.id}"`);
    seenAc.add(row.id);

    if (!row.criterion) errors.push(`acceptance criterion ${label} has no criterion text`);

    if (!row.command || row.command.toUpperCase() === 'N/A') {
      errors.push(
        `acceptance criterion ${label} has no verification command. A criterion that cannot ` +
        `be checked by running something is not an acceptance criterion — make it runnable, ` +
        `or move it to ## Open questions.`
      );
    }
    if (row.status && !['pending', 'pass', 'fail', 'blocked'].includes(row.status)) {
      errors.push(`acceptance criterion ${label} has unknown status "${row.status}"`);
    }
    if (row.attempts !== null) {
      if (!Number.isInteger(row.attempts) || row.attempts < 0) {
        errors.push(`acceptance criterion ${label} has a non-integer attempts value`);
      } else if (row.attempts > MAX_RETRIES_PER_CRITERION) {
        errors.push(
          `acceptance criterion ${label} records ${row.attempts} attempts, over the limit of ` +
          `${MAX_RETRIES_PER_CRITERION}. Stop and report instead of retrying further.`
        );
      }
    }
  }

  // ── Readiness gate: no unresolved questions past `draft` ───────────────────
  const openQuestions = parsed.sections.get('Open questions') || '';
  const hasUnresolved = openQuestions
    .split(/\r?\n/)
    .some(l => /^\s*[-*]\s*\[ \]/.test(l));
  if (hasUnresolved && status !== 'draft') {
    errors.push(
      `status is "${status}" but ## Open questions still has unchecked items. ` +
      `Resolve or explicitly defer them before leaving draft.`
    );
  }

  // ── Approval gate ─────────────────────────────────────────────────────────
  const approval = (fm.approval && typeof fm.approval === 'object') ? fm.approval : {};
  const approvalRequired = size === 'LARGE' || cls.highRisk;
  if (approvalRequired) {
    if (String(approval.required) !== 'true') {
      errors.push(
        `${cls.highRisk ? 'HIGH-RISK' : 'LARGE'} work must set approval.required: true — ` +
        `autonomy does not bypass the human gate`
      );
    }
    if (['in-progress', 'done'].includes(status)) {
      if (!approval.granted_by) errors.push(`status is "${status}" but approval.granted_by is empty`);
      if (!approval.granted_at) errors.push(`status is "${status}" but approval.granted_at is empty`);
    }
  }

  // ── Baseline freeze ───────────────────────────────────────────────────────
  const frozen = ['in-progress', 'done'].includes(status);
  if (frozen) {
    if (!fm.baseline_frozen_at) errors.push(`status is "${status}" but baseline_frozen_at is empty`);
    const expected = computeBaselineHash(parsed);
    if (!fm.baseline_hash) {
      errors.push(`status is "${status}" but baseline_hash is empty — run the freeze step (expected ${expected})`);
    } else if (fm.baseline_hash !== expected) {
      const amended = parsed.scopeChanges.length > 0;
      errors.push(
        `baseline changed after freeze: recorded ${fm.baseline_hash}, recomputed ${expected}. ` +
        (amended
          ? `A Scope-changes row exists, so re-freeze by setting baseline_hash to ${expected}.`
          : `Add a row to ## Scope changes recording what changed and why, then re-freeze with ${expected}.`)
      );
    }

    // The check above only catches an author who edited the baseline and forgot
    // to re-run the freeze step. Someone who edits and *also* re-seals produces
    // a self-consistent file, so the seal has to be compared against the
    // previously committed one to mean anything at all.
    if (prevBaselineHash && fm.baseline_hash && prevBaselineHash !== fm.baseline_hash) {
      const prevRows = prevScopeChangeCount === null ? 0 : prevScopeChangeCount;
      if (parsed.scopeChanges.length <= prevRows) {
        errors.push(
          `baseline was re-sealed: hash moved from ${prevBaselineHash} (committed) to ` +
          `${fm.baseline_hash} with no new ## Scope changes row. Re-sealing is how a baseline ` +
          `change is recorded, not how it is hidden — add a row saying what changed and why.`
        );
      }
    }
  }

  // ── Evidence: LOG.md ──────────────────────────────────────────────────────
  const log = parseLog(logContent);

  if (['in-progress', 'done'].includes(status) && log.length === 0) {
    errors.push(`status is "${status}" but LOG.md has no evidence entries`);
  }

  const seenEntry = new Set();
  let lastTs = '';
  for (const e of log) {
    if (!e.entryId) { errors.push('a LOG.md entry has no entry id'); continue; }
    if (seenEntry.has(e.entryId)) errors.push(`duplicate LOG.md entry id "${e.entryId}"`);
    seenEntry.add(e.entryId);

    if (!/^\d{4}-\d{2}-\d{2}T[\d:]+Z?$/.test(e.timestamp)) {
      errors.push(`LOG.md entry ${e.entryId} has a malformed timestamp "${e.timestamp}"`);
    } else if (lastTs && e.timestamp < lastTs) {
      errors.push(`LOG.md entry ${e.entryId} is out of order (${e.timestamp} precedes ${lastTs}) — the log is append-only`);
    } else {
      lastTs = e.timestamp;
    }

    if (e.phase === 'verify') {
      if (!e.command) errors.push(`LOG.md verify entry ${e.entryId} records no command`);
      if (e.exit === null || Number.isNaN(e.exit)) {
        errors.push(`LOG.md verify entry ${e.entryId} records no exit code — self-reported success is not evidence`);
      }
      if (!['PASS', 'FAIL'].includes(e.result)) {
        errors.push(`LOG.md verify entry ${e.entryId} must record result: PASS or FAIL`);
      }
      if (e.result === 'PASS' && e.exit !== 0) {
        errors.push(`LOG.md verify entry ${e.entryId} claims PASS but records exit ${e.exit}`);
      }
    }
  }

  // Append-only: the previous committed log must be a prefix of the current one.
  if (prevLog !== null && prevLog !== '') {
    const prevNorm = prevLog.replace(/\r\n/g, '\n').trimEnd();
    const curNorm = logContent.replace(/\r\n/g, '\n');
    if (!curNorm.startsWith(prevNorm)) {
      errors.push(
        'LOG.md is not append-only: the previously committed content is no longer a prefix ' +
        'of the current file. Evidence may be appended, never edited or deleted.'
      );
    }
  }

  // ── Evidence gate ─────────────────────────────────────────────────────────
  // Applies at every status, not only `done`. A criterion marked `pass` is a
  // completion claim wherever it appears, and the intermediate states are
  // exactly where an unbacked claim would otherwise sit unchallenged.
  const verifyByCriterion = new Map();
  for (const e of log) {
    if (e.phase !== 'verify' || !e.criterionId) continue;
    if (!verifyByCriterion.has(e.criterionId)) verifyByCriterion.set(e.criterionId, []);
    verifyByCriterion.get(e.criterionId).push(e);
  }

  for (const row of parsed.acceptance) {
    const entries = verifyByCriterion.get(row.id) || [];
    const failures = entries.filter(e => e.result === 'FAIL').length;

    // The log holds the real attempt count. The column is the agent's own
    // summary of it, and a summary that contradicts its source is not evidence.
    if (row.attempts !== null && Number.isInteger(row.attempts) && failures > row.attempts) {
      errors.push(
        `acceptance criterion ${row.id} records ${row.attempts} attempt(s) but LOG.md holds ` +
        `${failures} failed verification(s) for it. The log is the record; the column must not ` +
        `under-report it.`
      );
    }
    if (failures > MAX_RETRIES_PER_CRITERION) {
      errors.push(
        `LOG.md holds ${failures} failed verification(s) for ${row.id}, over the limit of ` +
        `${MAX_RETRIES_PER_CRITERION}. Stop and report instead of retrying further.`
      );
    }

    if (row.status !== 'pass') {
      if (status === 'done') {
        errors.push(`status is "done" but acceptance criterion ${row.id} is "${row.status || 'unset'}"`);
      }
      continue;
    }

    if (entries.length === 0) {
      errors.push(
        `acceptance criterion ${row.id} is marked pass, but LOG.md has no verify entry for it. ` +
        `Completion is proven by execution evidence, not by the agent's own report.`
      );
      continue;
    }

    // The LAST verification decides. Otherwise an early PASS survives every
    // later FAIL, and the log reads as success while ending in failure.
    const last = entries[entries.length - 1];
    if (last.result !== 'PASS' || last.exit !== 0) {
      errors.push(
        `acceptance criterion ${row.id} is marked pass, but its most recent verify entry ` +
        `(${last.entryId}) records ${last.result || 'no result'} with exit ${last.exit}. ` +
        `A later failure supersedes an earlier pass.`
      );
      continue;
    }

    // The evidence must come from the command the baseline sealed. Without this
    // any exit-0 line carrying the right id counts, and `command: true` passes.
    if (normalize(last.command) !== normalize(row.command)) {
      errors.push(
        `acceptance criterion ${row.id} is marked pass on entry ${last.entryId}, which ran ` +
        `\`${last.command}\` — not the sealed verification command \`${row.command}\`. ` +
        `Evidence has to come from the check the criterion actually named.`
      );
    }
  }

  // ── Documentation gate ────────────────────────────────────────────────────
  const affected = parsed.sections.get('Affected documentation');
  if (affected !== undefined && status === 'done') {
    const rows = parseTable(affected);
    for (const r of rows) {
      const st = (r.status || '').toLowerCase();
      if (st && !['updated', 'not-needed', 'deferred'].includes(st)) {
        errors.push(`Affected documentation row "${r.document || r.path || '?'}" has unknown status "${st}"`);
      }
      if (!st) {
        errors.push(
          `Affected documentation row "${r.document || r.path || '?'}" has no status — ` +
          `mark it updated, not-needed, or deferred before closing the work`
        );
      }
    }
  }

  return { errors, warnings, size, status };
}

module.exports = {
  // policy (exported read-only for tests and the CLI's help text)
  STATUSES,
  SIZES,
  RISK_DIMENSIONS,
  MAX_RETRIES_PER_CRITERION,
  REQUIRED_SECTIONS,
  // parsing
  parseFrontmatter,
  parseSections,
  parseTable,
  parseWorkRecord,
  parseLog,
  // rules
  classify,
  computeBaselineHash,
  lintWorkRecord,
};
