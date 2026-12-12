# Theme-to-sound map (all nine worlds)

Times are seconds on each scene's own GSAP timeline (`src/components/themes/scenes/scenes.ts`
and `finales.ts`, the `cue(ctx, …)` lines). The `short` motion speeds them up with the animation.
Levels are the event gains in `src/lib/sound/vocabulary.ts`, multiplied by the profile and the
volume. `verify:motion-sound` fails if this map and the code disagree.

## Shared by every world

| Moment | Clock | Event → asset | Category |
|---|---|---|---|
| Seal gives (tap on Open) | CSS `sxl-seal` animationstart (0 ms) | `seal-break` → seal-break | envelope |
| Flap folds back | CSS `sxl-flap` animationstart (≈100 ms) | `flap-open` → flap-open | envelope |
| Letter rises out | CSS `sxl-sway` animationstart (≈400 ms) | `letter-rise` → letter-slide | paper |
| Opening film: petals (C3) | film timeline 0.40 s after the film starts | `film-petals` → petal-breeze (one group sound) | decorative |
| Opening film: gold stardust (CYO "gold") | film timeline 0.22 s | `film-stardust` → gold-dust | decorative |

Reduced motion: the envelope's animations and the scenes do not run, so no cue fires and the greeting is silent.

## Per world

| World (template) | Default profile | Signature scene cues | Finale cues | Silent by design |
|---|---|---|---|---|
| Romantic (`quiet-light`) | Natural | leaves 0.6 · card set 2.2 · ink 2.6 | close 0.3 · ink 1.3 (evening falls) | window light, engraving, mark |
| Wedding (`vellum`) | Elegant | seal pressed 1.25 · vellum drawn · sheen +1.0 | vellum drawn back 1.5 · seal 3.75 | letterpress words (printed, not written) |
| Birthday (`paper-party`) | Natural | card tossed 1.25 · confetti 1.85 (one group sound) | paper hop 0.95 | dropped words, dots, rosette |
| Celebration (`signal`) | Cinematic | Starr ignites · sparks +1.35 | sparks 0.25 · re-ignition | sky, rays, streak |
| Elegant (`ink-and-stone`) | Elegant | velvet shutters part | doors glide 0.3 | ink, frame, rule |
| Minimal (`just-words`) | Minimal | none | the full stop lands 1.9 | everything else: silence is the design |
| Luxury Vintage (`keepsake`) | Vintage | parchment laid 0.9 · ink 2.3 · wax 4.05 | script ink 0.3 · wax 2.95 | candle, vine frame, rose |
| Sakura Dream (`sakura`) | Natural | bough 0.7 · petals 0.8 · card 1.6 · ink 2.0 · crest 4.2 | close 0.4 · petals 0.6 | lanterns, sun, band |
| Create Your Own (`studio`) | Natural (sender may change) | card 1.6 · ink 1.9 · seal 3.8 | close 0.2 · seal 2.3 | ground, artwork, border |

Create Your Own with a curated letter world (`design.letter.world`) plays that world's scene and finale cues.

## Profiles (sender presets)

| Profile | Envelope | Paper | Decorative | Writing | Closing | Rate |
|---|---|---|---|---|---|---|
| Natural (ბუნებრივი) | 1 | 1 | 1 | 1 | 1 | 1.00 |
| Elegant (დახვეწილი) | 0.9 | 0.8 | 1.15 | 0.7 | 1.1 | 1.03 |
| Cinematic (კინემატოგრაფიული) | 1.1 | 1 | 1.3 | 0.85 | 1.3 | 0.97 |
| Vintage (ვინტაჟური) | 1 | 1.2 | 0.6 | 1.25 | 0.9 | 0.92 |
| Minimal (მინიმალისტური) | 0.9 | 0 | 0 | 0 | 0.8 | 1.00 |

## Not sounded anywhere

Progress bar, Continue / Previous, photo, video, voice, music and countdown beats, the closing letter
and replay button. There are no UI clicks: sound follows meaningful greeting animation only.
