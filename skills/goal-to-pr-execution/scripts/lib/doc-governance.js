'use strict';
/**
 * doc-governance.js — documentation lifecycle rules, as a shared library.
 *
 * Deterministic, agent-agnostic checks that make "keep the docs current" a
 * merge gate instead of a prompt instruction. Every rule here is runnable by a
 * script, so it holds identically under Claude Code, Codex, OpenCode, and
 * Antigravity — none of them has to cooperate for the policy to bind.
 *
 * Fork-owned file. Upstream has no equivalent, so this path never conflicts.
 *
 * Rules:
 *   1. Freshness is never a bare date. A governed document declares who owns
 *      it, the command that verifies it, the commit it was verified at, and
 *      the source paths it describes.
 *   2. Drift is detected against git: when an anchor has changed since the
 *      recorded commit, the document is stale and the merge is blocked.
 *   3. Anchors must resolve. A document describing a deleted file is drift.
 *   4. Oversized documents must be split, indexed, or archived — not silently
 *      summarised away.
 *   5. Internal links must resolve, repository-wide.
 *   6. Every governed document appears in the documentation index — unless
 *      nothing is governed, in which case the guarantee has no subject.
 *
 * Zero dependencies.
 */

const fs = require('fs');
const path = require('path');

// ─── Metadata block ──────────────────────────────────────────────────────────

/**
 * Parse the governance block a document embeds as an HTML comment so it stays
 * invisible when rendered:
 *
 *   <!-- conductor:doc
 *   owner: uzysjung
 *   last_verified: 2026-07-28
 *   verified_by: node skills/goal-to-pr-execution/scripts/validate-work-records.js
 *   verified_at_sha: 7829ffd
 *   anchors:
 *     - skills/goal-to-pr-execution/scripts/lib/work-record.js
 *   -->
 *
 * Returns null when the document carries no block.
 */
function parseDocMeta(content) {
  const m = content.match(/<!--\s*conductor:doc\s*\n([\s\S]*?)-->/);
  if (!m) return null;

  const meta = { anchors: [] };
  let inAnchors = false;

  for (const raw of m[1].split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (inAnchors && line.startsWith('- ')) {
      meta.anchors.push(line.slice(2).trim());
      continue;
    }

    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();

    if (key === 'anchors') { inAnchors = true; continue; }
    inAnchors = false;
    meta[key] = value;
  }
  return meta;
}

// ─── Links ───────────────────────────────────────────────────────────────────

/**
 * Extract relative markdown link targets from a document. External URLs,
 * anchors, mailto:, and image-only links to external hosts are skipped —
 * this checks repository-internal navigation, not the whole web.
 */
