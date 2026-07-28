#!/usr/bin/env node
/**
 * doc-governance-test.js — unit tests for the documentation lifecycle rules.
 *
 * Run: node --test skills/goal-to-pr-execution/scripts/doc-governance-test.js
 *
 * Ships beside the rules it tests, so an installed skill can prove its own
 * documentation gate works rather than asking the reader to trust it (ADR-0006),
 * exactly as work-record-test.js does for the work-record rules.
 *
 * Until this file existed these rules were exercised only end-to-end, by running
 * the gate over this repository. That pins outcomes, not rules: it says the 107
 * documents here happen to pass, and nothing about what would happen to a
 * document that does not. Each test below names the guarantee it protects, so a
 * failure says which guarantee broke rather than which line changed.
 *
 * Zero dependencies — node:test only.
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');

const {
  REQUIRED_META_FIELDS,
  parseDocMeta,
  extractInternalLinks,
  resolveLink,
  parseStatusPaths,
  lintDocument,
  findBrokenLinks,
  checkIndex,
} = require('./lib/doc-governance');

// ─── Fixture builders ────────────────────────────────────────────────────────

const META_DEFAULTS = {
  owner: 'uzysjung',
  last_verified: '2026-07-28',
  verified_by: 'node scripts/check.js',
  verified_at_sha: 'abc1234',
};

/**
 * Build a conductor:doc block. Pass `null` for a field to omit its line
 * entirely — that is how a document arrives missing a required field, and it is
 * different from the field being present and empty.
 */
function metaBlock(overrides = {}, anchors = ['src/thing.js']) {
  const fields = { ...META_DEFAULTS, ...overrides };
  const lines = ['<!-- conductor:doc'];
  for (const [k, v] of Object.entries(fields)) {
    if (v === null) continue;
    lines.push(`${k}: ${v}`);
  }
  if (anchors !== null) {
    lines.push('anchors:');
    for (const a of anchors) lines.push(`  - ${a}`);
  }
  lines.push('-->');
  return lines.join('\n');
}

function doc(overrides, anchors) {
  return `# Thing\n\n${metaBlock(overrides, anchors)}\n\nBody text.\n`;
}

/** Run lintDocument with sane defaults; override only what a test is about. */
function lint(opts = {}) {
  const {
    relPath = 'docs/thing.md',
    content = doc(),
    governed = true,
    forkOwned = true,
    existing = ['src/thing.js'],
    isGovernedDoc = () => false,
    drift = () => ({ stale: [], dirty: [] }),
    shaExists = () => true,
    lineCount = 10,
    maxLines = 500,
  } = opts;

  return lintDocument({
    relPath,
    content,
    governed,
    forkOwned,
    exists: p => existing.includes(p),
    isGovernedDoc,
    drift,
    shaExists,
    lineCount,
    maxLines,
  });
}

const joined = arr => arr.join(' | ');

// ─── parseDocMeta ────────────────────────────────────────────────────────────

test('a document with no governance block parses to null, not to an empty block', () => {
  // The distinction carries the whole "governed" rule: null means "no claim was
  // made", while an empty object would mean "a claim was made and left blank".
  assert.strictEqual(parseDocMeta('# Title\n\nJust prose.\n'), null);
});

test('the block is read out of an HTML comment so it stays invisible when rendered', () => {
  const meta = parseDocMeta(doc());
  assert.strictEqual(meta.owner, 'uzysjung');
  assert.strictEqual(meta.last_verified, '2026-07-28');
  assert.strictEqual(meta.verified_by, 'node scripts/check.js');
  assert.strictEqual(meta.verified_at_sha, 'abc1234');
  assert.deepStrictEqual(meta.anchors, ['src/thing.js']);
});

test('anchors accumulate as a list and end at the next key', () => {
  const content = [
    '<!-- conductor:doc',
    'owner: uzysjung',
    'anchors:',
    '  - a.js',
    '  - b.js',
    'last_verified: 2026-07-28',
    '-->',
  ].join('\n');
  const meta = parseDocMeta(content);
  assert.deepStrictEqual(meta.anchors, ['a.js', 'b.js']);
  assert.strictEqual(meta.last_verified, '2026-07-28');
});

