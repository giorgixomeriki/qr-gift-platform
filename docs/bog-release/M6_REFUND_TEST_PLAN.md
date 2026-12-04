# M6 — real refund (and reversal) test plan, production

Prepared 2026-12-04. **Not executed.** It updates the M6 section of `REFUND_HARDENING_2026-11-26.md`:
- production now has a real BOG payment;
- Refund Model C (0029) is live;
- alerts are prepared.

## 0. Facts this plan relies on (verified 2026-12-04, read-only)

- **Live code `2e850a0`** contains:
  - refund hardening `89a78ef` (R1–R4: an uncertain answer is never REJECTED; one sender per refund; receipt decides);
  - Refund Model C `26c1daa`.
- **Refunds are full-amount only:** `requestChargeRefund` always refunds `payment.amountMinor`. The legal text was corrected to say so (C1).
- **What a completed full refund changes:**
  - payment REFUNDED, order REFUNDED;
  - ledger `COMMISSION_REVERSAL` = −commission (partner net 0);
  - audit rows `PAYMENT_REFUND_REQUESTED` and `ORDER_REFUNDED`;
  - the greeting becomes **refund-suspended**: `/g/<token>` shows the neutral suspended page, and RLS hides the content. The QR stays ACTIVE in inventory.
- **Reversal:** BOG has **no public reversal/void endpoint** for captured payments. `authorization/cancel` is for pre-authorizations only, and we use `capture: automatic`. In this integration a "reversal" is a full refund. Whether BOG processes a same-day refund as a reversal (no settlement and no fee) is a bank-side question (§5).
- **Prerequisites still missing:**
  - admin MFA: the only factor is lost; see `docs/security/ADMIN_MFA_RESTORE_2026-12.md`;
  - `BOG_REFUNDS_ENABLED=false`.
- **Candidate order:**
  - `1d0bbc9d…`: 1.00 GEL, owner's own card, 2026-11-26, PAID, commission 30, greeting ACTIVE (pilot card `00794e0b…`). It is the only real BOG payment in prod until qr-45's pilot.
  - **Recommended M6 target.** 1.00 GEL, the owner's money, and the greeting is a test greeting, so suspending it is harmless.

## 1. Preconditions (all required)

| # | Precondition |
|---|---|
| C1 | qr-45 reports the payment pilot **closed** (pilot vars removed) |
| C2 | Admin MFA restored on the new phone; the pause env removed (MFA doc steps 1–9) |
| C3 | Alerts deployed and the Telegram test message received (`docs/ops/PAYMENT_MONITORING.md` §7). Recommended, not strictly required |
| C4 | Fresh read-only baseline. `m1-verify.sql` for card `00794e0b…` with `-v amount=100` must be all `t`. Plus `daily-finance-report.sql`, with all invariants 0 |
| C5 | The BOG receipt for `1d0bbc9d`'s BOG order is `completed`, `transfer_amount 1.0`, `refund_amount 0` (read-only receipt call from the ops kit) |
| C6 | Outside :10–:25 UTC. No other session deploying |

## 2. Test cases

### M6-1 — full refund via the admin UI, callback path (the main test)

1. **Approval A:**
   - set `BOG_REFUNDS_ENABLED=true` (Render single-key PUT, then restart);
   - wait for the deploy to go live; smoke `/api/health` 200.
2. **Approval B:** the owner (signed in with MFA) opens Admin → Partners → `demo-flowers` (`/admin/partners/<id>`), finds order `1d0bbc9d` in its orders list, presses **Refund** and confirms **once** (`adminRefundPaidOrderAction`, financial MFA).
   - Expected in the UI: "refund requested / pending".
3. Immediately (read-only):
   - `payment_refunds` +1 REQUESTED: reason ADMIN, 100 GEL minor, `provider_action_id` set, `requested_by` = owner;
   - order still PAID;
   - ledger unchanged (`COMMISSION_EARNED 30` only);
   - audit `PAYMENT_REFUND_REQUESTED`.
