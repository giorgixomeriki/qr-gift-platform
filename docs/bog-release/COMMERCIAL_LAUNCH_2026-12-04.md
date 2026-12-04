# BOG commercial payment launch — readiness and plan (2026-12-04)

Read-only audit. **Nothing was deployed, no env was changed, no payment was made, no price was changed.**

## 0. BOG terms (owner-reported, 2026-12-04)

- Card payments: domestic and international Visa/Mastercard.
- Monthly limits: GEL 5,000 domestic and GEL 5,000 international, counted separately.
- Per transaction GEL 500; per day GEL 1,000.
- Fees: 2% domestic, 2.5% international.
- No deposit and no new application.
- USD/EUR terminals: expected to activate today.

## 1. Production state (verified 10:30–10:45Z)

| Item | State |
|---|---|
| Live deploy | `2e850a0` dep-dc99cqutlv9c738cn8ag (live 10:35Z), Render **Free**, branch `feat/render-low-cost-hosting` |
| Payment flags | `PAYMENTS_PROVIDER=BOG`, `CHECKOUT_ENABLED=false`, `BOG_REFUNDS_ENABLED=false`, `ALLOW_TEST_PAYMENTS=false`, no pilot vars |
| Legal | `LEGAL_EFFECTIVE_DATE_TERMS/_REFUNDS/_PRIVACY=2026-12-04` (in force today). Legal session reports `verify:legal-versions` 44/0 on qrapp.ge |
| Admin MFA | Paused until 2026-12-10T20:00Z → **financial admin actions (refund, price, payout, chargeback) blocked** |
| DB | ledger 38. Orders: 3 PAID, 21.00 GEL. Payments: 1 BOG (1.00) + 2 TEST. Refunds: 0. Commission rows: 3 (6.30) |
| Prices (active) | Photo 5.00 · Video 10.00 · Premium 10.00 · Group 20.00 GEL. **All under the 500 GEL per-transaction cap** |
| Reconcile | Supabase Cron :15 wake / :17 reconcile. Green hourly; last run 10:17Z |
| Logs since 10:30Z | No warnings or errors |
| Earlier real payment | M1 2026-11-26: 1.00 GEL on the owner's card, callback signature verified, all invariants passed |

## 2. Code audit (GEL, domestic + international cards)

| Path | Finding |
|---|---|
| Checkout gate | `checkout-gate.ts`: open only if provider BOG, every legal document final and in force, **and** (`CHECKOUT_ENABLED` or the card is in `CHECKOUT_PILOT_QR_IDS`). Fails closed. |
| Order create | Amount comes from the order snapshot. Sends `currency=GEL`, `capture=automatic`, `ttl=30`, card/Google Pay/Apple Pay. Idempotency-Key is set. Redirects are allowed to `payment.bog.ge` only. |
| Callback | SHA256withRSA over the raw body. The content is then re-read from BOG's receipt. Path `/api/webhooks/payments/BOG` (case-sensitive). |
| Financial integrity | Activation refused unless the receipt amount **and currency** equal the order snapshot (`AmountMismatchError` → audited anomaly). One Pay per order (advisory lock). No second charge on a revisit. |
| Reconciliation | Hourly. Settles a lost callback (Render cold start) within ≈ 30 min + ≤ 60 min. |
| International cards | **No code change.** Foreign cards pay in GEL on BOG's page; the issuer converts; BOG runs 3-D Secure. Our books are GEL only. The receipt's `card_type` is stored; issuer country is not in BOG's receipt (docs). |
| Limits | Prices are under 500, so no current product can hit the per-transaction cap. **Gap (not urgent):** `MAX_PRICE_MINOR = 100_000` (1,000 GEL) allows admin prices above BOG's 500 cap. Price edits need financial MFA, so this cannot happen before 12-10. Follow-up: lower it to 50,000 or add a "BOG cap" check. Daily 1,000 / monthly 5,000 are bank-side: an over-limit card is declined on BOG's page, and our order stays unpaid and expires. No app risk. |
| New and unproven in prod | First consent under the 0036 `legal_texts` code (texts and hashes are inserted at the first consent). Only a real checkout exercises it. |

## 3. USD / EUR (future, not for today)

BOG's official docs (read 2026-12-04, api.bog.ge/docs/en/payments):
- `purchase_units.currency` accepts GEL (default), USD, EUR, GBP. The same `client_id/secret` is used. **Nothing is documented about per-currency terminals or credentials.**
- `config.account.tag` selects a POS terminal only among *several terminals in the same currency*.
- The receipt carries `currency_code`, `request_amount`, `transfer_amount` and `refund_amount` (strings), plus `transfer_account_tag` (the terminal that processed it).
- A refund has no currency field. It refunds against the original order.
- No limits are documented. No callback retry is documented.

Our adapter already accepts USD/EUR, and the receipt check compares currency. **The app layer is GEL-only:** prices, bounds, partner commission, metrics and the confirmation text. That is Option C in `docs/international/CURRENCY_AND_PAYMENT_ARCHITECTURE.md` §3: a separate release with migration, tests and owner approval. **Questions for BOG before any USD/EUR work:**
1. With the USD/EUR terminals active, does `currency=USD` on the same credentials route to the USD terminal automatically, or must we send an `account.tag`?
2. Settlement account per currency? Fees per currency (2.5% applies to foreign cards: does it also apply to USD orders with Georgian cards)?
3. Do the GEL 5,000 / 500 / 1,000 limits apply to USD/EUR orders converted to GEL, or are there separate limits?
4. Refund currency and FX for a USD order.

## 4. Launch plan (each step needs separate owner approval; never in :10–:25 UTC)

