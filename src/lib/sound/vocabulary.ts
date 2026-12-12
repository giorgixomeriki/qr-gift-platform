import { z } from "zod";

/**
 * Motion Sound Design — the closed vocabulary (docs/sound-design/README.md).
 *
 * Pure data shared by the server (plan resolution, design validation), the
 * client (the engine and the greeting's sound session) and
 * scripts/verify-motion-sound.ts. Nothing here touches the browser.
 *
 * Three layers, each a closed list:
 *
 * - **Assets**: the original sounds in public/customer/sound/ (synthesised by
 *   docs/sound-design/build/synth_sounds.py — no third-party audio).
 * - **Events**: what actually happens on screen and emits a cue — the
 *   envelope's own CSS animations, the opening film, and the worlds' GSAP
 *   scenes and finales (components/themes/scenes). An event names its asset,
 *   its category and its place in the mix.
 * - **Presets** (the sender's "profile"): a level per category and a playback
 *   rate. A preset never adds a sound a scene does not cue.
 *
 * Settings a sender can store (Create Your Own) are ids from these lists and
 * bounded numbers only — never a URL or anything executable.
 */

export const SOUND_ASSETS = {
  "seal-break": { ms: 267 },
  "flap-open": { ms: 700 },
  "letter-slide": { ms: 800 },
  "paper-set": { ms: 267 },
  "paper-toss": { ms: 550 },
  "vellum-draw": { ms: 1693 },
  "pen-write": { ms: 1713 },
  "seal-press": { ms: 189 },
  "leaves-rustle": { ms: 1892 },
  "petal-breeze": { ms: 2681 },
  "gold-dust": { ms: 2400 },
  "shimmer-soft": { ms: 1300 },
  "starr-ignite": { ms: 2300 },
  "confetti-burst": { ms: 1134 },
  "confetti-flutter": { ms: 435 },
  "shutter-glide": { ms: 1801 },
  "point-tick": { ms: 97 },
  "close-soft": { ms: 3200 },
} as const;
export type SoundAssetId = keyof typeof SOUND_ASSETS;
export const SOUND_ASSET_IDS = Object.keys(SOUND_ASSETS) as SoundAssetId[];
/** Served from public/ — same origin (CSP connect-src 'self'), immutable content per release. */
export const soundUrl = (id: SoundAssetId) => `/customer/sound/${id}.mp3`;

/** What a sender can switch off on its own (the studio's categories). */
export const SOUND_CATEGORIES = ["envelope", "paper", "decorative", "writing", "closing"] as const;
export type SoundCategory = (typeof SOUND_CATEGORIES)[number];

/**
 * Animation events that cue a sound. `gain` balances the (equally loud)
 * assets against each other; it was set by the ear's expectations of the
 * moment (a seal is a small, close sound; a breeze sits far back), and is
 * the one place to rebalance after the owner's listening test.
 */
export const SOUND_EVENTS = {
  // The envelope (reveal-envelope.tsx + envelope-luxe.css), in every world.
  "seal-break": { asset: "seal-break", category: "envelope", gain: 0.6 },
  "flap-open": { asset: "flap-open", category: "envelope", gain: 0.42 },
  "letter-rise": { asset: "letter-slide", category: "paper", gain: 0.38 },
  // The opening film (components/cinematic): one group sound for the whole flight, never one per particle.
  "film-petals": { asset: "petal-breeze", category: "decorative", gain: 0.3 },
  "film-stardust": { asset: "gold-dust", category: "decorative", gain: 0.26 },
  // The worlds' signature scenes (scenes.ts).
  "card-set": { asset: "paper-set", category: "paper", gain: 0.42 },
  "card-toss": { asset: "paper-toss", category: "paper", gain: 0.36 },
  "vellum-draw": { asset: "vellum-draw", category: "paper", gain: 0.3 },
  ink: { asset: "pen-write", category: "writing", gain: 0.24 },
  "seal-press": { asset: "seal-press", category: "envelope", gain: 0.5 },
  leaves: { asset: "leaves-rustle", category: "decorative", gain: 0.26 },
  petals: { asset: "petal-breeze", category: "decorative", gain: 0.24 },
  sheen: { asset: "shimmer-soft", category: "decorative", gain: 0.22 },
  sparks: { asset: "shimmer-soft", category: "decorative", gain: 0.24 },
  ignite: { asset: "starr-ignite", category: "decorative", gain: 0.34 },
  confetti: { asset: "confetti-burst", category: "decorative", gain: 0.85 },
  shutters: { asset: "shutter-glide", category: "decorative", gain: 0.38 },
  // The finales (finales.ts): how each world closes.
  close: { asset: "close-soft", category: "closing", gain: 0.3 },
  "close-veil": { asset: "vellum-draw", category: "closing", gain: 0.26 },
  "close-seal": { asset: "seal-press", category: "closing", gain: 0.46 },
  "close-doors": { asset: "shutter-glide", category: "closing", gain: 0.34 },
  "close-flutter": { asset: "confetti-flutter", category: "closing", gain: 0.34 },
  "close-sparks": { asset: "shimmer-soft", category: "closing", gain: 0.22 },
  "close-ignite": { asset: "starr-ignite", category: "closing", gain: 0.26 },
  "close-petals": { asset: "petal-breeze", category: "closing", gain: 0.22 },
  "close-point": { asset: "point-tick", category: "closing", gain: 0.42 },
} as const satisfies Record<string, { asset: SoundAssetId; category: SoundCategory; gain: number }>;
export type SoundEventId = keyof typeof SOUND_EVENTS;
export const SOUND_EVENT_IDS = Object.keys(SOUND_EVENTS) as SoundEventId[];
export const isSoundEvent = (v: unknown): v is SoundEventId => typeof v === "string" && Object.hasOwn(SOUND_EVENTS, v);

