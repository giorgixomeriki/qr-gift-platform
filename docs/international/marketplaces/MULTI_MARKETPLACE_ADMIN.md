# Multi-marketplace admin (migration 0037)

Status 2026-12-04: **implemented on `feat/multi-marketplace` (local, not deployed).
Every channel is OFF.** No account was registered, no listing published, and no
payment setting was changed.

One Marketplace Admin (`/admin/marketplace`) now handles five independent sales
channels: **Etsy, Fiverr, Gumroad, Payhip and Manual** (paid outside every
marketplace and outside the qrapp.ge checkout, recorded by hand). Etsy works
exactly as before. The other channels reuse the same flow, status machine and
safeguards.

## 1. Deploy order (migration numbering)

| Migration | What | Branch |
|---|---|---|
| 0034, 0035 | Etsy marketplace orders, no DELETE | in production |
| **0036** | legal text versions (reserved, owner approval pending) | `feat/legal-versioning` 831c3f6 |
| **0037** | this change | `feat/multi-marketplace`, built **on top of** 831c3f6 |

The journal `when` value for 0037 (1796371200000) is later than 0036's, so
drizzle always applies 0036 first. **Do not deploy 0037 without 0036.** Drizzle
skips a migration whose `when` is older than the last one applied, so 0037 must
go out with 0036 or after it. The next free number after this branch is **0038**.

Production `marketplace_orders` has 0 rows (the module has been off since 0034).
0037 was also tested over existing Etsy rows (section 8).

## 2. Feature flags: two levels, all unset

| Variable | Effect |
|---|---|
| `MARKETPLACE_ORDERS_ENABLED=1` | Module: page, navigation item, card route. While off: 404, every action refuses. |
| `MARKETPLACE_ETSY_ENABLED=1` | Etsy can record, verify, open the editor and activate |
| `MARKETPLACE_FIVERR_ENABLED=1` | same for Fiverr |
| `MARKETPLACE_GUMROAD_ENABLED=1` | same for Gumroad |
| `MARKETPLACE_PAYHIP_ENABLED=1` | same for Payhip |
| `MARKETPLACE_MANUAL_ENABLED=1` | same for manual orders |

- A channel flag does nothing without the module flag.
- **Breaking for the Etsy runbook:** turning Etsy on now needs **both**
  `MARKETPLACE_ORDERS_ENABLED=1` and `MARKETPLACE_ETSY_ENABLED=1`. OWNER_ACTIONS
  and IMPLEMENTATION_2026-12-04 are updated.
- Switching a channel **off** pauses only new work (record, verify, editor,
  activate). Delivery downloads, fees, cancel and refund still work, so buyers
  who already paid are never stranded.
- Switch a channel on only after the platform has confirmed in writing that the
  product and the delivery method are allowed, and the owner has approved.

## 3. Order reference formats (application + database)

The same rule is enforced twice: in `src/lib/marketplace/platforms.ts` (friendly
error) and in the `marketplace_orders_external_ref_format` CHECK (cannot be
bypassed). Test M1k checks that the two agree.

| Channel | Pattern (after normalization) | Normalization | Second id |
|---|---|---|---|
| Etsy | `^[0-9]{1,20}$` (receipt) | trim | optional digits transaction id |
| Fiverr | `^FO[A-Z0-9]{6,24}$` | trim, drop leading `#`, upper-case | — |
| Gumroad | `^[A-Za-z0-9_-]{6,40}={0,2}$` (sale id) | trim (case kept) | — |
| Payhip | `^[A-Za-z0-9_-]{4,40}$` (transaction id) | trim (case kept) | — |
| Manual | `^MAN-[A-Z0-9][A-Z0-9-]{2,27}$` (own reference) | trim, upper-case | — |

**Provisional:** the Fiverr, Gumroad and Payhip patterns come from those
platforms' public pages. Each must be confirmed against that channel's first
real order before the channel is switched on. Widening a pattern later is a
small migration (0038+) that replaces the CHECK.

## 4. What is stored per order (no personal data)

