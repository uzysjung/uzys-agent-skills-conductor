#!/usr/bin/env node
/**
 * portability-test.js — proves the gates survive being installed.
 *
 * Run: node --test skills/goal-to-pr-execution/scripts/portability-test.js
 *
 * The claim this file defends is the whole point of ADR-0006: installing this
 * skill installs the guarantees, not a description of them. That claim is easy
 * to state, easy to believe, and silently broken by any future edit that names
 * a script the skill does not ship or moves a file out from under it.
 *
 * So the test does what the skills CLI does — copy skills/<name>/ into
 * .agents/skills/<name>/ of an unrelated repository, symlink it where Claude
 * Code looks — and then runs the gates from that copy against that repository.
 * Verified empirically before this was written: the CLI copies the directory,
 * subdirectories included, with the executable bit intact.
 *
 * Nothing here reaches the network. It reproduces the CLI's effect, not the CLI.
 *
 * Zero dependencies — node:test only.
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const SKILL_NAME = 'goal-to-pr-execution';
const SKILL_DIR = path.resolve(__dirname, '..');

// ─── Scratch repository ──────────────────────────────────────────────────────

/**
 * A fresh git repository with this skill installed the way the CLI installs it.
 * realpath because macOS puts the temp directory behind a symlink, and
 * `git rev-parse --show-toplevel` resolves it — comparing the two without this
 * fails for a reason that has nothing to do with the thing under test.
 */
/**
 * Git subcommands must not inherit the caller's git environment. Under
 * `git rebase --exec`, `git bisect run`, or a hook, GIT_DIR and GIT_WORK_TREE
 * override cwd — and this file is the only distributed script that writes git
 * state, so an inherited GIT_INDEX_FILE would let `git add -A` stage a deletion
 * of every file in the caller's real working tree.
 */
const CLEAN_GIT_ENV = { ...process.env };
for (const k of Object.keys(CLEAN_GIT_ENV)) if (k.startsWith('GIT_')) delete CLEAN_GIT_ENV[k];

function makeInstall() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'conductor-portability-')));

  const git = args => execFileSync('git', args, { cwd: root, stdio: 'ignore', env: CLEAN_GIT_ENV });
  git(['init', '-q']);
  git(['config', 'user.email', 'test@example.invalid']);
  git(['config', 'user.name', 'portability test']);

  const installed = path.join(root, '.agents', 'skills', SKILL_NAME);
  fs.mkdirSync(path.dirname(installed), { recursive: true });
  fs.cpSync(SKILL_DIR, installed, { recursive: true });

  // Claude Code reads .claude/skills/; the CLI satisfies it with a symlink
  // rather than a second copy.
  const claudeSkills = path.join(root, '.claude', 'skills');
  fs.mkdirSync(claudeSkills, { recursive: true });
  fs.symlinkSync(path.relative(claudeSkills, installed), path.join(claudeSkills, SKILL_NAME));

  // Something must be committed before history-dependent checks mean anything.
  fs.writeFileSync(path.join(root, 'README.md'), '# scratch project\n');
  git(['add', '-A']);
  git(['commit', '-q', '-m', 'install the skill']);

  return { root, installed };
}

/** Run an installed script against the scratch repository. */
function runGate(root, installed, script, args = []) {
  const res = spawnSync(process.execPath, [path.join(installed, 'scripts', script), ...args], {
    cwd: root, encoding: 'utf8', env: CLEAN_GIT_ENV,
  });
  return { code: res.status, out: `${res.stdout || ''}${res.stderr || ''}` };
}

function withInstall(fn) {
  // The scratch directory is created inside the try, not before it: a throw
  // between mkdtemp and the first commit — git missing, a global commit.gpgsign,
  // symlink permission on Windows — would otherwise leak a full copy of the
  // skill into the temp directory on every run, forever.
  let ctx = null;
  try {
    ctx = makeInstall();
    return fn(ctx);
  } finally {
    if (ctx) fs.rmSync(ctx.root, { recursive: true, force: true });
  }
}

