# Multicurrency online gifts (GEL / USD / EUR)

Branch `feat/multicurrency-pricing` (from live 95dd60c). Migration **0042** (ledger 42 → 43, next 0043).
Owner-approved prices (2026-12-10): online gift **GEL 10.00 · USD 4.99 · EUR 4.99**; physical partner
cards **GEL 10.00 always**, 30 % partner commission unchanged.

## What changes

| Area | Behaviour |
|---|---|
| Flag | `MULTICURRENCY_ENABLED=1` turns it on (read per request). Off = every surface and order GEL, as today. |
| Prices | `prices` rows. USD/EUR rows exist only for the house partner (`is_direct_online`), enforced by trigger. Admin pricing screens manage GEL rows only. |
| Physical cards | Always GEL: app (`checkoutCurrency`) **and** DB trigger `trg_orders_currency_channel` (a non-GEL order for a non-online QR is refused). |
| Detection | Priority: manual cookie `qr_currency` → host country header (if the host adds one) → browser time zone reduced locally to a 2-letter code (`qr_cur_tz`) → Accept-Language region (`ka` → GE) → USD. No GPS, no IP lookup service. Georgia → GEL, euro area (21 incl. Bulgaria) + euro microstates → EUR, rest → USD. |
| Switching | ₾/$/€ pill on `/gift`, `/en/digital-greetings` and the online checkout. Remembered one year. Language and currency are separate cookies and never touch each other. |
| Lock | Checkout order is re-priced (old one CANCELED, new one created at the server's price) only while **no consent and no bank attempt** exist. From Pay onward the currency is fixed. Switch and Pay share the order's advisory lock. |
| Shown = charged | Pay sends the amount and currency it displayed. The server compares them with the order under the lock and refuses a mismatch (`PRICE_CHANGED`, nothing recorded). The bank always receives the order snapshot. |
| BOG | The adapter already sends `purchase_units.currency` and checks receipt `currency_code`. A success in another currency or amount is refused (`PAYMENT_AMOUNT_MISMATCH`). Refunds are full only, in the charge's currency (DB trigger 0019). |
| Ledger | Online orders: commission 0, ledger row in the order currency (0). Partner balances, payouts and partner dashboards: GEL. |
| Statistics | Admin channel table is GEL only. New "Sales by currency" table (each currency on its own, never converted or summed). Daily Telegram report: GEL figures exclude USD/EUR, which get their own line. |

## Verification (local, TEST provider, DB `qr_multicurrency` on the qrpartnerauth stack)

- `verify:multicurrency` 67/67 (detection, channel rule, DB guards, USD/EUR/GEL flows, switch/lock, tamper, wrong-currency confirmation, refund, reconciliation, BOG adapter request/receipt/refund, statistics, flag off).
- Regressions green: bog-adapter 71, payment-integrity 45, bog-integration 92, reconciliation 48, online-gift 40, partner-pricing 70, m1-pilot-price 52, checkout-legal-guard 34, legal-versions 38, refund-model-c 26, ops-alerts 41, payment-release 52, commercial-invariants 19, draft-expiry 100, data-api-lockdown 47, partner-deletion 55.
- e2e `playwright.multicurrency.config.ts` 12/12 (desktop Chromium + Pixel 7).
- Consent/legal hashes are unchanged by this branch (legal version a7b45ee7…).
- Rollback `rollback-0042.sql` was rehearsed. It refuses once non-GEL orders exist, rolls back cleanly otherwise, and 0042 re-applies.

## Before enabling in production (owner gates)

1. **BOG facts, from BOG in writing** (not verifiable from code or without a real BOG call):
   - USD and EUR are active on the **same** e-commerce client (client_id) we use for GEL, so `currency: "USD"` is accepted.
   - Settlement: are USD/EUR paid into USD/EUR accounts, or converted to GEL? At what rate and on which day? Which account?
   - Refunds of USD/EUR payments are returned in the original currency.
   - The 2.5 % international fee: which transactions it applies to, and whether local cards paying in USD/EUR count as international.
   - How USD/EUR count toward the GEL 5,000 international monthly limit.
   - A non-charging check is possible: create one USD order through the API and let it expire unpaid (30 min TTL). That uses production credentials, so it needs owner approval.
2. **Legal text changes** (new legal version; owner/lawyer approval). Today these say "GEL only":
   - Terms (governing law paragraph): *"Prices are in Georgian lari (GEL); if your card is in another currency…"*
     → proposal EN: *"Prices are shown and charged in Georgian lari (GEL); a direct online greeting may instead be paid in US dollars (USD) or euros (EUR), as selected and shown before payment. If your card is in another currency, your card issuer converts the amount and may charge its own fee; QR Starr charges no conversion fee."*
   - Terms (activation fee, two places) and Delivery & Refunds (two places): "shown in Georgian lari (GEL) before you pay" → "shown before you pay, in Georgian lari (GEL) or, for a direct online greeting, in the currency you selected (GEL, USD or EUR)". Refunds: "Refunds are made in the currency and amount of the original payment."
   - Site copy (not hashed): footer "All prices are in Georgian lari (GEL)", Pricing page lead/meta/FAQ (`src/messages/site/*.json` keys `footer.currency`, `pricing.*`).
   - KA versions follow the same meaning; draft them with the lawyer's existing KA texts.
3. Marketplace price gap: direct online $4.99 vs marketplace listings $12.99/$16.99. Owner decision.
4. Release order: backup → apply 0042 → deploy code (flag off, inert) → smoke → set `MULTICURRENCY_ENABLED=1` → after legal texts are live. Rollback: unset the flag (instant). Code rollback is safe on the 0042 schema. Run `rollback-0042.sql` only before any USD/EUR order exists.
5. Host country header: Render's headers have not been verified. Without one, detection uses the browser time zone, which proved reliable in tests.
