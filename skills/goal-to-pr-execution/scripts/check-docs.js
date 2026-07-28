#!/usr/bin/env node
/**
 * check-docs.js
 *
 * CLI for the documentation lifecycle gate. Rules live in
 * ./lib/doc-governance.js; this file walks the repository, asks git which
 * anchors have moved, prints the report, and sets the exit code.
 *
 * This is the deterministic half of "keep the documentation current". A prompt
 * instruction cannot bind four different agents; a script that fails CI can.
 *
 * Ships inside skills/goal-to-pr-execution/ so that installing the skill
 * installs the gate. It targets the repository at the current working
 * directory, never the directory it happens to live in. See ADR-0006.
 *
 * Fork-owned file — no upstream equivalent, so it never conflicts on merge.
 *
 * Usage, from the root of the repository being checked:
 *   node skills/goal-to-pr-execution/scripts/check-docs.js              # full check
 *   node skills/goal-to-pr-execution/scripts/check-docs.js --links-only # skip freshness/drift
 *
 * Exit codes: 0 = all clear, 1 = one or more errors
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const {
  lintDocument,
  findBrokenLinks,
  checkIndex,
  parseStatusPaths,
} = require('./lib/doc-governance');

/**
 * Resolve the repository to check.
 *
 * Deliberately NOT derived from __dirname: installed as a plugin, that points at
 * the Conductor checkout, so the gate would report on Conductor's own documents
 * while ignoring the project the user is working in. Target the project at the
 * current working directory; `--root` overrides.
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

// ─── Config ──────────────────────────────────────────────────────────────────

/**
 * Where the starter config sits, expressed relative to wherever the user is
 * standing. Derived from __dirname rather than hardcoded, so the hint is
 * correct whether this skill was cloned, installed as a plugin, or copied into
 * .agents/skills/ by the skills CLI — three different paths, one true answer.
 */
function templateHint(root) {
  const abs = path.join(__dirname, '..', 'templates', 'doc-governance.json');
  // Relative to the repository root, not to the shell's cwd: the destination in
  // the same instruction is root-anchored, so a cwd-anchored source would send
  // someone standing in a subdirectory to write the config where nothing reads it.
  const rel = path.relative(root, abs);
  return rel.startsWith('..') ? abs : rel;
}

function loadConfig(root) {
  const configPath = path.join(root, 'conductor', 'doc-governance.json');
  if (!fs.existsSync(configPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    // A raw SyntaxError stack is a poor reward for someone who just adopted the
    // gate and left a trailing comma in it.
    console.error(`ERROR: ${configPath} is not valid JSON — ${err.message}`);
    process.exit(1);
  }
}

// ─── Filesystem walk ─────────────────────────────────────────────────────────

function walkMarkdown(root, dir, exclude, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.relative(root, abs).split(path.sep).join('/');

    if (exclude.some(p => rel === p.replace(/\/$/, '') || rel.startsWith(p))) continue;
    if (entry.name === '.git' || entry.name === 'node_modules') continue;

    if (entry.isDirectory()) walkMarkdown(root, abs, exclude, acc);
    else if (entry.isFile() && entry.name.endsWith('.md')) acc.push(rel);
  }
  return acc;
}

// ─── git ─────────────────────────────────────────────────────────────────────

/**
 * Run git and return stdout, or null when the command fails.
 *
 * `trim` defaults to true because every other caller wants a bare SHA or an
 * empty string — `lastCommit` below in particular *needs* it, since it tests
 * for `''` to mean "no commit touches this path".
 *
 * `git status --porcelain` is the exception and must opt out. Its entries begin
 * with a two-character status field, so an unstaged modification arrives as
 * " M path", and trimming the *output* eats the leading space of entry one
 * only. That entry's path then read from the wrong offset and matched no
 * anchor, so its dirty warning was dropped — and that warning is the one saying
 * the next commit will fail CI. It fired whenever the leading entry was an
 * unstaged change, which is most local runs and no CI run, since CI checks out
 * a clean tree. Found by asking why ADR-0001 stayed quiet about an anchor it
 * names that was plainly modified.
 */
