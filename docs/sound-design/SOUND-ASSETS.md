# QR STARR sound asset manifest and licences

**Every sound in `public/customer/sound/` is an original work made for QR STARR.**
None comes from an external source. No recordings, sample packs, sound libraries,
YouTube, Spotify, film or game audio, and no AI audio service were used.

| Field | Value (all assets) |
|---|---|
| Original source | Synthesised from scratch by [`build/synth_sounds.py`](build/synth_sounds.py) (numpy + scipy: filtered noise, damped resonators, sine grains) |
| Author | Generated for QR STARR in this repository (2026-12-03) |
| Licence | Proprietary to QR STARR (original work; no third-party rights) |
| Source URL | None. The source is the generator script in this repository |
| Commercial use | Yes: made for the paid product |
| Modification | Yes: edit the script and regenerate |
| Attribution | None required |
| Encoder | LAME (`lame -m m -V 4 --noreplaygain -t`), mono, 44.1 kHz, MP3 (decodable by every target browser). The encoder is a tool, not a source; its output carries no licence terms. |

Reproducible: each sound has a fixed seed, so `python3 docs/sound-design/build/synth_sounds.py`
regenerates the same audio (byte-identical with the same LAME version). The full metadata is
in [`build/manifest.json`](build/manifest.json): duration, bytes, peak, loudness and sha256.

## Assets

| ID | File | Generator (seed) | Duration | Size | sha256 |
|---|---|---|---|---|---|
| `seal-break` | `public/customer/sound/seal-break.mp3` | `seal_break` (seed 101) | 267 ms | 3.5 KiB | `a153e381899a…` |
| `flap-open` | `public/customer/sound/flap-open.mp3` | `flap_open` (seed 102) | 700 ms | 7.8 KiB | `a4e851f65a5a…` |
| `letter-slide` | `public/customer/sound/letter-slide.mp3` | `letter_slide` (seed 103) | 800 ms | 7.6 KiB | `1b24373e8605…` |
| `paper-set` | `public/customer/sound/paper-set.mp3` | `paper_set` (seed 104) | 267 ms | 3.3 KiB | `7bf31950b923…` |
| `paper-toss` | `public/customer/sound/paper-toss.mp3` | `paper_toss` (seed 105) | 550 ms | 5.7 KiB | `c6274b06fbc0…` |
| `vellum-draw` | `public/customer/sound/vellum-draw.mp3` | `vellum_draw` (seed 106) | 1693 ms | 17.3 KiB | `fc134a6e12eb…` |
| `pen-write` | `public/customer/sound/pen-write.mp3` | `pen_write` (seed 107) | 1713 ms | 18.5 KiB | `7dd5c5c6d30f…` |
| `seal-press` | `public/customer/sound/seal-press.mp3` | `seal_press` (seed 108) | 189 ms | 2.2 KiB | `4c6d9e66244b…` |
| `leaves-rustle` | `public/customer/sound/leaves-rustle.mp3` | `leaves_rustle` (seed 109) | 1892 ms | 20.7 KiB | `b89b00a93bd3…` |
| `petal-breeze` | `public/customer/sound/petal-breeze.mp3` | `petal_breeze` (seed 110) | 2681 ms | 23.3 KiB | `2bf22f0f336d…` |
| `gold-dust` | `public/customer/sound/gold-dust.mp3` | `gold_dust` (seed 111) | 2400 ms | 26.1 KiB | `ec66c533bf22…` |
| `shimmer-soft` | `public/customer/sound/shimmer-soft.mp3` | `shimmer_soft` (seed 112) | 1300 ms | 7.5 KiB | `ee0e5cfd71b4…` |
| `starr-ignite` | `public/customer/sound/starr-ignite.mp3` | `starr_ignite` (seed 113) | 2300 ms | 15.9 KiB | `209cfa31093f…` |
| `confetti-burst` | `public/customer/sound/confetti-burst.mp3` | `confetti_burst` (seed 114) | 1134 ms | 17.1 KiB | `811fa39b4243…` |
| `confetti-flutter` | `public/customer/sound/confetti-flutter.mp3` | `confetti_flutter` (seed 115) | 435 ms | 8.6 KiB | `321c5d981c9f…` |
| `shutter-glide` | `public/customer/sound/shutter-glide.mp3` | `shutter_glide` (seed 116) | 1801 ms | 13.0 KiB | `43bc4cca131f…` |
| `point-tick` | `public/customer/sound/point-tick.mp3` | `point_tick` (seed 117) | 97 ms | 1.2 KiB | `384b8a683c54…` |
| `close-soft` | `public/customer/sound/close-soft.mp3` | `close_soft` (seed 118) | 3200 ms | 26.1 KiB | `ff252250c5b8…` |

**Total: 18 files, 225.3 KiB (230,753 bytes).**

## How each is made (summary; the script is the authority)

- **Paper** (`flap-open`, `letter-slide`, `paper-set`, `paper-toss`, `vellum-draw`): pink noise band-passed to paper's range, shaped by swells that match the motion, with fine crinkle "grains".
- **Wax** (`seal-break`, `seal-press`): a few dry crack grains over small damped resonators (no sub-bass), or a muffled low-passed press.
- **Writing** (`pen-write`): 6–9 strokes of narrow-band noise with a velocity envelope, paper-tooth modulation and nib catches; low-passed at 7.5 kHz.
- **Nature** (`leaves-rustle`, `petal-breeze`): clustered rustle grains over air; slow LFO-swept low-passed noise for the breeze.
- **Light** (`gold-dust`, `shimmer-soft`, `starr-ignite`): short glassy sine grains on an A-major pentatonic set with inharmonic partials; the ignition is a warm noise bloom plus one quiet bell.
- **Celebration** (`confetti-burst`, `confetti-flutter`): a soft puff and scattered paper landing, gently compressed. No bang.
- **Closing** (`shutter-glide`, `point-tick`, `close-soft`): felt-like movement following an ease-in-out speed curve, one pencil tap, and a slow breath with a very low, soft bowl tone.

Mastering: high-pass 70 Hz, low-pass 11 kHz, K-weighted gated loudness normalised to about −20, peaks at or below −1.5 dBFS (no clipping). Objective checks run in this session: no clicks at the edges, under 7 % of energy above 8 kHz, and at most 24 % below 150 Hz.

## Not included, and why

- **Typewriter sounds:** no world has a typewriter animation, so none were made.
- **External CC0 or commercial assets:** not needed. Originals avoid all licence tracking.
