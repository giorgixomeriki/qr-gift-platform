# QR STARR: international launch plan (Etsy first)

Date 2026-12-03 · Worktree `/Users/Shared/qr-gift-platform-international` · branch `feat/international-marketplace` (from production 8a66dc9, **uncommitted, not pushed**).
Status: **research and preparation complete, stopped at the owner approval gate.** Nothing was published, purchased, deployed or changed in production.
Legend: **Confirmed** = official source or code · **Assumption** · **Recommendation** · **Open** = unresolved.

## 1. Executive summary
- **Confirmed:**
  - A Georgian seller **can** sell on Etsy through Etsy Payments **via Payoneer**.
  - Fees for Georgia: $0.20 listing + 6.5% transaction + **6.5% + $0.30 processing**; no Regulatory Operating fee.
  - Payoneer withdrawal is 1.2–4%, "typically up to 3%" per Etsy; $29.95/yr Payoneer fee if under $6k received.
- **Confirmed:** Etsy allows made-to-order digital downloads of the seller's own designs (up to 5 files of 20 MB). It prohibits services, **app access** and **gift cards**.
- **Open, and the main blocker:**
  - Etsy's Off-Platform Transactions Policy (updated 5 Oct 2026) says: "We don't allow using a QR code to direct members off Etsy."
  - QR STARR's deliverable is a QR code or link to the purchased greeting on qrapp.ge. This needs Etsy's written confirmation before any shop is opened.
- **Recommendation:** Model A, a seller-prepared personalized greeting delivered as files (PDF card + QR PNG + instructions). It is positioned as "Your words, sealed in an envelope, opened on their phone". Launch at **$12.99** (custom design $16.99), with manual fulfillment via a small admin feature (3–5 dev days) and automation only above about 100 orders/month.
- **Direct international sales on qrapp.ge** stay on hold. BOG documents Visa/MC/Amex and USD/EUR orders, but foreign-card terms for our merchant agreement are "agreed individually" and unknown.

## 2. Etsy eligibility verdict for Georgia
**Eligible (confirmed)**, via Payoneer. The product fit is **conditional** on Etsy's answer about the QR/link. Details: `ETSY_ELIGIBILITY_AND_POLICIES.md`.

## 3. Recommended fulfillment model
**Model A**, conditional (see `ETSY_FULFILLMENT_MODELS.md`):
- B (self-service link) is likely prohibited as app access. Ask Etsy anyway.
- C (generic QR card) is weak and risky.
- D (redeemable code or gift card) is prohibited.

## 4. Verified fees and payment requirements
See the eligibility doc R1–R30 and the pricing doc §1.
Still open:
- set-up fee amount;
- payment-account currency;
- VAT collection for made-to-order digital orders;
- video and audio attachments in Etsy Messages.

## 5. Competitor findings
44 products and sellers (`COMPETITOR_ANALYSIS.md`, `MARKET_RESEARCH.md`):
- Etsy is dominated by do-it-yourself templates under $10, with a thin premium tier (about $60).
- Platforms are $2–6 per card, or subscriptions that draw billing complaints.
- Mainstream brands already sell QR-in-card video.
- No competitor found combines envelope reveal + photos + video + voice + song + scheduled countdown + printable QR card.
- Competitors are stronger on price, reviews, catalogue breadth (including Christmas) and group cards.

## 6. Positioning
- Umbrella: **"The letter, reimagined"**: *Your words, sealed in an envelope, opened on their phone.*
- Supporting: "Across any distance" (acquisition) and "Made for one person, never a template" (price justification).

## 7. Initial catalog (10 drafts, not published)
`PRODUCT_CATALOG.md`; full listings in `/Users/Shared/qr-starr-marketing-international/etsy/listings/`. The designs map to:
- Romantic love letter
- Birthday
- Long distance
- Anniversary (Elegant)
- Vintage (Luxury Vintage)
- Sakura
- Wedding
- Congratulations (Celebration)
- Thank-you/holiday (Minimal; **no Christmas design exists**)
- Custom design (Create Your Own)

## 8. Prices
**$12.99** standard and **$16.99** custom. $4.99–$7.99 are rejected: fees take 20–23%, there is no room for acquisition cost, and it signals a template.

