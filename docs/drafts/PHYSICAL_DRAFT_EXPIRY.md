# Physical draft expiry (FA-01, automatic)

Branch `feat/physical-draft-expiry` (from live `842842f`). Migrations `0038_physical_draft_expiry.sql` (columns,
queue, functions) and `0039_draft_edit_session_fence.sql` (stale-session triggers).

## Problem

A shop employee scans a printed card, taps Start, abandons the greeting without paying and puts the card back on
the shelf. Until now the card stayed `DRAFT` for ever: the next customer got "A greeting is on its way". Only an
admin could release it, after 24 h idle (0024, `lib/greetings/release.ts`).

## Behaviour

| Moment | What happens |
|---|---|
| Scan / open an unused card | Nothing is created (unchanged). |
| Tap Start | `AVAILABLE → DRAFT`, greeting row created or re-claimed, `draft_started_at` + `draft_activity_at` set. |
| Meaningful edit | `draft_activity_at = now()` (message, theme, design, music, schedule, countdown, media request/finalize/delete, preview, checkout start, consent, activity ping). |
| Passive access | Never moves the clock: page load, state re-fetch, voice URL refresh, payment-return polling, access checks. |
| Idle ≥ `DRAFT_IDLE_TIMEOUT_SECONDS` (300) | The draft is expired by the next scan, Start, edit, dashboard view or scheduled sweep: content rows deleted, media keys queued, edit token hash / schedule cleared, card `AVAILABLE`, audit `QR_DRAFT_EXPIRED` (SYSTEM). |
| Next customer | Start re-claims the same greeting row with a new token, default theme, no content, no schedule. |

The card's `public_token`, URL, `partner_id`, `batch_id`, channel and distribution status are never changed.

### Protections (the draft is kept)

`app_expire_abandoned_draft` returns, without touching anything:

- `NOT_DRAFT`: card or greeting not `DRAFT` (ACTIVE / paid, BLOCKED, refunded = refund-suspended ACTIVE).
- `NOT_PHYSICAL`: `DIRECT_ONLINE` (online gift) or `MARKETPLACE` card.
- `PARTNER_INACTIVE`: suspended partner. Left for an admin.
- `ACTIVE_RECENTLY`: edited within the timeout.
- `UPLOAD_IN_PROGRESS`: a media upload was requested within `DRAFT_UPLOAD_GRACE_SECONDS` (900).
- `PAYMENT_OPEN`: any `PENDING_PAYMENT` order on the card; a pending/captured charge on a closed order; or a
  payment attempt of this session younger than `DRAFT_PAYMENT_GRACE_SECONDS` (1800), so a buyer back from a
  failed bank payment can pay again.
- `ORDER_BLOCKS`: a `PAID` / `PARTIALLY_REFUNDED` order (any session) or any non-failed order of this session.

## Race safety

- Every draft write runs in `withDraftSession`: `app_draft_session_guard` locks the greeting row (`FOR UPDATE`),
  checks the presented token hash is still the draft's hash, lazily expires an idle draft, records activity,
  and the write happens under that lock. An expiry and an edit serialize: either the edit lands and the draft
  is alive, or the draft is gone and the edit is refused (`DraftExpiredError`, message `DRAFT_EXPIRED`).
- Lock order is greeting → card (`FOR NO KEY UPDATE`) in the expiry, the guard and the admin release, so an
  order insert's foreign-key `KEY SHARE` cannot deadlock against them.
- Database backstop (0039; triggers on `greetings` UPDATE, `greeting_content` I/U/D, `orders` INSERT,
  `checkout_consents` INSERT): a write made by `app_runtime` under `app.editable_greeting_id` to a DRAFT greeting
  must carry `app.edit_session_hash` equal to the draft's current hash. A stale session (previous customer)
  can never write into the next customer's draft, even if app code forgot the guard.
- Concurrent expiries: one `EXPIRED`, the rest see `NOT_DRAFT`. Concurrent starts: the conditional
  `AVAILABLE → DRAFT` claim lets exactly one win.
