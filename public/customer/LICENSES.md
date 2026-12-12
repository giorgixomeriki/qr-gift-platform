# Customer asset licence register

Every external asset under `public/customer/` is listed here. Add a row when an
asset is added; remove it when the asset is removed. No unlisted assets.

## illustrations/

### `entry-stationery-{mobile,desktop}-{width}.{avif,webp}`

| Field | Value |
|---|---|
| Files | `entry-stationery-mobile-640/960/1280.{avif,webp}`, `entry-stationery-desktop-1200/1800.{avif,webp}` |
| Source | Unsplash — "White paper and brown envelope" |
| Creator | Kate Macate (@katemacate) |
| Source URL | https://unsplash.com/photos/white-paper-and-brown-envelope-xmddEHyCisc |
| Licence | Unsplash License — https://unsplash.com/license (free Unsplash photo, not Unsplash+) |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-09-30, via the photo page's public "Download free" link (original 4608×3456 JPEG) |
| Modifications | Colour-graded warmer and lighter (midtone lift, warm white balance, −6% saturation) to match QR Starr's paper palette; cropped (mobile: x 18–90% / y 10–94%; desktop: x 17–100%); resized; encoded to AVIF (q70) and WebP (q84) |
| Where used | Screen #1 — available-card entry hero (`src/components/customer/entry-scene.tsx`). The card's words and the wax seal are live HTML/SVG layered on top; no text is baked into the image. |

_Removed on 2026-12-03 (production cleanup): Screen #1 has shown the recipient's photographic envelope since e32111b, so `entry-scene.tsx` and this photograph's derived layers (`entry-stationery-*`, `entry-card-*`, `entry-under-*`) were no longer used. The record is kept for attribution history._

### `entry-gypsophila.{avif,webp}`

| Field | Value |
|---|---|
| Files | `entry-gypsophila.avif` (18 KB), `entry-gypsophila.webp` (26 KB, fallback) — one 720×1920 sprite |
| Source | Unsplash — "white flower in close up photography" (dried gypsophila) |
| Creator | Annie Spratt (@anniespratt) |
| Source URL | https://unsplash.com/photos/white-flower-in-close-up-photography-zo7-ZyvplAI |
| Licence | Unsplash License — https://unsplash.com/license (free Unsplash photo, not Unsplash+; verified `premium: false`, `plus: false` on the photo record) |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-10-01, from Unsplash's public image CDN (`images.unsplash.com/photo-1619422305621-cd7f0763d5d0`, 2400px JPEG) |
| Modifications | Divided by a smooth fit of its own backdrop wall, leaving only the plant's effect on the light; split into a darkening half (top, used with multiply) and a brightening half (bottom, used with screen); 35% desaturated and warmed toward the scene's window light; cropped; a keep-clear mask baked in so it can never cover the stationery; encoded to AVIF (q52) and WebP (q72). Not a cut-out: no edge of the original photograph is shown. |
| Where used | Screen #1, desktop only — greyed and blurred, as the window plant's cast shadow on the upper paper (`.cx-atmosphere__shadow` in `src/app/globals.css`). Its earlier use as the foreground sprig of the old entry photograph (`.cx-scene__botanical`) was removed with that photograph on 2026-12-03. |

_Removed in the v7 correction pass: `entry-grass.{avif,webp}` (Unsplash `YmoKERxSpso`, Annie Spratt). It read as a blurred stain in the lower-left rather than framing; the composition was stronger without it._

## textures/

### `paper-tooth-256.{avif,webp}`

| Field | Value |
|---|---|
| Files | `paper-tooth-256.avif` (12 KB), `paper-tooth-256.webp` (17 KB, fallback) |
| Source | ambientCG — "Paper 001" |
| Creator | ambientCG (no per-asset author listed; the library is run by Lennart Demes). Released 2018-01-20; height-field photogrammetry |
| Source URL | https://ambientcg.com/a/Paper001 |
| Licence | Creative Commons CC0 1.0 Universal — https://docs.ambientcg.com/license/ |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-09-30, via the asset page's public 2K-JPG download (`Paper001_2K-JPG.zip`) |
| Modifications | From the Color and NormalGL maps: a 1024px square, high-passed colour luminance mixed with the normal map lit from upper-left, made seamless (half-offset blend), downscaled to 256px, stored as grey around 50%, encoded to AVIF (q40) and WebP (q55) |
| Where used | Screen #1 — the page ground (`.cx-atmosphere--table::after`) and the capability strip (`.cx-keepsake__sheet`) via the `--cx-paper-tooth` token in `src/app/globals.css`, blended with soft-light |