function git(root, args, { trim = true } = {}) {
  try {
    const out = execFileSync('git', args, {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    });
    return trim ? out.trim() : out;
  } catch {
    return null;
  }
}

function makeShaExists(root) {
  const cache = new Map();
  return sha => {
    if (!cache.has(sha)) cache.set(sha, git(root, ['cat-file', '-e', `${sha}^{commit}`]) !== null);
    return cache.get(sha);
  };
}

/**
 * Drift by commit recency: an anchor last committed *after* the document was
 * last committed means the code moved on and the prose did not.
 *
 * This deliberately avoids depending on a hand-maintained SHA. Updating an
 * anchor and its document in one commit produces no drift, which rewards the
 * behaviour we actually want.
 *
 * Returns null when git cannot answer (no history, shallow clone), so the
 * caller warns rather than failing on something the author cannot fix.
 */
function makeDrift(root) {
  const commitCache = new Map();
  const dirtyFiles = new Set();

  // -z, so git does not C-quote paths with spaces or non-ASCII bytes into
  // literals that can never match an anchor.
  const status = git(root, ['status', '--porcelain=v1', '-uall', '-z'], { trim: false });
  if (status !== null) {
    for (const p of parseStatusPaths(status)) dirtyFiles.add(p);
  }

  const lastCommit = p => {
    if (!commitCache.has(p)) {
      commitCache.set(p, git(root, ['log', '-1', '--format=%H %ct', '--', p]));
    }
    return commitCache.get(p);
  };

  return (docPath, anchors) => {
    const docEntry = lastCommit(docPath);
    if (docEntry === null) return null;

    // An uncommitted document cannot be stale relative to anything: it is being
    // written right now, in the same change as whatever it describes.
    if (docEntry === '') return { stale: [], dirty: anchors.filter(a => dirtyFiles.has(a)) };

    const [docSha, docTimeRaw] = docEntry.split(' ');
    const docTime = Number(docTimeRaw);

    const stale = [];
    for (const anchor of anchors) {
      const entry = lastCommit(anchor);
      if (entry === null || entry === '') continue; // untracked anchor: nothing to compare
      const [anchorSha, anchorTimeRaw] = entry.split(' ');
      if (anchorSha === docSha) continue;          // changed together — not drift
      if (Number(anchorTimeRaw) > docTime) stale.push(anchor);
    }

    return { stale, dirty: anchors.filter(a => dirtyFiles.has(a)) };
  };
}

// ─── Main ────────────────────────────────────────────────────────────────────

