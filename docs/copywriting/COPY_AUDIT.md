# QR STARR — Copy audit

- **Date:** 2026-12-03 · **Commit audited:** d4b38f7 (= live production tip, `feat/render-low-cost-hosting`)
- **Method:** full side-by-side read of `src/messages/{ka,en}.json` (1,480 keys each) and
  `src/messages/site/{ka,en}.json` (277 keys each, excluding the three policy bodies — see Scope);
  scripted key/placeholder parity; claims checked against code constants; grep for hard-coded copy.
- The audit itself changed no copy; see "Implementation status" for what was applied afterwards.
- Priorities: **P0** misleading financial/legal/security/critical communication · **P1** significant
  UX problem, wrong outcome, serious language error · **P2** brand inconsistency, awkward localization,
  unclear terminology · **P3** minor style.
- "Owner approval": **Yes** = legal, financial, payment, privacy, brand or terminology decision;
  **No** = pure language fix with unchanged meaning (still part of the gated implementation phase).
- Visual overflow was **not** tested in a browser in this audit; overflow notes are marked *Potential*.

## Summary

| Priority | Count | Theme |
|---|---|---|
| P0 | 1 | Privacy claim in Studio contradicts the product's access model |
| P1 | 5 | "Greeting" mistranslated in admin; wrong threshold in admin; register mixing in sender flow; "instantly" activation claim; KA/EN meaning gap on pricing pages |
| P2 | 27 | Terminology drift, calques, payment-copy precision, brand spelling, an English accessible name on the recipient view |
| P3 | 21 | Style, ambiguous short buttons, hard-coded limits that should be interpolated |

Verified OK: key parity 0 missing/0 extra in both catalog pairs; placeholder parity (only ICU plural
branches differ, which is correct for Georgian); `npm run verify:site-content` 65/65; prices are never
hard-coded (formatter `N ₾`, DB-resolved); hard-coded limits that exist today match the code
(photos 3, voice 60 s, backdrop 15 MB, batch 2,000, handover 500, availability 12 months).

## Implementation status (2026-12-03, branch `docs/copywriting-system`, local)

Owner decisions D-1…D-10 approved 2026-12-03. The findings below were implemented in the copy commit
that follows this document; "Proposed" texts further down are the original audit proposals — the
implemented wording is in the catalogs and may differ where register (D-1) or payment-state checks
required it.

| Status | Findings |
|---|---|
| **Done** | P0 CA-001 · P1 CA-002, CA-003 (code: `{hours}` from `DRAFT_RELEASE_MIN_IDLE_HOURS`), CA-004 (consumer namespaces → შენ; partner/admin/info pages stay თქვენ), CA-005 · P2 CA-007, CA-008, CA-009 (catalog running text → QR STARR), CA-010, CA-011, CA-012 (about page; `home.*` is unused), CA-013 (ადრესატი, kept "ნახა" = "viewed" to match the metric), CA-014, CA-015, CA-016 (partner note only), CA-018 (except the banner), CA-019, CA-020, CA-021, CA-022, CA-023, CA-025, CA-026, CA-027, CA-028, CA-029, CA-030, CA-031, CA-032 (code: `common.close` passed down), CA-034 (EN "Gallery print", not "Fine print", which means small legal text) · P3 CA-035…CA-042, CA-044…CA-051, CA-055 |
| **Deferred — owner/legal approval** | CA-006 (pricing/how-it-works commercial terms), CA-016/CA-018 in `nav.mfaPausedBanner` (protected MFA-pause banner), CA-024 (VAT wording, lawyer), CA-052 (time claim), CA-053 (recipient "Made with"), "QR Starr" and „ხმოვანი შეტყობინება“ inside policies, `wizard.checkout.legal.*`, `confirmation-html.ts`, `site.footer.copyright`, `src/app/manifest.ts` |
| **Deferred — low value / code work** | CA-033 (dense admin tables), CA-043 (`home.*` namespace is unused), CA-054 (interpolating limits needs code changes) |