### `linen-rough-256.{avif,webp}`

| Field | Value |
|---|---|
| Files | `linen-rough-256.avif` (9 KB), `linen-rough-256.webp` (15 KB, fallback) |
| Source | Poly Haven — "Rough Linen" |
| Creator | Poly Haven (texture scanned by the Poly Haven team) |
| Source URL | https://polyhaven.com/a/rough_linen |
| Licence | Creative Commons CC0 1.0 Universal — https://polyhaven.com/license |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-10-02, via the public asset API (`rough_linen_disp_1k.png`, the 1K displacement map) |
| Modifications | Displacement normalised, resized to a 256px seamless tile, high-passed and stored as grey around 50% (relief only, no colour), encoded to AVIF (q50) and WebP (q70). Replaces ambientCG Fabric036 (`linen-weave-256`), whose uniform weave read as a pattern rather than cloth |
| Where used | Screen #2 theme worlds — Romantic and Elegant grounds, via `--linen` in `src/components/themes/theme-world.css`, blended with soft-light |

### `window-light-900.{avif,webp}`

| Field | Value |
|---|---|
| Files | `window-light-900.avif` (2 KB), `window-light-900.webp` (4 KB, fallback) |
| Source | Unsplash — "white painted wall" |
| Creator | Bernard Hermant (@bernardhermant) |
| Source URL | https://unsplash.com/photos/PrZw3_3xUxI |
| Licence | Unsplash License — https://unsplash.com/license (free Unsplash photo) |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-10-01 |
| Modifications | Divided by its own wall to leave only the window light, converted to a grey light map, resized to 900px, encoded to AVIF/WebP. Used as a luminance mask (light, not a picture) |
| Where used | Screen #2 theme worlds — Romantic's window light (`.tw__light`) |

## engravings/

Period engravings adapted as single-colour masks, so they print in each
world's own ink; the plates themselves are never shown.

### `honeysuckle-440.{webp,avif}`, `honeysuckle-seal-112.{avif,webp}`

| Field | Value |
|---|---|
| Files | `honeysuckle-440.webp` (11 KB), `honeysuckle-440.avif` (19 KB), `honeysuckle-seal-112.{avif,webp}` (3–4 KB) |
| Source | Wellcome Collection — "Two sprigs of flowers, including tulip and honeysuckle", engraving, 1775 (Wellcome V0044075) |
| Source URL | https://commons.wikimedia.org/wiki/File:Two_sprigs_of_flowers,_including_tulip_and_honeysuckle,_mean_Wellcome_V0044075.jpg |
| Licence | Creative Commons Attribution 4.0 — https://creativecommons.org/licenses/by/4.0/ |
| Commercial use | Allowed |
| Attribution | **Required**: "Honeysuckle, engraving, 1775. Wellcome Collection (CC BY 4.0)" — credited here and in `docs/design/theme-professional-components.md`; adapted (see below) |
| Acquired | 2026-10-02, from Wikimedia Commons (3100×2190 JPEG) |
| Modifications | Right-hand (honeysuckle) spray cropped; paper background removed against a blurred estimate of the sheet; isolated paper specks removed (connected-component filter); stored as an alpha-only mask (440px; 112px for selector seals) |
| Where used | Screen #2 — Romantic world (`.tw--romantic .tw__engraving`) and its selector seal |

### `olive-branch-640.{avif,webp}`, `olive-seal-112.{avif,webp}`

| Field | Value |
|---|---|
| Files | `olive-branch-640.avif` (17 KB), `olive-branch-640.webp` (19 KB), `olive-seal-112.{avif,webp}` (4–7 KB) |
| Source | "Olea cuspidata, Wall." — W. H. Fitch del. et lith., plate XXXVIII of D. Brandis, *The Forest Flora of North-West and Central India* (1874) |
| Source URL | https://commons.wikimedia.org/wiki/File:Olea_europaea_ssp_cuspidata_Bra38.png |
| Licence | Public domain (published 1874; artist died 1892) |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-10-02, from Wikimedia Commons (1202×1722 PNG, line art on alpha) |
| Modifications | Upper-right spray cropped; ink × alpha extracted; specks removed; stored as an alpha-only mask (640px; 112px for selector seals) |
| Where used | Screen #2 — Wedding world, printed pale olive with a faint impression (`.tw--wedding .tw__engraving`), and its selector seal |