/** The envelope's CSS animations (envelope-luxe.css) that are sound events: the CSS is the clock. */
export const ENVELOPE_ANIMATION_EVENTS: Record<string, SoundEventId> = {
  "sxl-seal": "seal-break",
  "sxl-flap": "flap-open",
  "sxl-sway": "letter-rise",
};

/**
 * The cues each composition's scene and each finale emit (mirrors the
 * `cue(...)` calls in scenes.ts / finales.ts; verify:motion-sound checks the
 * two agree). Used to fetch only the sounds a greeting can play.
 */
export const COMPOSITION_CUES = {
  "quiet-light": ["leaves", "card-set", "ink"],
  vellum: ["seal-press", "vellum-draw", "sheen"],
  "paper-party": ["card-toss", "confetti"],
  signal: ["ignite", "sparks"],
  "ink-and-stone": ["shutters"],
  "just-words": [],
  keepsake: ["card-set", "ink", "seal-press"],
  sakura: ["leaves", "petals", "card-set", "ink", "seal-press"],
  studio: ["card-set", "ink", "seal-press"],
} as const satisfies Record<string, readonly SoundEventId[]>;
export const FINALE_CUES = {
  "evening-falls": ["close", "ink"],
  "paper-encore": ["close-flutter"],
  "vellum-close": ["close-veil", "close-seal"],
  afterglow: ["close-sparks", "close-ignite"],
  "gallery-doors": ["close-doors"],
  "full-stop": ["close-point"],
  "keepsake-seal": ["ink", "close-seal"],
  "lantern-night": ["close", "close-petals"],
  "studio-close": ["close", "close-seal"],
} as const satisfies Record<string, readonly SoundEventId[]>;

/** The sender's profiles. Levels multiply each event's gain; `rate` < 1 is warmer and slower, > 1 lighter. */
export const SOUND_PRESETS = ["natural", "elegant", "cinematic", "vintage", "minimal"] as const;
export type SoundPreset = (typeof SOUND_PRESETS)[number];
export const PRESET_MIX: Record<SoundPreset, { levels: Record<SoundCategory, number>; rate: number }> = {
  natural: { levels: { envelope: 1, paper: 1, decorative: 1, writing: 1, closing: 1 }, rate: 1 },
  elegant: { levels: { envelope: 0.9, paper: 0.8, decorative: 1.15, writing: 0.7, closing: 1.1 }, rate: 1.03 },
  cinematic: { levels: { envelope: 1.1, paper: 1, decorative: 1.3, writing: 0.85, closing: 1.3 }, rate: 0.97 },
  vintage: { levels: { envelope: 1, paper: 1.2, decorative: 0.6, writing: 1.25, closing: 0.9 }, rate: 0.92 },
  // The envelope, its seal and the close — nothing in between.
  minimal: { levels: { envelope: 0.9, paper: 0, decorative: 0, writing: 0, closing: 0.8 }, rate: 1 },
};

/** Each world's own default profile (docs/sound-design/THEME-SOUND-MAP.md). */
export const THEME_DEFAULT_PRESET: Record<string, SoundPreset> = {
  romantic: "natural",
  wedding: "elegant",
  birthday: "natural",
  celebration: "cinematic",
  elegant: "elegant",
  minimal: "minimal",
  "luxury-vintage": "vintage",
  "sakura-dream": "natural",
  "create-your-own": "natural",
};

/** The studio's default level (0–100). About a third: present, never loud. */
export const DEFAULT_SOUND_VOLUME = 30;

/**
 * 0–100 → linear gain. A gentle curve (perceived loudness is roughly
 * logarithmic): 30 ≈ 0.41, 60 ≈ 0.68, 100 = 1.
 */
export function volumeToGain(volume: number): number {
  const v = Math.min(100, Math.max(0, Number.isFinite(volume) ? volume : 0));
  return v === 0 ? 0 : (v / 100) ** 0.75;
}

