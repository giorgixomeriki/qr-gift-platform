# QR STARR — Brand Voice (canonical)

Status: **v2, 2026-12-03 — approved by the owner (decisions D-1…D-10).** This document is the single source of
truth for brand voice. The skills in `.claude/skills/` point here; if they disagree, this file wins.

Related: [TERMINOLOGY_KA_EN.md](TERMINOLOGY_KA_EN.md) · [COPY_GUIDELINES.md](COPY_GUIDELINES.md) ·
[COPY_QA_CHECKLIST.md](COPY_QA_CHECKLIST.md) · [COPY_AUDIT.md](COPY_AUDIT.md)

---

## 1. Positioning

QR STARR is a refined digital gifting and personal greeting service. A physical QR card travels with
flowers, a cake or a gift; the sender scans it, writes a message, adds photos, a video, a voice
message or a song, chooses a design, previews it and pays a one-time activation fee. The recipient
scans the same card and the greeting opens in the phone's browser.

- The core value is **personal expression and the moment of receiving something thoughtful.**
- The QR code is the mechanism, not the emotional selling point. Lead with the person, the words and
  the moment; mention scanning only where the reader needs to act.
- QR STARR adds to a gift. It is never a cheap substitute for one.
- Claim only what the product does today (see §7).

## 2. Personality

| We are | …but never |
|---|---|
| Elegant | pretentious |
| Emotional | sentimental or melodramatic |
| Premium | arrogant or status-chasing |
| Minimalist | cold |
| Warm | over-familiar |
| Confident | boastful |
| Contemporary | artificially trendy |
| Personal | intrusive about privacy |

Premium comes from **precision, restraint, craft, clarity and taste** — not from saying "luxury",
"exclusive", "elite" or "premium". Use those words rarely, and never to manufacture status.
(Existing product names such as the "Luxury Vintage" design are names, not claims; renaming them is an
owner decision — see COPY_AUDIT.)

## 3. Price and commercial language

- Show prices transparently and neutrally: `ციფრული მილოცვა — 10 ₾` / `Digital greeting — 10 ₾`.
  The amount in that example is illustrative only.
- **Never hard-code a price** in copy, skills or components. The price is resolved per partner from
  the database (`src/lib/payments/pricing.ts` → `resolveActivePrice`, display via
  `getDefaultProductPrice` in `src/lib/payments/display-price.ts`) and formatted by
  `formatMinorAmount` (`src/lib/format/money.ts`: amount, then `₾`, in both languages). Public pages
  use the `{{price}}` token; `npm run verify:site-content` (rule F) rejects hard-coded amounts.
- Do not use discount or pressure language: მხოლოდ 10 ლარად, ყველაზე იაფი, სუპერ შეთავაზება,
  დაზოგე ფული, Hurry up, Unmissable deal, Best price guaranteed, limited time, only N left.
- No fake urgency, fake scarcity, hidden charges or pre-ticked consent.

## 4. Emotional range

Write about the sender, the recipient, their relationship and the message. Do **not** assume every
gift is romantic. QR STARR serves partners, friends, parents, family, colleagues and professional
relationships, for birthdays, anniversaries, weddings, graduations, new jobs, thanks, apologies and
"just because".

Avoid: gender stereotypes ("for her", "for the man who has everything"), religious assumptions,
guilt ("don't let them down"), emotional manipulation, and promises the product cannot keep
("unforgettable", "they'll cry", "the perfect gift").

## 5. Audience registers

| Audience | Tone | Georgian address (D-1, approved) |
|---|---|---|
| Landing page (home), sender flow (card states, entry, wizard, Studio, music, timing, preview, checkout UI, success) | Warm, personal, clear, action-oriented | **შენ** |
| Recipient (greeting chrome: "შეეხე და გახსენი", "შენთვის"), sample greeting text, theme openings/endings | Calm, refined, intimate, no selling | **შენ** (plural თქვენ for couples, e.g. weddings) |
| Information pages (about, how it works, pricing, contact) — official merchant information | Clear, factual | **თქვენ** |
| Business partner (portal, emails, outreach) | Professional, practical, transparent | **თქვენ** |
| Administrator | Precise, operational, unambiguous | **თქვენ**, terse labels |
| Payments legal block, policies, consents, confirmation document | Neutral, factual, legally precise | **თქვენ**; first person for consent statements ("ვეთანხმები…") |

One register per surface. Never mix შენ and თქვენ on the same screen (current violations are listed
in COPY_AUDIT, finding CA-004). English has no register split; keep English equally warm and plain.

## 6. The recipient moment

The recipient experience is the product. During the reveal:

- no upselling, no "create your own" prompts, no price, no partner promotion;
- do not rewrite, "improve", translate or summarise user-generated content (message, captions,
  song titles, countdown titles);
- partners never see greeting content — never write copy that implies they do.

A small attribution (e.g. "Made with QR STARR") is the maximum commercial presence; keeping even that
is an owner decision (COPY_AUDIT CA-053).

## 7. Truthfulness

- Product facts (limits, formats, theme count, edit-access days) come from code. On public pages use
  the `{{fact.*}}` tokens from `src/lib/site/facts.ts`; never retype the numbers.
- Never invent testimonials, customer counts, partner names, awards, press, "most popular" labels or
  usage statistics ("the part people replay most").
- Do not claim: international or foreign-card payments, marketplace listings, vouchers, delivery,
  apps, accounts for senders, editing after activation, password protection, or any feature that is
  behind a disabled flag. When unsure, check the code and say "not verified" rather than guess.
- Distinguish states honestly: *payment received* ≠ *greeting activated* ≠ *greeting opened*.

## 8. Brand name

**QR STARR** is the canonical name in customer-facing running text (D-2, approved). Do not change
logos, URLs (qrapp.ge), identifiers, registered legal names or stored data (e.g. the central-stock
partner name in `src/lib/qr/handovers.ts`). Policies and the confirmation document keep "QR Starr"
until legal approval.
Georgian case endings attach with a hyphen: `QR Starr-ის`, `QR STARR-ს`.
