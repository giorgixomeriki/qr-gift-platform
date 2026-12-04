# International phase 2: implementation record (2026-12-03/04)

Worktree `/Users/Shared/qr-gift-platform-international`, branch `feat/international-marketplace` (from production `8a66dc9`). **Uncommitted, not pushed, not deployed.** Commit, push and deploy each need owner approval.

## 1. What was built
| # | Item | Files (main) | Default state |
|---|---|---|---|
| 1 | Language URLs: Georgian unprefixed, English `/en/...`; `/ka/...` → 308; English-only pages redirect; a visitor who chose English is sent (307) to `/en` on plain page views; server actions never redirected; `/g`, `/gift/{token}`, editor, dashboards unchanged | `src/lib/i18n/routing.ts`, `src/middleware.ts`, `src/lib/i18n/request.ts`, `locale-switcher.tsx` | **Live on deploy** (no flag) |
| 1 | Canonical, hreflang (ka/en/x-default), robots per page; `sitemap.xml`; `robots.txt` (private areas disallowed; review deployments disallow all and have an empty sitemap) | `src/lib/site/seo.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `document-page.tsx`, `app/page.tsx`, `(online)/gift/page.tsx` | Live on deploy |
| 2 | Open Graph / Twitter cards; sharing images per language + landing image | `public/og/*.jpg` | Live on deploy |
| 3 | Card vs link wording: 9 channel-aware texts (KA+EN), e.g. ending "Open this link again…" instead of "Scan the card again…" for online gifts | `gift-channel.tsx`, 7 greeting components, `messages/*.json` | Live on deploy (only affects DIRECT_ONLINE / MARKETPLACE greetings) |
| 4 | English landing `/en/digital-greetings` (hero, 3 steps, 8 designs, contents, distance, GEL price note, FAQ, CTA → `/en/gift`) | `(online)/digital-greetings/page.tsx`, `src/lib/site/intl-landing.ts`, `intl-landing.css` | **404** unless `ONLINE_GIFT_ENABLED=1` **and** `INTERNATIONAL_LANDING_ENABLED=1` |
| 6 | Marketplace orders: migration 0034, admin list + detail pages, card PDF route, verify script | `src/db/migrations/0034_marketplace_orders.sql`, `src/lib/marketplace/*`, `src/app/(admin)/admin/marketplace/*`, `src/app/api/admin/marketplace/[id]/card/route.ts`, `scripts/verify-marketplace.ts` | **Off** (`MARKETPLACE_ORDERS_ENABLED` unset → 404, no nav item). Migration is inert until used |

### Marketplace safeguards (6)
- Record → **verify** (admin attests "paid" and "amount matches"; the DB records the verifying admin as the signed-in admin, method ADMIN_MANUAL — nobody can verify in another admin's name or claim an Etsy-API check; verification is immutable afterwards) → open editor (mints a MARKETPLACE QR) → preview sent → **activate** (confirmation checkbox; needs a message) → fulfilled. Cancel and refund (full/partial) with required reasons.
- Duplicate prevention: unique `(marketplace, external_order_id, transaction_id)`; idempotent QR mint and activation.
- Immutability and status flow enforced by a DB trigger; app role cannot set QR / IN_PROGRESS / ACTIVATED directly (only SECURITY DEFINER functions that require an admin).
- A MARKETPLACE QR can never get a bank `orders` row (DB trigger), so it never reaches BOG checkout. No `orders`, `payments` or ledger rows are written; GEL reports unaffected.
- Every action: feature flag + admin + **real second factor** (`financial: true`, the MFA pause does not apply) + `audit_logs` history shown on the page.
- Full refund suspends the greeting through the existing Refund Model C function.
- Rollback: `docs/international/rollback-0034.sql` (enum value stays; harmless).

## 2. Environment flags
| Variable | Meaning | Production now |
|---|---|---|
| `INTERNATIONAL_LANDING_ENABLED=1` | Shows and indexes `/en/digital-greetings` (also needs `ONLINE_GIFT_ENABLED=1`) | unset |
| `ETSY_SHOP_URL` | Optional https etsy.com link on the landing; only after the shop exists | unset |
| `MARKETPLACE_ORDERS_ENABLED=1` | Admin → Marketplace orders | unset; enable only after Etsy's written answer |
| `MARKETPLACE_ETSY_ENABLED=1` (+ `_FIVERR_`, `_GUMROAD_`, `_PAYHIP_`, `_MANUAL_`) | Per-channel switch, added by 0037 (`marketplaces/MULTI_MARKETPLACE_ADMIN.md`) | all unset; each needs the module flag too |
No payment, refund, price, commission, auth or consent setting is touched.

## 3. Verification (local, isolated DB `qr_marketplace_verify` on the shared local stack; to be dropped when the stack runs again)
- `tsc --noEmit` clean; ESLint clean on all changed files; `next build` OK.
- `verify:marketplace` **58/58**; regressions 0 failed: online-gift 40, refund-model-c 26, commercial-invariants 19, site-content 65, payment-integrity 45, reconciliation 48, chargebacks 22, greeting-availability 14, inventory-consistency 14, partner-attribution 59, pilot-protections 39, qr-handover 123, checkout-legal-guard 34, templates, custom-design.
- `verify:scheduled-reveal` not run: needs real storage (environment limit, unrelated to this change).
- Production server smoke over HTTP: `/`, `/en`, `/about`, `/en/about` (correct `<html lang>`), `/ka/about` → 308, `/digital-greetings` → 308 `/en/…`, `/en/g/x` 404, cookie-en → 307 `/en/pricing`, robots, sitemap, canonical/hreflang/OG tags; landing screenshots desktop + iPhone (WebKit).
- A bug found and fixed during the smoke test: Next runs middleware again for a rewrite target, which made `/en/*` render Georgian and `/en/digital-greetings` loop. Fixed by keeping the language resolved in the first pass.
- **Not run:** admin marketplace pages in a browser (need a signed-in admin with a real second factor); full E2E suite. Both belong in the owner review before deploy.

## 4. Release order (proposal)
1. Owner reviews this worktree (preview on request) → approve commit + push.
2. Release R1 (SEO + wording + landing code, flags off): deploy; no migration needed for R1 if 0034 is split out, otherwise 0034 is applied too (inert).
3. Search Console: submit `https://qrapp.ge/sitemap.xml` (owner account).
4. After Etsy's written yes: `MARKETPLACE_ORDERS_ENABLED=1` + `MARKETPLACE_ETSY_ENABLED=1` (0037), one internal test order with a fake receipt **on staging only**.
5. After BOG confirms foreign cards + checkout opens: `INTERNATIONAL_LANDING_ENABLED=1`.