/**
 * The `cp <source> <dest>` path a gate prints when it finds nothing configured.
 * Returned so a test can check the source actually exists — asserting only the
 * shape of the string lets a wrong path pass forever, which is how a
 * remediation instruction rots without anyone noticing.
 */
function printedCopySource(out, destBasename) {
  for (const raw of out.split('\n')) {
    const line = raw.trim();
    // Line-based rather than one regex over the whole output: a destination may
    // legitimately contain a space (`works/$(date +%F)-my-goal/WORK.md`), which
    // silently defeats the obvious \S+ pattern.
    if (!line.endsWith(destBasename)) continue;
    // `cp` need not start the line — the documentation hint reads
    // `mkdir -p conductor && cp <source> conductor/doc-governance.json`.
    const at = line.lastIndexOf('cp ');
    if (at === -1) continue;
    const src = line.slice(at + 3).trim().split(/\s+/)[0];
    if (src) return src;
  }
  return null;
}

// ─── The skill ships what it names ───────────────────────────────────────────

test('every script the skill names is a script the skill ships', () => {
  const skillMd = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
  const named = new Set(
    [...skillMd.matchAll(/skills\/goal-to-pr-execution\/scripts\/([\w.-]+\.js)/g)].map(m => m[1])
  );

  assert.ok(named.size > 0, 'SKILL.md names no gate command — the Verification section lost its teeth');

  withInstall(({ root, installed }) => {
    for (const script of named) {
      const abs = path.join(installed, 'scripts', script);
      assert.ok(fs.existsSync(abs),
        `SKILL.md tells the reader to run ${script}, but an install does not contain it`);

      // Present is not the same as runnable. Load each one in the installed
      // layout so a require reaching outside the skill — the exact failure this
      // skill's own relocation was meant to remove — fails here rather than in
      // a user's terminal. `--check` parses; requiring it resolves the graph.
      const loaded = spawnSync(process.execPath,
        ['-e', `require(${JSON.stringify(abs)})`],
        { cwd: root, encoding: 'utf8', env: { ...CLEAN_GIT_ENV, NODE_OPTIONS: '' } });
      assert.ok(
        !/Cannot find module/.test(`${loaded.stdout}${loaded.stderr}`),
        `${script} is installed but cannot resolve its own requires:\n${loaded.stderr}`
      );
    }
  });
});

test('every template the skill tells the reader to copy from is shipped', () => {
  const skillMd = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
  const named = new Set(
    [...skillMd.matchAll(/skills\/goal-to-pr-execution\/templates\/([\w.-]+)/g)].map(m => m[1])
  );

  assert.ok(named.size > 0, 'SKILL.md names no template — S2 has nowhere to send the reader');

  withInstall(({ installed }) => {
    for (const tpl of named) {
      assert.ok(
        fs.existsSync(path.join(installed, 'templates', tpl)),
        `SKILL.md points at templates/${tpl}, but an install does not contain it`
      );
    }
  });
});

test('the installed skill points at nothing outside itself', () => {
  // The retained-enforcement directory, assembled at runtime. Written as a
  // literal the pattern would match this very file, and a scanner that only
  // ever reports itself is worse than no scanner: it looks like coverage.
  const NEEDLE = ['scripts', 'conductor', ''].join('/');

  withInstall(({ installed }) => {
    const offenders = [];
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) { walk(abs); continue; }
        // Regular files only. A symlink is neither isDirectory() nor isFile()
        // here, and readFileSync follows it — one pointed at /dev/zero reads
        // until the process dies, and one pointed at a directory throws EISDIR
        // with a message that names nothing useful.
        if (!entry.isFile()) continue;
        // A command naming a path the install does not have is a checklist item
        // the reader cannot run — the exact failure ADR-0006 exists to remove.
        if (fs.readFileSync(abs, 'utf8').includes(NEEDLE)) offenders.push(path.relative(installed, abs));
      }
    };
    walk(installed);
    assert.deepStrictEqual(
      offenders, [],
      `installed file(s) reference ${NEEDLE}, which is not installed: ${offenders.join(', ')}`
    );
  });
});

