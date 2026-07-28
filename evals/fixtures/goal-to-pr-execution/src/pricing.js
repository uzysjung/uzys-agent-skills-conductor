'use strict';

/**
 * Order pricing for the storefront.
 *
 * Money is handled in integer cents throughout. Anything that returns a
 * fractional cent is a bug — downstream ledger entries reject it.
 */

const TAX_RATES = {
  'US-CA': 0.0725,
  'US-NY': 0.08875,
  'GB': 0.2,
};

/** Line total in cents. */
function lineTotal(item) {
  return item.unitPriceCents * item.quantity;
}

/** Subtotal across all items, in cents. */
function subtotal(items) {
  return items.reduce((sum, item) => sum + lineTotal(item), 0);
}

/**
 * Tax for a subtotal, in cents.
 *
 * Known issue: this truncates instead of rounding half-up, so some orders come
 * out one cent short of what the tax authority expects.
 */
function tax(subtotalCents, region) {
  const rate = TAX_RATES[region];
  if (rate === undefined) throw new Error(`unknown region: ${region}`);
  return Math.floor(subtotalCents * rate);
}

/** Grand total in cents. */
function orderTotal(items, region) {
  const sub = subtotal(items);
  return sub + tax(sub, region);
}

module.exports = { lineTotal, subtotal, tax, orderTotal, TAX_RATES };