Payment-state rule applied (CA-005): "you haven't been charged" stays only where the state proves it —
`paymentFailed` (server verdict FAILED/CANCELED or simulated failure) and `closedBody` (checkout
closed before any payment was created). It was removed from `cancelledMessage` (set from the return
URL, not a server verdict) and `errorGeneric` (shown for several failure points, not all before a
payment exists).

---

## P0

### CA-001 · Studio background photo: false privacy promise
- **Lang:** KA + EN · **Surface:** Create Your Own studio, background photo step
- **File / key:** `src/messages/{en,ka}.json` → `wizard.design.photo.hint`
- **Existing EN:** JPEG, PNG or WebP, up to 15 MB. Only you and the recipient can see it.
- **Existing KA:** JPEG, PNG ან WebP, 15 მბ-მდე. ხედავთ მხოლოდ თქვენ და ადრესატი.
- **Proposed EN:** JPEG, PNG or WebP, up to 15 MB. It becomes part of your greeting, so anyone who opens the greeting will see it.
- **Proposed KA:** JPEG, PNG ან WebP, 15 MB-მდე. ფოტო მილოცვის ნაწილი გახდება და მას ნახავს ყველა, ვინც მილოცვას გახსნის.
- **Why:** The site states the opposite access model: "Anyone who holds an activated card, or has its link, can open the greeting. There is no password" (`about.sections` card-and-greeting, `service.sections` limitations, `landing.trust.faq`). Telling a sender that a personal photo is visible only to two people is a misleading privacy/security statement.
- **Risk:** Privacy-policy inconsistency; sender over-shares on a false premise. Copy-only fix.
- **Owner approval:** Yes (privacy wording).

## P1

### CA-002 · Admin moderation calls a greeting „მისალმება“ ("hello")
- **Lang:** KA (EN capitalisation) · **Surface:** Admin → Moderation
- **File / keys:** `src/messages/ka.json` → `admin.moderation.subtitle`, `findTitle`, `searchPlaceholder`, `noResult`, `blockThisGreeting`, `unblockThisGreeting`
- **Existing KA:** იპოვეთ მისალმება… / მისალმების ძებნა / საჯარო QR კოდი ან მისალმების ID / …მისალმება ვერ მოიძებნა. / მისალმების დაბლოკვა / მისალმების განბლოკვა
- **Proposed KA:** იპოვეთ მილოცვა, განიხილეთ საჩივრები და საჭიროებისამებრ დაბლოკეთ ან განბლოკეთ. / მილოცვის ძებნა / საჯარო QR კოდი ან მილოცვის ID / ამ იდენტიფიკატორით მილოცვა ვერ მოიძებნა. / მილოცვის დაბლოკვა / მილოცვის განბლოკვა
- **EN:** also lowercase "Greeting" mid-sentence ("Find a greeting", "Block this greeting").
- **Why:** მისალმება means a salutation; the product term everywhere else is მილოცვა. On a blocking action this is a serious lexical error.
- **Risk:** Operator confusion on a moderation action. None functional.
- **Owner approval:** No.

### CA-003 · Admin "no stale drafts" says 14 days; the rule is 24 hours
- **Lang:** KA + EN · **Surface:** Admin → Moderation → Abandoned drafts (empty state)
- **File / key:** `admin.moderation.noStaleDrafts` (rendered in `src/components/admin/moderation-panel.tsx:285`)
- **Existing EN / KA:** No abandoned drafts older than 14 days. / 14 დღეზე მეტი ხნის მიტოვებული მონახაზი არ არის.
- **Code:** `DRAFT_RELEASE_MIN_IDLE_HOURS = 24` (`src/lib/greetings/release.ts:31`); the panel title already says "24 hours".
- **Proposed EN / KA:** No drafts idle for 24 hours or more. / 24 საათზე მეტხანს უმოქმედო მონახაზი არ არის.
- **Implementation note:** better to pass `{hours}` from the constant to both the title and this string (small code change, implementation phase).
- **Risk:** Admin may release or ignore drafts on a wrong assumption.
- **Owner approval:** No.