`marketplace`, `external_order_id`, `external_transaction_id` (Etsy),
`listing_ref`, `product_kind`, `currency`, `gross_amount_minor`,
**`marketplace_fee_minor`** (new), `refunded_amount_minor`, `status`,
`verification_method` / `verified_by` / `verified_at` /
`verification_evidence`, `qr_code_id`, `closing_reason` and timestamps.

**Fees**
- Optional when recording; can be added once later.
- Never above the gross; immutable once set; not settable on a cancelled or
  refunded order.
- MFA-gated and audited (`MARKETPLACE_FEE_RECORDED`).

**Verification evidence**
- Allowed keys only: `receipt_paid`, `receipt_status`, `amount_matches`,
  `currency_matches`, `fee_checked`, `checked_in`, `payment_method`.
- Allowed values only:
  - `checked_in` ∈ SELLER_PANEL / MARKETPLACE_EMAIL / BANK_STATEMENT / PAYMENT_PROVIDER / WEBHOOK
  - `payment_method` ∈ MARKETPLACE / BANK_TRANSFER / PAYMENT_LINK / CASH / OTHER
- No names, e-mails, addresses or messages can be stored there; the CHECK refuses them.

**Per-channel checks at verification**
- Where payment may be checked:
  - Etsy and Fiverr: seller panel or order e-mail.
  - Payhip: also the payment provider.
  - Manual: bank statement or payment provider.
- A **manual** order must state how it was paid. A marketplace order is always
  `MARKETPLACE`. The trigger enforces both, even for direct SQL.
- A manual order is never a qrapp.ge (BOG) checkout payment. Those are normal
  orders. The UI says so on the form.

## 5. Duplicate protection

- **Orders:** unique `(marketplace, lower(external_order_id),
  lower(coalesce(external_transaction_id,'')))`. The same purchase pasted in
  another case is refused. The same id on a *different* channel is a different
  order. The Etsy receipt + transaction-line rule from 0034 is unchanged.
- **Greeting activation:** unchanged from 0034. One QR per order (`qr_code_id
  unique`, immutable once set). Activation happens only through
  `app_activate_marketplace_order`, which is idempotent. A second call is a no-op
  (test M8, all channels).

## 6. What did not change

- **MFA:** every mutating action is `requireAdmin(…, { financial: true })`,
  including the new fee action. The MFA pause does not apply.
- **Audit:** every step writes an audit entry with the acting admin.
- **RLS:** admin-only. The anon and authenticated roles cannot read the table or
  the new column.
- **BOG isolation:** `trg_orders_not_marketplace` still refuses any bank order for
  a MARKETPLACE QR. The test suite proves, for every channel, that checkout is
  refused and that **0 orders / 0 payments** are created anywhere during the
  whole suite.
- **Refund Model C:** a full refund suspends the greeting; a partial refund keeps
  it. No content is deleted.
- **Reporting separation:** the GEL channel metrics and admin card metrics are
  unchanged.

## 7. Reporting

- **Totals per channel and currency:** orders, open, activated, cancelled,
  refunded, gross, refunds, fees, net, and median hours from verification to
  delivery.
  - net = gross − refunds − fees.
  - Cancelled orders are excluded from gross.
  - Orders without a recorded fee are counted and flagged, so net is never shown
    as complete when it is not.
- **Monthly** (Tbilisi calendar months, last 6): orders, gross, refunds, fees and
  net per channel and currency.
- Currencies are never summed together.
- The order list can be filtered by channel.

## 8. Verification (local, 2026-12-04)

Setup:
- Reused stack: `qrbogrel`, database only plus Auth.
- Scratch database `qr_mm_verify`: all 38 migrations (0000–0037) applied, then
  dropped.
- The stack's own database was not migrated (still 36). The stack was stopped
  afterwards.

| Check | Result |
|---|---|
| `verify:marketplace` (A–L unchanged + new M: 56 checks) | **115 / 0** |
| …again after rollback → re-apply 0037 over an existing verified Etsy row | **115 / 0** |
| `verify:refund-model-c` | 26 / 0 |
| `verify:payment-integrity` | 45 / 0 |
| `verify:legal-versions` (0036 with 0037 on top) | 20 / 0 |
| `verify:admin-mfa` (incl. 13g card route order) | 127 / 0 |
| `rollback-0037.sql` with non-Etsy data | refused, nothing changed |
| `rollback-0037.sql` with Etsy-only data | OK, Etsy row kept, ledger 37 |
| `tsc --noEmit`, ESLint on changed files, `next build` | clean |
| Full E2E | **not run** (as instructed) |

