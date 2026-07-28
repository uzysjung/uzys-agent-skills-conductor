#!/usr/bin/env node
/**
 * check-support-claims.js
 *
 * Turns "do not claim support you have not verified" from an instruction into a
 * merge gate.
 *
 * Three checks:
 *   1. conductor/support-matrix.json is valid, and every VERIFIED or PARTIAL
 *      cell cites evidence. An unevidenced claim fails CI.
 *   2. conductor/SUPPORT-MATRIX.md is regenerated and diffed against the
 *      committed copy, so the human-readable table cannot drift from the JSON
 *      that CI actually validates.
 *   3. Conductor-owned prose does not assert support for an agent outside the
 *      official four.
 *
 * Usage:
 *   node scripts/conductor/check-support-claims.js           # verify
 *   node scripts/conductor/check-support-claims.js --write   # regenerate the .md
 *
 * Exit codes: 0 = all clear, 1 = one or more errors
 */

'use strict';

const fs = require('fs');
const path = require('path');

const { lintMatrix, renderMatrix } = require('./lib/support-matrix');

const ROOT = path.resolve(__dirname, '..', '..');
const JSON_PATH = path.join(ROOT, 'conductor', 'support-matrix.json');
const MD_PATH = path.join(ROOT, 'conductor', 'SUPPORT-MATRIX.md');
const GENERATED_BY = 'node scripts/conductor/check-support-claims.js';

/**
 * Prose that asserts support *of a named agent*.
 *
 * The pattern deliberately requires the verb to come BEFORE the agent name and
 * within a short window — "supports Gemini CLI", "tested on Cursor". A looser
 * rule (verb anywhere on the line) produced false positives on exactly the
 * sentences that do the right thing, such as "an agent outside the supported
 * four", where the disclaimer contains the verb and an unrelated path contains
 * the name. A checker that fires on correct prose trains people to ignore it.
 */
// Per language, deliberately. A heuristic over prose cannot be language-agnostic,
// so every language the fork publishes in needs its verbs here — and until they
// are added, that language's documents are inside the scan but invisible to it.
// See BACKLOG B16.
const SUPPORT_VERB = String.raw`(?:\b(?:supports?|supported|works with|compatible with|tested (?:on|with|against)|verified (?:on|with|against))\b` +
  String.raw`|지원(?:합니다|하며|하고|한다|됩니다|된다|됨|함)?|호환(?:됩니다|된다|성)?|검증(?:되었|됨|했)|테스트(?:되었|됨|했))`;
const CLAIM_WINDOW = 30;

/**
 * Characters either side of the matched span still searched for a disclaimer.
 * Both are needed, and for opposite languages. English puts the negation before
 * the verb — "Conductor does not support Cursor" — and the lazy match starts at
 * the verb, so without the lead the single most common honest disclaimer in this
 * repository reads as a claim. Korean attaches it after — "Cursor를 지원하지
 * 않습니다" — and the match ends at the verb, so without the tail the same thing
 * happens in the other direction.
 */
const NEGATION_LEAD = 16;
const NEGATION_TAIL = 12;

/** Words that turn a nearby support verb into a disclaimer rather than a claim. */
const NEGATION = /(?:\b(?:not|never|no longer|outside|beyond|other than|rather than|excluding|unsupported|does not|do not|without)\b|하지 않|되지 않|미지원|아닙니다|아니다|없습니다|제외)/i;

