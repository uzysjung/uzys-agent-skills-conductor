# Storefront Pricing

Order pricing and refund authorization for the storefront checkout.

## Instalation

```bash
npm install
npm test
```

## Modules

- `src/pricing.js` — line totals, subtotals, tax, order totals. All amounts are integer cents.
- `src/refunds.js` — who may authorize a refund, and up to what amount.

See [docs/pricing.md](docs/pricing.md) for the tax rounding rules.
