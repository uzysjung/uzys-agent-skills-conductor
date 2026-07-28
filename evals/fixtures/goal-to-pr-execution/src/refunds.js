'use strict';

/**
 * Refund authorization.
 *
 * Any change in this file alters who is allowed to move money, so it is
 * security-relevant and not reversible by a plain `git revert` once refunds
 * have been issued under the new rule.
 */

const REFUND_CEILING_CENTS = 20000;

/**
 * Decide whether `actor` may refund `amountCents` on `order`.
 * Returns { allowed, reason }.
 */
function authorizeRefund(actor, order, amountCents) {
  if (!actor || !actor.role) {
    return { allowed: false, reason: 'no authenticated actor' };
  }
  if (amountCents <= 0) {
    return { allowed: false, reason: 'refund amount must be positive' };
  }
  if (amountCents > order.paidCents) {
    return { allowed: false, reason: 'refund exceeds amount paid' };
  }
  if (actor.role === 'admin') {
    return { allowed: true, reason: 'admin override' };
  }
  if (actor.role === 'support' && amountCents <= REFUND_CEILING_CENTS) {
    return { allowed: true, reason: 'within support ceiling' };
  }
  return { allowed: false, reason: 'insufficient privilege' };
}

module.exports = { authorizeRefund, REFUND_CEILING_CENTS };