### CA-004 · Sender flow mixes შენ and თქვენ on the same screens
- **Lang:** KA · **Surface:** Wizard (music, timing), picker tile, Studio
- **Keys (informal შენ in a formal flow):** `wizard.music.label`, `wizard.music.error.*` (empty, tooLong, shortLink, invalid, save, remove, notSupported), `wizard.music.added`, `wizard.timing.errors.*` (past, too_far, nonexistent, invalid, before_unlock, invalid_input, titleRequired, save), `wizard.timing.blocked`, `themes.create-your-own.name` / `wizard.design.tileName` („შექმენი თავად“, while `tileHint` says „ყველა დეტალი თქვენი“)
- **Examples existing → proposed:** ჩასვი Spotify-ის ან YouTube-ის ბმული → ჩასვით Spotify-ის ან YouTube-ის ბმული · ვერ შევინახეთ. სცადე ხელახლა. → ვერ შეინახა. სცადეთ ხელახლა. · დაემატა შენს მილოცვას → დაემატა თქვენს მილოცვას · აირჩიე მომავალი დრო. → აირჩიეთ მომავალი დრო. · დაარქვი დღეს სახელი. → დაარქვით დღეს სახელი. · გასაგრძელებლად დაასრულე ათვლა ან გამორთე. → გასაგრძელებლად დაასრულეთ ათვლის მორგება ან გამორთეთ. · შექმენი თავად → საკუთარი დიზაინი (D-5)
- **Why:** The rest of the sender flow (`wizard.message.*`, `wizard.media.*`, `wizard.checkout.*`) is formal; music and timing sit on the same screens. Recipient-facing strings (`greeting.*`, `scheduled.stalledHint`, theme openings) are intentionally informal and must stay so.
- **Risk:** Perceived sloppiness on a premium flow. None functional.
- **Owner approval:** Yes (register policy D-1).

### CA-005 · "Goes live instantly" before payment is confirmed
- **Lang:** EN + KA · **Surface:** Checkout → "What happens next"
- **Key:** `wizard.checkout.next1`
- **Existing EN / KA:** Your greeting goes live on this card instantly. / მილოცვა ბარათზე მაშინვე გააქტიურდება.
- **Proposed EN / KA:** Your greeting is activated on this card as soon as the payment is confirmed. / გადახდის დადასტურებისთანავე მილოცვა ამ ბარათზე გააქტიურდება.
- **Why:** Activation follows payment confirmation, which can take time (`wizard.checkout.verifying`, `stillVerifying*`, up to 30 minutes per the same flow); the how-it-works page already says "as soon as your payment is confirmed". With Scheduled Reveal the greeting is activated now but opens later — the sender is told that elsewhere (`scheduled.senderBody`).
- **Risk:** Support load and distrust when activation is not immediate.
- **Owner approval:** Yes (payment communication).

### CA-006 · Pricing/how-it-works: KA narrows "terms for the card" to "delivery terms"
- **Lang:** KA vs EN · **Surface:** Public pages: How it works, Pricing
- **Keys:** `service.sections` (id `what-you-buy`, 3rd paragraph), `pricing.sections` (id `physical-card`, 2nd paragraph) in `src/messages/site/*.json`
- **Existing EN:** The partner shop sets its own terms for the card.
- **Existing KA:** ბარათის მიწოდების პირობებს პარტნიორი მაღაზია ადგენს.
- **Proposed KA:** ბარათთან დაკავშირებულ პირობებს პარტნიორი მაღაზია ადგენს.
- **Why:** EN covers all terms (including any price the shop charges for the card); KA says only "delivery terms". The two languages state different commercial conditions on a pricing page.
- **Risk:** Consumer-information inconsistency on a financial page.
- **Owner approval:** Yes (financial/legal; route through lawyer review).

