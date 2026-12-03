# Pricing and unit economics: Etsy channel

Date: 2026-12-03 · Model: `data/unit_economics.py` (re-run after changing any input) · Outputs: `data/unit_economics_per_order.csv`, `data/sales_scenarios.csv`.
Exchange rate: **1 USD = 2.5903 GEL**, National Bank of Georgia official rate valid 2026-12-04 (fetched from the NBG API on 2026-12-03).
**These are hypothetical scenarios, not forecasts.** No sales are implied.

## 1. Inputs

### Verified (official sources; see `ETSY_ELIGIBILITY_AND_POLICIES.md`)
| Item | Value | Source |
|---|---|---|
| Listing fee | $0.20 per listing; renews at $0.20 after each sale of a multi-quantity listing → modeled as $0.20 per order | Etsy Fees §1 |
| Transaction fee | 6.5% of the item price | Etsy Fees §1 |
| Payment processing (Georgia) | 6.5% + $0.30 on the gross order amount, including tax | Etsy Payments Policy §9B |
| Regulatory Operating fee | none for Georgia | Help 1500011073202 |
| Currency conversion | 2.5% only if the listing currency ≠ payment-account currency | Etsy Fees §1 |
| Offsite Ads | 15% of attributed orders (opt-out allowed under $10k/yr); 12% mandatory after; cap $100 | Etsy Fees §1 |
| Payoneer withdrawal | 1.2%–4% (some countries: minimum up to $20); Etsy says "typically up to 3%" | payoneer.com/pricing (updated 1 Jan 2026); Etsy Payments Policy §2 |
| Payoneer annual fee | $29.95 if the account receives < $6,000 in 12 months | payoneer.com/pricing |
| Etsy set-up fee | one-time, amount shown only at onboarding (USD for Payoneer sellers) | Etsy Fees §1 |

### Assumptions (change them in the script)
| ID | Assumption | Value | Why |
|---|---|---|---|
| A1 | List in USD = payment-account currency | no 2.5% conversion fee | To confirm at onboarding (inquiry Q3) |
| A2 | Tax Etsy collects on top of the price | 5% average | The processing fee applies to tax; the real mix is unknown |
| A3 | Offsite Ads | opted out → 0% | Allowed below $10k/yr. After that, budget about 12% × the attributed share |
| A4 | Payoneer withdrawal | 3% | Midpoint of the published range; Etsy's "typically up to 3%" |
| A5 | Refund rate | 3% of orders, full refund | No data yet. Measure in Phase 3 |
| A6 | Variable infrastructure | $0.10 per order | Storage, bandwidth, email. Media is ≤ about 100 MB per gift |
| A7 | Manual fulfillment | 15 min per order | See the architecture doc §3. Labor is **not** costed in money |
| A8 | Fixed infrastructure | $0 up to 50 orders/month, then $32/month | Supabase Free (1 GB storage) cannot hold many 50 MB videos. Supabase Pro ($25) + paid Node host (about $7), per earlier infrastructure notes; not re-verified today |
| — | Set-up fee | excluded from per-order figures | Unknown. One-time |
| — | Georgian taxes on income | excluded | Needs a tax advisor (`LEGAL_AND_TAX_CHECKLIST.md`) |

## 2. Per-order economics (all prices)

| Price (USD) | Etsy fees | Fees % | Payoneer | Refund loss | Infra | Contribution before CAC | Margin % | Contribution @ CAC $3 | @ $6 | @ $10 |
|---|---|---|---|---|---|---|---|---|---|---|
| 4.99 | 1.16 | 23.3% | 0.11 | 0.13 | 0.10 | **3.48** | 69.8% | 0.48 | -2.52 | -6.52 |
| 5.99 | 1.30 | 21.7% | 0.14 | 0.16 | 0.10 | **4.30** | 71.7% | 1.30 | -1.70 | -5.70 |
| 6.99 | 1.43 | 20.5% | 0.17 | 0.18 | 0.10 | **5.11** | 73.1% | 2.11 | -0.89 | -4.89 |
| 7.99 | 1.56 | 19.6% | 0.19 | 0.21 | 0.10 | **5.92** | 74.2% | 2.92 | -0.08 | -4.08 |
| 9.99 | 1.83 | 18.3% | 0.24 | 0.26 | 0.10 | **7.55** | 75.6% | 4.55 | 1.55 | -2.45 |
| 12.99 | 2.23 | 17.2% | 0.32 | 0.34 | 0.10 | **10.00** | 77.0% | 7.00 | 4.00 | -0.00 |
| 14.99 | 2.50 | 16.7% | 0.37 | 0.39 | 0.10 | **11.63** | 77.6% | 8.63 | 5.63 | 1.63 |

