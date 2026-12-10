# QR STARR: online growth, SEO and "The World of Emotions" (2026-12-10)

Branch `feat/world-of-emotions` (from live 95dd60c). It is local and not deployed. No migration, no new dependency, and every new surface is behind a flag that is off by default.

## 1. SEO audit (live qrapp.ge, read-only)

| Area | Finding | Priority |
|---|---|---|
| Search Console (28 days to 12-07) | 1 click, 11 impressions, average position 14.8. The only query is "qvitari". 10 pages indexed. The property was verified 12-04, so the data is still thin | — |
| Indexing | 1 "Page with redirect" (expected). 1 "Indexed, though blocked by robots.txt" = `https://www.qrapp.ge/`, last crawled Nov 23. www now answers 301 → apex, so press **Validate fix** in GSC | P3 |
| Sitemap / robots | 19 URLs, KA + EN. robots disallows `/g/ /gift/ /admin /partner /api/ /auth/ /print/ /lab/ /customer/`. Private greetings, drafts and checkout are excluded and noindex ✔ | ✔ |
| Canonical / hreflang | Self-canonicals and ka/en/x-default are present. `/en/digital-greetings` is EN-only and has no KA counterpart | P2 |
| Positioning | Home title/H1 targets the **physical card with flowers** ("your words, inside the gift"). No indexable page targets *digital greeting card*, *birthday*, *Christmas/New Year*, *anniversary* or *video* intent | **P1** |
| Structured data | No JSON-LD on any page (Organization, Product/Offer, FAQPage) | P2 |
| Content depth | Information pages are solid. There are no occasion pages and no FAQ content that matches questions people search for | P1 |

## 2. Keyword research (estimates, not measurements)

Source: RankHero estimates (third-party, global, mostly English). No Keyword Planner or Ahrefs access, and **no Georgian volume data**: Georgian demand needs Keyword Planner under the owner's Google Ads account.

| Keyword | Est. monthly | Difficulty | Note |
|---|---|---|---|
| digital greeting card | 18,100 avg, **60,500 in Dec** | n/a | Strongly seasonal: Christmas now |
| ecard | 110,000 | 29 | Broad. Free-eCard sites dominate |
| fun birthday card | 40,500 | 41 | Largely physical intent |
| merry christmas card | 40,500 avg, 368,000 Dec peak | n/a | Mostly physical/print intent |
| digital birthday invite | 8,100 | 58 | Adjacent, not our product |
| animated ecard | 320 | 35 | Small but exact intent |

Competitor landscape: `docs/international/COMPETITOR_ANALYSIS.md` (Jacquie Lawson, Hallmark eCards, Punchbowl, Paperless Post, QLovy, LovePanda and others). Our gap is a **one-time-payment, personal (voice/video/photos), letter-like** greeting. Most rivals sell subscriptions or free template cards.

## 3. Prioritized SEO plan (needs approval; nothing below is built)

1. **P1 — "World of Emotions" as the online hub.** Use the prototype below at `/world-of-emotions` + `/en/world-of-emotions`. After approval: make it indexable, add it to the sitemap, and link it from the header and home.
2. **P1 — Season first (now → Jan 14).** One genuinely useful page for *New Year & Christmas digital greeting* (KA "ახალი წლის ციფრული მილოცვა" / EN "digital Christmas card"). It should include a live sample, message ideas and the deadline-free "send tonight" angle. Georgian New Year (Jan 1) and Orthodox Christmas (Jan 7) give a longer window than in the West.
3. **P1 — Occasion pages, 4 at most, each with a real demo and its own copy:** birthday, love/anniversary, *video greeting card*, *printable QR card*. "Last-minute digital gift" becomes a section on the hub, not a page of its own, to avoid thin pages. No mass-generated pages.
4. **P2 — JSON-LD:** Organization + Product/Offer (GEL price from the live row) + FAQPage on the hub.
5. **P2 — KA counterpart for `/en/digital-greetings`, or merge it** into the hub with a 301, to avoid two EN pages competing for the same intent. Recommendation: merge.
6. **P2 — Home title:** add "digital" intent without losing the physical story ("…საჩუქრის შიგნით · ციფრული მილოცვა").
7. **P3 — GSC:** validate the www fix. Owner: give Keyword Planner access for KA volumes. Review data monthly.

## 4. Landing prototype: "The World of Emotions"