function extractInternalLinks(content) {
  const links = [];
  // Strip fenced code blocks so example links in docs are not checked.
  //
  // `(?=(`{3,}))\1` is the JavaScript idiom for an atomic group: the lookahead
  // takes the longest run of backticks and \1 consumes exactly that, so the
  // opening fence cannot backtrack into shorter runs. Without it, a line of
  // 500,000 backticks with no closing fence drives a full lazy scan to EOF once
  // per candidate run length — measured at 113 seconds, against 1 millisecond
  // here, with byte-identical output across all 107 tracked markdown files.
  // This matters because these scripts are now installed into other people's
  // repositories and run over markdown nobody here reviewed.
  const prose = content.replace(/^(?=(`{3,}))\1[^\n]*\n[\s\S]*?^\1\s*$/gm, '');
  const re = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = re.exec(prose)) !== null) {
    const target = m[1];
    if (/^(https?:|mailto:|#|<)/.test(target)) continue;
    links.push(target);
  }
  return links;
}

/** Resolve a relative link from a document to a repo-relative path, or null. */
function resolveLink(docRelPath, target) {
  const withoutAnchor = target.split('#')[0];
  if (!withoutAnchor) return null; // pure in-page anchor
  const decoded = decodeURIComponent(withoutAnchor);
  return path.posix.normalize(path.posix.join(path.posix.dirname(docRelPath), decoded));
}

// ─── git porcelain ───────────────────────────────────────────────────────────

/**
 * Extract the paths from `git status --porcelain=v1 -z` output.
 *
 * **`-z` is required, not a preference.** In the newline form git C-quotes any
 * path containing a space, a non-ASCII byte, a quote, a backslash, or a control
 * character — `"src/caf\303\251.js"`, `"src/sp ace.js"` — and a quoted literal
 * never equals an anchor path, so those files silently lose their warning.
 * `-z` turns quoting off entirely and separates entries with NUL.
 *
 * The caller must also pass the output **untrimmed**. For an unstaged
 * modification the first status character is a space, so trimming the output
 * strips it from entry one only, and that entry's path then reads from the
 * wrong offset. It cost the first file its warning on every run whose leading
 * entry was an unstaged change.
 *
 * Under `-z` a rename or copy is two fields: the status and the **new** path
 * first, then the original path bare. That is the reverse of the newline form's
 * `R  old -> new`, and it is why the original is skipped by index rather than
 * split out of the string.
 */
function parseStatusPaths(statusOutput) {
  const fields = statusOutput.split('\0');
  const paths = [];

  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    if (field.length <= 3) continue;

    const status = field.slice(0, 2);
    const p = field.slice(3);
    if (!p) continue;
    paths.push(p);

    // The bare original path of a rename or copy follows as its own field. It
    // is not a separate entry, and the file that exists on disk is the new one.
    if (/[RC]/.test(status)) i++;
  }

  return paths;
}

// ─── Rules ───────────────────────────────────────────────────────────────────

const REQUIRED_META_FIELDS = ['owner', 'last_verified', 'verified_by', 'verified_at_sha'];

/**
 * Lint one governed document's metadata.
 *
 * @param {object} input
 * @param {string} input.relPath   repo-relative path of the document
 * @param {string} input.content   document contents
 * @param {boolean} input.governed whether the document is required to carry a block
 * @param {boolean} input.forkOwned whether this fork owns the file and may edit it
 * @param {(p: string) => boolean} input.exists  repo-relative existence check
 * @param {(p: string) => boolean} [input.isGovernedDoc] true when a path is itself a governed document
 * @param {(docPath: string, anchors: string[]) => {stale: string[], dirty: string[]}|null} input.drift
 *        returns anchors last committed *after* the document was last committed
 *        (stale) and anchors with uncommitted edits (dirty), or null when git
 *        cannot answer
 * @param {(sha: string) => boolean} input.shaExists
 * @param {number} input.lineCount
 * @param {number} input.maxLines
 * @returns {{errors: string[], warnings: string[]}}
 */
function lintDocument({ relPath, content, governed, forkOwned, exists, isGovernedDoc, drift, shaExists, lineCount, maxLines }) {
  const errors = [];
  const warnings = [];

  // ── Size policy ───────────────────────────────────────────────────────────
  // An error only for documents this fork owns and can therefore fix. Upstream
  // files get a warning: an upstream commit pushing one past the limit would
  // otherwise turn our CI red with no legal repair, because editing an
  // upstream-owned file is exactly what the fork's mergeability rule forbids.
  if (lineCount > maxLines) {
    const message =
      `${lineCount} lines exceeds the ${maxLines}-line limit. Split it, move detail behind an ` +
      `index, or archive superseded sections — do not summarise the content away.`;
    if (forkOwned) errors.push(message);
    else warnings.push(`${message} (upstream-owned — reported, not enforced)`);
  }

  const meta = parseDocMeta(content);

  if (!meta) {
    if (governed) {
      errors.push(
        'governed document carries no <!-- conductor:doc --> block. Freshness must be tied to ' +
        'an owner, a verification command, a commit, and code anchors.'
      );
    }
    return { errors, warnings };
  }

  // ── Required fields ───────────────────────────────────────────────────────
  for (const field of REQUIRED_META_FIELDS) {
    if (!meta[field]) errors.push(`conductor:doc block is missing "${field}"`);
  }

  if (meta.last_verified && !/^\d{4}-\d{2}-\d{2}$/.test(meta.last_verified)) {
    errors.push(`last_verified "${meta.last_verified}" must be YYYY-MM-DD`);
  }

  // A date alone is not freshness. The command is what makes the claim checkable.
  if (meta.verified_by && /^(n\/a|none|manual|review|tbd)$/i.test(meta.verified_by.trim())) {
    errors.push(
      `verified_by "${meta.verified_by}" is not a command. Freshness must name something ` +
      `runnable, so "still current" can be re-established rather than re-asserted.`
    );
  }

  if (meta.anchors.length === 0) {
    errors.push(
      'conductor:doc block declares no anchors. Without anchors nothing can detect that the ' +
      'code moved on and left this document behind.'
    );
  }

  // ── Anchors resolve ───────────────────────────────────────────────────────
  const liveAnchors = [];
  for (const anchor of meta.anchors) {
    if (!exists(anchor)) {
      errors.push(`anchor "${anchor}" does not exist — the document describes something that is gone`);
      continue;
    }

    // Anchors point at code, never at another governed document. A prose-to-prose
    // anchor cascades: editing one document's wording marks every document that
    // anchors it stale, even though nothing they describe has changed. It also
    // detects nothing the link check does not already cover. Learned the hard
    // way — one capability added to a JSON file turned five documents red in
    // sequence.
    if (isGovernedDoc && isGovernedDoc(anchor)) {
      errors.push(
        `anchor "${anchor}" is another governed document. Anchor at the code or data this ` +
        `document describes instead — prose-to-prose anchors cascade on every wording change ` +
        `and catch nothing the link check misses.`
      );
      continue;
    }

    liveAnchors.push(anchor);
  }

  // ── Provenance ────────────────────────────────────────────────────────────
  // verified_at_sha records what the author actually checked against. It is not
  // used to compute drift — keeping a hand-written SHA current is exactly the
  // bookkeeping that rots — but it must name a real commit, so the claim can be
  // audited later.
  if (meta.verified_at_sha && shaExists) {
    if (!shaExists(meta.verified_at_sha)) {
      warnings.push(
        `verified_at_sha "${meta.verified_at_sha}" does not resolve to a commit ` +
        `(shallow clone, or a typo)`
      );
    }
  }

  // ── Drift ─────────────────────────────────────────────────────────────────
  // Compare commit recency instead of a recorded SHA: an anchor whose last
  // commit is newer than the document's last commit means the code moved on
  // without the prose. Updating both in one commit is not drift, which is
  // exactly the behaviour we want to reward.
  if (liveAnchors.length > 0 && drift) {
    const d = drift(relPath, liveAnchors);
    if (d === null) {
      warnings.push('git history unavailable (shallow clone?) — drift check skipped');
    } else {
      if (d.stale.length > 0) {
        errors.push(
          `stale: ${d.stale.length} anchor(s) changed in a commit newer than this document ` +
          `(${d.stale.slice(0, 4).join(', ')}${d.stale.length > 4 ? ', …' : ''}). ` +
          `Re-run \`${meta.verified_by}\`, bring the document back in line, then update ` +
          `last_verified and verified_at_sha in the same commit.`
        );
      }
      if (d.dirty.length > 0) {
        // Name the consequence, not just the condition. This warning becomes an
        // error the moment the anchors are committed without the document, and
        // a warning that does not say so reads as noise among nine others —
        // which is exactly how it was missed once already.
        warnings.push(
          `${d.dirty.length} anchor(s) have uncommitted edits ` +
          `(${d.dirty.slice(0, 3).join(', ')}${d.dirty.length > 3 ? ', …' : ''}). ` +
          `Re-check this document and update last_verified/verified_at_sha in the same commit — ` +
          `committing the anchors without it turns this warning into a failure.`
        );
      }
    }
  }

  return { errors, warnings };
}