/* ------------------------------------------------------------------------ */
/* Stored settings (Create Your Own: design.sound)                            */
/* ------------------------------------------------------------------------ */

export const SOUND_SETTINGS_VERSION = 1 as const;

export const soundSettingsSchema = z.strictObject({
  v: z.literal(SOUND_SETTINGS_VERSION),
  /** The sender's master switch: off = the greeting is silent and the recipient sees no sound control. */
  on: z.boolean(),
  preset: z.enum(SOUND_PRESETS),
  volume: z.number().int().min(0).max(100),
  /** Categories the sender switched off. */
  off: z
    .array(z.enum(SOUND_CATEGORIES))
    .max(SOUND_CATEGORIES.length)
    .refine((a) => new Set(a).size === a.length, "Duplicate category"),
});
export type SoundSettings = z.infer<typeof soundSettingsSchema>;

export function defaultSoundSettings(templateId: string): SoundSettings {
  return { v: SOUND_SETTINGS_VERSION, on: true, preset: THEME_DEFAULT_PRESET[templateId] ?? "natural", volume: DEFAULT_SOUND_VOLUME, off: [] };
}

/* ------------------------------------------------------------------------ */
/* The plan: what one greeting plays                                          */
/* ------------------------------------------------------------------------ */

/** What the renderer receives: resolved, validated, never null-ish inside. Absent plan = no sound, no control, no fetch. */
export type SoundPlan = { preset: SoundPreset; volume: number; off: SoundCategory[] };

/**
 * Decide whether a greeting has sound, and how.
 *
 * - `enabled`: MOTION_SOUND_ENABLED (server). Off → null: the greeting renders exactly as before.
 * - `settings`: the sender's stored choice (Create Your Own). `on: false` → null.
 * - No stored choice: the world's default profile — but only for a greeting
 *   that is not `legacy` (made before sound existed: activated before
 *   MOTION_SOUND_SINCE). A legacy greeting never gains sound it was not paid with.
 */
export function resolveSoundPlan({
  enabled,
  templateId,
  settings,
  legacy,
}: {
  enabled: boolean;
  templateId: string;
  settings?: SoundSettings | null;
  legacy: boolean;
}): SoundPlan | null {
  if (!enabled) return null;
  if (settings) return settings.on ? { preset: settings.preset, volume: settings.volume, off: [...settings.off] } : null;
  if (legacy) return null;
  const d = defaultSoundSettings(templateId);
  return { preset: d.preset, volume: d.volume, off: [] };
}

/** An untrusted plan (a client prop, a lab query) brought back into the vocabulary; anything unknown is dropped. */
export function normalizePlan(input: unknown): SoundPlan | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  if (!(SOUND_PRESETS as readonly string[]).includes(o.preset as string)) return null;
  const volume = typeof o.volume === "number" && Number.isFinite(o.volume) ? Math.round(Math.min(100, Math.max(0, o.volume))) : DEFAULT_SOUND_VOLUME;
  const off = Array.isArray(o.off) ? [...new Set(o.off.filter((c): c is SoundCategory => (SOUND_CATEGORIES as readonly string[]).includes(c as string)))] : [];
  return { preset: o.preset as SoundPreset, volume, off };
}

/** The final gain of one event under a plan (0 = silent). */
export function eventGain(plan: SoundPlan, event: SoundEventId): number {
  const e = SOUND_EVENTS[event];
  if (plan.off.includes(e.category)) return 0;
  return volumeToGain(plan.volume) * PRESET_MIX[plan.preset].levels[e.category] * e.gain;
}

/** Categories a greeting can actually make sound in (the studio shows only these). */
export function categoriesFor(events: readonly SoundEventId[]): SoundCategory[] {
  const set = new Set(events.map((e) => SOUND_EVENTS[e].category));
  return SOUND_CATEGORIES.filter((c) => set.has(c));
}

/**
 * Every event one greeting can cue: the envelope, its opening film (if any),
 * the world's scene and its finale.
 */
export function eventsFor({ composition, finale, film }: { composition: string; finale: string; film: "petals" | "stardust" | null }): SoundEventId[] {
  const list: SoundEventId[] = ["seal-break", "flap-open", "letter-rise"];
  if (film === "petals") list.push("film-petals");
  if (film === "stardust") list.push("film-stardust");
  list.push(...((COMPOSITION_CUES as Record<string, readonly SoundEventId[]>)[composition] ?? []));
  list.push(...((FINALE_CUES as Record<string, readonly SoundEventId[]>)[finale] ?? []));
  return [...new Set(list)];
}

/** The assets to fetch for a plan: only what can sound (gain > 0). */
export function assetsFor(plan: SoundPlan, events: readonly SoundEventId[]): SoundAssetId[] {
  return [...new Set(events.filter((e) => eventGain(plan, e) > 0).map((e) => SOUND_EVENTS[e].asset))];
}