test('a value may contain colons, because verification commands do', () => {
  // `verified_by: node x.js --url https://example.com` must survive intact, or
  // the recorded command stops being the command that was run.
  const meta = parseDocMeta(
    '<!-- conductor:doc\nverified_by: node x.js --url https://example.com\n-->'
  );
  assert.strictEqual(meta.verified_by, 'node x.js --url https://example.com');
});

test('a present-but-empty field is not a value', () => {
  // Reaching lintDocument as falsy is what makes "missing owner" and "blank
  // owner" the same error, which is the behaviour we want.
  const meta = parseDocMeta('<!-- conductor:doc\nowner:\n-->');
  assert.strictEqual(meta.owner, '');
});

test('the block is read whether or not the file uses CRLF line endings', () => {
  const meta = parseDocMeta(doc().replace(/\n/g, '\r\n'));
  assert.strictEqual(meta.owner, 'uzysjung');
  assert.deepStrictEqual(meta.anchors, ['src/thing.js']);
});

// ─── extractInternalLinks / resolveLink ──────────────────────────────────────

test('only repository-internal links are collected — the web is not ours to check', () => {
  const content = [
    '[rel](./a.md)',
    '[up](../b.md)',
    '[frag](c.md#section)',
    '[inpage](#section)',
    '[ext](https://example.com)',
    '[insecure](http://example.com)',
    '[mail](mailto:someone@example.com)',
    '[autolink](<d.md>)',
    '[titled](e.md "A title")',
  ].join('\n\n');

  assert.deepStrictEqual(extractInternalLinks(content), [
    './a.md',
    '../b.md',
    'c.md#section',
    'e.md',
  ]);
});

test('links inside fenced code are examples, not navigation', () => {
  const content = [
    '[real](./real.md)',
    '',
    '```',
    '[example](./nope.md)',
    '```',
    '',
    '```js',
    '// [also-example](./nope2.md)',
    '```',
    '',
    '````',
    '[longer-fence](./nope3.md)',
    '````',
  ].join('\n');

  assert.deepStrictEqual(extractInternalLinks(content), ['./real.md']);
});

test('an unterminated fence cannot make the stripper backtrack catastrophically', () => {
  // Regression for the ReDoS closed during the ADR-0006 relocation: the greedy
  // `{3,}` opener retried every run length from n down to 3, each retry driving
  // a lazy scan to EOF — 113 seconds on this input, against ~1 millisecond with
  // the atomic group. It matters because these scripts run over markdown in
  // repositories nobody here reviews.
  const content = '`'.repeat(300_000) + '\n[a](./x.md)\n';

  const started = process.hrtime.bigint();
  const links = extractInternalLinks(content);
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;

  assert.ok(
    elapsedMs < 3000,
    `fenced-code stripping took ${elapsedMs.toFixed(0)}ms on an unterminated fence — ` +
    `the atomic group in the opener has been lost`
  );
  assert.deepStrictEqual(links, ['./x.md']);
});

test('a link resolves against the directory of the document that carries it', () => {
  assert.strictEqual(resolveLink('conductor/A.md', './B.md'), 'conductor/B.md');
  assert.strictEqual(resolveLink('conductor/decisions/A.md', '../B.md'), 'conductor/B.md');
  assert.strictEqual(resolveLink('A.md', 'sub/B.md'), 'sub/B.md');
});

test('a fragment is dropped, an escape is percent-decoded, and a pure anchor resolves to nothing', () => {
  assert.strictEqual(resolveLink('conductor/A.md', 'B.md#heading'), 'conductor/B.md');
  assert.strictEqual(resolveLink('docs/A.md', 'a%20b.md'), 'docs/a b.md');
  assert.strictEqual(resolveLink('A.md', '#heading'), null);
});

// ─── parseStatusPaths ────────────────────────────────────────────────────────

test('the first porcelain line is parsed like every other one', () => {
  // The regression. `git status --porcelain` writes a two-character status
  // field, so an unstaged modification is " M path" — leading space and all.
  // check-docs.js used to trim the whole output before reading it, which ate
  // that space on line one only, so the first dirty file of every run parsed
  // as a path matching no anchor and lost its warning. It was found by asking
  // why ADR-0001 stayed quiet about an anchor it names that was plainly
  // modified, and it had been dropping one warning per run since the gate
  // was written.
  const raw = ' M .github/workflows/conductor-checks.yml\n M conductor/INDEX.md\n';
  assert.deepStrictEqual(parseStatusPaths(raw), [
    '.github/workflows/conductor-checks.yml',
    'conductor/INDEX.md',
  ]);
});

