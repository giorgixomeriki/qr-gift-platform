# Private sender access — activation

Everything is off until switched on; off, the site behaves exactly as before.

| Variable | Effect |
|---|---|
| `SENDER_ACCESS_ENABLED=1` | Private links, `/my-gift`, opened marker. Apply migration 0046 first. |
| `SENDER_EMAIL_ENABLED=1` | Optional sender emails. Needs the one above, `PARTNER_EMAIL_TRANSPORT` (already set in production) and the privacy text below in effect. |
| `SENDER_EMAIL_FROM` | Address for customer emails: `QR STARR <notifications@qrapp.ge>`. Required for sender emails; partner emails keep `PARTNER_EMAIL_FROM`. |
| `SENDER_EMAIL_DAILY_LIMIT` | All sender emails per UTC day; default 50 (they share the Resend quota with partner emails). |

Order: backup → deploy code (flags unset) → 0046 → privacy text in effect → flags.
Rollback: unset `SENDER_ACCESS_ENABLED`; then, only if needed, `rollback-0046.sql` (deletes links and addresses).

## Privacy policy changes (DRAFT, not applied — owner approval)

Exact KA + EN wording and the publishing steps: `privacy_sender_steps.py`. It leaves the 2026-12-19 change alone.

1. Notice day N: `announce <N+15 or later> <N>`, deploy. No env change.
2. 2026-12-19: the planned release (`privacy_steps.py step2`), then `pointer` in the same commit.
3. Effective day E: `apply <E>`, `LEGAL_EFFECTIVE_DATE_PRIVACY=<E>`, deploy; then `SENDER_ACCESS_ENABLED=1` and `REACTIONS_ENABLED=1` (off since 2026-12-12); then, after the Resend test, `SENDER_EMAIL_ENABLED=1`.

Neither flag may be on before E: the policy in force says the opening time is used for other purposes, lists no one-year cookie, and says senders get no email.

Resend test: `scripts/ops/sender-email-test.ts` (dry run unless `--send`).
