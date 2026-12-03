# QR STARR — Georgian / English terminology (canonical)

Status: **v2, 2026-12-03 — owner decisions D-1…D-10 approved** (see §6). Earlier "DECIDE" markers are
resolved as recorded in §6; where a row and §6 disagree, §6 wins. "Current" describes what the live catalogs (`src/messages/{ka,en}.json`,
`src/messages/site/{ka,en}.json`, at commit d4b38f7) actually say, verified by reading them.

Rules:

- Terminology never changes internal values: enum values (`DRAFT`, `ACTIVE`, `DISTRIBUTED`…), API
  fields, database values, translation **keys** and status identifiers stay as they are. Only the
  displayed string changes.
- Customer-facing and admin wording may differ only where this table says so.
- When a term is not listed, search both catalogs for the existing wording before inventing one, then
  add it here.

## 1. Core product

| English | Approved / recommended Georgian | Context and surfaces | Alternatives (when) | Avoid | Current state |
|---|---|---|---|---|---|
| Greeting | **მილოცვა** | Everywhere: product, site, wizard, admin | — | **მისალმება** (= "hello"), მესიჯი | OK, except admin moderation uses მისალმება (CA-002) |
| Digital greeting | **ციფრული მილოცვა** | Site, pricing, legal, confirmations | — | ელექტრონული ბარათი | OK |
| Message (the written text of a greeting) | **წერილი** in prose; **ტექსტი** for compact labels and step names | Site uses წერილი; wizard step "ტექსტი" | მილოცვის ტექსტი | შეტყობინება for the letter (reserve for notifications and voice), მესიჯი | D-4 approved |
| Recipient | **ადრესატი** | Sender flow, site, legal, confirmation | — | მიმღები (already means the destination partner in handover errors) | D-3 approved: ადრესატი; მიმღები only for the receiving partner in handovers |
| Sender | **გამგზავნი** | Site, legal | — | მჩუქებელი, საჩუქრის გამცემი (both appear once) | Mostly OK (CA-012) |
| Gift | საჩუქარი | Everywhere | — | — | OK |
| QR card / card | **QR ბარათი** / **ბარათი** | Physical card | — | ქარდი, თეგი | OK |
| QR code | **QR კოდი** | Everywhere | — | კიუარ კოდი | OK |
| Theme / design | **დიზაინი** | All customer surfaces | თემა only in internal/technical notes | თემა in UI | Admin funnel and moderation still say თემა (CA-014) |
| Create Your Own | **საკუთარი დიზაინი** (D-5) | Picker tile, Studio | — | „შექმენი თავად“ (old) | Approved |
| Design Studio | დიზაინის სტუდია | Studio | — | — | OK |
| Preview | Prose: **წინასწარი ნახვა**; compact labels/badges/buttons: **გადახედვა** | Site and legal use prose; wizard uses labels | — | ცოცხალი გადახედვა (calque of "live preview"), ნახვა alone | D-6 approved |
| Live preview | **გადახედვა** or **ასე გამოჩნდება** | Wizard, Studio | — | ცოცხალი გადახედვა | CA-030 |
| Voice message / voice note | **ხმოვანი გზავნილი** (customer product copy, D-7) | Landing, wizard, recipient | ხმა (short tile label); legal texts keep ხმოვანი შეტყობინება until approved | აუდიომესიჯი | Approved |
| Video message | ვიდეომილოცვა (recipient) / ვიდეო (labels) | Recipient, wizard | — | ვიდეომესიჯი | OK |
| Song / Our Song | სიმღერა / „ჩვენი სიმღერა“ | Music | — | ტრეკი | OK |
| Memories / keepsakes (photos, video, voice) | მოგონებები | Wizard, recipient | — | სუვენირები | OK |
| Envelope / seal | კონვერტი / ბეჭედი (wax: ცვილის ბეჭედი) | Studio, recipient | — | — | OK |
| Draft | **მონახაზი** | Status, admin, FAQ | — | პროექტი (only for a draft *document/policy*) | Service page says პროექტი for a greeting draft (CA-019) |
| Scheduled reveal | **დაგეგმილი გახსნა** (feature); UI: „როდის გაიხსნას?“, „გაიხსნება: {when}“ | Wizard timing, lock screen, confirmation | მილოცვის დაგეგმილი გახსნა (long form) | დაყოვნებული გაგზავნა | OK; name approval pending |
| Countdown | ათვლა | Wizard, recipient | — | ტაიმერი (in customer copy) | OK |
| Activation (customer) | **გააქტიურება** | Sender flow, site, legal | — | აქტივაცია in customer copy | OK |
| Activation (admin/ledger) | **გააქტიურება**; *აქტივაცია* tolerated in dense admin tables | Admin pricing, sales trace | — | — | CA-017 (P3) |
| Opening / opened (recipient views) | გახსნა / გახსნილი | Recipient, analytics | — | ნახვა for "open" | OK |

## 2. Payment and money

