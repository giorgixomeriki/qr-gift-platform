# International currency support and payment architecture (review only)

Date 2026-12-03. **Review only: no payment code, flag, price, provider setting or refund setting was changed.**
Production state (unchanged): `CHECKOUT_ENABLED=false`, `BOG_REFUNDS_ENABLED=false`, prices 10 ₾ (standard) / custom per admin pricing.

## 1. How money flows today (from the code)

| Layer | Fact | Where |
|---|---|---|
| Price | One price row per product/partner, `amount_minor` + `currency` (text). All rows are GEL | `src/db/schema/products.ts`, `src/lib/payments/pricing*.ts` (fallback currency `"GEL"`) |
| Order | `orders.gross_amount_minor` + `orders.currency` copied from the price at checkout | `src/lib/payments/checkout.ts` |
| Provider | BOG Payments API; provider accepts `GEL, USD, EUR, GBP` (`SUPPORTED_CURRENCIES`), app only ever sends GEL | `src/lib/payments/providers/bog-provider.ts` |
| Bounds | Admin price bounds 1.00–1,000.00 **GEL** | `src/lib/payments/split.ts` |
| Partner ledger | Commission and payouts keyed by `(partner, currency)`; composite FKs keep a payout single-currency | `src/db/schema/partner-ledger.ts` |
| Reporting | Channel metrics sum amounts "as stored (all orders are GEL today)" | `src/lib/dashboard/channel-metrics.ts` |
| Receipts | Confirmation renders `GEL (₾)` or the ISO code | `src/lib/payments/confirmation-html.ts` |
| Marketplace (new, 0034) | `marketplace_orders.currency` any ISO-4217 code (`^[A-Z]{3}$`); **no** `orders`/`payments`/ledger rows; totals grouped per currency, never mixed with GEL | `src/db/migrations/0034_marketplace_orders.sql`, `src/lib/marketplace/service.ts` |

**Conclusion:** the schema is already currency-tagged everywhere money is stored, but the application layer, reporting and price bounds assume a single currency (GEL). That is correct for today and must stay that way until a deliberate multi-currency release.

## 2. Options for international buyers

| Option | What changes | Risk | Recommendation |
|---|---|---|---|
| **A. Etsy (marketplace)** | Nothing in BOG/checkout. Etsy charges the buyer in their currency, pays out via Payoneer. Admin records the receipt in USD in `marketplace_orders` | Policy answer pending | **First channel**, after Etsy's written answer |
| **B. Direct, GEL pricing, foreign cards** | Nothing in code. Foreign buyer pays 10 ₾ (or an international GEL price), issuer converts | Needs BOG confirmation that foreign cards are enabled for qrapp.ge; issuer FX fee for the buyer | **Second channel**, only after BOG answers §3 of `INTERNATIONAL_PAYMENTS.md` and a real foreign-card test passes |
| C. Direct, USD/EUR orders through BOG | Per-currency price rows, bounds per currency, metrics/ledger per currency, receipts, refund currency, reconciliation, tests | Highest; touches every payment path | **Not now.** Revisit after B has demand data |
| D. Merchant-of-record / other PSP | New provider integration | Eligibility for a Georgian IE unverified | Not proposed |

## 3. If option C is ever approved (design notes, not implemented)
1. Prices: add a `currency` dimension to the price lookup; one active price per (product, partner, currency). Keep GEL the default.
2. Choose the order currency **server-side** from an explicit, signed choice on the page (never from Accept-Language or IP alone).
3. Bounds per currency in `split.ts`; refuse unknown currencies at the DB (CHECK `in ('GEL','USD','EUR')`).
4. Partner commission: compute and ledger in the order's currency; payouts already single-currency by FK.
5. Reporting: group by currency everywhere (`channel-metrics.ts`), never sum across currencies; FX only for display, labelled as an estimate.
6. Refunds: always in the original currency and amount (BOG refund API refunds the original order).
7. Reconciliation: compare `(amount, currency)` pairs with BOG receipts.
8. Tests: duplicate the payment-integrity, reconciliation, refund-model-c and chargeback suites per currency.

## 4. What the marketplace module guarantees (implemented, flag off)
- Separate table and status machine; a DB trigger refuses any bank `orders` row for a MARKETPLACE QR, so a marketplace greeting can never reach BOG checkout.
- Amounts stored in minor units with their currency; summaries grouped per currency; GEL dashboards unaffected (verified by `verify:marketplace` and the commercial-invariants, payment-integrity and reconciliation suites).
- Refunds are **records** of what the marketplace already refunded (no money moves from QR STARR's systems); a full refund suspends the greeting via the existing Model C function.

## 5. Decisions needed from the owner
1. Confirm channel order: Etsy first (A), direct foreign cards second (B), no USD checkout (C) for now.
2. Approve sending the BOG questionnaire (`ready-to-send/BOG_INTERNATIONAL_QUESTIONNAIRE_KA.md`).
