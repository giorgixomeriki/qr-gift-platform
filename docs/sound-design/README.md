# QR STARR: Motion Sound Design

Quiet, original sound effects that follow the greeting's real animations: the seal giving,
the flap, the letter rising, paper set down, a pen, petals, a shimmer of light and the close.
Off by default (`MOTION_SOUND_ENABLED`). Branch `feat/motion-sound-design` (from live 8a66dc9).

- Assets and licences: [SOUND-ASSETS.md](SOUND-ASSETS.md) (18 original files, 225 KiB, no third-party audio)
- What sounds where, per world: [THEME-SOUND-MAP.md](THEME-SOUND-MAP.md)
- Generator: [build/synth_sounds.py](build/synth_sounds.py) (+ `build/manifest.json`)

## Architecture

```
animation (the clock)                      sound session (one per greeting)           engine (one per page)
─────────────────────                      ────────────────────────────────           ─────────────────────
envelope CSS  ── animationstart ──┐        components/sound/use-greeting-sound.tsx     lib/sound/engine.ts
  sxl-seal / sxl-flap / sxl-sway  │          • plan? else does nothing at all           • fetch + decode once (cache)
opening film (GSAP tl.call) ──────┼─ bus ─▶  • source inside this greeting?   ──play──▶ • 4 voices, 140 ms dedup
world scene / finale              │ emit     • sound on? media quiet?                   • voice gain → master → limiter
  (GSAP tl.call via cue())  ──────┘ Sound    • gain = volume × profile × event          • mute / stopAll / dispose
                                             • beat change / hidden / media → fade      lib/sound/audio-context.ts
lib/sound/bus.ts (tiny, always shipped)      • the recipient's toggle (sessionStorage)    • created only in a gesture
lib/sound/vocabulary.ts (pure: assets, events, categories, presets, schema, plan)
lib/sound/flag.ts (server: MOTION_SOUND_ENABLED, MOTION_SOUND_SINCE → recipientSoundPlan)
```

**Timing comes from the animation itself; no `setTimeout` guesses.**
- The envelope's sounds fire on its own CSS `animationstart` events (envelope-luxe.css).
- World and finale sounds are `cue(ctx, event, at)` lines next to the tweens they belong to (scenes.ts, finales.ts). `useThemeScene` adds them as `tl.call` on the same GSAP timeline, and only within its existing length, so `onRest` and everything that waits on it keeps its time.
- Cues scale with `short` motion. They die with the timeline (unmount, skip, a new choice), pause with a hidden page, and play again on replay.
- The opening film emits one group cue on its own timeline, never one sound per particle.

**Scope.** A cue is heard only when its element is inside a renderer that has a sound session.
The theme picker, the studio's live preview and the thumbnails play their scenes silently.
So does any greeting without a plan.

## Recipient flow

1. The sealed envelope shows as before. While it waits, the engine chunk and this greeting's sounds (≤ 8 files, ≤ 110 KiB) are fetched when the browser is idle. Nothing plays and no AudioContext exists yet.
2. The tap on Open (or the seal) creates or resumes the AudioContext inside the gesture and plays a 1-sample silent buffer (the iOS unlock). The animation starts exactly as before.
3. Each later sound fires at its animation event. A cue whose sound is not decoded yet is skipped, never played late.
4. **Mute:** a round speaker button at the end of the header, on every beat including the sealed envelope. It is a toggle button (`aria-pressed`) with the accessible name „ხმოვანი ეფექტები“ / "Sound effects". Muting fades everything out at once. The choice is kept for this tab only and never written to the greeting.
5. **Not added:** no permission modal and no extra step. If audio fails, the greeting opens silently.

## Configuration

| Setting | Where | Default | Notes |
|---|---|---|---|
| `MOTION_SOUND_ENABLED=1` | server env, read per request | unset = off | Off: no plan, no control, no studio panel, no fetch, no sound. |
| `MOTION_SOUND_SINCE=<ISO>` | server env | unset | Greetings activated at or after it get their world's default sound. Earlier ones, or all of them while unset, stay silent unless the sender chose sound. Set it to the moment the flag goes on. |
| `design.sound` | Create Your Own design document (`greeting_content` type `design`) | absent | `{ v: 1, on, preset, volume 0–100 (int), off: category[] }`, strict zod, ids only. No migration. |

Sender presets: Natural, Elegant, Cinematic, Vintage, Minimal (ბუნებრივი, დახვეწილი, კინემატოგრაფიული, ვინტაჟური, მინიმალისტური).
Default volume: 30 % (gain ≈ 0.41).

### Proposed defaults for new greetings
- **Eight standard worlds:** sound on, with the world's profile (THEME-SOUND-MAP.md) at 30 %. The sender hears it in "See it as the recipient", and the recipient can mute it.
- **Create Your Own:** on, Natural, 30 %, until the sender changes it in the Opening step.

## Studio (Create Your Own)

The sound settings sit in the **Opening** step, so no new step is added. They are:
- a switch
- five profiles with a one-line note each
- a volume slider
- the categories this design can actually sound (only those are shown)
- "Listen" (a short sample)

Changing anything is silent; only "Listen" or "Watch it open" plays. Settings autosave with the design.

## Media coordination

