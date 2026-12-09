# Third-party code in the cinematic opening

Verified 2026-11-28 from each repository's LICENSE file (GitHub API).

| Used | Source | License | How |
|---|---|---|---|
| Memory Galaxy (`memory-galaxy.tsx`, `memory-galaxy.css`) | React Bits DomeGallery — https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/DomeGallery (demo https://reactbits.dev/components/dome-gallery) | MIT + Commons Clause | Source adapted (sphere placement, radius fit, drag + inertia). Commercial use inside a product is permitted; selling/redistributing the components themselves is not. Notice kept below and in the file header. |
| Petal flight model + outline (`engine.ts`, `textures.ts`) | Opus Motion Library falling-petals — https://github.com/govindusasanka/opus-motion-library/blob/main/src/motions/environment/falling-petals.tsx (demo https://govindusasanka.github.io/opus-motion-library/motion/falling-petals/) | MIT | Depth layers, sway, spin and 3D flip model and petal path ported from Remotion/SVG to a GPU shader; flat fill replaced by shaded procedural texture. |
| Stardust field (`engine.ts`) | three.js examples/webgl_points_sprites.html — https://github.com/mrdoob/three.js/blob/dev/examples/webgl_points_sprites.html | MIT | Layered Points + parameter table + counter-rotation + HSL colour; snowflake PNGs NOT used (procedural gold sprites). |
| Photoreal petal atlas (`public/customer/cinematic/petals-2048.webp`, `petals-1024.webp`; `film-petals.ts`) | "Red Rose Petals" by THOR — https://commons.wikimedia.org/wiki/File:Red_Rose_Petals_(4386388455).jpg (Flickr 4386388455) | CC BY 2.0 — https://creativecommons.org/licenses/by/2.0/ | Petals cut out, rotated, colour-graded (burgundy / deep red / blush / ivory). **Attribution required** (this line; also shown in the lab). Adapted from the original. |
| Photoreal petal atlas (as above) | "2014-365-230 Tears of Roses", "2015-365-150 Darkness Approacheth", "2014-365-261 Contemplating Space" by cogdogblog — https://commons.wikimedia.org/wiki/File:2014-365-230_Tears_of_Roses_(14779872758).jpg · https://commons.wikimedia.org/wiki/File:2015-365-150_Darkness_Approacheth_(17670072514).jpg · https://commons.wikimedia.org/wiki/File:2014-365-261_Contemplating_Space_(15097830267).jpg | CC0 1.0 | Single petals cut out from stone backgrounds and graded. (Only petals passing a solidity/straight-edge check are used; build script: qr-starr-cinematic-lab/build/petals.py.) |
| Sakura petal atlas (`public/customer/cinematic/petals-sakura-2048.webp`, `petals-sakura-1024.webp`) | Original, rendered for QR Starr (`docs/design/sakura-dream/build/washi_petals.py`) | QR Starr's own | Sakura Dream's opening film (`prefetch.ts` `petalAtlasFor`); same 8 × 4 layout as the rose atlas, rows deep / rose / blush / ivory. |
| Flower atlas (`public/customer/cinematic/flowers-2048.webp`, `flowers-1024.webp`; `film-flowers.ts`, Flower Burst opening F) | Pierre-Joseph Redouté plates, Cleveland Museum of Art Open Access (API `share_license_status` CC0, checked 2026-12-10): *Les Roses* 1943.137 Rosa Centifolia Anglica Rubra, 1943.138 China or Bengal Rose, 1943.141 Moss Rose, 1943.142 Pompon Rose, 1959.14 Cabbage Rose (Rosa Centifolia Simplex), 1959.20 Agatha Rose, 1965.291 Rosa Damascena subalba, 1965.293 Rosa Gallica Purpurea Velutina Parva; 1939.292 Star-glory Morning-glory; *Les Liliacées* 2020.164 Lilium Pomponium — https://clevelandart.org/art/<accession> | CC0 1.0 (public domain) | **Adapted**: 16 flower heads cut out of the print scans (paper and leaves removed, soft edge, colour decontaminated) by `docs/design/flower-burst/build/cutout.py` (crop boxes in `heads.json`), packed 4 × 4. Recoloured per palette in the shader (violet/blue, cherry). Not derived from the owner's reference video, which is a third party's TikTok and was used only as a description of the motion. |
| `three` 0.187.0 (npm) | https://github.com/mrdoob/three.js | MIT | Runtime dependency (lazy chunk). |
| `@use-gesture/react` 10.3.1 (npm) | https://github.com/pmndrs/use-gesture | MIT | Drag for the Memory Galaxy (DomeGallery's own dependency). |
| `gsap` 3.15.0, `motion` 12.43.0 | already dependencies | GSAP standard "no charge" license; MIT | GSAP orchestrates the timeline. No new install. |

Rejected: `wake-bikila-dev/rose_flower` and `jpmadrigal07/flower-bloom` (no license file → no reuse permission); React Bits CircularGallery (needs `ogl`, a second WebGL library; DomeGallery is closer to the reference ring); tsParticles (MIT, but three.js Points already covers the dust — a second particle engine would add ~40–60 KB for nothing). Nothing was copied from the reference video. Apart from the petal photographs above, all imagery is procedural or synthetic. Sketchfab CC-BY petal scans were considered but need a signed-in account to download (not done); Poly Haven and ambientCG have no petal assets (leaf sets only).

---

MIT + Commons Clause License Condition v1.0

Copyright (c) 2026 David Haz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a ported version.**

The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic, Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. **You may not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a ported version.**

What you make with the tools is yours to use. You can use exported code, images, videos, and audio files in any personal or commercial application, website, or product, including paid ones. **You may not sell or redistribute the exports on their own, either individually or as the product itself, such as a sound, texture, background, or template pack.**

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

Opus Motion Library

MIT License

Copyright (c) 2026 Govindu Sasanka

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

three.js

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
