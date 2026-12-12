# QR STARR — Copy guidelines (process and safety)

How to write, change and ship customer-facing text in this repository. Voice: [BRAND_VOICE.md](BRAND_VOICE.md).
Terms: [TERMINOLOGY_KA_EN.md](TERMINOLOGY_KA_EN.md). Verification: [COPY_QA_CHECKLIST.md](COPY_QA_CHECKLIST.md).

## 1. Where text lives

| Source | What | Notes |
|---|---|---|
| `src/messages/ka.json`, `src/messages/en.json` | App UI: sender flow, recipient, checkout, partner, admin, auth (≈1,480 keys each) | next-intl, ICU syntax (`{name}`, `{count, plural, …}`) |
| `src/messages/site/ka.json`, `…/en.json` | Public pages: home (`landing.*`), about, how it works, pricing, contact, policies (≈277 keys each) | Structured blocks (`sections`, `items`); inline tokens `{{fact.*}}`, `{{merchant.*}}`, `{{price}}`; markdown links `[text](/path)`; `**bold**` |
| `src/lib/payments/confirmation-html.ts` | Payment and contract confirmation document (KA/EN) | Legal/financial: owner + legal approval for any change |
| `src/lib/partners/login-email.ts` | Partner activation/reset emails (bilingual, hard-coded) | |
| `src/lib/greetings/moment-format.ts` | Month/day names, time-zone city names | |
| `src/lib/qr/handovers.ts` | Central-stock partner **name stored in the database** | Not copy: never change for wording reasons |
| `src/app/manifest.ts`, `src/app/layout.tsx` | App name, page title template, description | |
| Component literals | A few hard-coded `aria-label`s (e.g. `memory-galaxy.tsx` "Close") | Move to catalogs when touched |

Locale rules (`src/lib/i18n/request.ts`): Georgian is the default; `Accept-Language` is ignored; the
sender/recipient pages render in the greeting's own locale, not the visitor's.

## 2. Workflow for any copy change

1. **Classify** the text: surface, audience, register (BRAND_VOICE §5), and whether it is legal,
   financial, security or consent wording (§4 below).
2. **Look up terms** in TERMINOLOGY_KA_EN.md; search both catalogs for existing wording
   (`grep -n "…" src/messages/*.json src/messages/site/*.json`).
3. **Verify facts in code** before stating them: limits (`src/lib/validation/content-types.ts`,
   `greeting-text.ts`), availability (`src/lib/greetings/availability.ts`), prices (DB via
   `src/lib/payments/pricing.ts`), states (`src/db/schema/enums.ts`), flags (`src/lib/env.ts`).
4. **Write both languages from the meaning**, not from each other (§3).
5. **Keep structure identical**: same keys, same placeholders, same tokens and links, same block
   types and order in site sections.
6. **Run the checks** in COPY_QA_CHECKLIST.md §1, then the visual pass for changed screens.
7. **Record** decisions in TERMINOLOGY_KA_EN.md and resolved findings in COPY_AUDIT.md.

## 3. Bilingual rules

- Georgian and English get equal care. Neither is the "source".
- Both must carry the same function, meaning, prices, financial conditions, rights and obligations,
  feature availability, technical limits and action outcomes. Style may differ; facts may not.
- Preserve every `{placeholder}`, ICU plural/select block, `{{token}}`, markdown link target and
  HTML entity. Do not translate placeholder names. Georgian usually needs no plural branches (a
  numeral takes a singular noun) — keep ICU branches in English only, as the catalogs already do.
- Never add, delete or rename keys during a wording change. Report missing, duplicated or unused keys
  instead (last audit: 0 missing, 0 extra in both catalogs).
- English is written for an international reader: plain, natural, British spelling as already used
  (colour, jewellery, finalised).

## 4. Protected text: legal, financial, consent, security

Changes to the following require **separate owner approval** (and, for legal text, the lawyer review
track — see the `docs/legal-final-draft` branch, notes L1–L16). Proofreading is not legal
certification; say so when you deliver it.

- Terms and Conditions, Privacy Policy, Delivery and Refunds (`site.privacy|terms|refunds`).
- Checkout consents and their behaviour: `wizard.checkout.legal.consent`,
  `wizard.checkout.legal.activationConsent`, age notice, VAT notice, seller block. Never change
  checkbox defaults, server-side enforcement, consent recording or versioning; changing a consent
  string changes its recorded hash (see `noStatements` in `confirmation-html.ts`).
- Effective dates, merchant identity fields, payment disclosures, refund eligibility, commission
  rules, chargeback and payout explanations.
- Any statement about privacy, security, availability periods or what partners/admins can see.

For these, produce a proposal (old → new, with reason and risk) instead of editing.

## 5. State honesty (UX)

- Never call an operation done before the app state confirms it. Payment states in the UI:
  processing → verifying → payment received / activating → activated; failed; cancelled;
  still verifying. "Payment received" is not "greeting activated".
- Keep distinct: QR assignment (მინიჭება), handover (გადაცემა), activation (გააქტიურება), greeting
  creation (მილოცვის შექმნა), opening (გახსნა), sale (გაყიდვა — only after verified payment).
- Every error says what happened and, when known, what to do next. Payment errors always say whether
  money was taken.

## 6. Tests that read copy

Changing copy can break tests that assert on text. Before shipping a wording change:

- `npm run verify:site-content` (static, no DB): structure parity, tokens, Georgian-only KA,
  product facts vs code, no hard-coded prices.
- Search e2e specs for the old string: `grep -rn "old text" e2e/` (e.g. `site-pages`, `locale`,
  `greeting-flow`, `signature-experience`, `public-content`, `theme-picker` specs).
- `npm run typecheck` and `npm run lint` if any `.ts/.tsx` changed.

## 7. What this system does not authorise

Copy work never changes payment logic, BOG integration, refunds, feature flags, prices, commission
rates, schema, records, auth, RLS, API contracts, env vars, production config or user-generated
content. It never runs migrations, deploys, pushes or commits without owner approval.