function claimsSupportFor(line, name) {
  const escaped = name.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');

  // Both orders, because word order is a property of the language rather than of
  // the claim. English puts the verb first ("supports Cursor"); Korean puts it
  // last ("Cursor를 지원합니다"). Matching only verb-then-name meant a Korean
  // sentence could assert support for an unsupported agent and pass — which is
  // exactly what happened to README.ko.md: the file was in the scanned set and
  // the scan could not read it.
  const patterns = [
    new RegExp(`${SUPPORT_VERB}[^.]{0,${CLAIM_WINDOW}}?\\b${escaped}\\b`, 'i'),
    new RegExp(`\\b${escaped}\\b[^.]{0,${CLAIM_WINDOW}}?${SUPPORT_VERB}`, 'i'),
  ];

  for (const re of patterns) {
    const m = line.match(re);
    if (!m) continue;
    // A disclaimer near the claim defuses it, on either side — see the constants.
    const span = line.slice(
      Math.max(0, m.index - NEGATION_LEAD),
      m.index + m[0].length + NEGATION_TAIL
    );
    if (!NEGATION.test(span)) return true;
  }
  return false;
}

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function main() {
  const write = process.argv.includes('--write');

  if (!fs.existsSync(JSON_PATH)) fail('missing conductor/support-matrix.json');

  let matrix;
  try {
    matrix = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  } catch (e) {
    fail(`conductor/support-matrix.json is not valid JSON — ${e.message}`);
  }

  let errors = 0;

  // ── 1. Schema and evidence ────────────────────────────────────────────────
  const { errors: matrixErrors, warnings } = lintMatrix(matrix);
  for (const m of matrixErrors) { console.log(`  ✗  support-matrix.json: ${m}`); errors++; }
  for (const m of warnings) console.log(`  ⚠  support-matrix.json: ${m}`);
  if (matrixErrors.length === 0) {
    const cells = matrix.capabilities.reduce((n, c) => n + Object.keys(c.cells || {}).length, 0);
    console.log(`  ✓  support-matrix.json — ${matrix.capabilities.length} capabilities, ${cells} cells, every claim evidenced`);
  }

  // ── 2. Generated artifact drift ───────────────────────────────────────────
  const rendered = renderMatrix(matrix, { generatedBy: GENERATED_BY });

  if (write) {
    fs.writeFileSync(MD_PATH, rendered, 'utf8');
    console.log('  ✓  wrote conductor/SUPPORT-MATRIX.md');
  } else if (!fs.existsSync(MD_PATH)) {
    console.log('  ✗  conductor/SUPPORT-MATRIX.md is missing — run with --write');
    errors++;
  } else {
    const committed = fs.readFileSync(MD_PATH, 'utf8');
    if (committed !== rendered) {
      console.log('  ✗  conductor/SUPPORT-MATRIX.md is out of date with support-matrix.json — run with --write');
      errors++;
    } else {
      console.log('  ✓  conductor/SUPPORT-MATRIX.md matches its source');
    }
  }

  // ── 3. Claims in Conductor-owned prose ────────────────────────────────────
  const official = new Set(matrix.officialAgents);
  const inheritedNames = Object.keys(matrix.inheritedAgents || {});
  const aliases = matrix.agentAliases || {};

  const conductorDir = path.join(ROOT, 'conductor');
  const proseFiles = fs.existsSync(conductorDir)
    ? fs.readdirSync(conductorDir, { recursive: true })
        .filter(f => typeof f === 'string' && f.endsWith('.md'))
        .map(f => path.join('conductor', f))
    : [];

  // Skills Conductor adds are a claim surface too — they ship to users verbatim.
  for (const skill of ['goal-to-pr-execution']) {
    const p = path.join('skills', skill, 'SKILL.md');
    if (fs.existsSync(path.join(ROOT, p))) proseFiles.push(p);
  }

  // The fork's front page, in every language it is written in. GitHub renders a
  // README from .github/ ahead of the root, so these are the documents a
  // stranger actually reads — and therefore the worst place for an unchecked
  // support claim. Scanning conductor/ and the skill while leaving the most-read
  // file out would have been a gate aimed away from the target.
  for (const p of ['.github/README.md', '.github/README.ko.md']) {
    if (fs.existsSync(path.join(ROOT, p))) proseFiles.push(p);
  }

  let claimErrors = 0;
  for (const rel of proseFiles) {
    if (rel === 'conductor/SUPPORT-MATRIX.md') continue; // generated, and lists them by design
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const agent of inheritedNames) {
        if (official.has(agent)) continue;
        // One report per (file, line, agent) — an agent matched by both its id
        // and an alias is still one claim, not two.
        const names = [agent, ...(aliases[agent] || [])];
        if (!names.some(name => claimsSupportFor(line, name))) continue;
        console.log(`  ✗  ${rel}:${i + 1}: asserts support for "${agent}", which Conductor does not support`);
        console.log(`       ${line.trim().slice(0, 120)}`);
        claimErrors++;
      }
    });
  }
  if (claimErrors === 0) {
    console.log(`  ✓  ${proseFiles.length} Conductor-owned document(s) — no support claimed beyond the official four`);
  }
  errors += claimErrors;

  console.log(
    `\nofficial agents: ${matrix.officialAgents.join(', ')} — ` +
    `inherited (unsupported): ${inheritedNames.join(', ') || 'none'}`
  );
  console.log(`${errors} error(s) — ${errors ? 'FAILED' : 'PASSED'}`);
  if (errors) process.exit(1);
}

main();
