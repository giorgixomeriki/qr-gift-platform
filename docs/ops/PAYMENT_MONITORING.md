# Production payment monitoring and Telegram alerts

Branch `feat/payment-alerts-telegram` (from live `2e850a0`).
- Local only: not pushed, not deployed.
- No migration.
- Everything is **off** until the env vars below are set.
- Cost: 0. It uses Telegram (free) and an optional free healthchecks.io check. Nothing is purchased.

## 1. Design: reuse what exists

| Signal | Existing piece reused | New |
|---|---|---|
| Money and record mismatches (duplicate capture, paid-not-activated, commission missing or not reversed, amount mismatch, status mismatch, refund rejected, external refund, …) | Hourly reconciliation (`/api/cron/payments-reconcile`, Supabase Cron :15/:17), `reconcile-alerts.ts` (kinds → severity, 24 h de-duplication by fingerprint, sanitized) | The same alert also goes to Telegram (`alertLines`) |
| Real-time events | `service.ts` money paths | Immediate Telegram alert (fire-and-forget, 5 s timeout, never blocks or fails the payment path) |
| Reconciliation run failed | Route `catch` + heartbeat `ok:false` | Immediate CRITICAL alert + healthcheck `/fail` |
| Reconciliation **stopped** (scheduler, Render, DB or app down) | Heartbeat row per run (admin dashboard shows STALE) | External dead-man: healthchecks.io is pinged after each run. No ping for 2 h → healthchecks.io alerts Telegram **from outside** |
| Daily figures | — | `daily-report.ts`: once per Tbilisi day at the first run in `PAYMENT_DAILY_REPORT_UTC_HOUR` (default 05 UTC = 09:17 Tbilisi); manual twin `scripts/ops/daily-finance-report.sql` |

**Privacy:**
- Alerts carry kinds, counts, amounts and the first 8 characters of internal ids only.
- Never names, emails, phones, greeting text, tokens, card data, provider payloads or secrets.
- Reconciliation `detail` strings are never copied (test F3).
- The bot token is part of the API URL and is never logged (tests B5, C3).

## 2. Alert catalogue

