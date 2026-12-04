# Public checkout launch — final checklist (`CHECKOUT_ENABLED=true`)

Prepared 2026-12-04.
- **Opening public checkout is its own owner decision.** It is never an automatic follow-on to the pilot payment (owner instruction, 2026-12-04).
- Every gate below must be ✅ or explicitly accepted by the owner (write "accepted: <reason>").
- Plan context: `COMMERCIAL_LAUNCH_2026-12-04.md`.

## A. Gates

| # | Gate | Evidence / how to check | Status |
|---|---|---|---|
| A1 | **Pilot payment:** the attempt on 2026-12-04 was **not completed** (order 966e82df expired at BOG at 11:36:13Z; no charge). The owner decided: **no further pilot payment now**. Already proven in prod: the BOG path (M1 1.00 GEL, 2026-11-26) and the **new 0036 consent path** (the 11:05Z consent: 4 hashes OK, eff 2026-12-04, privacy notice present). **Not yet proven in prod:** a 0036-era *paid* confirmation download, and a 10 GEL charge. Owner accepts, or the first customer order is watched live as the proof | consent ✅ / payment ☐ owner decision |
| A2 | **BOG commercial terms in writing** (limits 500 / 1,000 / 5,000 + 5,000, foreign cards, 100 GEL cap removed) | Owner's BOG email of 2026-12-04, recorded by qr-45 | ✅ (owner) |
| A3 | **Admin MFA restored** on the new phone; pause env removed | `admin-access.ts status` → 1 authorized factor, 0 unauthorized, no grant | ☐ |
| A4 | **Alerts live:** Telegram test message received; healthchecks.io "up"; deploy of `feat/payment-alerts-telegram` smoke-tested | `docs/ops/PAYMENT_MONITORING.md` §7 | ☐ |
| A5 | **M6 refund PASS** and decision on `BOG_REFUNDS_ENABLED` (recommended `true`) | `M6_REFUND_TEST_PLAN.md` | ☐ |
| A6 | **Reconciliation healthy:** 24/24 runs in the last 24 h; last run clean; Admin → Payments shows OK | `cron.job_run_details`, audit `PAYMENT_RECONCILE_RUN` | ☐ |
| A7 | **Money baseline clean:** `daily-finance-report.sql` all `inv_*` = 0, `stale_pending_count` = 0 | read-only SQL | ☐ |
| A8 | **Prices** ≤ 500 GEL (BOG per-transaction cap). Active today: 5 / 10 / 10 / 20 GEL. Owner confirms these are the launch prices | `select … from prices where active` | ☐ |
| A9 | **Legal:** Terms/Refunds/Privacy in force (2026-12-04), `LEGAL_PRIVACY_NEXT_EFFECTIVE_DATE=2026-12-19` untouched. The open items from the legal session (no independent lawyer review, VAT status, Spotify authorization) are **accepted or resolved by the owner** | qr-b5 report 2026-12-04 | ☐ |
| A10 | **Support ready:** `MERCHANT_SUPPORT_EMAIL` inbox monitored daily. The owner knows the "charged but not activated" answer (wait, never pay twice; we activate after confirmation) | owner | ☐ |
| A11 | **Hosting accepted:** Render Free (cold start 26–90 s; a lost callback is recovered within ≤ ~1.5 h). Free-hours used this month < 500 | Render dashboard | ☐ (accepted 11-21) |
| A12 | **Secrets hygiene:** rotate `CRON_SECRET` once before launch (recommended 2026-11-22). Render env and the Vault secret change together, outside :10–:25 | `docs/bog-release/RECONCILE_SCHEDULER.md` §4 on branch `release/bog-payments-f575182` (worktree `-bog-release`, commit 00a866d) | ☐ (recommended) |
| A13 | **Scope awareness:** the owner accepts what opens at once. The **61 existing DRAFT greetings** see Pay immediately. **Online gifts** (`ONLINE_GIFT_ENABLED=1`) become purchasable. `/en` visitors with foreign cards can pay in GEL | owner | ☐ |
| A14 | **No concurrent prod work** in the launch window; peers informed | ListAgents / messages | ☐ |

Known accepted gaps (not blockers; tracked):
- `MAX_PRICE_MINOR` (1,000 GEL) is above BOG's 500 GEL cap. The admin can't set prices without MFA. Lower it in a later release.
- No booking tool for an external (Business Manager) refund (`PAYMENT_MONITORING.md` §5).
- pg_net PUBLIC grants (Supabase support ticket, 11-21).
- Limits: domestic and international are separate buckets that the app cannot tell apart, so the report is conservative.
- USD/EUR: not released (GEL only).

## B. Launch steps (owner approval: "open public checkout")

1. Outside :10–:25 UTC. Fresh read-only baseline: `daily-finance-report.sql`, plus order/payment counts.
2. `~/.qrapp-review/commercial-env-step.sh open` (dry run) → owner approval → `… open --apply`. It refuses while the pilot vars are set or the legal dates are invalid. It restarts the same commit.
3. Smoke (≤ 10 min after live):
   - `/api/health` 200;
   - a DRAFT card and `/gift` show the price and the consent boxes;
   - unsigned `POST /api/webhooks/payments/BOG` → 400;
   - cron without secret → 401;
   - logs show no `LEGAL_NOT_READY` and no errors.
4. Post a short message in the Telegram alert chat: "checkout opened <time>". This makes the timeline clear for later.

## C. First 24 h / first week

- **First real customer order:** read-only check with `m1-verify.sql`-style invariants on that order; reconcile at the next :17 is clean.
- **Daily (first 7 days):** read the 09:17 report, and check the support inbox.
- **On any 🔴 alert:** read the runbook line in `PAYMENT_MONITORING.md` §2. Close checkout if money is at risk.
- **Limit watch:** at ≥ 80 % daily/monthly (report 🟠), expect BOG declines. Ask BOG for higher limits early.

## D. Emergency stop and rollback

- **Stop new payments:** `commercial-env-step.sh close --apply` (`CHECKOUT_ENABLED=false`, restart). Senders then see "payments open soon".
  - Open BOG orders expire (ttl 30 min); a late success is still honoured and activated.
  - Paid orders stay final.
- **Code rollback:** redeploy the previous Render deploy. No migration is part of this launch.
- **Never** unset the `LEGAL_*` variables as a "stop": that also breaks the legal pages. Use `close`.
