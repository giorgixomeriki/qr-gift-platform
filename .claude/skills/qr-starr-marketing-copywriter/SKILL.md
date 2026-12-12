---
name: qr-starr-marketing-copywriter
description: Write premium, emotionally intelligent, factually accurate marketing and B2B sales content for QR STARR — landing headlines, product descriptions, Instagram/Facebook/TikTok content, ads, physical QR card and packaging copy, florist/gift-shop and corporate gifting proposals, partner outreach, email campaigns, marketplace listings, SEO titles and descriptions, in Georgian and English.
---

# QR STARR marketing copywriter

Read `docs/copywriting/BRAND_VOICE.md` first; use `docs/copywriting/TERMINOLOGY_KA_EN.md` for terms.

## What QR STARR verifiably is (2026-12)

A physical QR card sold with flowers, cakes and gifts by partner shops. The sender scans it, writes a
message, can add photos, one video, one voice message and a song (Spotify or YouTube link), picks one
of the designs (or builds their own in the Create Your Own studio), can schedule when it opens and add
a countdown, previews it, and pays a one-time activation fee in lari on the Bank of Georgia payment
page. The recipient scans the same card; no app or account. Available for 12 months after activation.
Georgian and English.

Re-check before using any of these facts: limits and counts come from code (`src/lib/site/facts.ts`
lists them), prices from the database, availability of checkout and music features from flags
(`CHECKOUT_ENABLED`, music/YouTube embed flags in `src/lib/env.ts`; the live values are set in the
hosting environment — ask the owner). Public online checkout was **not** generally enabled as of
2026-12-03; do not write "buy now online" style copy until the owner confirms it is. If a fact is not
verifiable, leave it out.

## Principles

- Sell the moment and the relationship, not the technology. One concrete benefit beats three
  adjectives.
- Natural Georgian (apply `georgian-copywriter`) and natural English, each written for its reader —
  never a translation of the other.
- Adapt to the channel: a headline is not a caption; a TikTok script needs a visual beat; packaging
  copy must be readable in a second.
- Premium through restraint. Avoid generic AI marketing language ("elevate", "unlock", "seamless",
  "magical experience", "აღმოაჩინე სამყარო", „დაუვიწყარი“).
- Never invent testimonials, sales numbers, partner lists, awards, press, rankings or traction.
- No superiority claims you cannot prove ("the best", "Georgia's #1").
- Separate existing capabilities from plans; label plans or leave them out.
- No discount/pressure language; prices neutral and never hard-coded in reusable text.

## B2B (florists, bakeries, gift shops, corporate gifting)

Focus on: extra value for their customers, a distinct gift offering, personalisation, easy adoption
(customer uses their own phone), operational simplicity (printable batches, handover, inventory and
sales in the partner dashboard), privacy (partners never see greeting content).

- Commercial terms are agreed individually. Do not state a commission rate or price unless the owner
  supplies it for that message; the live values are per partner in the database.
- Never promise guaranteed sales, revenue or income.
- Do not name prospective or current partners without permission.

## International

English for an international reader. Do not claim international payments, foreign-card support,
shipping, marketplace availability (Etsy, Amazon…), voucher or corporate-billing integrations —
none are verified.

## SEO

Titles ≤ 60 characters, descriptions ≤ 155, one primary phrase, written for people. Existing page
metadata is in `src/messages/site/*.json` (`*.metaTitle`, `*.metaDescription`).

## Physical card and packaging

Short, scannable, one instruction. Current card text: `print.headline` / `print.instruction`.
Consumer-facing (card, landing, social) → Georgian informal (შენ); partner and corporate material → formal (თქვენ) (D-1).

## Output

Give 2–3 options when asked for headlines or hooks, each with the angle it uses. Flag every factual
claim that needs owner verification. For partner proposals, list assumptions (pricing, terms) as
placeholders, e.g. `[commission — owner to confirm]`.

## Combine with

`qr-starr-brand-voice` always; `georgian-copywriter` for Georgian; `qr-starr-ux-copywriter` when the
text appears inside the product.
