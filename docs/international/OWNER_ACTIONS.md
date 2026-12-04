# Owner actions (only what needs you) — updated 2026-12-04

Never paste passwords, one-time codes, ID numbers or card details into chat. Enter them directly on Etsy, Payoneer, BOG or Google.

## Done (approved 2026-12-03)
- [x] International launch strategy approved.
- [x] Launch prices: $12.99 standard, $16.99 custom (test prices, subject to market validation).
- [x] Marketplace module built (flag off) — the former "3–5 day task".
- [x] Ending text for link-only gifts written (KA+EN) — please read it in review (item 3).

## Review and approve (before anything is deployed)
1. [ ] Review the worktree changes (`IMPLEMENTATION_2026-12-04.md`); ask for a local preview if you want to click through `/en`, `/en/digital-greetings` and Admin → Marketplace.
2. [ ] Approve **commit + push** of `feat/international-marketplace`.
3. [ ] Read the new card-vs-link texts, e.g. EN "Open this link again whenever you'd like to read it." / KA „როცა მოგინდება, ეს ბმული ისევ გახსენი — წერილი ისევ გაიხსნება.“
4. [ ] Approve the **deploy** (SEO + wording + landing code with flags off; migration 0034 inert). Rollback: previous Render deploy + `rollback-0034.sql`.
5. [ ] Approve opting out of Etsy Offsite Ads while under $10k/yr; approve listing placeholders (cancellation window, preview turnaround, change rounds).

## Send (from your own accounts; texts are final)
6. [ ] **Etsy policy inquiry**: `ready-to-send/ETSY_POLICY_INQUIRY_EN.md`. Wait for the written answer before opening the shop.
7. [ ] **BOG international questionnaire**: `ready-to-send/BOG_INTERNATIONAL_QUESTIONNAIRE_KA.md`, in the existing e-commerce thread (no new application).
8. [ ] Tax advisor and lawyer questions (`LEGAL_AND_TAX_CHECKLIST.md` B and C).

## After the answers (you only)
9. [ ] Etsy yes → create the seller account, shop name, Payoneer, identity verification, tax form, set-up fee (you accept the terms yourself). Then we enable `MARKETPLACE_ORDERS_ENABLED=1` **and** `MARKETPLACE_ETSY_ENABLED=1` (since 0037 every channel has its own flag; see `marketplaces/MULTI_MARKETPLACE_ADMIN.md`).
10. [ ] BOG yes → run one small real foreign-card payment (and refund, once refunds are approved). Then decide on `INTERNATIONAL_LANDING_ENABLED=1` and opening checkout.
11. [ ] Google Search Console: verify qrapp.ge and submit `https://qrapp.ge/sitemap.xml` (after deploy).
12. [ ] Create Instagram / TikTok / Pinterest business accounts when a destination is live; publish from `/Users/Shared/qr-starr-marketing-international/` (nothing is published yet).

## Content only you can provide
13. [ ] Optional seller introduction (first name or photo) for Etsy About.
14. [ ] Short phone/desk footage for social concepts 16–17 (printed card, studio). No faces needed.
15. [ ] Product decision: keep red rose petals in the opening of non-romantic designs, or give them a neutral opening (`MARKETING_ASSET_REVIEW.md`).

Not bought, not opened, not sent: no domain, no subscription, no paid service, no Etsy shop, no listing, no message.