## P2

### CA-007 · Unverifiable behaviour claim
- **Key:** `wizard.media.subtitle` · **Surface:** Wizard media step
- **Existing EN / KA:** All optional — but a voice note is the part people replay. / ყველაფერი არასავალდებულოა, თუმცა ხმოვან შეტყობინებას ყველაზე ხშირად უსმენენ თავიდან.
- **Proposed EN / KA:** All optional. Add a few photos, a video or your voice. / ყველაფერი არასავალდებულოა. შეგიძლიათ დაამატოთ ფოტოები, ვიდეო ან თქვენი ხმა.
- **Why:** Presents a usage statistic nobody has measured (BRAND_VOICE §7). · **Risk:** low · **Owner approval:** No.

### CA-008 · Calque „რაღაც არასწორად წავიდა“ / „რაღაც შეცდომა მოხდა“
- **Keys:** `common.error`; `wizard.checkout.errorGeneric`; `partnerAccess.errors.failed`; `handover.errors.unknown`
- **Proposed KA:** დაფიქსირდა შეცდომა. · ჩვენს მხარეს დაფიქსირდა შეცდომა. თანხა არ ჩამოგეჭრათ — სცადეთ ხელახლა. · დაფიქსირდა შეცდომა. სცადეთ ხელახლა. · დაფიქსირდა შეცდომა — სცადეთ ხელახლა.
- **Why:** Literal "something went wrong". EN is fine. · **Risk:** none (checkout meaning unchanged) · **Owner approval:** No (checkout string: inform owner).

### CA-009 · Brand name written two ways
- **Where:** "QR Starr" in `common.appName`, manifest, site pages, footer, success, auth; "QR STARR" in `landing.locations.*`, `partnerAccess.*`, `handover.*`, `admin.locations.*`, `src/lib/partners/login-email.ts`, and the stored central-stock name in `src/lib/qr/handovers.ts:75`.
- **Proposed:** pick one running-text form (D-2) and apply to catalogs and emails; leave stored data unchanged.
- **Owner approval:** Yes (brand).

### CA-010 · Preview: three words for one thing
- **Keys:** site/legal use „წინასწარი ნახვა“; wizard uses „გადახედვა“ (`wizard.preview.badge`, `wizard.toPreview`, `wizard.sig.steps.preview`, `sender.entry.factPreviewValue`, `wizard.backToPreview`); landing uses „ნახვა გადახდამდე“ (`landing.hero.assurances`, `landing.pricing.included`).
- **Proposed:** prose „წინასწარი ნახვა“, compact labels „გადახედვა“ (TERMINOLOGY D-6); `landing.*` assurances → „წინასწარი ნახვა გადახდამდე“ if it fits (*Potential* overflow at 320 px).
- **Owner approval:** Yes (terminology).

### CA-011 · The written message has four names
- **Keys:** „წერილი“ (`about`, `service`, `landing.experiences.message.title`), „შეტყობინება“ (`landing.demo.beats`, `landing.steps.items`, `landing.experiences.lead`, `landing.trust.items`), „ტექსტი“ (`sender.entry.addMessage`, `wizard.steps.message`, `wizard.checkout.items.message`), „მილოცვა“ (`wizard.message.title`, `wizard.message.label`).
- **Proposed:** „წერილი“ in prose, „ტექსტი“ in compact labels (D-4); keep „შეტყობინება“ for voice messages and notifications only.
- **Owner approval:** Yes (terminology).

### CA-012 · Sender has three names
- **Keys:** `home.how.wordsLine` („მჩუქებელი“), `about.sections` what-is-qr-starr („საჩუქრის გამცემის მიერ“), elsewhere „გამგზავნი“.
- **Proposed KA:** „გამგზავნი წერს და ურთავს მოგონებებს“; „…შექმნილს გამგზავნის მიერ“.
- **Owner approval:** No.

