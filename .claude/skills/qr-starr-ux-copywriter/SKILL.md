---
name: qr-starr-ux-copywriter
description: Create and review clear, accessible, conversion-conscious, and technically accurate UX microcopy for QR STARR — buttons, labels, hints, errors, empty/loading/success states, dialogs, emails and notifications across the landing page, sender wizard, Create Your Own studio, checkout, recipient view, partner portal and admin. Use when adding or changing any UI string or reviewing a flow's wording.
---

# QR STARR UX copywriter

Rules live in `docs/copywriting/` (BRAND_VOICE, TERMINOLOGY_KA_EN, COPY_GUIDELINES,
COPY_QA_CHECKLIST). Strings live in `src/messages/{ka,en}.json` (app) and
`src/messages/site/{ka,en}.json` (public pages) — see COPY_GUIDELINES §1.

## Surfaces and their readers

| Surface (catalog namespace) | Reader | Register (KA, D-1) |
|---|---|---|
| Landing page (`landing.*`, site chrome) | Prospective sender | შენ |
| Information pages (`about`, `service`, `pricing`, `contact`), policies | Customer, merchant review | თქვენ |
| Card states (`qr.*`), sender entry (`sender.*`) | Sender, sometimes recipient | შენ |
| Wizard, Studio, music, timing, preview, checkout UI (`wizard.*` except `wizard.checkout.legal.*`) | Sender | შენ |
| Checkout legal block (`wizard.checkout.legal.*`) — protected | Sender | თქვენ / first-person consents |
| Success, scheduled sender view (`success.*`, `scheduled.sender*`) | Sender | შენ |
| Recipient view, countdown, lock screen (`greeting.*`, `countdown.*`, `scheduled.*`, `themes.*`) | Recipient | შენ |
| Partner portal, handover (partner side), partner emails | Partner | თქვენ |
| Admin (`admin.*`, `handover.*`, `payoutManager`, `salesTrace`, `auth.*`) | Staff | თქვენ, terse |

Brand name in running text: **QR STARR** (D-2). Voice: **ხმოვანი გზავნილი** (D-7).

## Every screen answers

1. Where am I? 2. What can I do? 3. What happens next? 4. Do I pay, and how much? 5. If something
failed — what happened, was I charged, and what can I do?

## Rules

- Buttons name the action: „ფოტოს ატვირთვა“ / "Upload a photo", not „OK“, „თავიდან“, "Submit".
- One term per concept (TERMINOLOGY_KA_EN). Customer UI avoids technical words (token, callback,
  webhook, slug); admin UI uses precise ones.
- Never claim completion before the state confirms it. Payment received ≠ greeting activated ≠
  greeting opened. Scheduled greetings are activated now and open later — say both.
- Keep distinct: assignment (მინიჭება), handover (გადაცემა), activation (გააქტიურება), creation,
  opening, sale (only after verified payment).
- Errors: what happened + what to do. Payment errors always state whether money was taken.
- State limits from code (`src/lib/validation/content-types.ts`, `greeting-text.ts`,
  `greetings/availability.ts`); prefer interpolating values over retyping numbers.
- Preserve placeholders, ICU blocks, `{{tokens}}`, link targets and all `aria-*` attributes.
- Every icon-only control needs a localized accessible name. Never rely on colour or position
  ("the gold button", "on the right").
- Write for 320 px: Georgian is long. Prefer short verbs-nouns in buttons; check COPY_QA_CHECKLIST §3.

## Privacy and the recipient

- No upsell, price or partner promotion during the reveal.
- Never modify, translate or "polish" user-generated content.
- Never imply partners or admins can read a greeting. Never promise privacy the product does not
  give: anyone with the activated card or its link can open the greeting.

## Conversion ethics

Improve conversion through clarity, trust and less friction. Never: fake urgency or scarcity, hidden
costs, pre-ticked or bundled consent, confirm-shaming ("No, I don't care about them"), misleading
success messages.

## Protected strings — propose, never edit directly

Checkout legal block and both consents (`wizard.checkout.legal.*`), VAT notices, policies
(`site.terms|privacy|refunds`), `confirmation-html.ts`, refund/chargeback/payout explanations, MFA
pause banner, anything about money, availability periods or privacy (COPY_GUIDELINES §4).

## Output format

For each string: key · surface · KA old → new · EN old → new · why · risk (functional/legal) ·
owner approval needed (yes/no). Then list tests that assert on the old text (`grep -rn "…" e2e/`).

## Combine with

`georgian-copywriter` (all Georgian), `qr-starr-brand-voice` (tone), and for audits record findings
in `docs/copywriting/COPY_AUDIT.md` using its ID and priority scheme.