test('every porcelain status shape yields the path that exists on disk', () => {
  const raw = [
    'A  added.js',        // staged addition
    ' M modified.js',     // unstaged modification
    'MM both.js',         // staged and modified again
    '?? untracked.js',    // untracked
    'R  old.md -> new.md',// rename: the new path is the one that is there
    'D  deleted.js',
    '',                   // the trailing newline
  ].join('\n');

  assert.deepStrictEqual(parseStatusPaths(raw), [
    'added.js', 'modified.js', 'both.js', 'untracked.js', 'new.md', 'deleted.js',
  ]);
});

test('a clean tree parses to nothing rather than to one empty path', () => {
  // An empty string in the dirty set would match an empty anchor and is the
  // kind of thing that makes a gate warn about a file called "".
  assert.deepStrictEqual(parseStatusPaths(''), []);
  assert.deepStrictEqual(parseStatusPaths('\n'), []);
});

// ─── findBrokenLinks ─────────────────────────────────────────────────────────

test('a link to a file that is not there is broken; one to a file that is there is not', () => {
  const content = '[gone](./gone.md) and [here](./here.md)';
  const broken = findBrokenLinks({
    relPath: 'docs/a.md',
    content,
    exists: p => p === 'docs/here.md',
  });
  assert.deepStrictEqual(broken, ['./gone.md']);
});

test('a link pointing outside the repository is not reported — it is not ours to check', () => {
  const broken = findBrokenLinks({
    relPath: 'a.md',
    content: '[out](../../elsewhere.md)',
    exists: () => false,
  });
  assert.deepStrictEqual(broken, []);
});

// ─── lintDocument: metadata ──────────────────────────────────────────────────

test('a complete, current governed document produces nothing', () => {
  const { errors, warnings } = lint();
  assert.deepStrictEqual(errors, [], joined(errors));
  assert.deepStrictEqual(warnings, [], joined(warnings));
});

test('a governed document with no block fails; an ungoverned one does not', () => {
  const bare = '# Thing\n\nNo block here.\n';

  const governed = lint({ content: bare, governed: true });
  assert.strictEqual(governed.errors.length, 1, joined(governed.errors));
  assert.match(governed.errors[0], /conductor:doc/);

  const ungoverned = lint({ content: bare, governed: false });
  assert.deepStrictEqual(ungoverned.errors, [], joined(ungoverned.errors));
});

test('every required metadata field is required', () => {
  assert.deepStrictEqual(
    REQUIRED_META_FIELDS,
    ['owner', 'last_verified', 'verified_by', 'verified_at_sha'],
    'the required set changed — freshness is owner + command + commit + anchors, by design'
  );

  for (const field of REQUIRED_META_FIELDS) {
    const { errors } = lint({ content: doc({ [field]: null }) });
    assert.ok(
      errors.some(e => e.includes(`missing "${field}"`)),
      `omitting ${field} produced no error: ${joined(errors)}`
    );
  }
});

test('last_verified must be an ISO date, not a mood', () => {
  for (const bad of ['2026-7-28', '28-07-2026', 'recently', '2026/07/28']) {
    const { errors } = lint({ content: doc({ last_verified: bad }) });
    assert.ok(
      errors.some(e => e.includes('must be YYYY-MM-DD')),
      `"${bad}" was accepted as a date`
    );
  }
  assert.deepStrictEqual(lint({ content: doc({ last_verified: '2026-07-28' }) }).errors, []);
});

test('verified_by must name something runnable — a date alone is not freshness', () => {
  // These four words are how a freshness field decays into a claim: they read
  // like a process and cannot be re-run to re-establish the claim.
  for (const bad of ['manual', 'N/A', 'none', 'TBD', 'review']) {
    const { errors } = lint({ content: doc({ verified_by: bad }) });
    assert.ok(
      errors.some(e => e.includes('is not a command')),
      `"${bad}" was accepted as a verification command`
    );
  }
  assert.deepStrictEqual(lint({ content: doc({ verified_by: 'npm test' }) }).errors, []);
});

test('a block with no anchors cannot detect anything, and is rejected', () => {
  const { errors } = lint({ content: doc({}, []) });
  assert.ok(errors.some(e => e.includes('declares no anchors')), joined(errors));
});