| English | Georgian | Context | Avoid | Current state |
|---|---|---|---|---|
| Payment | **გადახდა** | Everywhere | — | OK |
| Checkout (our step) | **გადახდის ეტაპი** | Pricing page, wizard | — | OK |
| Bank payment page | **ბანკის დაცული გადახდის გვერდი** | Site, legal | Calling our step "the payment page" | OK |
| Price | ფასი | | ღირებულება in UI | OK |
| Activation fee | **გააქტიურების საფასური** | Site, legal, checkout | საკომისიო (that is the partner's commission) | Checkout says "დამალული საკომისიო" for "hidden fees" (CA-021) |
| Amount, total | თანხა, სულ | | | OK |
| Currency | `N ₾` in UI (formatter); "ქართული ლარი (GEL)" in prose | | ლ., GEL after numbers in UI | OK |
| Charged / not charged | თანხა ჩამოგეჭრათ / არ ჩამოგეჭრათ | Checkout | | OK |
| Refund | **თანხის დაბრუნება**; admin short label: დაბრუნება | | რეფანდი | OK |
| Chargeback | ჩარჯბექი (admin only) | Admin | — | OK |
| Commission | **საკომისიო** (partner's share only) | Partner, admin | Using it for customer fees | See CA-021 |
| Payout (paying a partner its commission) | **გადარიცხვა** (noun pl. გადარიცხვები) | Partner dashboard, admin | ანგარიშსწორება, თანხის გატანა (implies partner-initiated withdrawal) | D-8 approved |
| Unpaid balance | გადასახდელი ნაშთი | | | OK |
| Order | შეკვეთა | | | OK |
| Payment confirmation (document) | გადახდის დადასტურება | Success screen, PDF/HTML | ქვითარი unless it is a fiscal receipt | OK |
| VAT | დღგ; "არ არის რეგისტრირებული დღგ-ის გადამხდელად" | Site, checkout | Two different formulations (CA-024) | Legal approval |

## 3. Partner, inventory and handover

| English | Georgian | Context | Avoid | Current state |
|---|---|---|---|---|
| Partner | **პარტნიორი**; partner shop: პარტნიორი მაღაზია | | | OK |
| Partner dashboard | პარტნიორის პანელი | | | OK |
| Batch | პარტია | | | OK |
| Inventory / stock | **მარაგი** everywhere (D-9) | Partner, admin | ინვენტარი | Approved |
| Central stock | ცენტრალური საწყობი | Admin | | OK |
| Issued (cards generated for a partner) | გაცემული | Partner stats | | OK |
| Distributed (handed out with gifts) | **გავრცელებული** | Status, partner hints | გაცემული for this meaning (CA-020) | Mixed |
| Handover / transfer (admin → partner) | **გადაცემა** | Admin, partner | | OK |
| Assign (scan & assign) | **მინიჭება** | Admin scanner | | OK |
| Assignment ≠ handover ≠ activation ≠ greeting creation ≠ sale | Keep distinct: მინიჭება · გადაცემა · გააქტიურება · მილოცვის შექმნა · გაყიდვა | | | OK; "handing a card to a customer is not a sale" is stated correctly |
| Sale (counted only after verified payment) | გაყიდვა | | | OK |
| Scanned | დასკანერებული / სკანირებული (stats) | | | OK |
| Available | ხელმისაწვდომი | | | OK |
| Blocked / suspended | დაბლოკილი (card/greeting) / შეჩერებული (partner, account) | | შეჩერებული for "stuck" (CA-031) | Mixed |

## 4. Accounts and security

| English | Georgian | Avoid | Current state |
|---|---|---|---|
| Sign in / Sign out | შესვლა / გასვლა | ლოგინი | OK |
| Account / login | ანგარიში | | OK |
| Two-step sign-in (MFA) | **ორეტაპიანი შესვლა** / **ორეტაპიანი ვერიფიკაცია** | ორფაქტორიანი, ორსაფეხურიანი (both appear) | CA-018 |
| Authenticator app | ავთენტიფიკატორის აპი | | OK |
| Password reset | პაროლის აღდგენა | | OK |
| Admin (UI label) / Administrator (role) | ადმინი / ადმინისტრატორი | | OK |

## 5. Units and typography

- Megabytes: **MB** in both languages (D-10).
- Quotation marks in Georgian: „…“. In English: “…” (curly), as the site already does.
- Georgian ordinals: 43-ე, 1-ლი. Numbers take a singular noun: 3 ფოტო, 5 დღე (the catalogs do this
  correctly; ICU plurals are needed only in English).
- Latin-script names take hyphenated case endings: Spotify-ის, YouTube-ზე, QR Starr-ის.

## 6. Owner decisions (approved 2026-12-03)

| ID | Decision (approved) | How it is applied |
|---|---|---|
| D-1 | **Informal შენ** on the consumer landing page, the sender experience (card states, entry, wizard, Studio, music, timing, preview, checkout UI, success) and the recipient experience. **Formal თქვენ** for partners, administration, official communication and legal content. | Formal: partner portal, admin, partner emails, the information pages (about, how it works, pricing, contact) and the policies, the checkout legal block (`wizard.checkout.legal.*`) and the confirmation document. Consent statements stay first person. Wedding/couple texts may use plural თქვენ. |
| D-2 | **QR STARR** is the canonical brand name in customer-facing running text. | Logos, URLs, identifiers, registered legal names and stored data are not changed. Policies and the confirmation document keep their current form until legal approval. |
| D-3 | **ადრესატი** = greeting recipient; **მიმღები** allowed in inventory/handover contexts (receiving partner). | |
| D-4 | **წერილი** for emotional/narrative text; **ტექსტი** for compact functional labels. | „შეტყობინება“ is no longer used for the written message. |
| D-5 | Create Your Own = **„საკუთარი დიზაინი“**. | |
| D-6 | **წინასწარი ნახვა** in sentences and full titles; **გადახედვა** in compact labels, badges and buttons; the same action keeps the same word everywhere. | |
| D-7 | **ხმოვანი გზავნილი** in customer-facing product copy. | Protected legal wording (policies, consents, confirmation document) keeps „ხმოვანი შეტყობინება“ until separately approved. |
| D-8 | Payout = **გადარიცხვა**. | „ანგარიშსწორება“ removed from payout contexts. |
| D-9 | Inventory = **მარაგი**. | Also in admin navigation and titles. |
| D-10 | File sizes in **MB**. | |
