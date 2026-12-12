# Admin MFA reset and re-enrolment (owner's new phone) — procedure

Prepared 2026-12-04. **Nothing in this document has been run.** Every step that changes something needs the owner's explicit approval at the time.
It extends `docs/security/ADMIN_MFA_TEMPORARY_PAUSE.md` ("Restore mandatory MFA") with preflight, timing and verification.

## Why it is urgent

- Read-only facts (2026-12-04, qr-45):
  - The only admin account has exactly one MFA factor: the TOTP on the broken phone.
  - The pause (`ADMIN_MFA_PAUSE_USER_ID` + `ADMIN_MFA_PAUSE_UNTIL=2026-12-10T20:00:00Z`) lets the admin area work on password only. Financial actions (refund, price, commission, payout, chargeback, manual reconcile) still need MFA, so they are impossible today.
- When the pause expires, the **whole admin area** requires the lost factor.
- **Do the reset before 2026-12-10 20:00Z.**
- It is also a prerequisite for M6 (refund test) and for handling any customer refund in the app.

## Safety properties of the tool (`scripts/ops/admin-access.ts`)

- Dry run unless `--apply`. `--expect-host` must equal the Supabase host, so loaded credentials can't point at the wrong project.
- `reset-mfa` always does three things together:
  - rotates the password: the new one goes to a file created exclusively with mode 0600, and the password is never printed;
  - deletes every factor and ends every session;
  - opens an enrolment grant of at most 120 min (default 30).
- Audit row `ADMIN_MFA_RESET` (reason, factors removed). No secret is printed.

## Preconditions (check all; any "no" = stop)

| # | Check | How |
|---|---|---|
| P1 | Owner has the new phone with an authenticator app installed (Google Authenticator, Microsoft Authenticator, 1Password, …) and is at a computer for ~20 min | owner |
| P2 | No payment test or deploy is in progress (qr-45 confirmed pilot closed) | ask qr-45 / Render deploys list |
| P3 | Outside :10–:25 UTC (reconcile acts as the admin user) | clock |
| P4 | Operator worktree is on the live commit (2e850a0 or later) with `node_modules` | `git rev-parse --short HEAD` |
| P5 | The admin email to reset is the owner's admin account (operator reads it with `status`, never pastes it anywhere else) | step 1 |
| P6 | `~/.qrapp-review/owner-reset.txt` does **not** exist yet (the tool refuses to overwrite it) | `ls` |

## Procedure

```sh
cd <worktree of the live commit>
. ~/.qrapp-review/ops-env.sh
H=$(node -e 'console.log(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host)')
T=./node_modules/.bin/tsx

# 1. Read-only state. Expect: 1 admin, authorized factors 1, enrollment grant none.
$T scripts/ops/admin-access.ts status --expect-host "$H"

# 2. Dry run. Expect: "would set a new temporary password, remove 1 factor(s), end every session and allow enrollment until …"
$T scripts/ops/admin-access.ts reset-mfa --email "<admin email from status>" \
   --reason "lost phone 2026-11-26; new authenticator" \
   --credential-file ~/.qrapp-review/owner-reset.txt --minutes 30 --expect-host "$H"

# 3. OWNER APPROVAL, then the same command + --apply. The 30-minute enrolment window starts now.
```

4. The owner reads the temporary password **on this computer** (`cat ~/.qrapp-review/owner-reset.txt`, never pasted into chat).
5. The owner signs in at https://qrapp.ge/admin/login. Then:
   - the site redirects to `/admin/mfa/setup`;
   - scan the QR code with the new phone;
   - enter the 6-digit code.
   - **Also save the setup key** (the text secret under the QR) in the owner's password manager. This is the recovery path if this phone breaks too.
6. The owner changes the password ("Forgot password" → email link), then deletes the temp file: `rm ~/.qrapp-review/owner-reset.txt`.
7. Verify: `admin-access.ts status` → `authorized factors: 1  UNAUTHORIZED factors: 0  enrollment grant: none`.
8. **Separate approval:** remove `ADMIN_MFA_PAUSE_USER_ID` and `ADMIN_MFA_PAUSE_UNTIL` in Render (single-key DELETE), then restart (deploy the same commit), outside :10–:25. That is one env change plus a restart, with no code change.
9. Verify in the browser:
   - sign out, then sign in with the password → `/admin/mfa` asks for the code;
   - the pause banner is gone;
   - Admin → Payments → reconciliation health shows OK;
   - a financial page (e.g. Pricing) opens only after the code.
   **Do not press Refund here.** That is M6, with its own approval.

## If something goes wrong

| Situation | Action |
|---|---|
| Enrolment window (30 min) expired before scanning | `admin-access.ts grant-enrollment --email … --reason "retry" --minutes 30 --expect-host "$H"` (dry run, then --apply). No factor exists, so a grant is enough |
| Wrong phone or app scanned | Repeat `reset-mfa` (rotates the password again) |
| Owner locked out after step 8 | Within 31 days, the pause env can be set again (ADMIN_MFA_TEMPORARY_PAUSE.md "Turn on / extend"), with owner approval |
| Reconcile run fails after the reset | Reconcile acts as `RECONCILE_ADMIN_USER_ID` through the database, not through an MFA session. A reset doesn't affect it. Check the 2 runs after the reset (:17) |

## Recovery for the future

- Keep the TOTP setup key in the password manager (step 5).
- Optional later: a second admin account owned by the owner (e.g. +admin2 alias), enrolled on a second device. `onboard` supports it. It needs a separate decision.
