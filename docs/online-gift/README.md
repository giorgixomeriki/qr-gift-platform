# Direct online digital gifts — implementation report

Branch `feat/online-digital-gift` (worktree `/Users/Shared/qr-gift-platform-online-gift`), from live `d4b38f7`.
Deployment status: see the release notes in the commit log and the owner report.

## Design (minimum change)
An online gift is an ordinary QR identity minted on demand, so the whole existing pipeline is reused unchanged:
start/claim → edit-token cookie → wizard (9 themes, Create Your Own, media, music, Scheduled Reveal, preview) →
consent → BOG checkout → webhook/reconciliation activation → `/g/{token}` recipient renderer → Refund Model C.

| Piece | Where |
|---|---|
| Channel enum `PHYSICAL_PARTNER` / `DIRECT_ONLINE` on `qr_batches`, `qr_codes` (default physical) | `migrations/0033` |
| One house partner `qr-starr-online` (`is_direct_online`): CHECK 0 % commission, no logins, no handovers, flag migration-only | `migrations/0033` |
| `app_create_direct_online_qr(token)` (SECURITY DEFINER, app_runtime only, global cap 500/h) | `migrations/0033` |
| Creation: `/gift` (POST form only), resume-existing-draft, per-IP 6/h + 20/day fail-closed | `lib/online-gift/actions.ts` |
| Delivery `/gift/{token}`: QR, link, copy, native share, PNG 2048 px, SVG, A5 PDF card KA/EN | `app/(online)/gift/**` |
| Gate: online QR + sender's edit-token cookie + DB state ACTIVE (only verified payment sets it) | `lib/online-gift/delivery.ts` |
| Checkout → delivery screen once server says PAID (`paidHref`; physical cards unchanged) | `components/greeting/checkout-flow.ts` |
| Admin: physical figures exclude online; new “Sales channels” panel (orders + ledger + completed refunds) | `lib/dashboard/*`, admin dashboard |
| Kill switch `ONLINE_GIFT_ENABLED=1` (default off: no home button, `/gift` 404). Bought gifts stay deliverable. | `lib/online-gift/flag.ts` |

Payment code, webhook, reconciliation, consent, refunds, scheduled jobs: **untouched**. Online orders snapshot
commission 0 and get a 0 `COMMISSION_EARNED` ledger row on the house row — no store is ever credited.
Price = configured retail price (platform default row); no separate online price.

## Verification
- `npm run verify:online-gift` 40/40 (house row, minting, channel triggers, handover refusal, unpaid inaccessible,
  verified-confirmation activation, idempotent replay, 0 commission, wrong amount refused, Model C, reporting
  separation, PNG/SVG/PDF decode to the recipient URL).
- Existing suites on the migrated DB: commercial 19, payment-integrity 45, payment-release 52, partner-attribution 59,
  qr-handover 123, inventory-consistency 14, scheduled-reveal 84, data-api-lockdown 47, checkout-legal-guard 34,
  rate-limiting 8, reconciliation 48, phase5 41, chargebacks 22, refund-model-c 26, site-content 65 — all pass.
- `tsc`, `eslint` (changed files), `next build` OK; `/g/[token]` first-load JS unchanged (122 kB).
- Browser smoke (WebKit iPhone 13): home entry → `/gift` → draft → pending screen → stranger sees "being prepared" →
  resume same draft → verified payment → bank-return redirect to delivery → 4 downloads 200 (`private, no-store`),
  stranger 404 on all → stranger delivery = no access → recipient envelope → sender banner link.
- Printed card QR decodes from a 72 dpi raster.

## Deploy plan (needs owner approval at each step)
1. Backup prod; apply 0033 (additive; rehearsed on a fresh DB; rollback rehearsed).
2. Deploy code with `ONLINE_GIFT_ENABLED` unset → no visible change.
3. Set `ONLINE_GIFT_ENABLED=1` when approved. Payment still follows `CHECKOUT_ENABLED` (unchanged).

Rollback: unset the flag (UI) / suspend house partner (DB stop) / redeploy previous release (0033 is compatible).
`rollback-0033.sql` only if no online QR exists — it refuses otherwise.

## Open items
- International cards: same BOG flow; acceptance depends on the merchant agreement (not verifiable locally).
- Abandoned online drafts are kept (like physical drafts); a cleanup job is not part of this phase.
- Edit-token cookie lasts 14 days; after that the delivery screen needs the gift link (recipient page) — same rule as physical senders.
- New dependency: `pdfkit` 0.21.0 (server-external). Card fonts are OFL TTFs in `src/lib/online-gift/fonts/`.