4. When BOG completes (same day possible; bank says 2–3 days), via callback or the hourly reconcile:
   - refund COMPLETED, `resolved_at` set;
   - payment REFUNDED, order REFUNDED;
   - ledger +1 `COMMISSION_REVERSAL −30` (partner net 0);
   - audit `ORDER_REFUNDED`;
   - BOG receipt: `refund_amount 1.0`, `transfer_amount 0.0` (R4 case).
5. Model C: `/g/<pilot token>` shows the suspended page (KA and EN). Greeting content is no longer public. QR stays ACTIVE.
6. Monitoring:
   - no CRITICAL alert;
   - if the bank takes > 1 h, reconcile reports `REFUND_AWAITING_PROVIDER` 🟠 (expected, informational);
   - the next daily report shows "Refunds: 1 requested · 1 completed (1.00 GEL)", commission −0.30, and invariants all OK.
7. Read-only post-checks:
   - `daily-finance-report.sql`: `inv_*` = 0;
   - the reconcile run after completion is clean;
   - **exactly one** refund action at BOG (receipt `actions[]`).
8. **Approval C:** set `BOG_REFUNDS_ENABLED` back to `false` (or keep it `true`; that is decision D1 in §4).

**PASS:**
- exactly one refund at BOG, for exactly 1.00 GEL;
- books show REFUNDED with ledger +30/−30;
- greeting suspended;
- no anomaly and no CRITICAL alert;
- no secret in logs.

### M6-2 — duplicate press is harmless (folded into M6-1, no extra money)

- In step 2 the owner presses Refund **once**.
- The protections (an advisory try-lock per refund, one REQUESTED refund per payment, BOG's own refusal above `transfer_amount`) are covered by the local suites (`bog-integration` 89, `drill:free-tier`).
- **Do not** test a double press in production.
- Check only that step 3 shows exactly one refund row.

### M6-3 — lost-callback path (observational)

- If the BOG callback does not arrive (Render asleep), step 4 must still complete by the next :17 run after the refund settles at BOG.
- Record which path completed it: Render log `webhook` vs `paymentReconcile`.
- No extra action or money.

### M6-4 — external refund detection (NOT in production)

- A Business Manager refund is recorded as `EXTERNAL_REFUND` without changing the books, and there is no booking tool yet (`PAYMENT_MONITORING.md` §5).
- Covered by the simulator suite (`scripts/lib-bog-simulator.ts externalRefund`).
- **Do not** create one in production.

### M6-5 — refund of the qr-45 pilot order (optional, separate decision)

- Same steps as M6-1 on the real-price pilot order.
- Only if the owner wants that money back. It adds no new code path.

## 3. Stop conditions (stop, don't retry by hand, investigate with the session)

- Refund REJECTED.
- Receipt status unknown after 24 h.
- More than one refund action at BOG.
- Ledger not exactly +30/−30.
- Order REFUNDED but the greeting still public.
- Any CRITICAL alert.
- Any amount other than 1.00 GEL.

**Emergency:** `BOG_REFUNDS_ENABLED=false` and restart (pending refunds stay REQUESTED and settle by receipt later; nothing is re-sent).

## 4. Owner decisions

| # | Decision | Recommendation |
|---|---|---|
| D1 | Keep `BOG_REFUNDS_ENABLED=true` after M6? | **Yes, after M6 passes, before public checkout.** With it off, a `DUPLICATE_CAPTURE` or ineligible capture cannot be refunded automatically. It stays REFUND_REQUIRED and needs a person. Admin refunds still require MFA, so the switch alone refunds nothing |
| D2 | Run M6-5 on the pilot order? | Optional |
| D3 | Ask BOG (§5) before or after M6? | Before. Not blocking |

## 5. Questions for BOG (reversal and fees)

1. Is a full refund made on the **same day** as the payment processed as a reversal (no settlement, no merchant fee)? After which cut-off time does it become a refund?
2. Is the 2 % / 2.5 % fee returned on a full refund?
3. Typical time to the cardholder for domestic vs international cards. Is the refund callback guaranteed?
4. Any refund limits (count, amount, age of the original payment)?