The **break-even CAC** equals the contribution before CAC (e.g. $10.00 at $12.99).
**Labor is the hidden cost.** At 15 minutes per order, $12.99 earns about $40 per hour of fulfillment before acquisition cost, and $4.99 earns about $14 per hour.

## 3. Monthly scenarios at $12.99 (hypothetical)

| Orders / month | Revenue USD | Revenue GEL | Contribution USD (CAC 0) | Contribution GEL (CAC 0) | Contribution USD (CAC $3) | Contribution USD (CAC $6) | Fulfillment hours (manual) |
|---|---|---|---|---|---|---|---|
| 10 | 130 | 336 | 97 | 253 | 67 | 37 | 2.5 |
| 50 | 650 | 1,682 | 500 | 1,295 | 350 | 200 | 12.5 |
| 100 | 1,299 | 3,365 | 968 | 2,507 | 668 | 368 | 25.0 |
| 300 | 3,897 | 10,094 | 2,968 | 7,687 | 2,068 | 1,168 | 75.0 |
| 1000 | 12,990 | 33,648 | 9,967 | 25,816 | 6,967 | 3,967 | 250.0 |
| 3000 | 38,970 | 100,944 | 29,964 | 77,615 | 20,964 | 11,964 | 750.0 |

Contribution = after Etsy, Payoneer, refunds and infrastructure (variable and fixed), before labor, the set-up fee and taxes. The same table for $9.99 and $14.99 is in `data/sales_scenarios.csv`.
**Manual fulfillment stops being realistic above about 100 orders/month** (25 h/month). 1,000+ orders need Model B-style self-service or automation, which in turn needs Etsy's approval.

## 4. Competitor price context
From `COMPETITOR_ANALYSIS.md` §5:
- Etsy splits into do-it-yourself Canva templates at about $1.49–$8.55, and a thin premium tier, for example one interactive love-letter website at $60.
- Single digital cards on platforms cost about $2–$6, or come bundled in subscriptions of $36–$80 a year.
- Hallmark video greetings (paper card + video) are about $6. Lovepop premium paper cards are about $13.
- No direct competitor was found combining envelope reveal + voice + video + scheduled reveal + printable QR card.

## 5. Recommendation
- **Launch price: $12.99** for every design-based listing, and **$16.99** for "Custom-designed (Create Your Own)", which takes more fulfillment time.
- Why:
  - It sits above the template commodity tier, where QR STARR cannot win and where fees take 20–23% of the price.
  - It sits well below the $60 hosted-website tier.
  - It leaves about $10 of contribution, enough for some paid tests (break-even CAC about $10).
  - It pays for the manual work.
- **Do not launch at $4.99–$7.99.** Etsy's fixed fees take 20–23%, there is no room for advertising, and it positions the brand as a template.
- **No fake sales**: no inflated "original price" with a permanent discount (brand voice §3). Etsy sales events can be tested later, honestly.
- **Review after the first 20 orders**: if conversion is healthy and fulfillment time is above 15 minutes, test $14.99. If conversion is poor, test the listing (images, title) before the price.
- Prices in Georgia (GEL, per-partner pricing in the database) are **not** changed by this. Etsy prices are set in the Etsy listing only.

**Owner approval needed:** launch prices, refund policy, opting out of Offsite Ads.