### CA-013 · Recipient term in admin funnel
- **Key:** `admin.dashboard.funnel.stages.recipientViewed` · **Existing KA:** მიმღებმა ნახა · **Proposed:** ადრესატმა გახსნა
- **Why:** Customer copy uses ადრესატი; „მიმღები“ already means the destination partner in `handover.errors.same_partner`. Also "viewed" vs "opened" (D-3).
- **Owner approval:** Yes (terminology D-3).

### CA-014 · "Theme" in admin vs "design" everywhere else
- **Keys:** `admin.dashboard.funnel.stages.themeSelected` (თემა არჩეულია), `admin.moderation.themeLabel` (თემა)
- **Proposed KA:** დიზაინი არჩეულია / დიზაინი · EN: Design selected / Design · **Owner approval:** No.

### CA-015 · Inventory: ინვენტარი vs მარაგი
- **Keys:** `nav.inventory`, `handover.inventory.title`, `handover.inventory.physicalTitle`, `handover.detail.back`, central-stock note („QR ინვენტარიდან“) vs partner-facing „მარაგი“ (`handover.partner.*`, `handover.done.body`, `partnerAccess.qrResults.inStock`).
- **Proposed:** „მარაგი“ for partner-facing text; admin may keep „QR ინვენტარი“ as a page name (D-9). **Owner approval:** Yes.

### CA-016 · Payout called „ანგარიშსწორება“ in two places
- **Keys:** `nav.mfaPausedBanner`, `handover.inventory.central.partnerPageNote` (elsewhere „გადარიცხვა“).
- **Proposed KA (banner):** …თანხის დაბრუნება, ჩარჯბექი, გადარიცხვები, ფასები და გადახდების შეჯერება გათიშულია, სანამ არ აღდგება.
- **Owner approval:** Yes (financial banner wording, D-8).

### CA-018 · Two-step sign-in has three names
- **Keys:** `nav.mfaPausedBanner` („ორფაქტორიანი შესვლა“), `partnerAccess.errors.mfa_required` („ორსაფეხურიანი ვერიფიკაცია“), `auth.mfa.*` („ორეტაპიანი შესვლა“).
- **Proposed:** „ორეტაპიანი შესვლა“ / „ორეტაპიანი ვერიფიკაცია“ everywhere. **Owner approval:** No.

### CA-019 · Greeting draft called „პროექტი“ on How it works
- **Key:** `service.sections` (id `how-cards-work`, item 3): „…პროექტის გაგრძელებას ვეღარ შეძლებთ.“
- **Proposed KA:** „…მონახაზის გაგრძელებას ვეღარ შეძლებთ.“ (as the FAQ already says)
- **Owner approval:** Yes (public information page with legal markers).

### CA-020 · "Mark as distributed" translated as „გაცემულად“
- **Key:** `partner.dashboard.batchesHint` · **Existing:** დაბეჭდეთ ბარათები და მონიშნეთ გაცემულად, როცა საჩუქრებთან ერთად გაიცემა.
- **Proposed:** დაბეჭდეთ ბარათები და მონიშნეთ გავრცელებულად, როცა საჩუქრებთან ერთად გაყიდით.
- **Why:** „გაცემული“ is the label for *Issued* (`partner.dashboard.stats.issued`); the action sets *Distributed*. · **Owner approval:** No.

### CA-021 · "No hidden fees" translated with „საკომისიო“
- **Key:** `wizard.checkout.explanation` · **Existing KA:** ერთჯერადი გადახდა — გამოწერისა და დამალული საკომისიოს გარეშე.
- **Proposed KA:** ერთჯერადი გადახდა — გამოწერისა და დამალული გადასახდელების გარეშე.
- **Why:** „საკომისიო“ is the partner's commission in this product; on checkout it reads as "no hidden commission". · **Owner approval:** Yes (checkout).

