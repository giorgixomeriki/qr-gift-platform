import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  COMPOSITION_CUES,
  DEFAULT_SOUND_VOLUME,
  ENVELOPE_ANIMATION_EVENTS,
  FINALE_CUES,
  PRESET_MIX,
  SOUND_ASSET_IDS,
  SOUND_ASSETS,
  SOUND_CATEGORIES,
  SOUND_EVENT_IDS,
  SOUND_EVENTS,
  SOUND_PRESETS,
  THEME_DEFAULT_PRESET,
  assetsFor,
  categoriesFor,
  eventGain,
  eventsFor,
  normalizePlan,
  resolveSoundPlan,
  soundSettingsSchema,
  volumeToGain,
  type SoundAssetId,
  type SoundPlan,
} from "../src/lib/sound/vocabulary";
import { addSoundSink, emitSound, soundSinkCount } from "../src/lib/sound/bus";
import { SoundEngine } from "../src/lib/sound/engine";
import { DEFAULT_DESIGN, parseDesign, parseStoredDesign, serializeDesign } from "../src/lib/designs/custom-design";
import { getTemplate } from "../src/lib/templates/catalog";

/**
 * Motion Sound Design — verification (docs/sound-design/README.md §Testing).
 * Pure Node: the engine runs against a fake Web Audio; no browser, no server,
 * no database. Browser behaviour (gesture unlock, real timelines, reduced
 * motion, media, viewports) is covered by e2e/motion-sound.spec.ts.
 *
 *   npm run verify:motion-sound
 */

const ROOT = path.join(__dirname, "..");
let failures = 0;
let section = "";
function check(ok: unknown, label: string) {
  if (ok) console.log(`  ✓ ${label}`);
  else {
    failures++;
    console.error(`  ✗ [${section}] ${label}`);
  }
}
function head(s: string) {
  section = s;
  console.log(`\n${s}`);
}
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

const unhandled: unknown[] = [];
process.on("unhandledRejection", (r) => unhandled.push(r));

const TEMPLATES = ["romantic", "wedding", "birthday", "celebration", "elegant", "minimal", "luxury-vintage", "sakura-dream", "create-your-own"];

