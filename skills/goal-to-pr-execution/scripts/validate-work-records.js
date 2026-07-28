#!/usr/bin/env node
/**
 * validate-work-records.js
 *
 * CLI that validates every work record under works/ against the rules in
 * ./lib/work-record.js (the single source of truth). This file is a thin
 * wrapper: it walks the directory, pulls the previously committed version of
 * each record out of git so the append-only and status-transition rules can be
 * checked, prints the report, and sets the exit code.
 *
 * Ships inside skills/goal-to-pr-execution/ so that installing the skill
 * installs the gate. It targets the repository at the current working
 * directory, never the directory it happens to live in, so it behaves the same
 * whether it was cloned, installed as a plugin, or copied into .agents/skills/
 * by the skills CLI. See ADR-0006.
 *
 * Fork-owned file — no upstream equivalent, so it never conflicts on merge.
 *
 * Usage, from the root of the repository being validated:
 *   node skills/goal-to-pr-execution/scripts/validate-work-records.js
 *   node skills/goal-to-pr-execution/scripts/validate-work-records.js --freeze <id>
 *       Print the baseline hash to record for one work item.
 *
 * Installed by the skills CLI, the same two commands read:
 *   node .agents/skills/goal-to-pr-execution/scripts/validate-work-records.js
 *
 * Exit codes: 0 = all clear, 1 = one or more errors
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const {
  lintWorkRecord,
  parseWorkRecord,
  parseFrontmatter,
  computeBaselineHash,
  classify,
} = require('./lib/work-record');

/**
 * Resolve the repository to validate.
 *
 * Deliberately NOT derived from __dirname. When this repository is installed as
 * a plugin, __dirname points at the Conductor checkout, so the validator would
 * cheerfully report PASSED against Conductor's own work records while ignoring
 * the project the user is actually working in. The target is the project at the
 * current working directory; `--root` overrides it.
 */
function resolveRoot(argv) {
  const i = argv.indexOf('--root');
  if (i !== -1 && argv[i + 1]) return path.resolve(argv[i + 1]);
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return process.cwd();
  }
}

/**
 * Where a shipped template sits, expressed relative to wherever the user is
 * standing. Derived from __dirname rather than hardcoded, so the hint is
 * correct whether this skill was cloned, installed as a plugin, or copied into
 * .agents/skills/ by the skills CLI — three different paths, one true answer.
 */
function templateHint(root, name) {
  const abs = path.join(__dirname, '..', 'templates', name);
  // Relative to the repository root, not to the shell's cwd: the destination in
  // the same instruction is root-anchored, so a cwd-anchored source would send
  // someone standing in a subdirectory to write the record where nothing reads it.
  const rel = path.relative(root, abs);
  return rel.startsWith('..') ? abs : rel;
}

// ─── git helpers ─────────────────────────────────────────────────────────────

