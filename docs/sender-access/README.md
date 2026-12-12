# Private sender access — activation

Everything is off until switched on; off, the site behaves exactly as before.

| Variable | Effect |
|---|---|
| `SENDER_ACCESS_ENABLED=1` | Private links, `/my-gift`, opened marker. Apply migration 0046 first. |
| `SENDER_EMAIL_ENABLED=1` | Optional sender emails. Needs the one above, `PARTNER_EMAIL_TRANSPORT` (already set in production) and the privacy text below in effect. |
| `SENDER_EMAIL_DAILY_LIMIT` | All sender emails per UTC day; default 50 (they share the Resend quota with partner emails). |

Order: backup → deploy code (flags unset) → 0046 → privacy text in effect → flags.
Rollback: unset `SENDER_ACCESS_ENABLED`; then, only if needed, `rollback-0046.sql` (deletes links and addresses).

## Privacy policy changes needed (DRAFT, not applied — owner approval; Georgian text to be prepared with it)

The policy text is hashed into checkout consents, so it changes only with a new effective date.

Needed for `SENDER_ACCESS_ENABLED`:
1. *What we collect*, Recipient: "The reaction and optional reply you choose to send, and when the greeting was first opened" — "Showing them to the sender only". (Reactions are already live without this row.)
2. *Cookies*: `qr_sender_…` — "Opens your private sender page on this device" — 1 year. Correct `qr_edit_…`: 14 days for a draft, 1 year once the greeting is active.
3. *QR links*: "The sender also has a separate private link. Whoever holds it can see the greeting's status, reaction and reply. The sender can replace it or turn it off."

Also needed for `SENDER_EMAIL_ENABLED`:
4. *What we collect*, Sender: "Email address, only if you choose to give it" — "Sending your private link and notifications about your greeting" — legal basis: consent.
5. Replace "We do not send emails to senders or recipients" with "We email a sender only if they ask us to and confirm the address. We never email recipients."
6. *Providers*, Resend: "Email delivery to partners, administrators and senders who asked for it"; the paragraph on the US transfer must name senders, who consent on the private page before any email is sent (time and exact wording are recorded).
7. *Retention*: "A sender's email address is kept until they remove it on their private page or ask us to."