## scenes/

Real footage used as light inside the theme scenes (Screen #2 immersive
pass). Each loads only when its scene plays; a still of its last frame is
the world's rest state.

### `romantic-leaves.mp4`, `romantic-leaves-rest.webp`

| Field | Value |
|---|---|
| Files | `romantic-leaves.mp4` (79 KB, 8 s, 400×500, H.264, no audio), `romantic-leaves-rest.webp` (3 KB, last frame) |
| Source | Pexels — "A Shadow of Leaves Swaying in the Wind" (video 8516625) |
| Source URL | https://www.pexels.com/video/a-shadow-of-leaves-swaying-in-the-wind-8516625/ |
| Licence | Pexels License — https://www.pexels.com/license/ (free to use and modify, commercial use allowed, no attribution required) |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-10-04, from the public preview file (videos.pexels.com) |
| Modifications | First 8 s; cropped to 4:5; converted to greyscale; contrast raised; re-encoded. Used as a light map (multiplied, warmed in CSS), never shown as a picture |
| Where used | Romantic world — the leaf shadows at the window (`.tw__leaves`, `.tw__leaves-film`) |

### `celebration-sky.mp4`, `celebration-sky-rest.webp`, `celebration-room.webp`

| Field | Value |
|---|---|
| Files | `celebration-sky.mp4` (185 KB, 7 s, 400×500, H.264, no audio), `celebration-sky-rest.webp` (29 KB, last frame), `celebration-room.webp` (12 KB, the same frame darkened for the room) |
| Source | Mixkit — night sky / Milky Way time-lapse (video 1610) |
| Source URL | https://mixkit.co/free-stock-video/stars/ (asset 1610) |
| Licence | Mixkit Stock Video Free License — https://mixkit.co/license/#videoFree (commercial use allowed; not to be redistributed as standalone footage) |
| Commercial use | Allowed |
| Attribution | Not required (credited here) |
| Acquired | 2026-10-04, from the public 360p file (assets.mixkit.co) |
| Modifications | 7 s from 4 s; cropped to 4:5; contrast raised; re-encoded; screened faintly into the midnight ground and partly desaturated in CSS |
| Where used | Celebration world — the night sky (`.tw__sky`, `.tw__sky-film`) and Celebration's room on Screen #2 |

## Custom QR Starr assets (not external — listed for completeness)

| Asset | Where | Notes |
|---|---|---|
| Wax seal with the Starr spark | `src/components/customer/wax-seal.tsx` (inline SVG) | Drawn for QR Starr; uses the brand `SPARK_PATH` from `src/components/ui/logo.tsx`. Recolourable via `--cx-seal-*` tokens. Press animation in `globals.css`. |
| Blind-embossed Starr maker's mark | `src/components/customer/starr-emboss.tsx` (inline SVG filter) | Drawn for QR Starr from `SPARK_PATH`; no ink, edges only. |

## vintage/ (Luxury Vintage, the seventh world — added 2026-10-22)

### `redoute-rose-720.{avif,webp}`, `redoute-rose-seal-160.{avif,webp}`

| Field | Value |
|---|---|
| Source | Cleveland Museum of Art Open Access — Pierre-Joseph Redouté (engraved by Henry Joseph Redouté), *Les Roses: Rosa Damascena, subalba*, 1817–24 (accession 1965.291) |
| Source URL | https://clevelandart.org/art/1965.291 (image: openaccess-cdn.clevelandart.org/1965.291/1965.291_print.jpg) |
| Licence | Creative Commons CC0 1.0 — stated per object by the museum's API (`share_license_status: "CC0"`) |
| Commercial use | Allowed · Attribution not required (credited here) |
| Acquired | 2026-10-22, from the Open Access API's print image (2598×3400) |
| Modifications | Cropped to the sprig (caption removed); the plate's paper divided out and cleaned to white so it multiplies onto parchment; resized (720 px; a 160 px crop of the blooms for selector tiles); AVIF q58/WebP q80 |
| Where used | Luxury Vintage world (`.tw__rose`, `.tw-seal__rose` in theme-world.css), its create-step letter field and envelopes (signature/vintage.css, greeting/reveal-signature.css) |

