# Marketplace channel architecture

> **Implemented 2026-12-03/04 (flag off, uncommitted):** see `IMPLEMENTATION_2026-12-04.md`. The sections below are the original design; the build follows it, with these differences: verification stores attestation keys `receipt_paid`/`amount_matches` only; refunds are records of marketplace refunds (no money moves here); card PDF downloads are admin-only and audited.

Date 2026-12-03 · Base: production 8a66dc9 (online gifts 1eeef37, migration 0033, next migration **0034**).
Status: **proposal**. No code, schema or production change was made. Nothing here should be built until Etsy confirms Model A (`ETSY_FULFILLMENT_MODELS.md`) and the owner approves.

## 1. What exists today (inspected)

| Piece | Where | Relevance |
|---|---|---|
| QR channel enum `PHYSICAL_PARTNER` / `DIRECT_ONLINE` on `qr_batches`, `qr_codes` | `src/db/schema/enums.ts`, migration 0033 | Add a third value for marketplace gifts |
| House partner `qr-starr-online` (`is_direct_online`, CHECK 0% commission, no logins or handovers) | 0033 | Marketplace gifts reuse 0% commission |
| `app_create_direct_online_qr(token)` SECURITY DEFINER, app_runtime only, global cap 500/h | 0033 | Pattern for minting a marketplace QR |
| Greeting lifecycle DRAFT → ACTIVE only from a PAID order | `orders` (`order_status`), `lib/payments/service.ts` `activatePaidOrder` | Activation invariant must stay |
| `payments.provider` is free text (validated in `lib/payments/types.ts`) | `src/db/schema/payments.ts` | A marketplace confirmation is **not** a card payment; use its own table, not a fake BOG row |
| Refund Model C: REFUNDED and no PAID order → greeting suspended (`app_greeting_refund_suspended`) | migration 0029 | Etsy refunds map onto it |
| Online delivery (QR PNG 2048, SVG, A5 PDF KA/EN) gated by sender cookie + ACTIVE | `lib/online-gift/delivery.ts`, `download.ts`, `card-pdf.ts` | Reused to produce the Etsy files |
| Admin "Sales channels" panel, physical figures exclude online | `lib/dashboard/*` | Add a marketplace row |
| Audit log | `src/db/schema/audit-log.ts` | Every marketplace action is logged |
| Admin MFA pause until 2026-12-10T20:00Z blocks financial actions | env (memory: admin-mfa-pause) | Marketplace activation counts as a financial action and must require MFA |

## 2. Target design (minimal)

### 2.1 Data (proposed migration 0034_marketplace_orders, additive)
- `qr_channel` += `MARKETPLACE`.
- House partner reuse: marketplace QRs belong to `qr-starr-online` (0% commission). Alternative: a separate `qr-starr-etsy` house partner, if reporting must be split at the partner level (owner choice; the channel column already separates it).
- New table `marketplace_orders`:
  - `id` uuid PK
  - `marketplace` text CHECK in ('ETSY')
  - `external_order_id` text: Etsy receipt_id
  - **UNIQUE (marketplace, external_order_id)**: prevents duplicate fulfillment
  - `external_transaction_id` text NULL: one receipt can hold several transactions
  - **UNIQUE (marketplace, external_order_id, coalesce(external_transaction_id,''))**
  - `listing_ref` text; `currency` text; `gross_amount_minor` int (from the receipt, never from the buyer)
  - `status` enum `marketplace_order_status`: RECEIVED → VERIFIED → IN_PROGRESS → PREVIEW_SENT → APPROVED → FULFILLED; side states CANCELED, REFUNDED, PARTIALLY_REFUNDED
  - `verification_method` ('ADMIN_MANUAL' | 'ETSY_API'); `verified_by` (admin user id) NULL; `verified_at`; `verification_evidence` jsonb: receipt status, is_paid, grandtotal. **No buyer name, email or address.**
  - `greeting_id` uuid UNIQUE NULL → one marketplace order → at most one greeting
  - `qr_code_id` uuid UNIQUE NULL
  - `order_id` uuid UNIQUE NULL → the internal `orders` row
  - `created_at`, `updated_at`, `fulfilled_at`, `refunded_at`
- `orders` gains a nullable `marketplace_order_id` FK (or uses the same 1:1 link). The internal order is created with `partner_commission_minor = 0` and the platform share = gross. No `payments` row is created. Instead, a CHECK or trigger allows `orders.status = PAID` either from a SUCCEEDED payment (existing path) **or** from a VERIFIED `marketplace_orders` row. This keeps "only a verified source activates a greeting" without pretending BOG was paid.
- Ledger: one `COMMISSION_EARNED` 0 row on the house partner, as for online gifts. Marketplace revenue is reported from `marketplace_orders`, in USD minor units, never mixed into GEL totals.

### 2.2 Security rules
1. **Never activate on a receipt number the customer gives.** Activation needs `status = VERIFIED`, set only by (a) an admin with MFA who checked the paid receipt in Etsy Shop Manager, or (b) the server after `GET getShopReceipt` returns `status`/`is_paid` = paid for **our** shop_id.
2. The sender editor link (edit-token) is only for the seller in Model A. In Model B (if Etsy ever allows it), a one-time claim token per marketplace order is delivered only through Etsy and bound to the receipt, with an expiry, a single use, and a rate limit.
3. The recipient link (`/g/{public_token}`) stays separate from the edit link, as today. Neither page shows prices or links to checkout for marketplace greetings. This is a channel-specific render flag; hide the online-gift sender banner for MARKETPLACE QRs.
4. All writes go through SECURITY DEFINER functions granted to `app_runtime` only, following the 0033 pattern. No Supabase Data API exposure (see data-api-lockdown).
5. Audit log entries: `MARKETPLACE_ORDER_RECORDED`, `_VERIFIED`, `_GREETING_CREATED`, `_PREVIEW_SENT`, `_ACTIVATED`, `_FULFILLED`, `_CANCELED`, `_REFUNDED`, each with actor and reason.