async function main() {
  /* ------------------------------------------------------------------ */
  head("1. Asset library (originals, sizes, manifest)");
  const manifest = JSON.parse(read("docs/sound-design/build/manifest.json")) as { sounds: { id: string; file: string; durationMs: number; bytes: number; sha256: string }[] };
  check(manifest.sounds.length === SOUND_ASSET_IDS.length, `manifest lists ${manifest.sounds.length} sounds = ${SOUND_ASSET_IDS.length} in the vocabulary`);
  let total = 0;
  for (const id of SOUND_ASSET_IDS) {
    const file = path.join(ROOT, "public", "customer", "sound", `${id}.mp3`);
    const m = manifest.sounds.find((s) => s.id === id);
    const exists = existsSync(file);
    const size = exists ? statSync(file).size : 0;
    total += size;
    check(exists && m && m.bytes === size && Math.abs(m.durationMs - SOUND_ASSETS[id].ms) <= 5, `${id}: file present, size and duration match the manifest`);
  }
  const extra = readdirSync(path.join(ROOT, "public", "customer", "sound")).filter((f) => !SOUND_ASSET_IDS.includes(f.replace(/\.mp3$/, "") as SoundAssetId));
  check(extra.length === 0, `no unlisted files in public/customer/sound${extra.length ? ` (${extra.join(", ")})` : ""}`);
  check(total < 1024 * 1024, `library is under 1 MB (${(total / 1024).toFixed(1)} KiB)`);
  check(read("docs/sound-design/SOUND-ASSETS.md").includes("synth_sounds.py"), "asset manifest documents the generator (provenance)");

  /* ------------------------------------------------------------------ */
  head("2. Events, categories, presets");
  for (const e of SOUND_EVENT_IDS) check(SOUND_ASSET_IDS.includes(SOUND_EVENTS[e].asset) && SOUND_EVENTS[e].gain > 0 && SOUND_EVENTS[e].gain <= 1, `${e} → ${SOUND_EVENTS[e].asset} (${SOUND_EVENTS[e].category}, ${SOUND_EVENTS[e].gain})`);
  const used = new Set(SOUND_EVENT_IDS.map((e) => SOUND_EVENTS[e].asset));
  check(SOUND_ASSET_IDS.every((a) => used.has(a)), "every asset is used by at least one event (no unused files)");
  for (const p of SOUND_PRESETS) check(SOUND_CATEGORIES.every((c) => PRESET_MIX[p].levels[c] >= 0 && PRESET_MIX[p].levels[c] <= 1.5) && PRESET_MIX[p].rate >= 0.85 && PRESET_MIX[p].rate <= 1.1, `preset ${p}: bounded levels and rate`);
  check(Object.values(ENVELOPE_ANIMATION_EVENTS).every((e) => SOUND_EVENT_IDS.includes(e)), "envelope animations map to known events");
  const css = read("src/components/greeting/envelope-luxe.css");
  for (const name of Object.keys(ENVELOPE_ANIMATION_EVENTS)) check(new RegExp(`@keyframes ${name}\\b`).test(css), `envelope animation ${name} exists in envelope-luxe.css`);

  /* ------------------------------------------------------------------ */
  head("3. Theme integration: all nine worlds, cues match the scenes");
  const scenes = read("src/components/themes/scenes/scenes.ts");
  const finales = read("src/components/themes/scenes/finales.ts");
  const cuesIn = (src: string, fnHeader: RegExp) => {
    const out = new Map<string, Set<string>>();
    const parts = src.split(fnHeader);
    // split with a capture group: [before, name1, body1, name2, body2, ...]
    for (let i = 1; i < parts.length; i += 2) out.set(parts[i]!, new Set([...parts[i + 1]!.matchAll(/cue\(ctx, "([a-z-]+)"/g)].map((m) => m[1]!)));
    return out;
  };
  const sceneFns = cuesIn(scenes, /\nfunction ([a-z]+)\(ctx: SceneContext/);
  const sceneMap = Object.fromEntries([...scenes.matchAll(/^\s+"?([a-z-]+)"?(?::\s*([a-z]+))?,$/gm)].filter((m) => m[1] && Object.hasOwn(COMPOSITION_CUES, m[1])).map((m) => [m[1]!, m[2] ?? m[1]!]));
  for (const [comp, expected] of Object.entries(COMPOSITION_CUES)) {
    const got = sceneFns.get(sceneMap[comp] ?? "") ?? new Set();
    const same = got.size === expected.length && expected.every((e) => got.has(e));
    check(same, `scene ${comp}: cues [${[...got].join(", ")}] = vocabulary [${expected.join(", ")}]`);
  }
  const finaleFns = cuesIn(finales, /\nconst ([a-zA-Z]+): SceneFn/);
  const finaleMap = Object.fromEntries([...finales.matchAll(/^\s+"?([a-z-]+)"?(?::\s*([a-zA-Z]+))?,$/gm)].filter((m) => Object.hasOwn(FINALE_CUES, m[1]!)).map((m) => [m[1]!, m[2] ?? m[1]!]));
  for (const [fin, expected] of Object.entries(FINALE_CUES)) {
    const got = finaleFns.get(finaleMap[fin] ?? "") ?? new Set();
    check(got.size === expected.length && expected.every((e) => got.has(e)), `finale ${fin}: cues [${[...got].join(", ")}] = vocabulary [${expected.join(", ")}]`);
  }
  for (const id of TEMPLATES) {
    const t = getTemplate(id);
    check(
      t && THEME_DEFAULT_PRESET[id] && Object.hasOwn(COMPOSITION_CUES, t.spec.composition) && Object.hasOwn(FINALE_CUES, t.spec.finale),
      `${id}: default profile "${THEME_DEFAULT_PRESET[id]}", composition ${t?.spec.composition}, finale ${t?.spec.finale}`,
    );
  }
  check(COMPOSITION_CUES["just-words"].length === 0, "Minimal's scene stays silent (its one sound is the full stop)");
  const useScene = read("src/components/themes/scenes/use-scene.ts");
  check(/const end = tl\.duration\(\);\s*for \(const \{ event, at \} of ctx\.cues\) if \(at <= end\)/.test(useScene), "cues are added only within the timeline's length (animation timing unchanged)");
  check(read("src/components/cinematic/cinematic-interlude.tsx").match(/emitSound\(/g)?.length === 1, "the opening film emits one group cue (never one per particle)");

  /* ------------------------------------------------------------------ */
  head("4. Settings: validation, persistence, backward compatibility");
  const good = { v: 1, on: true, preset: "vintage", volume: 30, off: ["writing"] };
  check(soundSettingsSchema.safeParse(good).success, "valid settings accepted");
  const bad: [string, unknown][] = [
    ["unknown preset", { ...good, preset: "arcade" }],
    ["volume above 100", { ...good, volume: 101 }],
    ["fractional volume", { ...good, volume: 30.5 }],
    ["negative volume", { ...good, volume: -1 }],
    ["unknown category", { ...good, off: ["bass"] }],
    ["duplicate category", { ...good, off: ["paper", "paper"] }],
    ["an audio URL", { ...good, url: "https://example.com/x.mp3" }],
    ["a script string as preset", { ...good, preset: "javascript:alert(1)" }],
    ["wrong version", { ...good, v: 2 }],
  ];
  for (const [label, v] of bad) check(!soundSettingsSchema.safeParse(v).success, `rejected: ${label}`);
  check(parseDesign(DEFAULT_DESIGN) !== null && parseDesign(DEFAULT_DESIGN)!.sound === undefined, "a design without sound (every existing design) still parses, unchanged");
  const withSound = { ...DEFAULT_DESIGN, sound: good };
  check(parseStoredDesign(serializeDesign(parseDesign(withSound)!))?.sound?.preset === "vintage", "a design with sound round-trips through storage");
  check(parseDesign({ ...DEFAULT_DESIGN, sound: { ...good, volume: 500 } }) === null, "a design with invalid sound is rejected server-side (setGreetingDesign uses parseDesign)");

  /* ------------------------------------------------------------------ */
  head("5. Plan resolution: flag, legacy greetings, sender choice");
  check(resolveSoundPlan({ enabled: false, templateId: "romantic", settings: good as never, legacy: false }) === null, "flag off → no plan (even with stored settings)");
  check(resolveSoundPlan({ enabled: true, templateId: "romantic", settings: null, legacy: true }) === null, "legacy greeting without settings → silent (no sound added to paid greetings)");
  check(resolveSoundPlan({ enabled: true, templateId: "romantic", settings: { ...good, on: false } as never, legacy: false }) === null, "sender switched sound off → no plan");
  check(resolveSoundPlan({ enabled: true, templateId: "wedding", settings: null, legacy: false })?.preset === "elegant", "new greeting → its world's default profile");
  check(resolveSoundPlan({ enabled: true, templateId: "wedding", settings: null, legacy: false })?.volume === DEFAULT_SOUND_VOLUME, `default volume ${DEFAULT_SOUND_VOLUME}%`);
  check(resolveSoundPlan({ enabled: true, templateId: "create-your-own", settings: good as never, legacy: true })?.preset === "vintage", "explicit sender settings are honoured");
  const env = { ...process.env };
  const { recipientSoundPlan, motionSoundEnabled } = await import("../src/lib/sound/flag");
  delete process.env.MOTION_SOUND_ENABLED;
  check(!motionSoundEnabled(), "MOTION_SOUND_ENABLED unset → off (default)");
  process.env.MOTION_SOUND_ENABLED = "1";
  delete process.env.MOTION_SOUND_SINCE;
  check(recipientSoundPlan({ templateId: "romantic", activatedAt: new Date() }) === null, "flag on, MOTION_SOUND_SINCE unset → every unconfigured greeting stays legacy");
  process.env.MOTION_SOUND_SINCE = "2027-01-01T00:00:00Z";
  check(recipientSoundPlan({ templateId: "romantic", activatedAt: new Date("2026-12-31T23:59:59Z") }) === null, "activated before the cutoff → silent");
  check(recipientSoundPlan({ templateId: "romantic", activatedAt: new Date("2027-01-01T00:00:00Z") })?.preset === "natural", "activated at/after the cutoff → default sound");
  check(recipientSoundPlan({ templateId: "romantic", activatedAt: null }) === null, "never activated → silent");
  process.env.MOTION_SOUND_SINCE = "not a date";
  check(recipientSoundPlan({ templateId: "romantic", activatedAt: new Date() }) === null, "invalid cutoff → treated as unset (silent)");
  process.env = env;
  check(normalizePlan({ preset: "nope", volume: 30 }) === null && normalizePlan({ preset: "minimal", volume: 900, off: ["paper", "x", "paper"] })?.volume === 100 && normalizePlan({ preset: "minimal", volume: 900, off: ["paper", "x", "paper"] })?.off.length === 1, "untrusted plans are normalised or dropped");

  /* ------------------------------------------------------------------ */
  head("6. Mix: volume, categories, presets");
  const plan: SoundPlan = { preset: "natural", volume: 30, off: [] };
  check(volumeToGain(0) === 0 && volumeToGain(100) === 1 && volumeToGain(30) > 0.3 && volumeToGain(30) < 0.5 && volumeToGain(NaN) === 0 && volumeToGain(-5) === 0 && volumeToGain(500) === 1, "volume curve bounded and monotonic at the ends");
  check(eventGain({ ...plan, off: ["writing"] }, "ink") === 0, "a category the sender switched off is silent");
  check(["card-set", "ink", "leaves", "confetti"].every((e) => eventGain({ ...plan, preset: "minimal" }, e as never) === 0) && eventGain({ ...plan, preset: "minimal" }, "seal-break") > 0, "Minimal keeps only the envelope, seal and closing");
  check(eventGain({ ...plan, volume: 0 }, "seal-break") === 0, "volume 0 is silent");
  check(SOUND_EVENT_IDS.every((e) => eventGain({ preset: "cinematic", volume: 100, off: [] }, e) <= 1.5), "no event exceeds the engine's gain ceiling at full volume");
  const romanticEvents = eventsFor({ composition: "quiet-light", finale: "evening-falls", film: "petals" });
  check(!assetsFor({ ...plan, preset: "minimal" }, romanticEvents).includes("pen-write"), "only audible assets are fetched (Minimal never fetches the pen)");
  check(assetsFor(plan, eventsFor({ composition: "just-words", finale: "full-stop", film: "petals" })).length <= 5, "Minimal world fetches at most 5 sounds");
  check(categoriesFor(eventsFor({ composition: "studio", finale: "studio-close", film: null })).join() === "envelope,paper,writing,closing", "the studio offers only the categories its design can sound");
  const perTheme = TEMPLATES.map((id) => {
    const t = getTemplate(id)!;
    const ev = eventsFor({ composition: t.spec.composition, finale: t.spec.finale, film: "petals" });
    const ids = assetsFor({ preset: THEME_DEFAULT_PRESET[id]!, volume: 30, off: [] }, ev);
    return { id, kb: ids.reduce((s, a) => s + (manifest.sounds.find((m) => m.id === a)?.bytes ?? 0), 0) / 1024, n: ids.length };
  });
  for (const p of perTheme) check(p.kb < 200, `${p.id}: fetches ${p.n} sounds, ${p.kb.toFixed(1)} KiB`);

  /* ------------------------------------------------------------------ */
  head("7. Bus: no listener = no-op; sinks contained");
  check(soundSinkCount() === 0, "no sink registered by default");
  emitSound("seal-break", null); // must not throw
  const seen: string[] = [];
  const offA = addSoundSink(() => {
    throw new Error("boom");
  });
  const offB = addSoundSink((e) => seen.push(e));
  emitSound("ink", null);
  check(seen.join() === "ink", "a throwing sink never stops the next one (nor the animation)");
  offA();
  offB();
  check(soundSinkCount() === 0, "unsubscribe removes the sink (no accumulating listeners)");

  /* ------------------------------------------------------------------ */
  head("8. Engine (fake Web Audio)");
  const fake = makeFakeAudio();
  let ctx: ReturnType<typeof makeFakeAudio>["ctx"] | null = null;
  const fetched: string[] = [];
  let clock = 1000;
  const engine = new SoundEngine(
    {
      context: () => ctx as unknown as AudioContext,
      fetchBytes: async (url) => {
        fetched.push(url);
        if (url.includes("point-tick")) throw new Error("404");
        return new ArrayBuffer(8);
      },
      decodeEarly: async () => fake.buffer(0.5),
      now: () => clock,
    },
    { maxVoices: 3, dedupMs: 140 },
  );
  check(!engine.play("seal-break", { gain: 0.5 }), "no playback before an interaction (no context yet)");
  await engine.load(["seal-break", "flap-open", "ink" as never].filter((x) => SOUND_ASSET_IDS.includes(x as SoundAssetId)) as SoundAssetId[]);
  await engine.load(["seal-break"]);
  check(fetched.filter((u) => u.endsWith("seal-break.mp3")).length === 1, "decoded buffers are cached (one fetch per asset)");
  check(!engine.play("seal-break", { gain: 0.5 }), "decoded but still no context → dropped, not queued");
  ctx = fake.ctx;
  check(engine.play("seal-break", { gain: 0.5 }), "after the interaction: plays");
  check(fake.started.length === 1 && fake.started[0]!.rate === 1, "one source started at rate 1");
  check(!engine.play("seal-break", { gain: 0.5 }), "the same cue again within 140 ms is deduplicated");
  clock += 200;
  check(engine.play("seal-break", { gain: 0.5 }), "…and plays again after the window (a replay)");
  check(!engine.play("pen-write", { gain: 0.5 }), "a sound not loaded yet is dropped (never late)");
  await engine.load(["point-tick"]);
  check(engine.stats.failedLoads === 1 && !engine.isLoaded("point-tick") && !engine.play("point-tick", { gain: 0.5 }), "a failed fetch is contained: silent, counted, no throw");
  for (let i = 0; i < 6; i++) {
    clock += 200;
    engine.play("flap-open", { gain: 0.4, key: `k${i}` });
  }
  check(engine.activeVoices() <= 3 && engine.stats.stolen >= 3, `concurrency capped at 3 voices (stolen ${engine.stats.stolen})`);
  check(!engine.play("flap-open", { gain: 0 }) && !engine.play("flap-open", { gain: NaN }), "zero / invalid gain is silent");
  clock += 200;
  engine.play("flap-open", { gain: 5, rate: 9, key: "loud" });
  const last = fake.started.at(-1)!;
  check(last.gain <= 1.5 && last.rate <= 1.5, "gain and rate are clamped");
  engine.setMuted(true);
  check(fake.masterTargets.at(-1) === 0 && engine.activeVoices() === 0, "mute ramps the master to 0 and fades everything out");
  clock += 200;
  check(!engine.play("seal-break", { gain: 0.5, key: "muted" }), "muted → nothing plays");
  engine.setMuted(false);
  engine.setLevel(2);
  check(fake.masterTargets.at(-1) === 1, "unmute restores the master; level is clamped to 1");
  clock += 200;
  engine.play("seal-break", { gain: 0.5, key: "x1" });
  engine.stopAll(100);
  check(engine.activeVoices() === 0 && fake.stops.length > 0, "stopAll fades and stops every voice (beat change, media, hidden page)");
  ctx.state = "suspended";
  clock += 200;
  check(!engine.play("seal-break", { gain: 0.5, key: "bg" }), "a suspended context (hidden page) plays nothing");
  ctx.state = "running";
  engine.dispose();
  clock += 200;
  check(!engine.play("seal-break", { gain: 0.5, key: "after" }), "after dispose nothing plays (no playback after unmount)");

  // Late decoding where OfflineAudioContext is unavailable.
  const fake2 = makeFakeAudio();
  const late = new SoundEngine({ context: () => fake2.ctx as unknown as AudioContext, fetchBytes: async () => new ArrayBuffer(8), decodeEarly: null, now: () => 0 });
  await late.load(["seal-press"]);
  late.play("seal-press", { gain: 0.5 }); // builds the chain → decodes late (dropped: not decoded yet)
  await new Promise((r) => setTimeout(r, 5));
  check(late.isLoaded("seal-press") && late.play("seal-press", { gain: 0.5, key: "again" }), "without early decoding, bytes are decoded on the live context after the gesture");

  /* ------------------------------------------------------------------ */
  head("9. Feature-off and scope guards (source)");
  const renderer = read("src/components/greeting/greeting-renderer.tsx");
  check(/sound\?: SoundPlan \| null;/.test(renderer) && renderer.includes("plan: sound"), "the renderer's sound is an optional plan; absent = unchanged");
  const hook = read("src/components/sound/use-greeting-sound.tsx");
  check(/toggle: active \?/.test(hook) && /if \(!active \|\| !assetKey\) return;/.test(hook), "no plan → no control and nothing fetched");
  check(!/MOTION_SOUND|lib\/sound/.test(read("src/components/greeting/scheduled-reveal.tsx")), "Scheduled Reveal (locked) has no sound session — silent until the recipient opens the greeting");
  const importers = grep(path.join(ROOT, "src"), /import\(\s*"@\/lib\/sound\/engine"\s*\)/);
  check(importers.every((f) => /use-greeting-sound|studio-sound|sound-lab/.test(f)) && importers.length === 3, `the engine is imported on demand only by the greeting session, the studio panel and the lab (${importers.map((f) => path.basename(f)).join(", ")})`);
  check(grep(path.join(ROOT, "src"), /^import (?!type )[^\n]*from "@\/lib\/sound\/engine"/m).every((f) => /\/lib\/sound\//.test(f)), "no static (value) import of the engine anywhere in the app (type imports are erased)");
  check(!grep(path.join(ROOT, "src"), /new (window\.)?AudioContext|webkitAudioContext/).some((f) => /lib\/sound\/(?!audio-context)/.test(f) || /components\/sound/.test(f)), "only audio-context.ts creates the AudioContext (inside a gesture)");
  const page = read("src/app/g/[token]/page.tsx");
  check(page.includes("recipientSoundPlan") && !read("src/lib/greetings/recipient.ts").includes("sound"), "recipient access logic untouched; plan decided after access checks");
  check(read("src/lib/designs/custom-design.ts").includes("sound: soundSettingsSchema.optional()"), "the design document keeps sound optional (no migration)");
  const content = read("src/lib/greetings/content.ts");
  check(/const design: CustomDesign = sound && motionSoundEnabled\(\) \? \{ \.\.\.rest, sound \} : rest;/.test(content), "with the flag off the server never stores sound (designs stay readable by the pre-sound release)");
  const strip = read("docs/sound-design/rollback-strip-sound.sql");
  check(/- 'sound'/.test(strip) && /type = 'design'/.test(strip) && !/DROP|DELETE|ALTER/i.test(strip), "rollback strip script only removes the sound key from design rows");
  const migrations = readdirSync(path.join(ROOT, "src", "db", "migrations")).filter((f) => f.endsWith(".sql"));
  // Sound itself needs no migration (it lives in the design document). Later
  // features may add migrations (0034 marketplace), so check content, not the count.
  check(!migrations.some((f) => /sound/i.test(read(`src/db/migrations/${f}`))), `no migration is about sound (latest ${migrations.at(-1)})`);

  /* ------------------------------------------------------------------ */
  head("10. Localisation (KA/EN parity)");
  for (const locale of ["en", "ka"]) {
    const m = JSON.parse(read(`src/messages/${locale}.json`));
    const s = m.wizard.design.sound;
    const g = m.greeting.sound;
    const missing = [
      ...["label", "on", "off"].filter((k) => !g?.[k]?.trim()),
      ...["title", "hint", "offNote", "profile", "volume", "categories", "listen", "listenHint"].filter((k) => !s?.[k]?.trim()),
      ...SOUND_PRESETS.filter((p) => !s?.presets?.[p]?.trim() || !s?.presetNotes?.[p]?.trim()).map((p) => `preset ${p}`),
      ...SOUND_CATEGORIES.filter((c) => !s?.cats?.[c]?.trim()).map((c) => `cat ${c}`),
    ];
    check(missing.length === 0, `${locale}: every sound label present${missing.length ? ` (missing ${missing.join(", ")})` : ""}`);
  }
  const ka = JSON.parse(read("src/messages/ka.json"));
  check(ka.greeting.sound.label === "ხმოვანი ეფექტები" && ka.wizard.design.sound.presets.natural === "ბუნებრივი", "Georgian labels as specified (ხმოვანი ეფექტები, ბუნებრივი …)");

  await new Promise((r) => setTimeout(r, 10));
  head("11. Promises");
  check(unhandled.length === 0, `no unhandled promise rejections (${unhandled.length})`);

  if (failures) {
    console.error(`\n${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log("\nAll motion-sound checks passed.");
}

function grep(dir: string, re: RegExp): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...grep(p, re));
    else if (/\.(ts|tsx)$/.test(name) && re.test(readFileSync(p, "utf8"))) out.push(p);
  }
  return out;
}

/** A minimal Web Audio stand-in: records starts, stops and master targets. */
function makeFakeAudio() {
  const started: { gain: number; rate: number }[] = [];
  const stops: number[] = [];
  const masterTargets: number[] = [];
  const param = (v: number, onTarget?: (x: number) => void) => ({
    value: v,
    cancelScheduledValues() {},
    setValueAtTime(x: number) {
      this.value = x;
    },
    linearRampToValueAtTime(x: number) {
      this.value = x;
    },
    setTargetAtTime(x: number) {
      this.value = x;
      onTarget?.(x);
    },
  });
  const node = () => ({ connect() {}, disconnect() {} });
  let gains = 0;
  const ctx = {
    state: "running" as string,
    currentTime: 0,
    sampleRate: 44100,
    destination: node(),
    createGain() {
      const first = gains++ === 0;
      return { ...node(), gain: param(1, first ? (x) => masterTargets.push(x) : undefined) };
    },
    createDynamicsCompressor() {
      return { ...node(), threshold: param(0), knee: param(0), ratio: param(0), attack: param(0), release: param(0) };
    },
    createBufferSource() {
      const s = {
        ...node(),
        buffer: null as unknown,
        playbackRate: param(1),
        onended: null as null | (() => void),
        gainNode: null as null | { gain: { value: number } },
        connect(g: { gain: { value: number } }) {
          s.gainNode = g;
        },
        start() {
          started.push({ gain: s.gainNode?.gain.value ?? 0, rate: s.playbackRate.value });
        },
        stop(t: number) {
          stops.push(t);
        },
      };
      return s;
    },
    decodeAudioData: async () => ({ duration: 0.5 }),
    resume: async () => {},
    suspend: async () => {},
  };
  return { ctx, started, stops, masterTargets, buffer: (d: number) => ({ duration: d }) as unknown as AudioBuffer };
}

void main();