function git(root, args) {
  try {
    return execFileSync('git', args, {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

/**
 * The previously committed version of a path.
 *
 * Reading `HEAD:<path>` is wrong on its own: in CI the working tree is a clean
 * checkout of the commit under test, so HEAD and disk are byte-identical and
 * every history comparison silently passes. Two cases, therefore:
 *
 *   dirty working tree  -> HEAD is the previous committed state
 *   clean working tree  -> the commit *before* the last one to touch the file
 *
 * Returns null when there is nothing to compare against (untracked file, first
 * commit of the file, no git), in which case the caller skips the check rather
 * than failing on something the author cannot fix.
 */
function prevCommittedVersion(root, relPath) {
  const dirty = git(root, ['status', '--porcelain=v1', '--', relPath]);
  if (dirty === null) return null;

  if (dirty.trim() !== '') {
    return git(root, ['show', `HEAD:${relPath}`]);
  }

  const log = git(root, ['log', '-2', '--format=%H', '--', relPath]);
  if (log === null) return null;
  const shas = log.split('\n').map(s => s.trim()).filter(Boolean);
  if (shas.length < 2) return null;
  return git(root, ['show', `${shas[1]}:${relPath}`]);
}

/**
 * Read a frontmatter field from a previous revision using the same parser the
 * linter uses. A second, regex-based reader looked harmless but disagreed with
 * the library whenever a key appeared twice — one took the first occurrence,
 * the other the last — which is precisely the input an attacker would craft.
 */
function fieldFromContent(content, name) {
  if (!content) return null;
  const fm = parseFrontmatter(content);
  if (!fm) return null;
  const v = fm[name];
  return typeof v === 'string' && v !== '' ? v : null;
}

// ─── Main ────────────────────────────────────────────────────────────────────

function freeze(id, WORKS_DIR) {
  const workPath = path.join(WORKS_DIR, id, 'WORK.md');
  if (!fs.existsSync(workPath)) {
    console.error(`ERROR: no work record at works/${id}/WORK.md`);
    process.exit(1);
  }
  const parsed = parseWorkRecord(fs.readFileSync(workPath, 'utf8'));
  const cls = classify(parsed.frontmatter.risk);

  if (cls.errors.length) {
    console.error('ERROR: cannot freeze — the risk vector is invalid:');
    for (const e of cls.errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  console.log(`work:            ${id}`);
  console.log(`classified size: ${cls.size}${cls.highRisk ? '  (HIGH-RISK — human approval required)' : ''}`);
  console.log(`risk total:      ${cls.total}`);
  for (const r of cls.reasons) console.log(`  · ${r}`);
  console.log(`baseline_hash:   ${computeBaselineHash(parsed)}`);
  process.exit(0);
}

function main() {
  const argv = process.argv.slice(2);
  const ROOT = resolveRoot(argv);
  const WORKS_DIR = path.join(ROOT, 'works');

  const freezeIdx = argv.indexOf('--freeze');
  if (freezeIdx !== -1) {
    const id = argv[freezeIdx + 1];
    if (!id) {
      console.error('ERROR: --freeze requires a work id, e.g. --freeze 2026-07-28-my-goal');
      process.exit(1);
    }
    return freeze(id, WORKS_DIR);
  }

  // Always say which tree is being validated. The failure this prevents is
  // reading PASSED and believing it was about your project when it was not.
  console.log(`repository: ${ROOT}`);

  if (!fs.existsSync(WORKS_DIR)) {
    console.log(
      `No works/ directory under ${ROOT} — nothing to validate. From ${ROOT}, start a record with:\n\n` +
      `    mkdir -p works/$(date +%F)-my-goal\n` +
      `    cp ${templateHint(ROOT, 'WORK.md')} works/$(date +%F)-my-goal/WORK.md\n` +
      `    cp ${templateHint(ROOT, 'LOG.md')}  works/$(date +%F)-my-goal/LOG.md\n`
    );
    console.log('0 work records checked — 0 error(s) — PASSED');
    process.exit(0);
  }

  const ids = fs.readdirSync(WORKS_DIR)
    .filter(d => !d.startsWith('.'))
    .filter(d => fs.statSync(path.join(WORKS_DIR, d)).isDirectory())
    .sort();

  let totalErrors = 0;
  let totalWarnings = 0;

  for (const id of ids) {
    const dir = path.join(WORKS_DIR, id);
    const workPath = path.join(dir, 'WORK.md');
    const logPath = path.join(dir, 'LOG.md');

    if (!fs.existsSync(workPath)) {
      console.log(`  ✗  ${id}`);
      console.log('       ERROR: missing WORK.md');
      totalErrors++;
      continue;
    }

    const content = fs.readFileSync(workPath, 'utf8');
    const logContent = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';

    const prevWork = prevCommittedVersion(ROOT, `works/${id}/WORK.md`);
    const prevLog = prevCommittedVersion(ROOT, `works/${id}/LOG.md`);
    const prevScope = prevWork === null
      ? null
      : parseWorkRecord(prevWork).scopeChanges.length;

    const { errors, warnings, size, status } = lintWorkRecord({
      id,
      content,
      logContent,
      prevLog,
      prevStatus: fieldFromContent(prevWork, 'status'),
      prevBaselineHash: fieldFromContent(prevWork, 'baseline_hash'),
      prevScopeChangeCount: prevScope,
    });

    totalErrors += errors.length;
    totalWarnings += warnings.length;

    const tag = size && status ? ` [${size}/${status}]` : '';
    if (errors.length === 0 && warnings.length === 0) {
      console.log(`  ✓  ${id}${tag}`);
    } else {
      console.log(`${errors.length > 0 ? '  ✗ ' : '  ⚠ '} ${id}${tag}`);
      for (const m of errors) console.log(`       ERROR: ${m}`);
      for (const m of warnings) console.log(`       WARN:  ${m}`);
    }
  }

  const status = totalErrors > 0 ? 'FAILED' : totalWarnings > 0 ? 'PASSED WITH WARNINGS' : 'PASSED';
  console.log(`\n${ids.length} work record(s) checked — ${totalErrors} error(s), ${totalWarnings} warning(s) — ${status}`);

  if (totalErrors > 0) process.exit(1);
}

main();