## 9. Unit economics (hypothetical)
- At $12.99: Etsy fees $2.23 (17.2%); contribution before acquisition cost about **$10.00**; break-even CAC about $10.
- At 100 orders/month: about $1,299 revenue (≈ 3,365 GEL) and about $968 contribution (≈ 2,507 GEL) before labor and taxes, with **25 h/month** of manual work.
- Exchange rate: NBG 2.5903 GEL/USD (valid 2026-12-04).
- Model: `data/unit_economics.py`.

## 10. Shop setup materials
`ETSY_SHOP_SETUP.md`:
- name QRSTARR plus 4 fallbacks; title, announcement, About, policies, FAQ;
- 9 message templates;
- shop icon and banners (official logo unchanged);
- the list of information only the owner can provide.

## 11. Assets created (all from the real product, synthetic content)
- 44 raw captures: 8 designs + 3 studio presets × 4 states, WebKit iPhone 13 → `/Users/Shared/qr-starr-marketing-international/etsy/images/raw/`
- 20 listing images at 2000×2000 + shop icon and 2 banners (23 files) → `/Users/Shared/qr-starr-marketing-international/etsy/images/final/`
- 10 Etsy listing videos (15 s, silent, 720×1440) → `/Users/Shared/qr-starr-marketing-international/etsy/videos/`
- 10 vertical social clips (15 s, silent, 1080×1920) → `/Users/Shared/qr-starr-marketing-international/tiktok/`
- 12 Pinterest pins (1000×1500) → `/Users/Shared/qr-starr-marketing-international/pinterest/`

The captures used a temporary, reverted change to the lab page for English demo text and a local dev server (stopped).

## 12. Manual fulfillment workflow
About 15 minutes per order. The steps are verify receipt → record (MFA) → build → preview → activate → upload files. Duplicate-safe through a unique receipt ID. Automate above about 25 h/month. See `MARKETPLACE_ARCHITECTURE.md` §3.

## 13. Automation architecture
- Etsy `order.paid` webhook (HMAC-SHA256, 300 s replay window, 8 retries over about 25 h) → verify with `getShopReceipt` → create the draft.
- Hourly reconciler; Refund Model C for refunds; zero commission; separate reporting; no buyer PII stored.
- File completion stays manual (no documented API).
- See `MARKETPLACE_ARCHITECTURE.md` §4.

## 14. International payments
`INTERNATIONAL_PAYMENTS.md`: what BOG publicly documents vs. our agreement (unknown); a 10-question BOG questionnaire; alternatives are only listed, eligibility unverified.

## 15. Social materials
- `PINTEREST_LAUNCH.md`: profile, 8 boards, keyword clusters, 30 pins, schedule.
- `SOCIAL_CONTENT_PLAN.md`: handles, bios, hashtags, 20 concepts, schedule; no unlicensed music, no fake reactions.

## 16. Legal and tax
`LEGAL_AND_TAX_CHECKLIST.md`: what Etsy handles vs. what stays with QR STARR; questions for the Georgian tax advisor; EU/UK withdrawal, privacy and asset-licence questions for the lawyer.

## 17. Owner actions
`OWNER_ACTIONS.md` (17 items).

## 18. Roadmap

| Phase | Deliverables | Dependencies | Cost (est.) | Risks | Done when |
|---|---|---|---|---|---|
| **1 Validation** (1–3 weeks) | Etsy written answer; BOG answers; prices approved | Owner sends inquiries | $0 | Etsy says no to QR/link → Etsy only for a different product | Written Etsy answer filed; go/no-go decided |
| **2 Marketplace prep** (1–2 weeks after a "yes") | Shop opened (owner), 10 listings entered as drafts, images/videos uploaded, templates ready; marketplace channel built and verified locally, deployed with approval | Phase 1 yes; owner identity/Payoneer; dev 3–5 days | Set-up fee (unknown) + 10 × $0.20 listings + optional domain | Payoneer verification delays; reserves on a new shop | Shop live with 10 listings; `verify:marketplace` green; first test order flow rehearsed |
| **3 First orders** (4–8 weeks) | First 10 paying international customers via organic Etsy + Pinterest | Phase 2 | Organic: $0 ads | Low visibility of a new shop | 10 paid orders, median preview < 24 h, refund rate measured, minutes per order logged |
| **4 Validation and growth** (2–4 months) | 100 paying customers; conversion by listing; first genuine reviews; best categories | Phase 3 | Small ad tests only if contribution > CAC | Fulfillment time | 100 orders; CAC ≤ $6 on tested channels; refund rate < 5%; ≥ 4.8 average reviews |
| **5 Automation** | Webhook/poll integration; more listings; paid acquisition | > 100 orders/month or > 25 h/month | Dev 1–2 weeks; Supabase Pro + host about $32/mo | API limits; policy changes | Fulfillment ≤ 5 min/order; reconciler clean for 30 days |