Tool: `~/.qrapp-review/commercial-env-step.sh` (dry run by default; `--apply` changes Render env and restarts the same commit; refuses steps inside the :10–:25 reconcile window).

**Step P — owner payment at the real price (≈ 20 min). Recommended before public checkout.** It proves the lifted limit, the real price and the new consent path, with only the owner able to pay.
1. Re-run the preflight: `psql "$MIGRATIONS_DATABASE_URL" -v qr=bc92d1b1-5044-4445-8898-0c72c1190078 -f scripts/ops/m1-pilot-preflight.sql`. All gates must be `t` (10/10 at 10:45Z).
2. `commercial-env-step.sh pilot-on bc92d1b1-5044-4445-8898-0c72c1190078 --apply`. Standard price, **no** price override. Wait for the deploy to go live; a cold start takes 30–90 s.
3. Gate check: another card shows "payments open soon". The pilot card shows its normal price and the consent boxes.
4. The owner opens the pilot card link (public token, given privately) on their phone, writes a short greeting, chooses a product, ticks consent and pays with **their own Georgian card**. **Never pay twice.** If the page shows "still verifying", wait.
5. Verify: `psql … -v qr=bc92d1b1-… -v amount=<price minor> -f scripts/ops/m1-verify.sql`. Every invariant must be `t`. Also check the `checkout_consents` row has the four sha256 values in `legal_texts`, the BOG Business Manager receipt, and the logs.
   **Consent check** (query from the legal session; read-only). Baseline at 10:50Z: `legal_texts` 6, `checkout_consents` 1, with `legal_version` 0. Expected after the payment: `legal_texts` 9 (+terms/privacy/refunds in the buyer's locale), and one consent with a version:
   ```sql
   select c.order_id, c.locale, c.legal_version, c.policies_effective_date, t.kind,
          substring(t.content from 'effective: ([0-9-]+)') as eff,
          t.sha256 = encode(sha256(convert_to(t.content,'UTF8')),'hex') as hash_ok
   from checkout_consents c join legal_texts t on t.sha256 in (c.terms_sha256, c.privacy_sha256, c.refunds_sha256)
   where c.legal_version is not null order by c.accepted_at desc limit 3;
   ```
   Expect 3 rows, all with `eff = 2026-12-04`, `hash_ok = t`, `policies_effective_date = 2026-12-04`. The privacy text must contain "Planned changes" (EN) / „დაგეგმილი ცვლილებები“ (KA) with 19 December. The downloadable confirmation must list the 3 hashes plus the Terms and Refunds texts.
6. `commercial-env-step.sh pilot-off --apply`.

Optional P2: an international-card payment (a foreign-issued card) on a second fresh card, the same way. This proves the international terminal side. Do it only if the owner has such a card.

**Step O — open public checkout.**
- `commercial-env-step.sh open --apply` (it refuses while pilot vars are set).
- Smoke: a DRAFT card shows the price and Pay. Unsigned webhook → 400. Cron without secret → 401.
- Watch the first real customer order, then reconcile at :17.
- **Emergency stop:** `commercial-env-step.sh close --apply`. Unpaid orders can then never reach BOG. Paid orders stay final.

Rollback for both steps is env only. No code, no migration.

**Do not change any `LEGAL_*` variable** (owned by the legal session). Checkout fails closed if `LEGAL_PRIVACY_NEXT_EFFECTIVE_DATE` is unset or earlier than the terms date + 15 days. The script refuses to run in that case. The legal session's next prod change is privacy step 2, on or after 2026-12-19, and needs separate approval.

## 5. Blockers and owner actions

| # | Item | Blocks | Owner action |
|---|---|---|---|
| B1 | Approval to run Step P (env change + real payment with own card) | first payment today | approve |
| B2 | Approval to open public checkout (Step O) | customer payments | approve after P passes |
| B3 | **Refunds:** admin refund needs financial MFA and `BOG_REFUNDS_ENABLED=false`. The only admin MFA factor is the TOTP on the broken phone (qr-45, read-only). So refunds are impossible **until `reset-mfa`**, even after 12-10. When the pause expires on 2026-12-10T20:00Z, the **whole admin area** locks without a reset. Until then a customer refund can only be made by hand in BOG Business Manager and recorded in our books afterwards. | refunds now; all admin after 12-10 | accept manual refunds for the first days, **and** schedule `admin-access.ts reset-mfa` + enrolment on a new phone **before 12-10** |
| B8 | **No alerting:** no `PAYMENT_ALERT_WEBHOOK_URL` / Telegram / Sentry is set, so a mismatch, an anomaly or a failed reconcile run notifies no one. | nothing for Step P (watched live); recommended before or soon after Step O | approve an alert channel, or accept a daily manual check (reconcile audit rows + `m1-verify`-style query) for the first week |
| B4 | Render Free cold start (26–90 s; a lost callback is recovered within ≤ ~1.5 h) | nothing (accepted 11-21) | none, or Starter later |
| B5 | ~~Written confirmation of the 12-04 terms~~ **Resolved (owner, relayed by qr-45):** BOG confirmed in writing on 2026-12-04 that the 100 GEL test limit is removed; domestic + international cards; 5,000 GEL monthly each; 500 GEL per transaction; 1,000 GEL daily; no deposit. qr-45 records it in committed docs. | — | keep the email |
| B6 | USD/EUR questions §3 | future multi-currency only | send to BOG |
| B7 | VAT status for the displayed price (legal Q8 / A6) | already deferred by legal | none today |

Not touched: the legal workstream (deployed and verified by another session), the marketplace workstream (flags off; uncommitted docs in this worktree left alone), prices, refunds, MFA.
