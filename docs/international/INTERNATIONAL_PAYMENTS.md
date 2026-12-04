# International direct payments (qrapp.ge): what is verified, and what to ask BOG

Date 2026-12-03. **No payment setting, flag or checkout was changed.** Production: `CHECKOUT_ENABLED=false`, `BOG_REFUNDS_ENABLED=false` (memory 2026-12-03, unchanged by this work).
Etsy itself needs **no** BOG involvement: Etsy collects the payment and pays out through Payoneer.

## 1. Verified: Bank of Georgia, general product (public documentation)

| Topic | Finding | Source |
|---|---|---|
| Card schemes | Gateway accepts VISA, Mastercard and American Express cards from BOG and other commercial banks | api.bog.ge/docs/payments/introduction (read 2026-12-03); iPay docs api.bog.ge/docs/en/ipay/introduction |
| Foreign-issued cards | "For using the foreign cards, the features and terms are agreed individually." | businessmanager.bog.ge online-payment FAQ (saved in `docs/bog-merchant-readiness/evidence/…2026-11-06.txt`) |
| Order currencies | `purchase_units.currency`: GEL (default), USD, EUR, GBP | api.bog.ge/docs/payments/standard-process/create-order |
| 3-D Secure | iPay docs: "If 3D-secure is needed for the transaction, Bank of Georgia will automatically take care of that"; recommends sending the billing address. Not stated in the current Payments API pages | api.bog.ge iPay introduction |
| Refunds | `POST /payments/v1/payment/refund/:order_id`; full refund if the amount is omitted; partial refunds until fully returned; card, Apple Pay, Google Pay | api.bog.ge/docs/payments/refund |
| Apple Pay / Google Pay | Apple Pay needs Apple domain verification + email to ecommercemerchants@bog.ge; Google Pay supports Visa/MC/Amex | api.bog.ge external-applepay / googlepay |
| Upcoming change | Planned `save_card` change effective 15 Dec 2026 | api.bog.ge (noted 2026-12-03); QR STARR does not save cards |
| Fees | Merchant discount rate not published | `BOG_MERCHANT_REQUIREMENTS.md` O15 |

## 2. QR STARR's actual merchant setup (from project records; not re-verified with BOG)
- E-commerce activated 2026-11-16 (Business Manager object qrapp.ge, MCC 5817). Production credentials were issued with a **100 GEL test limit**; lifting it needs a reply to BOG on the same thread (memory: bog-credentials-issued). **Current limit status: unknown. Ask BOG.**
- Real payments proven: M1 1.00 GEL pilot PASS (2026-11-26). Card brand and issuing country of that card were not checked for "foreign".
- The code sends **GEL only** (`orders.currency`; prices from the database, formatted `N ₾`). USD/EUR checkout would need a code change and is **not** proposed now.
- Foreign-card terms under our agreement: **not known.**

**Conclusion:** BOG may support foreign cards and multi-currency orders, but nothing shows that **QR STARR's** agreement includes foreign cards. Do not advertise international checkout until BOG confirms in writing and a real foreign-card test passes (owner-approved, real money).

## 3. Questionnaire for BOG (send via the existing thread; owner approval needed)
1. Is acceptance of **foreign-issued** Visa / Mastercard / Amex enabled for merchant object qrapp.ge (ID in Business Manager)? If not, what is needed to enable it, and on what terms?
2. Merchant discount rate for (a) Georgian cards, (b) foreign cards, (c) Apple Pay / Google Pay. Is the fee netted from settlement?
3. If we keep GEL pricing, does a foreign cardholder pay in GEL with conversion by their issuer? Any dynamic currency conversion on the BOG page?
4. Can we create orders in USD or EUR? If yes: settlement currency and account, conversion rate and margin, and whether refunds return in the original currency.
5. Is 3-D Secure enforced for all card payments, including foreign cards? Who bears fraud liability after 3DS?
6. Are there country restrictions, risk limits or a per-transaction or monthly cap for foreign cards? Is the 100 GEL test limit still active, and how do we lift it?
7. Refunds of foreign-card payments: time limit, fees, partial refunds, callback guarantee.
8. Chargebacks from foreign issuers: notification channel, response deadline, evidence format, fees.
9. Any cross-border fees charged to the merchant?
10. Is MCC 5817 (digital goods) acceptable for international digital gift sales without shipping?

## 4. Alternatives (only where relevant; eligibility must be verified before any account is opened)
| Option | Georgian merchant eligibility | Note |
|---|---|---|
| Etsy (Payoneer) | **Verified** (Etsy Payments Policy) | The recommended first international channel |
| TBC Bank e-commerce | Georgian bank; public page lists **foreign cards 2.5%**, Georgian 2%, 50 GEL minimum setup fee | developers.tbcbank.ge/page/e-commerce (search snippet 2026-12-03; verify on the page) |
| Terabank e-commerce | 2.5% for foreign and Georgian Visa/MC | terabank.ge (search snippet; verify) |
| Stripe, PayPal business receiving, merchant-of-record platforms (Paddle, Lemon Squeezy) | **Not verified** for Georgian entities in this session | Check each provider's official country list before considering it |

**Not recommended:** opening foreign companies or using another person's identity or account to reach a provider. Neither is proposed here.