- When a voice note or video starts (any `play` event inside the greeting from an unmuted element), sounding effects fade out at once.
- While such media plays, or while a provider player iframe (YouTube or Spotify) is in the greeting, decorative cues are skipped.
- Effects use Web Audio, not `<audio>`, so Our Song's `pausePageMedia()` never touches them, and they never pause or restart the recipient's media.
- YouTube and Spotify integration and policies are unchanged.

## Browser behaviour

- **Autoplay:** the context is created only in a gesture, so there is no console warning and nothing before interaction.
- **Hidden page or `pagehide`:** effects fade out, the context is suspended, and audio returns only on the recipient's next tap or key inside the greeting.
- **Reduced motion:** the envelope and scene animations do not run, so no cue fires.
- **Older WebKit without `OfflineAudioContext`:** bytes are decoded on the live context after the gesture.
- **iOS:** Web Audio follows the ringer switch. A phone on silent stays silent, which is intended and needs a real-device check.

## Backward compatibility

- Every existing greeting renders unchanged. With the flag off, no greeting gets a plan. With it on, only greetings activated after `MOTION_SOUND_SINCE`, or with an explicit sender choice, get sound.
- Designs without `sound` parse exactly as before.
- **Rollback safety (resolved):** pre-sound releases (≤ 8a66dc9) parse designs strictly, so a stored `sound` key would make them show the default design. Three guards:
  1. The server stores `sound` only while `MOTION_SOUND_ENABLED=1` (`setGreetingDesign`), so with the flag off no new design can carry it.
  2. `docs/sound-design/rollback-strip-sound.sql` removes only that key from design rows (idempotent, data-only). It was rehearsed against the 8a66dc9 parser: old-code-readable designs went from 11/22 before to 22/22 after, and non-design rows were untouched. Run it **before** redeploying any pre-sound release.
  3. The release went out in two steps: code with the flag off, then the flag on. The first step is a rollback target that reads every design.
- **Kill switch:** unset `MOTION_SOUND_ENABLED` and redeploy (no code change, no data change). Sound, the control and the studio panel disappear; stored settings stay harmless.

## Testing

- `npm run verify:motion-sound` (Node, no browser or database): asset files vs manifest, cue map vs scene source for all nine worlds, settings validation, plan rules, mix, the bus, and the engine against a fake Web Audio. The engine checks cover: caching, no play before a context exists, dedup, voice cap, clamps, mute, stopAll, suspended context, dispose, late decoding, contained failures and no unhandled rejections. It also runs source scope guards.
- `npx playwright test -c playwright.sound.config.ts` (lab pages, 1 worker): desktop Chromium, Pixel 7 Chromium and iPhone 14 WebKit. Results are in the final report.
- Not covered by automation: how it sounds, real iOS and Android audio sessions, Bluetooth latency, and the silent switch. See "Owner listening" below.

## Lab

`NEXT_PUBLIC_LAB=1` plus `MOTION_SOUND_ENABLED=1`:
- `/lab/sound`: all nine worlds, with profile, volume, `off=`, `legacy=1`, `flag=0`, `film=0` and `voice=1` options.
- `/lab/sound?view=board`: every sound on its own.
- `/lab/create-your-own?part=opening`: the studio panel.

## Integration with other branches

- **Online Digital Gift (live, 1eeef37) and copywriting (live, 8a66dc9):** already in the baseline. Online gifts use the same `/g/[token]` RecipientView, so they get sound by the same rules.
- **Files other sessions are likely to touch:** `greeting-renderer.tsx`, `design-studio.tsx`, `signature-wizard.tsx`, `app/g/[token]/page.tsx`, `custom-design.ts`, the scenes, and the `ka`/`en` catalogs (new keys only: `greeting.sound`, `wizard.design.sound`). All additions are small and additive, so rebase conflicts should be textual only.
- No migration. Next free number stays 0034.

## Test results (2026-12-03, local)

| Check | Result |
|---|---|
| `npm run verify:motion-sound` | 166/166 pass |
| `npx playwright test -c playwright.sound.config.ts` | 90/90 pass (30 × desktop Chromium, Pixel 7 Chromium, iPhone 14 WebKit; widths 320/360/390/430/1280, KA + EN) |
| `verify:custom-design`, `verify:music`, `verify:site-content`, `verify:low-cost-hosting`, `verify:templates` | pass (templates' DB section skipped: no local stack running) |
| `tsc --noEmit`, eslint on changed files | clean |
| `next build` | pass; `/g/[token]` first-load JS 122 kB (unchanged) |

Sizes: the always-shipped session code (hook, bus, unlock, toggle) is about 4.4 KB gzipped. The engine is a lazy chunk of 1.8 KB gzipped, loaded only when a greeting has a plan. Sound files per greeting: 12.5 KiB (Minimal) to 113 KiB (Sakura Dream), fetched at idle while the envelope is sealed.

## Owner listening (needed before any rollout)

Automation proves timing and gating, not taste. Please listen on a real iPhone and Android phone, with headphones and with the speaker:
1. `/lab/sound?view=board`: each of the 18 sounds alone (anything harsh, cheap or too loud?).
2. `/lab/sound`: all nine worlds at 30 %, then the five profiles.
3. With the iPhone's silent switch on (expected: silent).
4. Decide: proposed defaults (on for new greetings at 30 %), the `MOTION_SOUND_SINCE` cutoff rule, and the rollback hazard above.
