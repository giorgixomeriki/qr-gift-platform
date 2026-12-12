---
name: qr-starr-brand-voice
description: Maintain QR STARR's premium brand positioning, emotional identity, communication style, and consistency across all customer-facing content. Use whenever writing or reviewing anything a customer, recipient or partner will read — headlines, product text, UI tone, emails, social posts, packaging, partner material — in Georgian or English.
---

# QR STARR brand voice

The canonical rules are in `docs/copywriting/BRAND_VOICE.md`. Read it before writing. This skill is
the checklist for applying it.

## Before writing

1. Identify the audience and its register (BRAND_VOICE §5): sender, recipient, partner, admin, or
   payment/legal reader.
2. Identify the occasion and relationship. Do not assume romance; the same copy must work for a
   friend, a parent, a colleague.
3. Check every product claim against the code or the docs (BRAND_VOICE §7). If it cannot be verified,
   leave it out or mark it "needs verification".

## Voice in one paragraph

Refined, warm and exact. The person and the words come first; the QR code is how it works, not why
it matters. Premium is shown through restraint and precision, never announced with "luxury",
"exclusive", "elite" or "premium". Emotion is real but quiet: no melodrama, no guilt, no promises of
tears or "unforgettable" moments.

## Hard rules

- No hard-coded prices. Prices come from the database and the `{{price}}` token or the formatter
  (`N ₾`). Show them neutrally: `ციფრული მილოცვა — {price}`.
- No discount or pressure language (მხოლოდ N ლარად, ყველაზე იაფი, სუპერ შეთავაზება, დაზოგე ფული,
  Hurry up, Unmissable deal, Best price guaranteed), no fake urgency or scarcity.
- No invented testimonials, numbers, partners, awards, press or behaviour statistics.
- No unimplemented capability (international payments, marketplaces, vouchers, editing after
  activation, passwords, sender accounts). Planned features are labelled as planned, if mentioned at all.
- No gender stereotypes, religious assumptions or manipulation.
- The recipient's reveal stays free of selling. User-generated content is never rewritten.
- Partners never see greeting content; never imply otherwise.
- Brand name in customer-facing running text: **QR STARR** (D-2); never change logos, URLs, legal names or stored data.

## Self-review

- Would this read well to someone giving flowers to their grandmother? To a colleague?
- Is every adjective doing work? Remove the ones that are not.
- Is there one clear idea per sentence?
- Is the Georgian original Georgian? (apply `georgian-copywriter`)
- Is the English natural, not translated? Same facts in both?
- Any legal, payment, refund, privacy or consent meaning touched? → stop and propose, do not edit
  (COPY_GUIDELINES §4).

## Combine with

- `georgian-copywriter` for any Georgian text.
- `qr-starr-ux-copywriter` for UI and product flows.
- `qr-starr-marketing-copywriter` for campaigns, partner outreach and listings.