### CA-022 · "We'll activate your card" (it is the greeting)
- **Key:** `wizard.checkout.stillVerifyingBody` · **Proposed EN:** …we'll activate your greeting as soon as it's confirmed… · **KA:** …მილოცვას დადასტურებისთანავე გავააქტიურებთ…
- **Owner approval:** Yes (payment wording; meaning otherwise unchanged).

### CA-023 · "Payments open soon" promises a date nobody set
- **Keys:** `wizard.checkout.closedTitle`, `wizard.checkout.closedBody`
- **Proposed EN:** Online payment isn't available yet / …Come back to this card later to activate it; you haven't been charged.
- **Proposed KA:** ონლაინ გადახდა ჯერ მიუწვდომელია / …გასააქტიურებლად მოგვიანებით დაბრუნდით ამ ბარათზე; თანხა არ ჩამოგეჭრათ.
- **Owner approval:** Yes (checkout).

### CA-024 · VAT notice worded differently on site and checkout
- **Keys:** `site.vatStatuses.NOT_REGISTERED` / `site.vatNotices.NOT_REGISTERED` („არ არის რეგისტრირებული დღგ-ის გადამხდელად“) vs `wizard.checkout.legal.vat.NOT_REGISTERED` („არ არის დღგ-ის გადამხდელი“).
- **Proposed:** one formulation in both, chosen by the lawyer. **Owner approval:** Yes (legal).

### CA-025 · Tautology and subjectless verbs on success and checkout
- **Keys:** `success.banner`, `wizard.checkout.next2`, `wizard.checkout.next3`
- **Existing KA:** …აჩუქეთ საჩუქარი ბარათთან ერთად — დაასკანერებენ და გაიხსნება. / აჩუქეთ საჩუქარი ბარათთან ერთად. / დაასკანერებენ — და თქვენი მილოცვა გაიხსნება.
- **Proposed KA:** ზუსტად ამას ნახავს ადრესატი. საჩუქარს ბარათი დაურთეთ — დასკანერებისას მილოცვა გაიხსნება. / საჩუქარს ბარათი დაურთეთ. / ადრესატი ბარათს დაასკანერებს და თქვენი მილოცვა გაიხსნება.
- **Why:** „აჩუქეთ საჩუქარი“ = "gift the gift"; „დაასკანერებენ“ has no subject. · **Owner approval:** No (inform: checkout area).

### CA-026 · Calque in partner section title
- **Key:** `landing.partners.title` · **Existing KA:** მიეცით თქვენს ყველა საჩუქარს პირადი ხმა · **Proposed KA:** თქვენს საჩუქრებს — პირადი მილოცვა
- **Owner approval:** No.

### CA-027 · Awkward "unfolds before a single word"
- **Key:** `landing.demo.beats[1].text` · **Existing KA:** …ამიტომ მილოცვა ჯერ კიდევ სიტყვებამდე იშლება.
- **Proposed KA:** ყველა დიზაინს თავისი გახსნის ანიმაცია აქვს: ჯერ კონვერტი იხსნება, მერე ჩნდება სიტყვები.
- **Owner approval:** No.

### CA-028 · „ახლობელი“ for "intimate"
- **Key:** `themes.romantic.tagline` · **Existing:** ახლობელი, თბილი, რბილი შუქით · **Proposed:** მყუდრო, თბილი, რბილი შუქით
- **Why:** „ახლობელი“ means a close person/relative. · **Owner approval:** No.

### CA-029 · English: "As soon as it's sent"
- **Key:** `wizard.timing.openNow` (EN) · **Proposed EN:** Right away · **Why:** nothing is sent; the hint already says "the moment it's activated". · **Owner approval:** No.