### `lace-edge-640.{avif,webp}`

| Field | Value |
|---|---|
| Source | Cleveland Museum of Art Open Access — *Lace Towel End*, 1700s–1800s (accession 1931.107) |
| Source URL | https://clevelandart.org/art/1931.107 |
| Licence | CC0 1.0 (museum API `share_license_status: "CC0"`) |
| Commercial use | Allowed · Attribution not required (credited here) |
| Acquired | 2026-10-22, Open Access API print image (3400×2629) |
| Modifications | The scalloped lower edge cropped; the threads' luminance kept as an alpha mask (no colour); 640 px; AVIF q42/WebP q60 |
| Where used | The Luxury Vintage closing letter's lace edge (`.sx-letter--vintage::after`, greeting/reveal-signature.css) |

### `linotype-vine-{h,v}.{avif,webp}`

| Field | Value |
|---|---|
| Source | Mergenthaler Linotype Company, *Linotype Typography: Linotype Border Proofs for Use in Making Lay-outs*, Brooklyn, 1922 — "Benedictine" border 721 (Internet Archive `linotypetypograp00merg`, digitised by BYU Harold B. Lee Library; also on Wikimedia Commons as `File:Linotype borders.djvu`) |
| Source URL | https://archive.org/details/linotypetypograp00merg |
| Licence | Public domain (published in the US in 1922; corporate work published > 95 years ago; Commons: "Public domain") |
| Commercial use | Allowed |
| Acquired | 2026-10-22, full-resolution page image `page/n18.jpg` (2591×4251) |
| Modifications | One border row cut out; ink converted to an alpha mask and inverted (the vine, not the block, is kept); four repeat periods (found by autocorrelation) as a seamless tile, 96 px tall; a rotated copy for the vertical edges; AVIF/WebP. Printed in a gold-leaf gradient via CSS mask |
| Where used | The Luxury Vintage frame (`.tw__vine`), its letter field and envelope sheet |

### `parchment-fibre-512.{avif,webp}`

| Field | Value |
|---|---|
| Source | ambientCG — "Paper 006" |
| Source URL | https://ambientcg.com/a/Paper006 |
| Licence | CC0 1.0 — https://docs.ambientcg.com/license/ |
| Commercial use | Allowed · Attribution not required (credited here) |
| Acquired | 2026-10-22, `Paper006_1K-JPG.zip` (Color map) |
| Modifications | Luminance high-passed around mid-grey (fibre relief only, no colour), made seamless, 512 px; AVIF q45/WebP q60 |
| Where used | Luxury Vintage parchment (card, letter field, envelope sheet, closing letter), blended soft-light over #f3e7cf |

Fonts for this world (`public/fonts/themes/`): IM Fell English (Igino Marini, from the Fell Types; `OFL-imfellenglish.txt`) and Pinyon Script (The Pinyon Project Authors; `OFL-pinyonscript.txt`), both SIL OFL 1.1, from github.com/google/fonts; Latin subset, woff2.

## sakura/ (Sakura Dream, the eighth world — added 2026-11-29, photographic update 2026-12-11)

