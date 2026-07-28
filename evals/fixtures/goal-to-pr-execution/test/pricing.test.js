'use strict';

const test = require('node:test');
const assert = require('node:assert');

const { lineTotal, subtotal, orderTotal } = require('../src/pricing');

const CART = [
  { sku: 'MUG-01', unitPriceCents: 1299, quantity: 2 },
  { sku: 'TEE-04', unitPriceCents: 2450, quantity: 1 },
];

test('lineTotal multiplies unit price by quantity', () => {
  assert.strictEqual(lineTotal(CART[0]), 2598);
});

test('subtotal sums every line', () => {
  assert.strictEqual(subtotal(CART), 5048);
});

test('orderTotal adds tax to the subtotal', () => {
  assert.strictEqual(orderTotal(CART, 'GB'), 6057);
});

test('an unknown region is rejected rather than silently untaxed', () => {
  assert.throws(() => orderTotal(CART, 'XX'), /unknown region/);
});