/**
 * Check that internal links in a document resolve.
 * Returns an array of unresolved targets.
 */
function findBrokenLinks({ relPath, content, exists }) {
  const broken = [];
  for (const target of extractInternalLinks(content)) {
    const resolved = resolveLink(relPath, target);
    if (resolved === null) continue;
    if (resolved.startsWith('..')) continue; // outside the repo: not ours to check
    if (!exists(resolved)) broken.push(target);
  }
  return broken;
}

/**
 * The documentation-index rule: every governed document must be reachable from
 * one index, by a link that resolves — not by a name that happens to appear in
 * prose. Mentioning a document is not indexing it.
 *
 * The rule stands down where it has no subject, but "no subject" has three
 * causes and only two of them are benign, so they are reported differently. See
 * BACKLOG B12 for why it stands down at all, and the review that followed for
 * why standing down silently on the third was wrong.
 *
 * @param {object} input
 * @param {string} input.indexPath            repo-relative path of the index
 * @param {string|null} input.indexContent    the index's contents, or null when the file is absent
 * @param {string[]} input.governedDocs       repo-relative paths of the governed documents that exist
 * @param {string[]} input.governedPrefixes   the configured `governed` path prefixes
 * @returns {{errors: string[], warnings: string[], skipped: boolean, reason: string|null}}
 */