Since 2026-12-11 the world is photographic. The mountain, the sky, the blossom branches, the lanterns and the petals are
separate layers (no flattened scene, no text in any image). Build scripts: `docs/design/sakura-dream/build/photoreal/`
(Python: numpy, scipy, Pillow; the lantern in Blender/Cycles). Unsplash photos are used under the
[Unsplash License](https://unsplash.com/license) (free commercial use, no permission needed; credited here as a courtesy).

| Files | What | Source | Licence |
|---|---|---|---|
| `fuji-1080.{avif,webp}`, `fuji-720.{avif,webp}` | Mount Fuji, its cloud band, the lakeside town and the lake; transparent above the ridge (`ridge.py`, `layers.py`) | Photo by Perry Merrity II, https://unsplash.com/photos/a-snow-covered-mountain-towering-over-a-lake-5P0lI61BIj8 — cut out, reframed 4:5, colour-graded to pink/violet/gold dusk | Unsplash License |
| `dusk-1080.{avif,webp}`, `dusk-720.{avif,webp}` | The sky alone, continued behind the mountain (`layers.py`) | Same photo (its sky) | Unsplash License |
| `dusk-seal-200.{avif,webp}` | Selector seal: sky + mountain composited | Same photo | Unsplash License |
| `bough-900.{avif,webp}` | Blossoming cherry bough, transparent, mirrored (`blossom.py`, blue-sky key) | Photo by Waldemar Brandt, https://unsplash.com/photos/a-branch-of-a-tree-with-pink-flowers-4Bij5NXwIeI | Unsplash License |
| `sprig-520.{avif,webp}` | Cherry sprig, transparent (`blossom.py`, black-background key) | Photo by David Brooke Martin, https://unsplash.com/photos/white-petaled-flower-lFTtQqVfx6g | Unsplash License |
| `lantern-200.{avif,webp}` | Washi chōchin with lacquer caps, gold rims and the sakura crest, lit from inside, transparent (`lantern_blender.py`) | Original 3D render, QR Starr (2026-12-11) | QR Starr's own |
| `petal-96.{avif,webp}` | One rendered petal (a cell of `cinematic/petals-sakura-2048.webp`) | Original, QR Starr | QR Starr's own |
| `washi-512.{avif,webp}`, `seigaiha.svg`, `petal.svg` | Washi fibre relief, the traditional wave pattern (public-domain geometric motif), petal outline (kept for masks) | Original, QR Starr (2026-11-29), `docs/design/sakura-dream/build/` | QR Starr's own |

Where used: composition `sakura` (`src/components/themes/theme-world.css` "Sakura Dream"), its sender/recipient skins
(`src/components/themes/sakura-dream.css`), Create Your Own's "Fuji at dusk" scene and cherry-bough artwork
(`src/components/themes/studio.css`, `src/components/greeting/design-studio.*`), the selector seal, the home page design showcase
(`public/site/designs/design-sakura-dream-*`, captured from the product 2026-12-11).

The five-petal sakura crest is inline SVG in `src/components/themes/sakura-art.tsx` (original).
The opening film's cherry petals (`public/customer/cinematic/petals-sakura-{2048,1024}.webp`, 8 silhouettes × 4 grades in the
rose atlas's layout) are original too (`washi_petals.py`). Type: Shippori Mincho, Latin subset
(`public/fonts/themes/shippori-mincho-latin.woff2`, SIL OFL 1.1, `public/fonts/themes/OFL-shipporimincho.txt`; from Google Fonts).

## studio/ (Create Your Own, the ninth world — 2026-11-30)

| | |
|---|---|
| Files | `studio/{velvet,satin,candlelight,moonlit,studio}-{1080,720}.webp` — rendered fabric drapes, candle bokeh, moonlit sky, paper studio sweep |
| Source | Original, QR Starr (2026-11-30), procedural: `docs/design/create-your-own/build/scenes.py` (numpy, scipy, Pillow) |
| Licence | QR Starr's own; no attribution required |
| Where used | Create Your Own backgrounds and the velvet music card (`src/components/themes/studio.css`) |

Create Your Own otherwise reuses, unmodified, the eight worlds' own components and artwork: the photographed envelope and
wax seal (`envelope/photo/`, the seal recoloured by CSS filter as Sakura Dream does), Luxury Vintage's rose and Sakura Dream's
sprig envelopes, the eight letter worlds, the C3 petal films and the Golden Stardust film, Sakura Dream's petal drift, the
seven photo mounts, and the home page's Unsplash photographs and CC0 paintings (`docs/design/site-redesign/ASSETS.md`).
Generated particle atlases from the first Studio version (fx-*) were removed on 2026-11-30.
UI libraries (MIT): `@radix-ui/react-dialog`, `@radix-ui/react-slider`, `react-colorful`, `react-easy-crop`.

## Reuse on the public home page (2026-10-21, design/public-site-redesign)

No new external assets. These listed assets are also used, unmodified, by `src/components/site/home/home.css` on `/`:
window-light-900 (hero light), romantic-leaves-rest (hero leaf shadow), paper-tooth-256 and linen-rough-256 (paper and linen),
entry-stationery-mobile-640, celebration-sky-rest and celebration-room (photo prints and video poster in the illustrated phone and greeting tiles).
Celebration's Mixkit footage is not redistributed as footage: only the existing still frames are shown, inside the product illustration.

Update 2026-10-22: the home page now uses its own licensed photography in `public/site/photos/` (19 Unsplash photos, each checked as free under the Unsplash License). They are registered in `docs/design/site-redesign/ASSETS.md`, not here. The celebration stills and the stationery photo are no longer used on the home page; window-light and the paper and linen textures still are.


## Premium worlds (romantic/, wedding/, birthday/, celebration/, elegant/, minimal/ — added 2026-12-11)

Photographic layers for six curated worlds (`src/components/themes/premium-worlds.css`), also offered in
the Design Studio (`studio.css`, "Premium worlds"). Every layer is a separate file; nothing is flattened.
Build scripts: `docs/design/premium-worlds/build/` (Blender 5.2 Cycles renders, numpy/scipy plates, keying).

### `romantic/rose-{640,360}.{avif,webp}`, `wedding/rose-{640,360}.{avif,webp}`

| Field | Value |
|---|---|
| Files | `romantic/rose-640/360` (peach garden rose, as photographed), `wedding/rose-640/360` (the same rose graded to ivory) |
| Source | "Pink Rose Closeup With Black Background" — AsaQuathern (own work, 2022-08-24) |
| Source URL | https://commons.wikimedia.org/wiki/File:Pink_Rose_Closeup_With_Black_Background.jpg |
| Licence | Creative Commons Attribution 4.0 — https://creativecommons.org/licenses/by/4.0/ |
| Commercial use | Allowed |
| Attribution | **Required**: "Garden rose: photo by AsaQuathern, Wikimedia Commons (CC BY 4.0), cut out and colour-graded" — credited here |
| Acquired | 2026-12-11, from Wikimedia Commons (1920px rendition of the 3024×4032 original) |
| Modifications | Flower head keyed from the dark ground (luminance key, leaves removed, edge feather); Wedding copy desaturated and warmed to ivory; resized |
| Where used | Romantic world (`.tw__prop--bloom`), Wedding world (`.tw__prop--bloom`), Design Studio artwork "Garden rose" / "White rose" |

### `romantic/bud-420.{avif,webp}`

| Field | Value |
|---|---|
| Source | "Rose flower black background" — Jon Sullivan (public-domain-image.com) |
| Source URL | https://commons.wikimedia.org/wiki/File:Rose_flower_black_background.jpg |
| Licence | Public domain |
| Commercial use | Allowed |
| Attribution | Not required ("Red rose bud: Jon Sullivan, public domain") |
| Acquired | 2026-12-11, from Wikimedia Commons (960×1281) |
| Modifications | Keyed from the black ground; resized |
| Where used | Romantic world (`.tw__prop--bud`) |

### Rendered and generated for QR Starr (owned)

| Files | What | How |
|---|---|---|
| `birthday/balloons-{720,440}`, `curls-420`, `streamer-720`, `confetti-480` | Latex and foil balloons, satin curls and ribbon, foil and paper confetti (4 × 3 atlas) | Blender 5.2 Cycles, original models (`bday_balloons.py`, `bday_bits.py`) |
| `elegant/seal-{320,160}`, `elegant/eucalyptus-342`, `wedding/eucalyptus-323`, `wedding/pearls-720`, `romantic/candle-360`, `minimal/pen-720` | Gold wax seal (QR Starr spark), eucalyptus sprigs, pearl strand, brass taper candle, brass pen | Blender 5.2 Cycles, original models (`objects.py`) |
| `romantic/silk-{1080,720}`, `wedding/silk-{1080,720}` | Wine and ivory satin drapes | Blender 5.2 Cycles (`objects.py`) |
| `birthday/ground-*`, `celebration/sky-*`, `celebration/fireworks-*`, `elegant/plaster-*`, `minimal/plaster-*`, `minimal/sheet-*` | Party bokeh, midnight sky, long-exposure golden fireworks, graphite and warm plaster, handmade deckle sheet | Procedural (numpy/scipy, `plates.py`) |

Lighting for all Blender renders: "Studio Small 09" HDRI by Sergej Majboroda, Poly Haven — CC0
(https://polyhaven.com/a/studio_small_09); the HDRI itself is not redistributed.