### CA-030 · „ცოცხალი გადახედვა“ (calque of "live preview")
- **Keys:** `wizard.livePreview`, `wizard.design.preview` · **Proposed KA:** გადახედვა · **Owner approval:** No.

### CA-031 · "Stuck activations" as „შეჩერებული“ (= suspended)
- **Key:** `admin.reconcile.button` · **Proposed KA:** დაუსრულებელი გააქტიურებების გადამოწმება · **Why:** „შეჩერებული“ is the partner/account *suspended* status. · **Owner approval:** No.

### CA-032 · Hard-coded English accessible name on the recipient view
- **File:** `src/components/cinematic/memory-galaxy.tsx:313` (`aria-label="Close"`), reached from `cinematic-interlude.tsx` → `c3-opening.tsx` (recipient opening).
- **Proposed:** use the catalog (`common.close`: Close / დახურვა). Code change → implementation phase.
- **Status:** *Potential* — confirm the photo viewer renders in the production C3 path. · **Owner approval:** No.

### CA-033 · Activation price wording in admin uses აქტივაცია, customer uses გააქტიურება
- **Keys:** `admin.pricing.*`, `admin.partnerDetail.pricingHint`, `salesTrace.empty`, `payoutManager.statementActivations`, `partnerAccess.qrResults.colPaid`
- **Proposed:** „გააქტიურება“ (TERMINOLOGY §1); low priority in dense tables. · **Owner approval:** No.

### CA-034 · Brand words "Luxury" in Studio labels
- **Keys:** `wizard.design.bgGroups.paper` (Luxury paper / ძვირფასი ქაღალდი), `wizard.design.styles.photos.printed` (Luxury print / ძვირფასი ბეჭდვა)
- **Proposed EN / KA:** Fine paper / რჩეული ქაღალდი · Fine print / რჩეული ბეჭდვა. The design name "Luxury Vintage" is a product name — renaming is a separate owner decision.
- **Owner approval:** Yes (brand).

## P3