| Alert | Severity | When | Owner action |
|---|---|---|---|
| `PAYMENT_AMOUNT_MISMATCH` | 🔴 critical | BOG reports success for a different amount or currency than the order (callback, return page or reconcile) | Nothing was activated. Check the BOG receipt. Don't retry or refund by hand; investigate with the session |
| `DUPLICATE_CAPTURE` | 🔴 critical | A second charge on an already-paid order | A refund is required. Automatic only if `BOG_REFUNDS_ENABLED`; otherwise by hand (§5) |
| `CHARGED_BUT_NOT_SELLABLE` | 🔴 critical | Charged, but the order or card can no longer be activated (closed order, blocked card) | A refund is required (same as above) |
| `ACTIVATION_FAILED` | 🔴 critical | Order PAID but greeting/QR activation threw | Reconcile repairs it hourly (`PAID_NOT_ACTIVATED`). Escalate if it persists after 2 runs. Never charge again |
| `RECONCILIATION_FAILED` | 🔴 critical | An hourly run threw | Check Render logs (`paymentReconcile`) and Supabase Cron |
| `Payment reconciliation` | 🔴/🟠 | A run finds an actionable anomaly (any kind except `STALE_PENDING`). Same set at most once per 24 h | Admin → Payments (after MFA) or `npm run payments:reconcile` (read-only report) |
| `PAYMENT_FAILED` | 🔵 info | First time a BOG attempt becomes FAILED (declined, cancelled or expired). Not repeated for the same attempt | None. Several in a row = look at BOG (terminal or limit problem) |
| healthchecks.io "DOWN" | (healthchecks.io's own message) | No successful run for > 2 h, or a `/fail` ping | Check that Render is up, Supabase Cron jobs 1–2, and Free-hours |
| `Daily financial report` | 🔵 / 🟠 / 🔴 | Daily at 09:17 Tbilisi | Read it. 🔴 = an invariant is broken. 🟠 = limit ≥ 80 %, open anomalies or stale pending |

## 3. Owner setup (free; ~10 min; done by the owner on their own phone)

1. **Telegram bot:**
   - In Telegram, open `@BotFather`, send `/newbot`, name it e.g. "QR Starr Ops", username e.g. `qrstarr_ops_bot`.
   - BotFather replies with the **token**. Do not paste it into chat.
2. **Private alert chat:**
   - Create a private group "QR Starr Alerts" (owner only), add the bot, and send one message in the group, e.g. "hello".
   - Alternative: a direct chat with the bot (press Start).
3. **Chat id** (helper: `~/.qrapp-review/telegram-setup.sh check | chat-id | test | render-env [--apply]`, which never prints the token):
   - On this computer, the owner saves the token into a 0600 file: `pbpaste > ~/.qrapp-review/telegram-bot-token && chmod 600 ~/.qrapp-review/telegram-bot-token`.
   - The operator then reads the chat id without printing the token:
     `curl -s "https://api.telegram.org/bot$(cat ~/.qrapp-review/telegram-bot-token)/getUpdates" | python3 -c 'import json,sys; print({u["message"]["chat"]["id"] for u in json.load(sys.stdin)["result"] if "message" in u})'`
     Group ids are negative, e.g. `-100…`.
4. **Dead-man switch (optional, recommended):**
   - Create a free account at healthchecks.io (Hobbyist plan, free).
   - New check "qrapp reconcile": Period **1 hour**, Grace **1 hour**.
   - Integrations → Telegram → follow its bot link into the same group.
   - Copy the check's ping URL into `~/.qrapp-review/reconcile-healthcheck-url` (0600).

## 4. Daily financial report

- Message lines:
  - yesterday's paid count and sum, and the largest payment;
  - failed attempts, and attempts still open > 30 min;
  - refunds requested and completed;
  - commission earned and reversed;
  - **BOG limit usage**: today vs 1,000 GEL, month vs 5,000 GEL;
  - all-time PAID;
  - four invariants (each must be 0): PAID without a charge, commission ≠ ledger, gross ≠ commission + platform, refunded > charged;
  - open reconciliation anomalies.
- Limit note: BOG counts domestic and international cards in **separate** 5,000 GEL months. The BOG receipt does not say which bucket a card belongs to, so the report compares the **combined** total with one bucket (conservative). It warns at 80 %.
- Limits are env vars (`BOG_LIMIT_DAILY_MINOR=100000`, `BOG_LIMIT_MONTHLY_MINOR=500000`, `BOG_LIMIT_TRANSACTION_MINOR=50000`) with these defaults, so a change from BOG needs no code change.
- De-duplicated by an audit row `PAYMENT_DAILY_REPORT` per Tbilisi date. Recorded even without Telegram, so the figures stay in the database.
- Manual run at any time (read-only):
  `PGOPTIONS='-c default_transaction_read_only=on' psql "$MIGRATIONS_DATABASE_URL" -X -x -f scripts/ops/daily-finance-report.sql`
  - Ran on prod 2026-12-04 10:5xZ: all invariants 0, 3 PAID / 21.00 GEL all-time, 0 today.

### 4.1 Limit calculations — what is reliable

| Metric | Computed as | Reliability |
|---|---|---|
| Per-transaction (500 GEL) | largest BOG payment of the day; prices are ≤ 20 GEL | **Reliable** (our own amounts) |
| Daily (1,000 GEL) | BOG `SUCCEEDED` + `REFUNDED` charges, GEL, `confirmed_at` within the Tbilisi day (00:00 Tbilisi = 20:00 UTC, verified on prod) | **Approximate.** BOG's own day boundary is not confirmed. Refunded charges are counted (conservative); whether BOG frees a limit after a refund is unknown |
| Monthly, combined | the same, from the 1st of the Tbilisi month | **Approximate**, as above |
| **Monthly domestic vs international (5,000 + 5,000)** | — | **Cannot be calculated.** The BOG receipt and our stored data (`cardBrand`, `cardLast4`, `paymentMethodType`) have no issuing country or card prefix. The app compares the **combined** total with **one** 5,000 bucket, so it warns early, never late. The true split is only in BOG Business Manager / statements |
| Declined over-limit attempts | `PAYMENT_FAILED` alerts | **Indirect.** BOG does not tell us *why* a card was declined |
| USD/EUR terminals | excluded (GEL only) | Not released; any non-GEL payment is flagged |

**Hourly limit alert:** every reconciliation run checks today's and this month's usage. At 80 % and at 100 % of each limit it sends one 🟠 "BOG limit usage" alert per threshold per Tbilisi day or month (audit `PAYMENT_LIMIT_WARNING` for de-duplication). The morning report also flags a **yesterday** total of ≥ 80 % of the daily limit, because a 09:17 snapshot of "today" covers only 9 hours.

## 5. Manual refund while app refunds are unavailable (before MFA reset / M6)

1. Refund in BOG Business Manager (full amount).
2. BOG sends a refund callback, and the app records `PAYMENT_EXTERNAL_REFUND`. The next run reports `EXTERNAL_REFUND` (🟠 to Telegram). The books are **not** changed automatically.
3. **There is no built-in path to book an external refund.** `recordExternalRefund` only records the audit row, and the anomaly is visible for 30 days.
   - Until a booking tool exists, the order stays PAID in our books, the commission stays earned and the greeting stays active.
   - Any manual correction is a reviewed, owner-approved database operation.
   - So, prefer: restore MFA, then use the app refund (M6 path), which books payment, order, ledger and Model C correctly.
   - Use Business Manager only for an urgent customer case, and note the order's 8-character ref for the later correction.

## 6. Verification done (2026-12-04)

- `npm run verify:ops-alerts` **41/41**. Added after the review:
  - D4: the payment-path call returns in < 20 ms while Telegram hangs;
  - D5: no unhandled rejection;
  - D6: in production the token can only go to api.telegram.org, whatever `TELEGRAM_API_BASE_URL` says;
  - H1–H6: limit thresholds, yesterday-limit flag, "cannot know" note.
- The earlier groups:
  - A: unconfigured → no network;
  - B: Telegram request shape, token not in text;
  - C: 500 → false, token not in logs;
  - D: hang bounded by the 5 s timeout;
  - E: formatting;
  - F: reconcile lines sanitized, no full UUIDs;
  - G: daily report severities and limit warnings.
- `tsc --noEmit` clean; eslint clean on the changed files.
- The report SQL ran read-only on prod: valid against the live schema.
- **Not run (Docker Desktop API returns 500 on this machine; not restarted because other sessions use it):** DB-backed regression suites. Run them **before deploy**, on a local stack:
  `verify:reconciliation`, `verify:payment-integrity`, `verify:bog-integration`, `verify:m1-hardening`, `verify:checkout-legal-guard`, `verify:payment-release`. The change touches `service.ts` (`recordProviderFailure` now updates only from PENDING with `returning`; `settleConfirmedPayment` wraps activation), the cron route and `reconcile-alerts.ts`.

### 6.1 Review findings (2026-12-04) and fixes

| Area | Finding | Result |
|---|---|---|
| Payment latency | Payment-path alerts use `notifyOps` (not awaited, 5 s timeout, never throws). They never delay a callback, return page or checkout | ✅ test D4/D5 |
| Cron latency | The awaited extras in the cron route are bounded: alert ≤ 5 s, healthcheck ≤ 5 s, report and limit queries. Supabase Cron allows 180 s per run (`private.reconcile_call(…, 180000)`) | ✅ |
| Token safety | The token is part of the URL. Errors are logged without the URL. In production the base URL is fixed to api.telegram.org | ✅ fixed, D6 |
| Repeat alerts | `DUPLICATE_CAPTURE` re-sent on a repeated callback for the same charge | ✅ fixed: only when first recorded. `ACTIVATION_FAILED` repeats per failed retry (intended) |
| Privacy | Kinds, counts, amounts and 8-character refs only. `detail` strings are never sent | ✅ F3/F4 |
| DB change in money path | `recordProviderFailure` now updates `… where status = 'PENDING' returning id` (same effect; it detects the first failure) | ⏳ needs the DB suites |
| Performance | The daily report runs once a day. The limit check runs one small query per hour | ✅ |

## 7. Deploy plan (after qr-45 says the pilot is closed; each step needs owner approval)

1. Run the regression suites in §6 on a local stack; all must be green.
2. Commit and push `feat/payment-alerts-telegram`. Fast-forward the deploy branch `feat/render-low-cost-hosting` to it (rebase first if the deploy branch moved). Push outside :10–:25. No env vars yet, so behaviour is identical: alerts go to logs only.
3. Smoke:
   - `/api/health` 200;
   - cron without secret 401;
   - unsigned webhook 400;
   - next :17 run 200 with a heartbeat.
4. Env (Render single-key PUT, then one restart):
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALERT_CHAT_ID`, optionally `RECONCILE_HEALTHCHECK_URL`;
   - the operator copies the values from the 0600 files, never echoed.
5. Test message without touching money. From the operator machine, call the Telegram API directly with the same token and chat id and send "QR Starr alerts connected". The owner confirms it arrived. healthchecks.io shows "up" after the next :17 run.
6. The first daily report arrives at 09:17 Tbilisi the next day.

**Rollback:**
- Delete the three env vars and restart. Alerts go back to logs only.
- Or redeploy the previous deploy (2e850a0). No migration and no data change are involved.
