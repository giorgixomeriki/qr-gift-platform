# QR STARR — Copy QA checklist

Use for every copy change and for periodic audits. Mark each item **Verified** (seen in a running
build or a passing check), **Potential** (found by reading, needs a test) or **N/A**. Never report a
potential issue as a verified defect.

## 1. Static checks (no server)

- [ ] `npm run verify:site-content` passes (baseline 2026-12-03: 65/65).
- [ ] Key parity: same keys in `ka.json`/`en.json` and in `site/ka.json`/`site/en.json`.
- [ ] Placeholder parity: every `{name}` and `{{token}}` in EN exists in KA and vice versa (ICU
      plural branches may differ — Georgian usually has none).
- [ ] No Georgian in EN strings; no stray English in KA strings except brand/product names (Spotify,
      YouTube, QR, JPEG…), URLs, codes and units.
- [ ] No hard-coded price, commission or limit that a token or constant should supply.
- [ ] Changed strings searched in `e2e/` and updated specs listed.
- [ ] `npm run typecheck` / `npm run lint` if code changed.

A reusable parity script: read both JSON files, flatten keys, compare sets and
`re.findall(r"\{(\w+)", s)` per key (used for the 2026-12-03 audit).

## 2. Language review

- [ ] Georgian reads as original Georgian (georgian-copywriter skill), not a calque.
- [ ] One register per surface (BRAND_VOICE §5); no შენ/თქვენ mix on one screen.
- [ ] Terms match TERMINOLOGY_KA_EN.md (მილოცვა, ადრესატი, დიზაინი, გადახედვა…).
- [ ] Brand form consistent on the surface (D-2).
- [ ] English is natural and equally complete.
- [ ] Legal and financial meaning identical in both languages.

## 3. Visual pass — widths and languages

Run each changed screen in **both KA and EN** (switch with the ქარ/EN pill or the `NEXT_LOCALE`
cookie; sender/recipient pages follow the greeting's locale) at:

| Width | Device class |
|---|---|
| 320 px | small Android / iPhone SE (1st gen) |
| 360 px | common Android |
| 390 px | iPhone 12–15 |
| 430 px | iPhone Plus/Pro Max |
| 1280 px and 1440 px | desktop |

Georgian words are long and unbreakable; check KA first.

- [ ] Buttons: no overflow, no truncation, no two-line primary CTA unless designed for it
      (e.g. „გადახდის დადასტურების ჩამოტვირთვა“, „მონახაზის წაშლა და ბარათის გათავისუფლება“).
- [ ] No unexpected line breaks in headings; no orphaned single word on hero titles.
- [ ] No clipping in tiles, chips, tabs, badges, step labels („ნაბიჯი 2 / 3 · სიტყვები“), toasts.
- [ ] Modal dialogs (reset design, release draft, refund, revoke login) fit at 320 px with keyboard open.
- [ ] Form labels, hints and validation messages fully visible and next to their field.
- [ ] Error, empty, loading and success states seen at least once per changed flow.
- [ ] Visual hierarchy unchanged: eyebrow → title → lead → CTA.

Tools: Playwright WebKit with iPhone emulation works locally (one worker only, per CLAUDE.md).
Recipient and sender flows need a local stack with test payments; never test against production
data, never bypass auth, MFA or payment safeguards to reach a screen.

## 4. States to exercise (sender → recipient)

- [ ] Card unavailable / not found / expired / suspended (`qr.*`).
- [ ] Sender entry with price, with price unavailable, start error, someone else's draft.
- [ ] Theme picker, Create Your Own studio (each step, reset confirm, upload error).
- [ ] Message empty / too long / save error.
- [ ] Media: wrong type, too large, upload failed, replacing, removed + undo.
- [ ] Voice: mic denied, unsupported browser, recording, too large.
- [ ] Music: empty, short link, unsupported, invalid, saved, remove.
- [ ] Timing: now, later, past, too far, non-existent DST time, countdown before unlock.
- [ ] Preview, checkout: test mode, real mode, processing, verifying, still verifying, failed,
      cancelled, closed (checkout disabled), legal block and both consents.
- [ ] Success / scheduled sender view; payment confirmation download.
- [ ] Recipient: tap to open, reduced-motion notice, voice/video/photos, song, countdown, lock
      screen, closing.

## 5. Partner and admin

- [ ] Partner login (email, phone if enabled), activation and reset links (used/expired/invalid).
- [ ] Dashboard empty and populated; payouts table; QR results.
- [ ] Handover scanner: camera denied/unavailable/insecure, duplicate, rejected reasons, review,
      done, duplicate transfer.
- [ ] Admin: moderation (search, reports, stale drafts), pricing preview text, payouts, sales trace,
      refund/chargeback confirmations, MFA screens, reconcile panel.

## 6. Accessibility

- [ ] Every icon-only control has a localized accessible name (no hard-coded English).
- [ ] Instructions do not rely on colour or position alone ("the gold button", "on the right").
- [ ] Error messages are announced and tied to their field.
- [ ] Existing `aria-*` attributes preserved after edits.
- [ ] Link and button text makes sense out of context.

## 7. Legal and financial consistency

- [ ] Prices shown only through the formatter/token; currency `₾` after the amount.
- [ ] Checkout, pricing page, how-it-works, terms and confirmation document agree on: one-time fee,
      when activation happens, 12-month availability, no edits after activation, refund cases.
- [ ] Consent wording unchanged unless separately approved (string change = new consent hash).
- [ ] VAT wording identical in site and checkout.
