# Create Your Own — შექმენი თავად (the ninth world)

Branch `feat/theme-create-your-own` (from production 7007045). Not deployed.

## What it is
A ninth choice on Screen #2 — "Create your own" — that opens the **Design Studio**: a mobile-first visual
editor with a live preview, where the sender designs every part of the greeting from QR STARR's authored
options. The recipient receives exactly that design, through the same renderer as the eight curated worlds.

Parts a sender designs (all visual choice cards, no dropdowns):

| Part | Choices |
|---|---|
| Ideas | 7 curated designs (Rose letter, Midnight & gold, Sakura garden, Champagne garden, Blush party, Vintage keepsake, Emerald evening); "Start over" |
| Background | colour · 6 gradients + own two colours · 4 textures (linen, cotton paper, parchment, washi) · 4 scenes (Fuji at dusk, night sky, window light, starlit room) · **own photo** (private upload, positioned with react-easy-crop); artwork from the worlds (cherry bough, Redouté rose, olive, honeysuckle, vine); a "soften" veil |
| Envelope | colour (curated + react-colorful) · shape (classic, deep, rounded, straight) · material (cotton, linen, kraft, pearl, velvet) · ornament (gold edge, sakura sprig, rose, olive, stars) |
| Seal | colour · shape (round, scalloped, flower, octagon, heart) · symbol (QR STARR spark, heart, rose, sakura, star, an initial — Latin or Georgian) |
| Letter | paper (ivory, washi, parchment, linen, vellum, blush, midnight) · border (hairline, double gold, deckle, seigaiha, vine, dots) · typography (the 8 worlds' type pairs, all with Georgian) · ink colour |
| Opening | rose petals, sakura petals, butterflies, hearts, stars, golden particles, or simply open |
| Photos | the worlds' 7 photo frames · transition (rise, dissolve, slow zoom, slide) |
| Music | Our Song card skin (ivory, noir, blush, gold, sakura) |
| Closing | atmosphere (candlelight, starlit, golden hour, moonlit, rose dusk) · animation (petals, rising lights, butterflies, stars, hearts, gold, still) |

Every part has **Reset**; the whole design autosaves ~0.7 s after edits settle (and is kept on the device
until the server has it). **Watch it open** plays the real recipient renderer full screen.

## Architecture
- **Data, never code.** `src/lib/designs/custom-design.ts`: a versioned (`v: 1`) zod strict schema — every field
  an id from a closed list, a `#rrggbb` colour or a bounded number. No URLs, no CSS, no markup. `designVars()`
  is the only path to CSS (validated colours, numbers, authored gradients and font stacks); `designAttrs()` writes
  ids as `data-cy-*` attributes that select authored rules in `src/components/themes/studio.css`.
- **Storage.** One `greeting_content` row, type `design`, slot 0, READY, JSON in `text_value` — the Countdown /
  Our Song model, so it inherits the message's gates: editable only in DRAFT with the edit token
  (`setGreetingDesign`, advisory-locked, server re-validates), public only when the greeting is open (0030).
- **Uploaded background.** Type `backdrop`: the existing private media pipeline (signed upload → magic-byte check
  → atomic commit; signed read URLs per view; one per greeting; 15 MB, JPEG/PNG/WebP). Rendered only as `<img src>`.
- **Engine.** Template `create-your-own` (origin `custom`), composition `studio`, finale `studio-close`
  (`lib/templates`); scene + finale motion in `scenes/`; `ThemeWorld`, `GreetingRenderer`, `RevealEnvelope` and the
  sender's Preview window read the design through one `DesignProvider` — **sender preview and recipient parity**
  (e2e compares every `data-cy-*` / `--cy-*` the renderer applies on both sides).
- **Opening film.** The approved C3 film plays the chosen particles: existing rose/sakura atlases + four new
  original atlases (`public/customer/cinematic/fx-*`, built by `docs/design/create-your-own/build/fx_atlases.py`).
- **Not in curated galleries.** Published and selectable, but outside the launch collection (home showcase and
  "8 designs" counts unchanged); the picker adds it as a full-width ninth tile.
- **Migration 0032** (data only, idempotent): themes row + content_types `design`, `backdrop`.

## Accessibility & performance
- Ink is auto-corrected to ≥ 4.5:1 on the chosen paper (the Studio says so); words on the ground get a light or dark
  voice from the ground's lightness; photos get a darkening veil.
- Reduced motion: no particles, no film; worlds arrive at rest.
- Particles are CSS compositor-only (14 sprites); artwork loads only for the chosen ids; tiles never fetch full-size art.
- Radix Tabs/Dialog/Slider give keyboard and screen-reader semantics; choice cards are radio groups with arrow keys.

## Known limits
- A scheduled (locked) greeting's lock screen shows the default design: the design is content, gated until open.
- Aceternity/Magic UI, tsParticles, Lottie were not added: existing CSS/GSAP/three.js already cover the effects and
  Aceternity's licence is restricted for theme compositions (`QR-STARR-DESIGN-ARSENAL.md`).

## Checks
`npm run verify:custom-design` · `npm run verify:templates` · `e2e/create-your-own.spec.ts` · lab demo `/lab/create-your-own`
(`NEXT_PUBLIC_LAB=1`; `?preset=<id>&view=recipient`).