// ─── lintDocument: anchors ───────────────────────────────────────────────────

test('an anchor that no longer exists means the document describes something gone', () => {
  const { errors } = lint({ content: doc({}, ['src/deleted.js']), existing: [] });
  assert.ok(errors.some(e => e.includes('does not exist')), joined(errors));
});

test('a dead anchor is never handed to the drift check', () => {
  // Drift compares commit times. Asking git about a path that no longer exists
  // yields nothing useful and would turn one clear error into two confusing
  // ones, so dead anchors are reported and dropped.
  const seen = [];
  lint({
    content: doc({}, ['src/thing.js', 'src/deleted.js']),
    existing: ['src/thing.js'],
    drift: (_relPath, anchors) => {
      seen.push(...anchors);
      return { stale: [], dirty: [] };
    },
  });
  assert.deepStrictEqual(seen, ['src/thing.js']);
});

test('an anchor may not point at another governed document', () => {
  // Prose-to-prose anchors cascade: re-wording one document marks every
  // document that anchors it stale, though nothing they describe has changed.
  // Learned the hard way — one JSON edit turned five documents red in sequence.
  const { errors } = lint({
    content: doc({}, ['conductor/OTHER.md']),
    existing: ['conductor/OTHER.md'],
    isGovernedDoc: p => p === 'conductor/OTHER.md',
  });
  assert.ok(errors.some(e => e.includes('is another governed document')), joined(errors));
});

test('a governed-document anchor is dropped from drift too, not just reported', () => {
  const seen = [];
  lint({
    content: doc({}, ['conductor/OTHER.md']),
    existing: ['conductor/OTHER.md'],
    isGovernedDoc: p => p === 'conductor/OTHER.md',
    drift: (_relPath, anchors) => {
      seen.push(...anchors);
      return { stale: [], dirty: [] };
    },
  });
  assert.deepStrictEqual(seen, []);
});

// ─── lintDocument: provenance and drift ──────────────────────────────────────

test('an unresolvable verified_at_sha warns rather than fails', () => {
  // The ordinary cause is a shallow clone, which the author cannot fix and did
  // not cause. Failing there would train people to distrust the gate.
  const { errors, warnings } = lint({ shaExists: () => false });
  assert.deepStrictEqual(errors, [], joined(errors));
  assert.strictEqual(warnings.length, 1);
  assert.match(warnings[0], /does not resolve to a commit/);
});

test('an anchor committed after the document is drift, and the error says how to clear it', () => {
  const { errors } = lint({
    drift: () => ({ stale: ['src/thing.js'], dirty: [] }),
  });
  assert.strictEqual(errors.length, 1, joined(errors));
  assert.match(errors[0], /^stale: 1 anchor\(s\)/);
  // The remedy has to name the command the document itself recorded, or the
  // reader is told they are stale and left to guess what re-verifies it.
  assert.match(errors[0], /node scripts\/check\.js/);
});

test('an anchor with uncommitted edits warns, and the warning names its consequence', () => {
  const { errors, warnings } = lint({
    drift: () => ({ stale: [], dirty: ['src/thing.js'] }),
  });
  assert.deepStrictEqual(errors, [], joined(errors));
  assert.strictEqual(warnings.length, 1);
  // "1 anchor has uncommitted edits" alone reads as noise among nine others —
  // which is exactly how it was missed once, producing a green local run and a
  // red CI run on the next commit.
  assert.match(warnings[0], /turns this warning into a failure/);
});

test('when git cannot answer, drift is skipped with a warning rather than guessed at', () => {
  const { errors, warnings } = lint({ drift: () => null });
  assert.deepStrictEqual(errors, [], joined(errors));
  assert.ok(warnings.some(w => w.includes('drift check skipped')), joined(warnings));
});

// ─── lintDocument: size policy ───────────────────────────────────────────────

test('an oversized document this fork owns is an error', () => {
  const { errors } = lint({ lineCount: 501, maxLines: 500, forkOwned: true });
  assert.ok(errors.some(e => e.includes('exceeds the 500-line limit')), joined(errors));
});

test('an oversized document this fork does not own is only a warning', () => {
  // Editing an upstream-owned file is what the mergeability rule forbids, so an
  // upstream commit pushing one past the limit must not turn our CI red with no
  // legal repair available.
  const { errors, warnings } = lint({ lineCount: 501, maxLines: 500, forkOwned: false });
  assert.deepStrictEqual(errors, [], joined(errors));
  assert.ok(warnings.some(w => w.includes('upstream-owned')), joined(warnings));
});