- **Route:** `src/app/(emotions)/world-of-emotions`. Copy (KA/EN) is in `src/lib/site/emotions.ts`, UI in `src/components/emotions/`.
- **Hero:** midnight-blue/gold canvas sky with twinkling stars in 3 depths, gold motes, a rare shooting star, and parallax on pointer and tilt. Headline "Some feelings deserve more than words." Two CTAs: **Create a gift** → existing `/gift`, and **Try the demo**. The price is visible in the hero: GEL from the live pricing row.
- **No intro and nothing blocking.** The demo opens only on request. Back or Esc closes it.
- **Optional occasion picker (6 occasions):** suggests 3 existing designs per occasion. Each one plays a **real sample** in the browser: the production GreetingRenderer + C3 opening, with sample text and photo. No greeting or QR is created and nothing is stored. The renderer is lazy-loaded on demand.
- **Benefits:** create and preview free / pay only at activation, instant delivery, personal media, printable QR card, one-time payment. Also a 3-question FAQ and a closing CTA.
- **Performance and accessibility:** one canvas with DPR capped at 1.5, paused off-screen and in hidden tabs. Under reduced motion it draws one still frame (verified: 0 animation frames). There is a radiogroup for occasions, focus moves to the demo dialog and back, and the dialog has visible focus rings.
- **Price display:** USD/EUR "$4.99 / €4.99" appears only with `EMOTIONS_INTL_PRICES=1`, which waits for the multicurrency branch (`feat/multicurrency-pricing`, separate). `EMOTIONS_PROTOTYPE_PRICE_MINOR` is a dev-only fallback and is ignored in production.

**Recipient referral:** a quiet "Create your own gift" link under "Made with QR STARR" at the end of a real greeting. It is shown to genuine recipients only, never to the sender. It is off unless `RECIPIENT_REFERRAL_ENABLED=1`. In the landing demo the same slot carries the gold CTA.

## 5. Analytics

| Funnel step | Event | Source |
|---|---|---|
| Landing page view | `LANDING_VIEWED` | new, browser beacon |
| Demo opened | `DEMO_OPENED` (occasion, theme) | new, browser beacon |
| Creation started | `CREATION_STARTED` | existing, server |
| Preview completed | `PREVIEW_VIEWED` | existing, server |
| Checkout started | `CHECKOUT_STARTED` | existing, server |
| Payment succeeded | `PAYMENT_SUCCEEDED` | existing, server |
| Recipient referral clicked | `REFERRAL_CLICKED` (surface recipient/demo) | new, browser beacon |

`POST /api/funnel` accepts only the three browser events, as strict closed enums: surface, locale, occasion, theme. There are no ids, no text, no cookie and no stored IP. Requests must be same-origin, bodies are capped at 512 B, there is a per-instance rate limit, and the endpoint always answers 204. It uses the existing `analytics_events` table (`event_type` is text), so **no migration** is needed.

Gap: landing → creation attribution is not linked, because events are anonymous. Funnels are read as daily counts. Linking them would need a session id, which is a consent decision.

## 6. Verification (local, :3730, no database)

- tsc and eslint clean. verify:site-content 65/65. verify:templates passes (its DB section was skipped).
- Schema check 8/8: valid events pass. Extra text fields, a greetingId, unknown themes and server-only events are rejected.
- Playwright, iPhone 13 WebKit + desktop Chromium, 21/21:
  - KA/EN render and the headline shows.
  - Create links to `/en/gift`.
  - The occasion picker shows 3 suggestions.
  - The demo plays from envelope to C3 film to letter to ending CTA.
  - Back closes the demo and stays on the landing.
  - No page errors.
  - Under reduced motion the sky draws 0 frames.
- Beacons reached the server with enum-only bodies. They were **not** written, because no local DB was running.
- Not done: DB insert, `verify:analytics-funnel` (needs a DB), production build, Lighthouse score, a real-phone run, and the recipient referral on a real `/g/` greeting (needs a DB).

## 7. Decisions for the owner

- **D1** Approve the visual direction and copy. The Georgian copy is my draft and needs your language review.
- **D2** Final URL: `/world-of-emotions` (KA unprefixed) or something shorter, e.g. `/emotions`.
- **D3** After approval, should the page be indexable and in the sitemap, and should the home/header link to it?
- **D4** Recipient referral link: enable (`RECIPIENT_REFERRAL_ENABLED=1`)? It appears on every real greeting's ending.
- **D5** Show USD/EUR only once multicurrency ships?
- **D6** SEO plan order (§3), starting with the New Year/Christmas page this week.