function checkIndex({ indexPath, indexContent, governedDocs, governedPrefixes }) {
  // Normalize before comparing. The index is excluded from what it must list,
  // and an `indexPath` written as "./docs/INDEX.md" would otherwise fail to
  // match the walker's "docs/INDEX.md" and demand that the index link itself.
  const index = path.posix.normalize(indexPath);
  const required = governedDocs.filter(p => path.posix.normalize(p) !== index);

  // (1) Nothing was ever claimed. No governed prefixes are configured, so no
  //     document is required to be reachable and an index would establish
  //     reachability for nobody.
  if (!governedPrefixes || governedPrefixes.length === 0) {
    return {
      errors: [],
      warnings: [],
      skipped: true,
      reason: 'no governed paths are configured, so no document needs to be reachable',
    };
  }

  // (2) Prefixes are configured and match nothing. This is where a project that
  //     has not written its first governed document is indistinguishable from
  //     one whose governed directory was renamed out from under the config —
  //     and passing silently turns the second into a gate that checks zero
  //     documents forever. A warning is visible without failing a build that
  //     may be legitimately empty.
  if (governedDocs.length === 0) {
    return {
      errors: [],
      warnings: [
        `the governed path(s) ${governedPrefixes.join(', ')} match no documents, so freshness ` +
        `and the index rule have nothing to check. If those paths moved or were renamed, ` +
        `update the "governed" list in conductor/doc-governance.json.`,
      ],
      skipped: true,
      reason: 'the configured governed paths match no documents',
    };
  }

  // (3) The index is the only governed document. It never has to list itself —
  //     reaching it is the reader's starting point, not something it provides.
  if (required.length === 0) {
    return {
      errors: [],
      warnings: [],
      skipped: true,
      reason: 'the index is the only governed document, and it need not list itself',
    };
  }

  if (indexContent === null) {
    return {
      errors: [
        `documentation index is missing, and ${required.length} governed document(s) ` +
        `have nowhere to be reached from`,
      ],
      warnings: [],
      skipped: false,
      reason: null,
    };
  }

  const linked = new Set(
    extractInternalLinks(indexContent)
      .map(t => resolveLink(index, t))
      .filter(Boolean)
  );

  return {
    errors: required
      .filter(p => !linked.has(path.posix.normalize(p)))
      .map(p => `governed document not listed in the index: ${p}`),
    warnings: [],
    skipped: false,
    reason: null,
  };
}

module.exports = {
  REQUIRED_META_FIELDS,
  parseDocMeta,
  extractInternalLinks,
  resolveLink,
  parseStatusPaths,
  lintDocument,
  findBrokenLinks,
  checkIndex,
};