`verify:data-api-lockdown` needs PostgREST on the migrated database. It was
covered here by SQL grant checks instead (no anon/authenticated access to the
table or the fee column). Run it on staging before release.

## 9. Webhooks: design only, nothing enabled

No route exists (test M6d checks this). The reserved verification methods
`ETSY_API`, `GUMROAD_PING` and `PAYHIP_WEBHOOK` are allowed by the CHECK only for
their own channel, and **the trigger still refuses every non-manual method from
the app role**. A webhook therefore cannot verify anything until a future,
separately reviewed migration adds a dedicated function.

Future design (migration 0038+, each step owner-approved):

1. **Routes and flags**
   - Route: `POST /api/webhooks/marketplace/[channel]`.
   - Separate flags per channel: `MARKETPLACE_GUMROAD_WEBHOOK_ENABLED`,
     `MARKETPLACE_PAYHIP_WEBHOOK_ENABLED`. Off means 404.
   - Requires the channel's order flag as well.
2. **Authenticity, per platform.** Confirm each against the platform's docs at
   implementation time.
   - **Gumroad Ping:** form-encoded POST that we have not seen signed. Use a
     secret path token, then **re-fetch the sale from the Gumroad API**
     server-side and trust only that response.
   - **Payhip:** `paid` event with a signature field derived from the API key.
     Compare it in constant time, then still check amount and currency.
   - **Etsy:** no push webhooks for receipts. Use an optional, read-only Open API
     v3 poll (OAuth) → `ETSY_API`.
   - **Fiverr:** no public seller order API. **Manual only.**
3. **Idempotency.** A `marketplace_webhook_events` table with
   `unique (channel, event_id)` and a payload hash. Buyer e-mail, names and
   messages are **not stored**. Replays are no-ops. Reject events older than
   24 h.
4. **Effect, bounded**
   - A webhook may at most create a `RECORDED` order, or move it to `VERIFIED`
     through a new SECURITY DEFINER function, e.g.
     `app_verify_marketplace_order_external(order, method, amount, currency)`.
     The function checks that the method belongs to the channel and that amount
     and currency match the stored order.
   - **A webhook never creates a QR, never activates and never refunds.** An
     admin with MFA still does those.
   - Refund events only raise an alert for the admin to record.
5. **Observability.** Rate limit, structured audit `MARKETPLACE_WEBHOOK_*`
   entries, and alerts through the existing payment-alert hook.
6. **Tests before enabling.** Bad signature, replay, wrong currency, wrong
   amount, unknown sale, disabled flag, and payloads containing personal data
   (must be dropped).

## 10. Files

- `src/db/migrations/0037_multi_marketplace.sql`, journal entry 37
- `src/lib/marketplace/platforms.ts` (new): channel specs, formats, normalization
- `src/lib/marketplace/flag.ts`: module + per-channel flags
- `src/lib/marketplace/service.ts`: per-channel schema, fee, evidence, summary,
  monthly, filter
- `src/lib/marketplace/actions.ts`: channel gating, fee action
- `src/app/(admin)/admin/marketplace/page.tsx`, `[id]/page.tsx`: channel select,
  formats, fee, filter, reports
- `src/db/schema/marketplace.ts`, `src/messages/{en,ka}.json`
- `scripts/verify-marketplace.ts` (section M)
- `docs/international/rollback-0037.sql`

**Rollback**
- Database: `docs/international/rollback-0037.sql`. It refuses while any
  non-Etsy row, fee or 0037 evidence exists.
- App: redeploy the previous commit. If no channel flag was ever set, nothing
  user-visible changes.

## 11. Open owner decisions

1. Approve the provisional Fiverr, Gumroad and Payhip reference formats, or wait
   for each channel's first real order.
2. Release order: 0036 (legal) first, then 0037. They can ship in the same
   deploy.
3. Per channel, after written platform approval: which `MARKETPLACE_*_ENABLED`
   to set.
4. Whether to build the webhook phase (section 9) at all. Manual verification
   covers every channel today.