test('the size policy applies to ungoverned documents too', () => {
  // Size is objective and needs no metadata to judge, so it runs everywhere —
  // unlike freshness, which is demanded only of governed paths.
  const { errors } = lint({
    content: '# Thing\n\nNo block.\n',
    governed: false,
    forkOwned: true,
    lineCount: 900,
  });
  assert.strictEqual(errors.length, 1, joined(errors));
  assert.match(errors[0], /exceeds the 500-line limit/);
});

// ─── checkIndex ──────────────────────────────────────────────────────────────

test('with nothing governed the index rule stands down instead of failing', () => {
  // BACKLOG B12. An index establishes that every governed document is
  // reachable; with zero governed documents that is vacuously true, so
  // demanding the file is a check with no subject. It failed exactly the person
  // most likely to hit it: someone who has just copied the starter config.
  const res = checkIndex({ indexPath: 'docs/INDEX.md', indexContent: null, governedDocs: [] });
  assert.strictEqual(res.skipped, true);
  assert.deepStrictEqual(res.errors, []);
  assert.match(res.reason, /nothing is governed/);
});

test('an index is not required to list itself', () => {
  const res = checkIndex({
    indexPath: 'docs/INDEX.md',
    indexContent: null,
    governedDocs: ['docs/INDEX.md'],
  });
  assert.strictEqual(res.skipped, true);
  assert.deepStrictEqual(res.errors, []);
});

test('once something is governed, a missing index is an error again', () => {
  const res = checkIndex({
    indexPath: 'docs/INDEX.md',
    indexContent: null,
    governedDocs: ['docs/a.md', 'docs/b.md'],
  });
  assert.strictEqual(res.skipped, false);
  assert.strictEqual(res.errors.length, 1);
  assert.match(res.errors[0], /index is missing/);
  // Say how many documents lost their route, so the error carries its own stakes.
  assert.match(res.errors[0], /2 governed document/);
});

test('a governed document the index does not link to is unreachable', () => {
  const res = checkIndex({
    indexPath: 'docs/INDEX.md',
    indexContent: '# Index\n\n- [A](./a.md)\n',
    governedDocs: ['docs/a.md', 'docs/b.md'],
  });
  assert.deepStrictEqual(res.errors, ['governed document not listed in the index: docs/b.md']);
});

test('mentioning a document in prose is not indexing it', () => {
  // The point of the index is that a reader can get there from here. A name in
  // a sentence is not a route, and accepting one is how an index rots into a
  // changelog of things that once existed.
  const res = checkIndex({
    indexPath: 'docs/INDEX.md',
    indexContent: '# Index\n\nSee docs/b.md for the details.\n',
    governedDocs: ['docs/b.md'],
  });
  assert.strictEqual(res.errors.length, 1);
  assert.match(res.errors[0], /docs\/b\.md/);
});

test('index links resolve from the index own directory, not from the repository root', () => {
  const res = checkIndex({
    indexPath: 'conductor/INDEX.md',
    indexContent: '- [Arch](ARCHITECTURE.md)\n- [ADR](decisions/ADR-0001.md)\n',
    governedDocs: ['conductor/ARCHITECTURE.md', 'conductor/decisions/ADR-0001.md'],
  });
  assert.deepStrictEqual(res.errors, [], joined(res.errors));
});

test('a link inside a fenced block in the index does not count as an entry', () => {
  const res = checkIndex({
    indexPath: 'docs/INDEX.md',
    indexContent: '# Index\n\n```\n- [A](./a.md)\n```\n',
    governedDocs: ['docs/a.md'],
  });
  assert.strictEqual(res.errors.length, 1, 'a code sample was accepted as an index entry');
});

test('a fully indexed set produces no errors and is not reported as skipped', () => {
  const res = checkIndex({
    indexPath: 'docs/INDEX.md',
    indexContent: '- [A](./a.md)\n- [B](./sub/b.md)\n',
    governedDocs: ['docs/a.md', 'docs/sub/b.md', 'docs/INDEX.md'],
  });
  assert.strictEqual(res.skipped, false);
  assert.deepStrictEqual(res.errors, [], joined(res.errors));
  assert.strictEqual(res.reason, null);
});