### 2.3 Refunds and cancellations
- Before activation: CANCELED, and the draft greeting is never activated.
- After activation, a full Etsy refund → `marketplace_orders.status = REFUNDED` and `orders.status = REFUNDED` → **Refund Model C suspends the greeting** (no new suspension logic).
- Partial refund (e.g. goodwill): `PARTIALLY_REFUNDED` and the greeting stays ACTIVE, consistent with Model C.
- Chargebacks are handled by Etsy (Payments Policy §5C). The admin mirrors the outcome manually.

### 2.4 Reporting
The admin "Sales channels" panel gets an **Etsy** row: orders by status, gross USD, refunds, average fulfillment time (verified_at → fulfilled_at), and greetings opened (existing analytics). Physical and DIRECT_ONLINE figures are unchanged.

## 3. Manual fulfillment MVP (Phase 3)

Only if Etsy confirms Model A.

**Engineering needed (estimate 3–5 developer days + review):** migration 0034, two SECURITY DEFINER functions (`app_record_marketplace_order`, `app_activate_marketplace_order`), an admin page "Marketplace orders" (record → open editor → mark preview sent → activate → download files), a channel render flag, and the verify script `verify:marketplace` (duplicates, unverified activation refused, refund → suspension, 0 commission, reporting separation). Everything else is reused.

**Without this code, do not fulfill Etsy orders.** The workaround of paying the BOG checkout with your own card would misstate revenue and needs checkout to be open. Rejected.

**Per-order procedure (seller):**

| Step | Action | Time (est.) |
|---|---|---|
| 1 | Etsy notifies the new order. In Shop Manager confirm it is **paid** and not flagged | 1 min |
| 2 | Admin → Marketplace orders → record receipt ID + listing + amount (copied from Shop Manager) → **Verify** (MFA) | 1 min |
| 3 | Send the order-confirmation template in Etsy Messages (asks for photos) | 1 min |
| 4 | Open the editor for the new draft: design, message, signature, photos, reveal date | 5–7 min |
| 5 | Record a preview (screen recording or screenshots) and send it in Etsy Messages → PREVIEW_SENT | 3 min |
| 6 | On approval → **Activate** (MFA) → download PDF card + PNG + "How to open" PDF | 1 min |
| 7 | Etsy → Complete order → upload the 3 files (≤ 20 MB each) → FULFILLED | 2 min |
| | **Total** | **about 15 min** (plus waiting for buyer replies) |

Duplicate protection: the UNIQUE receipt ID rejects a second record, and activation is idempotent (a second call reports "already active").
Support: templates in `ETSY_SHOP_SETUP.md` §8. Target first reply within 24 h.

**Automation threshold:** automate when **either** fulfillment exceeds about **25 hours/month (about 100 orders/month at 15 min)**, **or** median time to preview exceeds 24 h. Below that, manual work is cheaper than building and maintaining the integration.

## 4. Automated flow (Phase 5, only if justified and permitted)

```
Etsy ──order.paid webhook──▶ /api/webhooks/marketplace/etsy
   1. verify signature: HMAC-SHA256(base64-decoded whsec secret, "{webhook-id}.{webhook-timestamp}.{raw body}")
   2. reject |now - webhook-timestamp| > 300 s (replay); store webhook-id (UNIQUE) → duplicates ignored
   3. enqueue job (idempotency key = receipt_id); 200 OK fast
worker ──GET getShopReceipt (OAuth, transactions_r)──▶ Etsy
   4. check shop_id = ours, status/is_paid = paid, grandtotal; read the personalization from transactions
   5. app_record_marketplace_order(...) VERIFIED (method ETSY_API) → create draft greeting from the personalization
   6. notify seller to review → preview → approval → activate (still human in Model A)
order.canceled webhook → CANCELED, or REFUNDED → Model C suspension
reconciler (cron, hourly): getShopReceipts(min_last_modified) → find missed webhooks, refunds and cancellations
```
- **Retries:** Etsy retries 8 times over about 25 h. The handler is idempotent (webhook-id + receipt_id uniqueness).
- **Tokens:** OAuth 2.0 PKCE; access token 1 h, refresh 90 days. Store the refresh token encrypted, server-only, rotate on every refresh, alert at 75 days if unused.
- **Rate limits:** per-app QPS/QPD shown in the developer portal; back off on 429 `retry-after`.
- **Monitoring:** alert on signature failures, webhook gaps (reconciler finds receipts never seen), verification failures, orders VERIFIED > 24 h without PREVIEW_SENT, and refresh-token age. Reuse the existing reconcile-heartbeat and alert pattern (`lib/payments/reconcile-alerts.ts`).
- **Limits:**
  - There is no documented API to *complete* a made-to-order digital order with files. File delivery stays manual (Complete order) unless Etsy documents one.
  - `createReceiptShipment` is restricted.
- **App type:** a **Seller App** (own shop, approved in minutes) is enough. Commercial access is not needed. Not verified: whether Seller Apps can subscribe to webhooks (docs mention the "commercial app" portal). If they cannot, poll `getShopReceipts` every 5–10 min instead.
- **Privacy:** store only receipt_id, transaction_id, listing_id, amounts and status. Do not store buyer name, email or address. The personalization text becomes greeting content under the existing privacy model. API Terms caching clauses (etsy.com/legal/api) could not be read and must be reviewed before building.

**Do not create Etsy API credentials or request permissions without owner approval.**
