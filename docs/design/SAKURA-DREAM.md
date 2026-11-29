# Sakura Dream — the eighth world (საკურას სიზმარი)

Added 2026-11-29 on `feat/theme-sakura-dream`, built on production `d5fb9c3`. It is an additional world, not a redesign:
the seven existing worlds keep their compositions, scenes, finales and assets.

## Art direction

"Hanami at dusk". Mount Fuji with the sun setting exactly on its summit (a "diamond Fuji"), a lake reflection and
sakura on the shore; a blossoming cherry bough reaching in from the right; two washi lanterns; a letter on washi
under a gold hairline with a seigaiha band and a rose sakura-crest seal. Palette: blush (#f3c9d3 / #d98ba3), ivory
(#f7efe6), muted gold (#b8955a) and midnight blue (#0e1532 / #2a2a5c). Type: Shippori Mincho (Latin) with Noto Serif
Georgian. No characters, no anime IP, no emoji: every image is original and rendered for QR Starr
(`docs/design/sakura-dream/build/`, licences in `public/customer/LICENSES.md` "sakura/").

## Engine pieces (src/lib/templates)

| Piece | Id | Where |
|---|---|---|
| Template | `sakura-dream` v1, category `love` | `definitions/sakura-dream.ts`, `catalog.ts` (last in the launch collection) |
| Composition | `sakura` — artwork `sakura-bough`, ambience `falling-petals`, media frame `washi-mount` | `vocabulary.ts`, `components/themes/theme-world.{tsx,css}`, `sakura-art.tsx` |
| Scene | night lifts, sun blooms, lanterns let down and sway, bough leans in, letter laid, band drawn, words inked, petals fall, crest pressed (≈4.8 s) | `scenes/scenes.ts` `sakura` |
| Finale | `lantern-night` — the sun slips behind the summit, night gathers, the lanterns burn brighter, petals settle, the closing words are written | `scenes/finales.ts`, resting state in `theme-world.css` |
| Type pair | `mincho` | `vocabulary.ts`, `@font-face "QS Sakura"` |
| DB row | `themes.key = 'sakura-dream'` | migration `0031_sakura_dream_theme.sql` (data only, idempotent) + `seed.ts` |
| Copy | `themes.sakura-dream` (name, tagline, opening, ending, sample) | `messages/{en,ka}.json` |

## Surfaces

- **Picker**: eighth tile; the seventh and eighth share the last row (6-column grid), so the hero keeps its height and
  all eight worlds plus the action fit one phone screen (320 px: two per row, four rows, as before).
- **Sender**: letter field on washi with a seigaiha band and a sprig; preview envelope with the sprig and rose-tinted wax.
- **Recipient**: the dusk as the room; envelope with sprig; the C3 opening film throws original cherry petals
  (`petals-sakura-*.webp`, `prefetch.ts` `petalAtlasFor`, weights in `cinematic-interlude.tsx`); the world; photos and
  video on a washi mount that arrive with a film-like dissolve; voice card and Our Song on washi (midnight sleeve with
  gold foil and a sprig); the lantern-night finale; the closing letter on washi. A dozen CSS petals drift through the
  room (`petal-drift.tsx`, chosen by the composition's ambience, not by template id).
- **Home page**: the design showcase gets `design-sakura-dream-{ka,en}` (captured from the picker).

## Motion and performance

Only transform and opacity animate. Reduced motion: the world fades up at rest, no film, no drifting petals (and the
existing motion notice). World assets: dusk 29 KB, bough 40 KB, washi 19 KB (AVIF), loaded only for this world; picker
tiles use the 14 KB still and the 20 KB sprig. No new dependencies: GSAP (scenes), three.js (opening film) and CSS are
already in the app. tsParticles was not added — the existing three.js petal engine already does this job.

## Verification (2026-11-29, local)

`npm run verify:templates` all pass (with `0031` applied); `tsc`, `eslint` clean; e2e `sakura-dream.spec.ts` 5/5,
`theme-picker.spec.ts` 16/16 (desktop + Pixel), home design-count tests 3/3. Screenshots: iPhone 14 (WebKit) and
Pixel 7 (Chromium) emulation, KA and EN, plus reduced motion. Not tested on physical devices.