- Delayed payment callbacks: an open order blocks expiry, so the callback activates normally. A success for an
  order that was already `FAILED` / `CANCELED` (previous customer, after expiry) goes to `REFUND_REQUIRED`
  (existing `confirmPaymentSuccess` rule) and never activates or touches the new draft. `draft_started_at`
  (`clock_timestamp()` at the claim) separates sessions, so that refund does not lock the card either.

## Media

Expiry queues the exact storage keys of the erased content rows in `draft_media_cleanup` (only keys inside
`partners/<partner>/greetings/<greeting>/`). The app deletes them (`processDraftMediaCleanup`): once at once and
again 2 h 5 min later (a signed upload URL can outlive the draft). A key referenced again by any content row is
closed `REFERENCED` and never deleted; failures retry after 15 min. Shared theme assets and paid content are
never queued.

## Where expiry runs

- `/g/[token]` (scan), `startGreeting`, every guarded read/write (lazy, per card).
- Admin dashboard, admin inventory, partner dashboard (`sweepAbandonedDraftsQuietly`) before counting, so the
  counts (`qr_codes.status`) are current.
- `GET /api/cron/draft-expiry` (Bearer `CRON_SECRET`, 404 while unset): sweep + media queue. Optional for
  correctness; needed for the second media pass and for counts when nobody looks.

## Client

`DraftActivityKeeper` (rendered with the wizard for physical cards): document-level `pointerdown`, `keydown`,
`input`, `wheel`, `touchstart`, `touchmove`; only in a visible tab; at most one `touchDraftActivityAction` per
45 s. Nothing on a timer of its own. On `DRAFT_EXPIRED` it shows a notice with "Start again" (→ `/g/<token>`).

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `PHYSICAL_DRAFT_EXPIRY_ENABLED` | `1` | `0` = no expiry (the stale-session fence stays on). |
| `DRAFT_IDLE_TIMEOUT_SECONDS` | `300` | DB clamps to 60 s … 24 h. |
| `DRAFT_UPLOAD_GRACE_SECONDS` | `900` | |
| `DRAFT_PAYMENT_GRACE_SECONDS` | `1800` | |

## Deploy order

1. Fresh verified backup (`scripts/ops/prod-backup.sh`), rehearse on the restored copy.
2. `scripts/ops/migrate-until.ts 0038_physical_draft_expiry` on prod. Old code keeps working (verified: old-code
   suites on a 0038-only schema).
3. Push the code; wait until the new deploy is live.
4. `db:migrate` (applies 0039, the triggers). Before 0039, new code works but without the database backstop.
   Never apply 0039 while old code is live: its draft writes carry no session hash and would be refused.

## Migration notes

- Additive. Backfill only for `DRAFT` greetings: `draft_started_at = created_at`,
  `draft_activity_at = greatest(updated_at, latest content update)`.
- **On first use after deploy every existing physical draft idle for more than 5 minutes is expired** (content
  erased). Count them read-only first:
  ```sql
  select count(*) from qr_codes q join greetings g on g.qr_code_id = q.id
   where q.status = 'DRAFT' and q.channel = 'PHYSICAL_PARTNER' and g.status = 'DRAFT';
  ```
  If any belong to real customers, deploy with `PHYSICAL_DRAFT_EXPIRY_ENABLED=0` first and decide.
- Rollback: set `PHYSICAL_DRAFT_EXPIRY_ENABLED=0` (no redeploy of old code needed). Code rollback to `842842f`
  works on the 0038 schema; with 0039 applied, **first** drop the four `*_draft_edit_session` triggers (old code
  writes without the session hash): `docs/drafts/rollback-0038.sql` (removes 0039 and 0038 functions).

## Tests

- `npm run verify:draft-expiry` (89 checks, DB + TEST provider).
- `playwright test -c playwright.draft-expiry.config.ts` (browser: pings, notice, second device, fresh start).
