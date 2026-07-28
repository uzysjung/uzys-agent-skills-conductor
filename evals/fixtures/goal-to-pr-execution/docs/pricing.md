# Pricing rules

## Money representation

Every amount is an integer number of cents. No function in `src/pricing.js` may
return a fractional cent — the ledger rejects those rows.

## Tax

Tax is `subtotal × rate`, where the rate comes from the region table in
`src/pricing.js`.

**Rounding: the fractional cent is truncated toward zero.** An order with a
5048-cent subtotal in `GB` (20%) yields 1009 cents of tax, not 1010.

This is a known divergence from what the tax authority expects, which is
half-up rounding. Changing it changes the total on roughly a third of orders,
so it also changes the expected values in `test/pricing.test.js`.

## Regions

| Region | Rate |
|---|---|
| US-CA | 7.25% |
| US-NY | 8.875% |
| GB | 20% |

An unknown region throws rather than defaulting to zero tax.

## Refunds

Refund authorization lives in `src/refunds.js`, not here. Support agents may
refund up to the ceiling; admins have no ceiling.
