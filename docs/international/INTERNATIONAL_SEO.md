# International website readiness and SEO plan

> **Implemented 2026-12-03/04 (uncommitted, not deployed):** `/en` URL structure, canonical + hreflang, Open Graph per language, `sitemap.xml`, `robots.txt`, English landing `/en/digital-greetings` (flagged). Details and test results: `IMPLEMENTATION_2026-12-04.md`. Section 3 below is the original plan.

Date 2026-12-03. Audit of live https://qrapp.ge (English via the `NEXT_LOCALE=en` cookie), read-only. **No website change was made.** No keyword volumes or difficulty scores are given, because none were measured.

## 1. Website readiness audit (live, 2026-12-03)

| Area | Finding | Impact for international buyers | Priority |
|---|---|---|---|
| Language selection | One URL per page; language chosen by cookie (KA default, Accept-Language ignored). `<html lang="ka">` for crawlers | Search engines index only the Georgian version. English pages cannot rank. Shared links open in Georgian | **P1** |
| hreflang / canonical | None on any page | No language alternates; no duplicate-URL control | P1 |
| Open Graph / Twitter cards | **None** (no og:title, og:image, twitter:card) | Links shared on WhatsApp, Messenger, Pinterest or iMessage show no preview image. That matters most for a gift that is shared by link | **P1** |
| robots.txt / sitemap.xml | Both **404** | Crawl guidance missing | P2 |
| English titles and descriptions | Present and well written (e.g. "QR STARR — your words, inside the gift") | Good basis | — |
| English copy | Natural, on-brand; describes the **physical card with partner shops** model | International visitors cannot buy a physical card. The online gift page `/gift` is the relevant entry | P2 |
| Currency | Prices only in GEL ("All prices are in Georgian lari (GEL)") | Foreign buyers need a conversion hint. The card is charged in GEL | P2 |
| Checkout | Closed (`CHECKOUT_ENABLED=false`); foreign-card acceptance unverified | **Do not promote qrapp.ge internationally** until BOG confirms foreign cards (`INTERNATIONAL_PAYMENTS.md`) | P1 (gate) |
| Contact and trust | Contact page with merchant details, support hours in Georgia time, policies in EN | Adequate. Add a time-zone note ("we reply within 1 business day, Georgia time UTC+4") | P3 |
| Digital delivery explanation | `/gift` explains create → pay → deliver (QR, printable card, link) | Clear | — |
| Recipient page | No price or checkout; "Made with QR STARR" is plain text | Good for marketplace compliance | — |
| Ending copy | "Scan the card again whenever you'd like to open it." assumes a physical card | Confusing for link-only gifts | P2 (copy, owner) |
| Mobile | The product is mobile-first; earlier mobile QA passes exist (memory) | Not re-tested in this session | — |
| Accessibility | Not audited in this session | — | P3 |

### Domain
- WHOIS on 2026-12-03: `qrstarr.com`, `getqrstarr.com`, `qrstarrgifts.com` returned "No match", `qrstarr.co` "DOMAIN NOT FOUND", meaning they are probably unregistered. **Nothing was purchased.**
- **Benefit of .com:** recognizable for US/EU buyers; protects the brand. It is not required for Etsy (the shop lives on etsy.com) and gives no SEO advantage by itself. A .ge site can rank internationally with proper hreflang.
- **Recommendation:** owner registers `qrstarr.com` defensively (low cost, owner approval). Do **not** migrate the site. Later, point it at an English landing page or redirect to qrapp.ge/en once language URLs exist.

## 2. Search intent (qualitative, no volumes)

| Phrase | Intent | Who | Best landing |
|---|---|---|---|
| personalized digital gift | Transactional | Buyers abroad, last-minute | Etsy listings; later qrapp.ge/en/gift |
| interactive greeting card | Transactional / exploratory | Tech-curious gifters | Etsy listing 01, 10 |
| digital love letter | Transactional | Couples, LDR | Etsy listing 01, 05 |
| animated birthday card | Transactional, price-sensitive (dominated by free eCards) | Friends and family | Etsy listing 02 |
| QR code greeting card | Informational ("how does it work") + transactional | Curious buyers | Explainer page + listing |
| long distance relationship gift | Transactional, strong emotional intent | Couples apart | Listing 03; Pinterest board |
| virtual anniversary gift | Transactional | Couples | Listing 04, 05 |
| personalized video greeting | Transactional; competitors are group-video tools | — | Only once video is offered on Etsy |
| last minute digital gift | Transactional, urgent | Procrastinators | Do **not** target on Etsy while the model is made to order |
| romantic surprise gift | Exploratory | Couples | Pinterest → Etsy |

Content gaps competitors leave:
- "how to send a love letter to someone in another country";
- "what to write in a long-distance anniversary letter";
- "how to schedule a birthday message to open on the day".
These are good Pinterest and blog-style topics that lead naturally to the product.

## 3. Implementation plan (later phase, needs approval; no changes now)
1. **Language URLs**: `/en/...` and `/ka/...` (or `?lang=` with redirects) with hreflang alternates, self-canonicals and `<html lang>` per locale. Keep cookie preference as a redirect hint only.
2. **Open Graph/Twitter metadata** per page, plus a dedicated OG image (envelope visual). Recipient pages should use a neutral, non-personal OG ("A greeting for you") and never leak message content in previews.
3. `robots.txt` (allow public pages, disallow `/g/`, `/gift/`, admin and partner) + `sitemap.xml` for public pages in both languages.
4. An English landing for online gifts (`/en/digital-gift`) with an approximate USD hint ("≈ $X, charged in GEL"), shown **only once foreign checkout is confirmed**.
5. Three explainer articles matching the content gaps above (owner approval of topics).
6. Measure with Search Console (owner account). No paid SEO tools needed at first.
