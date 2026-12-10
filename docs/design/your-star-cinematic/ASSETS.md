# Your Star — cinematic refinement: asset register

All visual assets are original to QR STARR or properly licensed. The owner's reference
images (Desktop 1–26) were used only for mood and art direction; nothing was copied
or traced from them.

| Asset | Source | Licence |
| --- | --- | --- |
| `public/site/star/sky-desktop.{avif,webp}`, `sky-mobile.{avif,webp}` | Original procedural painting (numpy; Milky Way filaments, dust lanes, power-law stars, radiant light, haze), generated for QR STARR | Owned |
| `public/customer/envelope/photo/*` (back, pocket, flap, flap-inside, seal) | Existing production envelope layers (commits 6b8a39a, caf168e, 1371844) | Owned |
| `public/site/designs/design-*` | Real renders of the product's own themes | Owned |
| `public/site/star/step-{create,pay,send}-{en,ka}.{avif,webp}` | Screenshots of the real product flow on a local test stack (no real payment, test labels cropped out) | Owned |
| `public/site/star/season-christmas.*` | Graded crop of `public/site/photos/gift-wrapping-800` | Unsplash Licence (see docs/design/site-redesign/ASSETS.md) |
| `public/site/star/season-newyear.*` | Graded `public/site/photos/occasion-celebration-1000` | Unsplash Licence (see docs/design/site-redesign/ASSETS.md) |
| `public/brand/qr-starr-lockup-gold.svg` | Approved Heritage lockup, recoloured champagne gold (#e8cd95) | Owned |

Weight: mobile hero ≈ 250 KB (sky 31 KB + envelope layers + one design render).
Motion: transforms and opacity only; starlight is 14 fixed glints (7 on phones);
pointer parallax only on fine pointers; all of it rests under prefers-reduced-motion.