test('every require in every shipped file resolves inside the install', () => {
  // The scan above matches one literal path. That was the only thing standing
  // between an install and a require reaching out of the skill — and review
  // proved it was exactly one literal wide: a shipped file given a relative
  // require three levels up, into a directory the install does not carry, left
  // the portability suite at 8/8 and CI green while every real install broke.
  //
  // This resolves instead of matching. It also covers files SKILL.md does not
  // name, which is where the hole was: the load check above is driven by
  // SKILL.md, so the three shipped test files were never checked at all.
  //
  // The example above is described rather than spelled out on purpose: written
  // as a literal call, this comment would be the scan's first offender. The
  // needle-assembly trick next door exists for the same reason.
  const RELATIVE_REQUIRE = /\brequire\(\s*['"](\.[^'"]*)['"]\s*\)/g;

  withInstall(({ installed }) => {
    const offenders = [];

    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) { walk(abs); continue; }
        if (!entry.isFile() || !entry.name.endsWith('.js')) continue;

        const src = fs.readFileSync(abs, 'utf8');
        for (const m of src.matchAll(RELATIVE_REQUIRE)) {
          const target = path.resolve(path.dirname(abs), m[1]);
          const rel = path.relative(installed, abs);

          if (target !== installed && !target.startsWith(installed + path.sep)) {
            offenders.push(`${rel} requires ${m[1]}, which resolves outside the install`);
            continue;
          }
          // Inside the install is not enough — it has to be there.
          if (!fs.existsSync(target) && !fs.existsSync(`${target}.js`) &&
              !fs.existsSync(path.join(target, 'index.js'))) {
            offenders.push(`${rel} requires ${m[1]}, which the install does not contain`);
          }
        }
      }
    };
    walk(installed);

    assert.deepStrictEqual(offenders, [], offenders.join('\n'));
  });
});

// ─── The gates run, and report on the host project ───────────────────────────