## 19. Budgets (nothing bought; each item needs approval)

| Budget | Use |
|---|---|
| **0 GEL** | Etsy listings only after a "yes" (≈ $2 for 10 listings, from first sales or a card) + organic Pinterest/IG/TikTok with existing assets |
| **100 GEL** | + `qrstarr.com` defensive registration (price at registrar) + 10 listing renewals |
| **300 GEL** | + Etsy Ads test ≈ 150 GEL over 30 days on the 2 best listings (stop if CAC > $6) |
| **500 GEL** | + Pinterest promoted pin test ≈ 200 GEL to Etsy listings after ≥ 10 organic orders |
| **1,000 GEL** | + TikTok/IG Spark test ≈ 300 GEL on the best organic video; reserve ≈ 200 GEL. Only after contribution per order > CAC is proven |

Paid advertising is **not** assumed to be profitable. Every test has a stop rule.

## 20. Exact local paths
- Docs: `/Users/Shared/qr-gift-platform-international/docs/international/`
  - INTERNATIONAL_LAUNCH_PLAN.md
  - ETSY_ELIGIBILITY_AND_POLICIES.md
  - ETSY_FULFILLMENT_MODELS.md
  - MARKET_RESEARCH.md
  - COMPETITOR_ANALYSIS.md
  - PRODUCT_CATALOG.md
  - ETSY_SHOP_SETUP.md
  - MARKETPLACE_ARCHITECTURE.md
  - INTERNATIONAL_PAYMENTS.md
  - PRICING_AND_UNIT_ECONOMICS.md
  - INTERNATIONAL_SEO.md (includes the website readiness audit)
  - PINTEREST_LAUNCH.md
  - SOCIAL_CONTENT_PLAN.md
  - LEGAL_AND_TAX_CHECKLIST.md
  - OWNER_ACTIONS.md
  - PROGRESS_2026-12-03.md
  - data/ (unit_economics.py, unit_economics_per_order.csv, sales_scenarios.csv, competitors.csv)
- Assets: `/Users/Shared/qr-gift-platform-international//Users/Shared/qr-starr-marketing-international/` (etsy/{listings,images/raw,images/final,videos}, pinterest, tiktok, instagram, which is empty because Reels reuse the tiktok clips)

## 21. Remaining blockers
1. Etsy's answer on the QR code or link in the deliverable (and on Model B).
2. Etsy set-up fee amount, payment-account currency, VAT on made-to-order digital orders, Messages attachment types.
3. BOG foreign-card terms (only for direct sales).
4. Legal wording for EU/UK withdrawal on digital content; tax treatment of Etsy income.
5. The marketplace channel is not built. Fulfilling Etsy orders without it would mean faking a BOG payment, which is rejected.
6. Background-image licences for commercial use in sold greetings (to confirm).

## 22. Recommended next execution prompt (after Etsy says yes)
> "Etsy confirmed in writing that a QR code/link to the purchased greeting inside a made-to-order digital download is allowed (answer attached). In worktree /Users/Shared/qr-gift-platform-international, implement the marketplace channel exactly as in docs/international/MARKETPLACE_ARCHITECTURE.md §2–3: migration 0034 (MARKETPLACE channel, marketplace_orders with unique receipt IDs, VERIFIED-only activation, 0 commission), SECURITY DEFINER functions, admin 'Marketplace orders' page with MFA-gated verify and activate, channel render flag hiding the sender banner, a neutral link-only ending text (owner-approved copy), reporting row, and `npm run verify:marketplace`. Rehearse on a local DB. Do not touch payment logic, prices, flags or production; no deploy without approval."
