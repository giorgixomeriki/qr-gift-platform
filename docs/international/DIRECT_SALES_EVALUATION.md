# Direct international sales (qrapp.ge) as an alternative to Etsy

Date 2026-12-03. Evaluation only; nothing enabled. Approved test prices: **$12.99 standard, $16.99 custom** (Etsy listings). Direct pricing below is a proposal.

## 1. Side-by-side

| Factor | Etsy | Direct on qrapp.ge |
|---|---|---|
| Can start without new contracts | No: shop, Payoneer, set-up fee, **written policy answer** | No: **BOG must confirm foreign cards** for qrapp.ge and lift/confirm limits |
| Buyer trust / discovery | Strong marketplace search and reviews | None until SEO/social builds; brand-new domain for foreigners |
| Fees per $12.99 sale | ≈ $2.23 (listing, 6.5% transaction, payment processing, Payoneer) — see `PRICING_AND_UNIT_ECONOMICS.md` | BOG merchant rate unknown (TBC publishes 2.5% for foreign cards as a market reference) |
| Fulfilment | Manual: record receipt → verify → build greeting → preview → activate (admin module, implemented, flag off) | **Automatic**: the existing self-serve editor + checkout + activation |
| Personal content (voice/video) | Only via a private link if Etsy allows it (inquiry Q2) | Native: buyer records it themselves |
| Currency | Buyer pays in own currency; USD payout | GEL charge; buyer's issuer converts (possible FX fee) |
| Tax | Etsy collects VAT/sales tax for instant downloads; unclear for made-to-order (inquiry Q5) | QR STARR's own obligation; foreign digital VAT/OSS thresholds to check with accountant |
| Refunds / disputes | Etsy case system; recorded in admin | BOG refund API (currently disabled) and chargebacks |
| Code changes needed | None beyond this release (flag on after approval) | None for GEL; landing page exists behind `INTERNATIONAL_LANDING_ENABLED` |

## 2. Recommendation
1. **Run both, staged.** Etsy brings demand; direct brings margin and the full self-serve experience.
2. **Direct first step (cheapest):** keep GEL. After BOG confirms foreign cards in writing and an owner-run foreign-card payment passes, turn on `INTERNATIONAL_LANDING_ENABLED=1` so `/en/digital-greetings` is indexed and linked from social profiles.
3. **Direct price:** keep the single GEL price shown at checkout (10 ₾ today) for the first test, so nothing in payments changes. A separate international price would need a pricing decision and is not proposed now. Note the price gap: a foreign buyer pays ≈ $3.70 direct vs $12.99 on Etsy. That is acceptable for a test (Etsy price covers manual work and fees), but decide before advertising both side by side.
4. **Do not** add USD checkout (option C in `CURRENCY_AND_PAYMENT_ARCHITECTURE.md`) until direct foreign orders show real demand.

## 3. Go/no-go gates for direct international
| Gate | Owner | Status |
|---|---|---|
| BOG confirms foreign-card acceptance and fees in writing | Owner sends questionnaire | Not sent |
| Real foreign-card payment + refund test (owner card, small amount) | Owner | Not done; refunds disabled |
| `CHECKOUT_ENABLED` on in production | Owner decision (separate release) | Off |
| Legal pages mention foreign buyers / currency conversion | Lawyer review | Landing has a GEL note; policies unchanged |
| Landing + SEO release deployed | Owner deploy approval | Built and tested locally |

## 4. Risks
- Foreign card declines or 3DS failures with no fallback provider.
- Chargebacks from abroad are harder to contest; keep delivery evidence (the greeting's open events already exist).
- Price arbitrage between Etsy and direct, if both are shown to the same audience.