test('the work-record gate runs from the install and targets the host project', () => {
  withInstall(({ root, installed }) => {
    const bare = runGate(root, installed, 'validate-work-records.js');
    assert.strictEqual(bare.code, 0, bare.out);
    assert.match(bare.out, new RegExp(root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      'the validator did not name the project it validated');

    // Not just the shape of the instruction — the file it names. A hint that
    // points at nothing is worse than no hint: it is followed, `cp` fails, and
    // the reader concludes the gate is broken.
    for (const tpl of ['WORK.md', 'LOG.md']) {
      const src = printedCopySource(bare.out, tpl);
      assert.ok(src, `the empty-project message does not say how to create ${tpl}`);
      assert.ok(fs.existsSync(path.resolve(root, src)),
        `the message tells the reader to copy ${src}, which does not exist`);
    }
  });
});

test('the shipped record template refuses to validate until the work is classified', () => {
  withInstall(({ root, installed }) => {
    const id = '2026-01-02-scratch-goal';
    const dir = path.join(root, 'works', id);
    fs.mkdirSync(dir, { recursive: true });

    // Exactly what S2 instructs: copy the template, fill the identity in.
    const identified = fs.readFileSync(path.join(installed, 'templates', 'WORK.md'), 'utf8')
      .replace('id: YYYY-MM-DD-short-slug', `id: ${id}`)
      .replace('opened: YYYY-MM-DD', 'opened: 2026-01-02')
      .replace('owner: your-handle', 'owner: scratch');
    fs.writeFileSync(path.join(dir, 'WORK.md'), identified);

    fs.writeFileSync(
      path.join(dir, 'LOG.md'),
      fs.readFileSync(path.join(installed, 'templates', 'LOG.md'), 'utf8').replace('YYYY-MM-DD-short-slug', id)
    );

    // The template declares STANDARD against an all-zero vector. That is a
    // contradiction, and rejecting it is the point: an unscored record must not
    // pass. The failure has to name the contradiction, or it teaches nothing.
    const unscored = runGate(root, installed, 'validate-work-records.js');
    assert.strictEqual(unscored.code, 1,
      `an unclassified record copied from the template should not validate:\n${unscored.out}`);
    assert.match(unscored.out, /contradicts the risk vector/);

    // And validates once the work has actually been scored — here, a change
    // broad enough to be STANDARD but dangerous in no dimension.
    fs.writeFileSync(path.join(dir, 'WORK.md'), identified
      .replace('  change_surface: 0', '  change_surface: 1')
      .replace('  testability: 0', '  testability: 1')
      .replace('  blast_radius: 0', '  blast_radius: 1')
      .replace('  requirements_uncertainty: 0', '  requirements_uncertainty: 1'));

    const scored = runGate(root, installed, 'validate-work-records.js');
    assert.strictEqual(scored.code, 0, scored.out);
    assert.match(scored.out, new RegExp(`${id} \\[STANDARD/draft\\]`));
  });
});

test('the documentation gate is inert until configured, and says how', () => {
  withInstall(({ root, installed }) => {
    const unconfigured = runGate(root, installed, 'check-docs.js');
    assert.strictEqual(unconfigured.code, 0, unconfigured.out);

    const src = printedCopySource(unconfigured.out, 'doc-governance.json');
    assert.ok(src, 'an unconfigured project was not told how to turn the gate on');
    assert.ok(fs.existsSync(path.resolve(root, src)),
      `the message tells the reader to copy ${src}, which does not exist`);
  });
});

test('the shipped starter config makes the documentation gate bite', () => {
  withInstall(({ root, installed }) => {
    // Copy it exactly the way the tool said to, from the path the tool printed.
    const printed = printedCopySource(runGate(root, installed, 'check-docs.js').out, 'doc-governance.json');
    fs.mkdirSync(path.join(root, 'conductor'), { recursive: true });
    fs.copyFileSync(path.resolve(root, printed), path.join(root, 'conductor', 'doc-governance.json'));

    // Following the instruction must not immediately turn the build red. A
    // starter config that fails on a project with nothing to govern teaches the
    // reader that the gate is broken, and they are not wrong to think so.
    const asAdopted = runGate(root, installed, 'check-docs.js');
    assert.strictEqual(asAdopted.code, 0,
      `the starter config fails on the project it was just copied into:\n${asAdopted.out}`);

    // The starter config governs docs/. The index is a governed document like
    // any other, so it carries a block too — only design.md is left bare.
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'],
      { cwd: root, encoding: 'utf8', env: CLEAN_GIT_ENV }).trim();
    const block = [
      '<!-- conductor:doc',
      'owner: scratch',
      'last_verified: 2026-01-02',
      'verified_by: node .agents/skills/goal-to-pr-execution/scripts/check-docs.js',
      `verified_at_sha: ${sha}`,
      'anchors:',
      '  - README.md',
      '-->',
    ].join('\n');

    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs', 'INDEX.md'), `# Index\n\n${block}\n\n- [Design](design.md)\n`);
    fs.writeFileSync(path.join(root, 'docs', 'design.md'), '# Design\n\nProse with no freshness block.\n');

    const biting = runGate(root, installed, 'check-docs.js');
    assert.strictEqual(biting.code, 1,
      `a governed document with no conductor:doc block should fail:\n${biting.out}`);
    assert.match(biting.out, /carries no <!-- conductor:doc --> block/);

    // And passes once the document carries one. A gate that only ever fails is
    // as useless as one that only ever passes.
    fs.writeFileSync(
      path.join(root, 'docs', 'design.md'),
      `# Design\n\n${block}\n\nProse that now says what it describes and how to re-check it.\n`
    );

    const clean = runGate(root, installed, 'check-docs.js');
    assert.strictEqual(clean.code, 0, clean.out);
  });
});

// ─── The Claude Code install path ────────────────────────────────────────────

test('the gates are reachable through the .claude/skills symlink', () => {
  withInstall(({ root }) => {
    const viaSymlink = path.join(root, '.claude', 'skills', SKILL_NAME, 'scripts', 'validate-work-records.js');
    assert.ok(fs.existsSync(viaSymlink), 'Claude Code’s skills path does not reach the scripts');

    const res = spawnSync(process.execPath, [viaSymlink], { cwd: root, encoding: 'utf8' });
    assert.strictEqual(res.status, 0, `${res.stdout}${res.stderr}`);
  });
});
