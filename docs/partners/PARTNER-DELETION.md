# Admin partner deletion (migration 0041)

Admin → Partners → partner → **Delete partner**. The dialog loads the database plan (`app_admin_partner_deletion_preview`) and shows how many QR codes will be deleted and how many paid greetings will be preserved. The admin then types the partner's name. The numbers shown are sent back with the request; if they changed in the meantime, nothing is deleted (`counts_changed`). The action requires a verified second factor (`requireAdmin({ financial: true })`, so it is not available during an MFA pause).

## What happens (one transaction, `app_admin_delete_partner`)

| Card kind | Outcome |
|---|---|
| ACTIVE / paid / refunded / REFUND_REQUIRED / marketplace sale | **Preserved.** Recipient URL keeps working. Ledger, payouts and refunds are untouched. |
| BLOCKED, moderated greeting, captured or refunded payment | **Preserved** ("other records"). |
| PENDING bank payment, or a capture not yet settled | **Blocks deletion** (`payment_pending`) until the bank decides. |
| Unused, or abandoned unpaid draft | **Deleted.** Content erased; media queued in `draft_media_cleanup` (the existing cron worker deletes it); checkout-only orders CANCELED; token added to `retired_qr_tokens`. A card that nothing refers to is deleted outright. A card that orders, handovers, scans/funnel events or reports still refer to is soft-deleted (`qr_codes.deleted_at`): it is not counted as inventory and resolves as not found. |

Partner: `deleted_at`/`deleted_by` set, status forced to SUSPENDED for good, logins (`partner_members`) removed, pending invitations REVOKED, public locations hidden, contact email/phone cleared so they can be reused. The partner row stays, so sales history and attribution keep its name. It moves to the "Deleted partners" list. Payouts and the sales trace (refunds) stay available on its page. One `PARTNER_DELETED` audit row records the counts.

Deleted cards never return to central stock. Central stock and the direct-online house row cannot be deleted.

## Guards (triggers)
- A retired token can never be inserted again, by any role.
- Deletion is final: no un-delete, no reactivation, and the app cannot edit a deleted partner.
- The app cannot set `deleted_at` on a partner or a card, or change a deleted card.
- A deleted partner cannot get a new login, invitation, batch or public location.
- `retired_qr_tokens` has no app privileges at all.

## Tests
- `npm run verify:partner-deletion` (55 checks)
- `node --env-file=.env.local ./node_modules/.bin/playwright test -c playwright.partner-deletion.config.ts`

## Rollback
Redeploy the previous build, then run `docs/partners/rollback-0041.sql`. The script refuses once any partner has been deleted.