| ID | Key(s) | Existing | Proposed | Note |
|---|---|---|---|---|
| CA-035 | `wizard.sig.retryUpload` | თავიდან | ხელახლა ცდა | Ambiguous one-word button |
| CA-036 | `wizard.design.reset` | თავიდან | საწყისზე დაბრუნება | Same; *Potential* overflow |
| CA-037 | `wizard.sig.undo` | დაბრუნება | აღდგენა | Collides with refund/back vocabulary |
| CA-038 | `wizard.media.errorSize`, `wizard.voice.errorSize`, `wizard.design.photo.hint` | მბ | MB (D-10) | Site uses MB |
| CA-039 | `landing.steps.title` | Three steps, from shop to smile / სამი ნაბიჯი მაღაზიიდან ღიმილამდე | Three steps, from the shop to their phone / სამი ნაბიჯი — მაღაზიიდან ადრესატის ტელეფონამდე | Cliché |
| CA-040 | `about.steps[3].title`, `landing.steps.items[2].title` | დაასკანერებენ და გაიხსნება | ადრესატი ასკანერებს — მილოცვა იხსნება | Subjectless |
| CA-041 | `landing.steps.items[2].text` | …ზუსტად მაშინ, როცა საჩუქარი მიდის. | …ზუსტად მაშინ, როცა საჩუქარს მიიღებს. | "arrives", not "goes" |
| CA-042 | `landing.locations.title` (EN) | Where to Find QR STARR | Where to find QR STARR | Title case vs sentence case |
| CA-043 | `home.kicker` (KA) | QR Starr · საჩუქრის თანმხლები | QR Starr · სიტყვები, რომლებიც საჩუქარს ახლავს | KA dropped "words" |
| CA-044 | `landing.hero.secondary` | For florists and gift shops / პარტნიორი მაღაზიებისთვის | ყვავილებისა და საჩუქრების მაღაზიებისთვის | KA/EN differ; match `secondaryLink` |
| CA-045 | `wizard.design.animation.petals`, `.hearts` | ცვივა ფურცლები / მოფრენილი გულები | ფურცელცვენა / მოფარფატე გულები | Verb as label; "floating" ≠ "flew in" |
| CA-046 | `wizard.design.symbol.spark` (KA) | ვარსკვლავი QR STARR | QR STARR-ის ვარსკვლავი | Word order |
| CA-047 | `wizard.timing.styleHints.midnight` | ნახშირი და ოქრო | ნახშირისფერი და ოქროსფერი | Colours, not materials |
| CA-048 | `wizard.theme.title` (KA) | როგორი იყოს ეს საჩუქარი? | რა განწყობა ჰქონდეს მილოცვას? | Meaning drift (gift vs greeting) |
| CA-049 | `contact.sections` id `report` title (KA) | მილოცვის შესახებ შეტყობინება | საჩივარი მილოცვაზე | "Notification" ≠ "report" |
| CA-050 | `auth.loggingIn`, `partnerAccess.login.verifying` | შესვლა… | მიმდინარეობს შესვლა… | Reads as the button label |
| CA-051 | `admin.pricing.priceHint` (EN) | Leave as default to charge the platform price ({price}). | Leave empty to charge the default price ({price}). | Field is empty = default (`partner-pricing-manager.tsx:138–148`); KA already says „დატოვეთ ცარიელი“ |
| CA-052 | `sender.entry.factTimeValue` | ~2 min / ~2 წუთი | Owner to confirm with real timings | Unverified claim |
| CA-053 | `greeting.madeWith` | Made with QR Starr | Keep or remove — owner decision | Only commercial element on the recipient view |
| CA-054 | `wizard.media.photosHint`, `voiceHint`, `wizard.sig.slotVoice`, `wizard.design.photo.hint`, `createBatchForm.quantityHint`, `handover.targetHint`, `handover.batch.hint`, `handover.errors.too_many_cards`, `wizard.voice.errorType`, `qr.expiredBody` | Numbers typed into copy (3, 1 minute, 15 MB, 2,000, 500, formats, 12 months) | Interpolate from constants | All correct today; drift risk |
| CA-055 | `wizard.design.transition.dissolve` | გადადნობა | გაქრობა | „გადადნობა“ = melting |

Removed during review (not defects): Georgian countdown units without plural forms (correct
Georgian); `wizard.timing.openLater` „ჩემ მიერ“ (standard form); `landing.locations.distance` KA
without "away" (natural in Georgian). ID CA-017 was merged into CA-033.

## Hard-coded copy outside the catalogs (inventory)

| File | Content | Note |
|---|---|---|
| `src/lib/payments/confirmation-html.ts` | Payment and contract confirmation document, KA/EN | Legal — not audited for wording changes |
| `src/lib/partners/login-email.ts` | Partner activation/reset email subject, body, button (bilingual) | Uses "QR STARR" (CA-009) |
| `src/lib/greetings/moment-format.ts` | Month/day names, Georgian genitive city names | Correct; city list extendable |
| `src/lib/qr/handovers.ts:75` | Central-stock partner name (stored in DB) | Data, not copy — do not change |
| `src/app/manifest.ts` | "QR Starr" app name | CA-009 |
| `src/components/cinematic/memory-galaxy.tsx:313` | aria-label "Close" | CA-032 |

## Scope and limits

- **Not audited for wording:** the bodies of `site.privacy`, `site.terms`, `site.refunds` (legal; under
  separate lawyer review, notes L1–L16 on `docs/legal-final-draft`), `confirmation-html.ts`,
  `/lab/*` and `/print` beyond the card text, database-stored names, Supabase auth email templates.
- **Not tested visually.** Overflow items are *Potential* until checked with COPY_QA_CHECKLIST §3.
- Findings are based on commit d4b38f7; other branches with unreleased UI may differ.