function main() {
  const argv = process.argv.slice(2);
  const linksOnly = argv.includes('--links-only');
  const ROOT = resolveRoot(argv);
  const cfg = loadConfig(ROOT);

  console.log(`repository: ${ROOT}`);

  if (!cfg) {
    // Say exactly how to turn the gate on, and point at the copy that shipped
    // with this script rather than at a repository the reader may not have.
    // An unconfigured gate exits 0, and a pass that checked nothing is the
    // most expensive kind of green.
    console.log(
      `No conductor/doc-governance.json under ${ROOT} — this project has no documentation ` +
      `gate configured, so nothing was checked. From ${ROOT}, enable it with:\n\n` +
      `    mkdir -p conductor && cp ${templateHint(ROOT)} conductor/doc-governance.json\n`
    );
    console.log('0 markdown file(s) checked — 0 error(s) — PASSED');
    process.exit(0);
  }

  const exclude = cfg.linkCheckExclude || [];
  const files = walkMarkdown(ROOT, ROOT, exclude).sort();

  const existsRel = rel => fs.existsSync(path.join(ROOT, rel));
  const drift = makeDrift(ROOT);
  const shaExists = makeShaExists(ROOT);

  const isGoverned = rel =>
    (cfg.governed || []).some(p => rel.startsWith(p)) &&
    !(cfg.governedExempt || []).includes(rel);

  // Paths this fork owns, and may therefore be required to fix. Everything else
  // is inherited from upstream: reported on, never failed on.
  const isForkOwned = rel => (cfg.forkOwned || []).some(p => rel.startsWith(p));

  let totalErrors = 0;
  let totalWarnings = 0;
  let governedCount = 0;
  const reports = [];

  for (const rel of files) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lineCount = content.split('\n').length;
    const errors = [];
    const warnings = [];

    // Links: repository-wide, always.
    for (const target of findBrokenLinks({ relPath: rel, content, exists: existsRel })) {
      errors.push(`broken internal link: ${target}`);
    }

    if (!linksOnly) {
      const governed = isGoverned(rel);
      if (governed) governedCount++;

      const maxLines = (cfg.maxLinesExempt || []).includes(rel) ? Infinity : (cfg.maxLines || 500);
      const res = lintDocument({
        relPath: rel, content, governed, forkOwned: isForkOwned(rel), exists: existsRel,
        // Prose only. `governed` is a path prefix, so it also matches the JSON
        // data files under conductor/ — and anchoring a document at the data it
        // describes is exactly right, not the cascade this rule exists to stop.
        isGovernedDoc: p => p.endsWith('.md') && isGoverned(p),
        drift, shaExists, lineCount, maxLines,
      });
      errors.push(...res.errors);
      warnings.push(...res.warnings);
    }

    if (errors.length || warnings.length) reports.push({ rel, errors, warnings });
    totalErrors += errors.length;
    totalWarnings += warnings.length;
  }

  // ── Documentation index consistency ───────────────────────────────────────
  // An empty string is not the same as null. `null` says "I have no index and
  // that is deliberate"; `""` is a field somebody meant to fill. Silently
  // treating them alike is how a configured rule disappears.
  if (!linksOnly && cfg.indexPath === '') {
    console.log('index check skipped: indexPath is empty — set it to a path, or to null to mean "no index"');
  }

  if (!linksOnly && cfg.indexPath) {
    const indexAbs = path.resolve(ROOT, cfg.indexPath);
    // The config travels into other people's repositories, so a path that
    // escapes the root is a configuration bug worth naming rather than following.
    if (indexAbs !== ROOT && !indexAbs.startsWith(ROOT + path.sep)) {
      console.error(`ERROR: indexPath "${cfg.indexPath}" resolves outside the repository`);
      process.exit(1);
    }

    // existsSync alone is not enough: an indexPath naming a directory passes it
    // and then throws EISDIR out of readFileSync, which is a stack trace where
    // a sentence belongs.
    let indexContent = null;
    if (fs.existsSync(indexAbs)) {
      if (!fs.statSync(indexAbs).isFile()) {
        console.error(`ERROR: indexPath "${cfg.indexPath}" is not a file`);
        process.exit(1);
      }
      indexContent = fs.readFileSync(indexAbs, 'utf8');
    }

    const res = checkIndex({
      indexPath: cfg.indexPath,
      indexContent,
      governedDocs: files.filter(isGoverned),
      governedPrefixes: cfg.governed || [],
    });

    // Say when the rule stood down. A skipped check that prints nothing is
    // indistinguishable from one that passed, and this one skips exactly where
    // a newcomer is most likely to be wondering whether the gate works at all.
    if (res.skipped) console.log(`index check skipped: ${res.reason}`);

    if (res.warnings.length) {
      reports.push({ rel: cfg.indexPath, errors: [], warnings: res.warnings });
      totalWarnings += res.warnings.length;
    }

    if (res.errors.length) {
      reports.push({ rel: cfg.indexPath, errors: res.errors, warnings: [] });
      totalErrors += res.errors.length;
    }
  }

  for (const r of reports) {
    console.log(`${r.errors.length ? '  ✗ ' : '  ⚠ '} ${r.rel}`);
    for (const m of r.errors) console.log(`       ERROR: ${m}`);
    for (const m of r.warnings) console.log(`       WARN:  ${m}`);
  }

  const mode = linksOnly ? 'links only' : `${governedCount} governed`;
  const status = totalErrors > 0 ? 'FAILED' : totalWarnings > 0 ? 'PASSED WITH WARNINGS' : 'PASSED';
  console.log(
    `\n${files.length} markdown file(s) checked (${mode}) — ` +
    `${totalErrors} error(s), ${totalWarnings} warning(s) — ${status}`
  );

  if (totalErrors > 0) process.exit(1);
}

main();
