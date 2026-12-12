import { z } from "zod";
import { colorSchema } from "@/lib/templates/schema";
import { TYPE_PAIR_IDS, TYPE_PAIRS, type TypePairId } from "@/lib/templates/vocabulary";
import { getTemplate } from "@/lib/templates/catalog";
import { soundSettingsSchema } from "@/lib/sound/vocabulary";
import { PHOTO_PRESENTATIONS, personalStyleSchema, type ClosingScene } from "./personal-style";

/**
 * "Create Your Own" (შექმენი თავად) — the sender's own design, stored per
 * greeting (docs/design/CREATE-YOUR-OWN.md).
 *
 * One greeting_content row (type "design", slot 0, READY) whose text_value
 * is this JSON document — the same storage model as Countdown and Our Song,
 * so it inherits the message's gating: editable only while DRAFT, readable
 * by the public only when the greeting is open (migrations/0030).
 *
 * The document is DATA, never code: every field is an id from the closed
 * lists below or a validated colour (#hex), so nothing a sender sends can
 * reach CSS or markup except as one of the values QR Starr authored. Images
 * are never URLs here — an uploaded background is the greeting's private
 * `backdrop` media row (signed per view, like its photos); the document only
 * says how to frame it.
 *
 * Versioned (`v`): a stored v1 document always renders as v1. A later v2
 * adds a parser branch; it never reinterprets v1.
 *
 * Pure: shared by server, client and the verify script.
 */

export const DESIGN_VERSION = 1 as const;

/* ------------------------------------------------------------------------ */
/* Vocabulary (each id is rendered by components/themes/studio-world.tsx +   */
/* studio.css; adding one = artwork + CSS + copy in the same change).        */
/* ------------------------------------------------------------------------ */

export const BACKGROUND_KINDS = ["color", "gradient", "texture", "scene", "photo"] as const;
/** Curated gradients, authored once (CSS lives in GRADIENTS below, never in data). */
export const GRADIENT_IDS = ["rose-dusk", "midnight-gold", "champagne", "blush-morning", "emerald-night", "sakura-evening", "two-tone"] as const;
export const TEXTURE_IDS = ["linen", "paper", "parchment", "washi", "velvet", "satin", "gold-foil"] as const;
/** Scenic artwork from the eight worlds. */
export const SCENE_IDS = [
  "fuji-dusk",
  "night-sky",
  "window-leaves",
  "starlit-room",
  // Added 2026-11-30 (premium studio): realistic photographs, paintings and rendered scenes (studio.css).
  "vintage-roses",
  "peonies",
  "flower-stall",
  "writing-desk",
  "painted-bouquet",
  "candlelight",
  "moonlit",
  "studio",
  // Added 2026-12-11 (premium worlds): the curated worlds' new photographic grounds (premium-worlds.css).
  "golden-fireworks",
  "party-bokeh",
  "ivory-silk",
  "wine-satin",
  "graphite-plaster",
  "sunlit-paper",
] as const;
/** A piece of artwork set into the world (from Romantic, Wedding, Luxury Vintage, Sakura Dream). */
export const ARTWORK_IDS = ["none", "sakura-bough", "redoute-rose", "olive-branch", "honeysuckle", "vine-frame", "garden-rose", "white-rose", "eucalyptus", "balloons"] as const;

export const ENVELOPE_SHAPES = ["classic", "deep", "rounded", "straight"] as const;
export const ENVELOPE_MATERIALS = ["cotton", "linen", "kraft", "pearl", "velvet", "satin", "matte", "embossed"] as const;
export const ENVELOPE_ORNAMENTS = ["none", "gold-edge", "sakura-sprig", "rose", "olive", "stars"] as const;

export const SEAL_SHAPES = ["round", "scalloped", "flower", "octagon", "heart"] as const;
export const SEAL_SYMBOLS = ["spark", "heart", "rose", "sakura", "star", "initial"] as const;
/** How the wax catches the light (optional: designs saved before 2026-11-30 have none = classic). */
export const SEAL_FINISHES = ["classic", "metallic", "matte"] as const;

export const PAPER_STOCKS = ["ivory", "washi", "parchment", "linen", "vellum", "blush", "midnight", "cardstock", "floral"] as const;
export const PAPER_BORDERS = ["none", "hairline", "double-gold", "deckle", "seigaiha", "vine", "dots"] as const;

/** "flowers" / "flowers-violet" added 2026-12-10: the Flower Burst film (components/cinematic/film-flowers.ts). */
export const OPENING_EFFECTS = ["roses", "sakura", "butterflies", "hearts", "stars", "gold", "flowers", "flowers-violet", "none"] as const;
/** The first nine are the original mounts; the premium presentations (personal-style.ts) were appended 2026-12-12. */
export const PHOTO_FRAMES = PHOTO_PRESENTATIONS;
/** The mounts a pre-2026-12-12 release can read (storage downgrade while PERSONAL_STYLE_ENABLED is off). */
const LEGACY_PHOTO_FRAMES = new Set<string>(["vellum-mount", "deckle-mount", "washi-mount", "cut-paper-slip", "inset-hairline", "full-bleed", "plain", "white-border", "soft-shadow"]);
export const PHOTO_TRANSITIONS = ["rise", "dissolve", "zoom", "slide"] as const;
/**
 * The letter itself can be one of the eight curated worlds — its real paper,
 * type, artwork, ink animation and finale (theme-world.tsx) — or the
 * sender's own stationery (the `studio` composition: paper, border, type, ink).
 * Optional: designs saved before 2026-11-30 have none = own stationery.
 */
export const LETTER_WORLDS = ["romantic", "birthday", "wedding", "celebration", "elegant", "minimal", "luxury-vintage", "sakura-dream"] as const;
export type LetterWorld = (typeof LETTER_WORLDS)[number];

export const MUSIC_SKINS = ["ivory", "noir", "blush", "gold", "sakura", "velvet", "pearl"] as const;
export const CLOSING_ATMOSPHERES = ["candlelight", "starlit", "golden-hour", "moonlit", "rose-dusk", "soft-fade", "festive"] as const;
/** "flower-burst" added 2026-12-09: blooms of the same photographed petals opening and bursting outward (flower-burst.tsx). */
/**
 * The cinematic closing scenes (components/themes/closing-scenes.tsx) appended 2026-12-12:
 * "rose-heart", "light-trails", "fireworks", "balloons", "soft-light", "antique-light".
 * "butterflies" now plays the white butterflies scene.
 */
export const CLOSING_ANIMATIONS = ["petals", "rising-lights", "butterflies", "stars", "hearts", "gold", "flower-burst", "still", "rose-heart", "light-trails", "fireworks", "balloons", "soft-light", "antique-light"] as const;
const LEGACY_CLOSING: Record<string, (typeof CLOSING_ANIMATIONS)[number]> = {
  "rose-heart": "hearts",
  "light-trails": "gold",
  fireworks: "gold",
  balloons: "rising-lights",
  "soft-light": "still",
  "antique-light": "rising-lights",
};

/** Type pairs a sender may choose (all eight worlds' voices). */
export const DESIGN_FONTS = TYPE_PAIR_IDS;

/** One letter or digit (Latin or Georgian) for the "initial" seal. */
const INITIAL = /^[A-Za-z0-9ა-ჺ]$/u;

const hex = colorSchema.refine((v) => /^#[0-9a-f]{6}$/i.test(v), "Expected #rrggbb");
const unit = z.number().min(0).max(1);

export const designSchema = z.strictObject({
  v: z.literal(DESIGN_VERSION),
  /** The curated combination this design started from (for analytics/debug; never changes rendering). */
  preset: z.string().regex(/^[a-z][a-z0-9-]{1,31}$/).nullable(),
  background: z.strictObject({
    kind: z.enum(BACKGROUND_KINDS),
    color: hex,
    color2: hex,
    gradient: z.enum(GRADIENT_IDS),
    texture: z.enum(TEXTURE_IDS),
    scene: z.enum(SCENE_IDS),
    artwork: z.enum(ARTWORK_IDS),
    /** Uploaded photo framing: focal point (0–1) and zoom (1–3). Only used when kind = photo and a backdrop exists. */
    photo: z.strictObject({ x: unit, y: unit, zoom: z.number().min(1).max(3) }),
    /** Darkens (dark ground) or veils (light ground) the background so the words carry. */
    dim: z.number().min(0).max(0.7),
  }),
  envelope: z.strictObject({
    shape: z.enum(ENVELOPE_SHAPES),
    material: z.enum(ENVELOPE_MATERIALS),
    color: hex,
    ornament: z.enum(ENVELOPE_ORNAMENTS),
  }),
  seal: z.strictObject({
    shape: z.enum(SEAL_SHAPES),
    color: hex,
    symbol: z.enum(SEAL_SYMBOLS),
    initial: z.string().refine((s) => s === "" || INITIAL.test(s)),
    finish: z.enum(SEAL_FINISHES).optional(),
  }),
  letter: z.strictObject({
    paper: z.enum(PAPER_STOCKS),
    border: z.enum(PAPER_BORDERS),
    font: z.enum(DESIGN_FONTS),
    ink: hex,
    world: z.enum(LETTER_WORLDS).optional(),
  }),
  opening: z.strictObject({ effect: z.enum(OPENING_EFFECTS) }),
  photos: z.strictObject({ frame: z.enum(PHOTO_FRAMES), transition: z.enum(PHOTO_TRANSITIONS) }),
  music: z.strictObject({ skin: z.enum(MUSIC_SKINS) }),
  closing: z.strictObject({ atmosphere: z.enum(CLOSING_ATMOSPHERES), animation: z.enum(CLOSING_ANIMATIONS) }),
  /**
   * Motion sound design (lib/sound/vocabulary.ts): the sender's sound settings — ids and bounded
   * numbers only. Optional: designs saved without it follow the world's default (and stay silent
   * when legacy, lib/sound/flag.ts). Ignored entirely while MOTION_SOUND_ENABLED is off.
   */
  sound: soundSettingsSchema.optional(),
  /**
   * Personal style (personal-style.ts): typography, signature and photo presentation. Optional:
   * designs saved without it render as authored. The curated worlds read only this section.
   */
  style: personalStyleSchema.optional(),
});

export type CustomDesign = z.infer<typeof designSchema>;
export type DesignSection = Exclude<keyof CustomDesign, "v" | "preset">;

/* ------------------------------------------------------------------------ */
/* Curated combinations                                                      */
/* ------------------------------------------------------------------------ */

const base: CustomDesign = {
  v: 1,
  preset: "rose-letter",
  background: { kind: "gradient", color: "#3a1424", color2: "#a5506a", gradient: "rose-dusk", texture: "linen", scene: "fuji-dusk", artwork: "redoute-rose", photo: { x: 0.5, y: 0.5, zoom: 1 }, dim: 0.15 },
  envelope: { shape: "classic", material: "embossed", color: "#ffffff", ornament: "none" },
  seal: { shape: "round", color: "#4d1613", symbol: "spark", initial: "" },
  letter: { paper: "ivory", border: "double-gold", font: "letter-italic", ink: "#3a1f28" },
  opening: { effect: "roses" },
  photos: { frame: "deckle-mount", transition: "rise" },
  music: { skin: "ivory" },
  closing: { atmosphere: "candlelight", animation: "petals" },
};

/** Visually distinct starting points (Studio "Inspiration" tab). Each is a complete, valid design. */
export const DESIGN_PRESETS: Record<string, CustomDesign> = {
  "rose-letter": base,
  "midnight-gold": {
    ...base,
    preset: "midnight-gold",
    background: { ...base.background, kind: "scene", scene: "night-sky", artwork: "none", dim: 0.2, color: "#0d1226", color2: "#c9a45c", gradient: "midnight-gold" },
    envelope: { shape: "classic", material: "velvet", color: "#1b2340", ornament: "none" },
    seal: { shape: "round", color: "#c9a45c", symbol: "spark", initial: "" },
    letter: { paper: "midnight", border: "hairline", font: "didone-display", ink: "#f3e6c4", world: "celebration" },
    opening: { effect: "gold" },
    photos: { frame: "full-bleed", transition: "rise" },
    music: { skin: "noir" },
    closing: { atmosphere: "starlit", animation: "rising-lights" },
  },
  "sakura-garden": {
    ...base,
    preset: "sakura-garden",
    background: { ...base.background, kind: "scene", scene: "fuji-dusk", artwork: "sakura-bough", dim: 0.1, color: "#2a2a5c", color2: "#f3c9d3", gradient: "sakura-evening" },
    envelope: { shape: "classic", material: "cotton", color: "#ffffff", ornament: "sakura-sprig" },
    seal: { shape: "round", color: "#c4607f", symbol: "spark", initial: "" },
    letter: { paper: "washi", border: "seigaiha", font: "mincho", ink: "#2b2541", world: "sakura-dream" },
    opening: { effect: "sakura" },
    photos: { frame: "washi-mount", transition: "rise" },
    music: { skin: "sakura" },
    closing: { atmosphere: "rose-dusk", animation: "petals" },
  },
  "champagne-garden": {
    ...base,
    preset: "champagne-garden",
    background: { ...base.background, kind: "texture", texture: "linen", color: "#efe6d6", color2: "#c8b48a", gradient: "champagne", artwork: "olive-branch", dim: 0 },
    envelope: { shape: "classic", material: "embossed", color: "#ffffff", ornament: "none" },
    seal: { shape: "round", color: "#8c7a4a", symbol: "spark", initial: "" },
    letter: { paper: "vellum", border: "hairline", font: "ceremonial-garamond", ink: "#2f2a1f", world: "wedding" },
    opening: { effect: "roses" },
    photos: { frame: "inset-hairline", transition: "rise" },
    music: { skin: "gold" },
    closing: { atmosphere: "golden-hour", animation: "rising-lights" },
  },
  "blush-party": {
    ...base,
    preset: "blush-party",
    background: { ...base.background, kind: "gradient", gradient: "blush-morning", color: "#f7d9d9", color2: "#f2b5c2", artwork: "none", dim: 0 },
    envelope: { shape: "classic", material: "satin", color: "#f2d3d6", ornament: "none" },
    seal: { shape: "round", color: "#d6455d", symbol: "spark", initial: "" },
    letter: { paper: "blush", border: "dots", font: "soft-poster", ink: "#4a1f2b", world: "birthday" },
    opening: { effect: "roses" },
    photos: { frame: "cut-paper-slip", transition: "rise" },
    music: { skin: "blush" },
    closing: { atmosphere: "rose-dusk", animation: "petals" },
  },
  "vintage-keepsake": {
    ...base,
    preset: "vintage-keepsake",
    background: { ...base.background, kind: "texture", texture: "parchment", color: "#e9dcc3", color2: "#6a2639", gradient: "rose-dusk", artwork: "vine-frame", dim: 0 },
    envelope: { shape: "classic", material: "cotton", color: "#ffffff", ornament: "rose" },
    seal: { shape: "round", color: "#6a2639", symbol: "spark", initial: "" },
    letter: { paper: "parchment", border: "vine", font: "fell-and-script", ink: "#43232c", world: "luxury-vintage" },
    opening: { effect: "roses" },
    photos: { frame: "deckle-mount", transition: "rise" },
    music: { skin: "ivory" },
    closing: { atmosphere: "candlelight", animation: "petals" },
  },
  "emerald-evening": {
    ...base,
    preset: "emerald-evening",
    background: { ...base.background, kind: "gradient", gradient: "emerald-night", color: "#0f2a24", color2: "#c9a45c", artwork: "honeysuckle", dim: 0.1 },
    envelope: { shape: "classic", material: "velvet", color: "#163a31", ornament: "none" },
    seal: { shape: "round", color: "#b8955a", symbol: "spark", initial: "" },
    letter: { paper: "ivory", border: "double-gold", font: "quiet-sans", ink: "#1d2a26" },
    opening: { effect: "gold" },
    photos: { frame: "vellum-mount", transition: "rise" },
    music: { skin: "gold" },
    closing: { atmosphere: "moonlit", animation: "rising-lights" },
  },
  "peony-romance": {
    ...base,
    preset: "peony-romance",
    background: { ...base.background, kind: "scene", scene: "vintage-roses", artwork: "none", dim: 0.15, color: "#2a1c1e", color2: "#e8b4a8", gradient: "rose-dusk" },
    envelope: { shape: "classic", material: "satin", color: "#f2d3d6", ornament: "none" },
    seal: { shape: "round", color: "#9b1c2c", symbol: "spark", initial: "", finish: "classic" },
    letter: { paper: "floral", border: "none", font: "letter-italic", ink: "#5a2432", world: "romantic" },
    opening: { effect: "roses" },
    photos: { frame: "vellum-mount", transition: "rise" },
    music: { skin: "blush" },
    closing: { atmosphere: "candlelight", animation: "petals" },
  },
  "candlelit-evening": {
    ...base,
    preset: "candlelit-evening",
    background: { ...base.background, kind: "scene", scene: "candlelight", artwork: "none", dim: 0.05, color: "#1a0e0a", color2: "#c9a45c", gradient: "rose-dusk" },
    envelope: { shape: "classic", material: "velvet", color: "#5a1428", ornament: "none" },
    seal: { shape: "round", color: "#c9a45c", symbol: "spark", initial: "", finish: "metallic" },
    letter: { paper: "cardstock", border: "double-gold", font: "didone-display", ink: "#1f1a17" },
    opening: { effect: "gold" },
    photos: { frame: "vellum-mount", transition: "rise" },
    music: { skin: "velvet" },
    closing: { atmosphere: "golden-hour", animation: "rising-lights" },
  },
  "moonlit-serenity": {
    ...base,
    preset: "moonlit-serenity",
    background: { ...base.background, kind: "scene", scene: "moonlit", artwork: "none", dim: 0.05, color: "#0c1430", color2: "#a9b8e0", gradient: "midnight-gold" },
    envelope: { shape: "classic", material: "matte", color: "#2a3358", ornament: "none" },
    seal: { shape: "round", color: "#a9adb5", symbol: "spark", initial: "", finish: "metallic" },
    letter: { paper: "vellum", border: "hairline", font: "ceremonial-garamond", ink: "#1d2238" },
    opening: { effect: "gold" },
    photos: { frame: "inset-hairline", transition: "rise" },
    music: { skin: "pearl" },
    closing: { atmosphere: "moonlit", animation: "rising-lights" },
  },
};
export const PRESET_IDS = Object.keys(DESIGN_PRESETS);
export const DEFAULT_DESIGN: CustomDesign = DESIGN_PRESETS["rose-letter"]!;

/* ------------------------------------------------------------------------ */
/* Storage                                                                   */
/* ------------------------------------------------------------------------ */

export function serializeDesign(d: CustomDesign): string {
  return JSON.stringify(d);
}

/**
 * The design as a release before 2026-12-12 can read it (strict schema, older enums):
 * without `style`, premium photo frames and closing scenes mapped onto the nearest
 * older choice. Stored this way while PERSONAL_STYLE_ENABLED is off, so a rollback
 * never meets a document it would reject (and render as the default design).
 */
export function legacyCompatibleDesign(d: CustomDesign): CustomDesign {
  const { style: _style, ...rest } = d;
  void _style;
  return {
    ...rest,
    photos: { ...rest.photos, frame: LEGACY_PHOTO_FRAMES.has(rest.photos.frame) ? rest.photos.frame : "soft-shadow" },
    closing: { ...rest.closing, animation: LEGACY_CLOSING[rest.closing.animation] ?? rest.closing.animation },
    letter: { ...rest.letter },
  };
}

/** Untrusted input (a request or a stored row) → a valid design, or null. Never throws. */
export function parseDesign(input: unknown): CustomDesign | null {
  const r = designSchema.safeParse(input);
  return r.success ? r.data : null;
}

/** A stored row back to a design; anything malformed is dropped (the world renders the default), never thrown. */
export function parseStoredDesign(textValue: string | null | undefined): CustomDesign | null {
  if (!textValue || textValue.length > 4000) return null;
  try {
    return parseDesign(JSON.parse(textValue));
  } catch {
    return null;
  }
}

/** Reset one section to the design's preset (or the default) — Studio "Reset" controls. */
export function resetSection(d: CustomDesign, section: DesignSection): CustomDesign {
  const from = (d.preset && DESIGN_PRESETS[d.preset]) || DEFAULT_DESIGN;
  return { ...d, [section]: structuredClone(from[section]) };
}

/* ------------------------------------------------------------------------ */
/* Rendering tokens                                                          */
/* ------------------------------------------------------------------------ */

type RGB = [number, number, number];
function rgbOf(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
}
export function mixHex(a: string, b: string, t: number): string {
  const A = rgbOf(a);
  const B = rgbOf(b);
  return toHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}
export function luminance(h: string): number {
  const ch = rgbOf(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
const channels = (h: string) => rgbOf(h).join(" ");

/** The paper each stock is printed on (its base colour; texture is CSS keyed on the id). */
export const PAPER_BASE: Record<(typeof PAPER_STOCKS)[number], string> = {
  ivory: "#f8f1e5",
  washi: "#f7efe6",
  parchment: "#efe2c8",
  linen: "#f3eee4",
  vellum: "#f6f4ef",
  blush: "#fbe8e8",
  midnight: "#1a2036",
  cardstock: "#faf7f0",
  floral: "#fbf3ee",
};

const DARK_INK = "#231a1d";
const LIGHT_INK = "#f8efe2";

/**
 * Accessible contrast, whatever the sender picks: the letter's ink keeps
 * ≥ 4.5:1 on its paper (else the nearest of a dark/light ink is used), and
 * the words set on the ground get a light or dark voice from the ground's
 * own lightness. Returned values are what the renderer uses — so a sender
 * who picks pale ink on pale paper still sends a readable letter.
 */
export function legibleInk(ink: string, paper: string): string {
  if (contrast(ink, paper) >= 4.5) return ink;
  return contrast(DARK_INK, paper) >= contrast(LIGHT_INK, paper) ? DARK_INK : LIGHT_INK;
}

/** Is the ground the world sits on dark (light text and chrome on it)? */
export function groundIsDark(d: CustomDesign): boolean {
  const b = d.background;
  // A photograph is always veiled darker under the words (studio.css), so it reads as a dark ground.
  if (b.kind === "photo") return true;
  if (b.kind === "scene") return !LIGHT_SCENES.has(b.scene);
  if (b.kind === "gradient") return b.gradient === "two-tone" ? luminance(mixHex(b.color, b.color2, 0.5)) < 0.3 : GRADIENTS[b.gradient].dark;
  return luminance(b.color) < 0.3;
}

/** Curated gradients. CSS is authored here; data only names one (two-tone mixes the sender's two colours). */
export const GRADIENTS: Record<(typeof GRADIENT_IDS)[number], { css: string; base: string; dark: boolean }> = {
  "rose-dusk": { css: "radial-gradient(120% 85% at 50% 15%, #a5506a 0%, #6b2740 38%, #3a1424 72%, #1d0a13 100%)", base: "#2a0f1b", dark: true },
  "midnight-gold": { css: "radial-gradient(110% 80% at 50% 12%, #3b3a5c 0%, #1a1f3c 45%, #0d1226 80%, #070a18 100%)", base: "#0d1226", dark: true },
  champagne: { css: "radial-gradient(120% 90% at 50% 20%, #fbf6ec 0%, #efe3cc 50%, #ddc9a3 100%)", base: "#efe3cc", dark: false },
  "blush-morning": { css: "linear-gradient(165deg, #fff1ee 0%, #f8d6d9 45%, #efb8c4 100%)", base: "#f8d6d9", dark: false },
  "emerald-night": { css: "radial-gradient(120% 85% at 50% 15%, #2f5a4c 0%, #163a31 40%, #0c211c 80%, #06130f 100%)", base: "#0f2a24", dark: true },
  "sakura-evening": { css: "radial-gradient(120% 80% at 50% 18%, #8e5f8c 0%, #4f3f78 30%, #252a5c 60%, #0e1532 100%)", base: "#151938", dark: true },
  "two-tone": { css: "", base: "", dark: false },
};

/** Scenes whose ground is light (dark words and chrome on them). */
const LIGHT_SCENES = new Set<string>(["window-leaves", "studio", "party-bokeh", "ivory-silk", "sunlit-paper"]);
/** The room colour behind each scene (browser chrome, the area outside the picture). */
const SCENE_ROOM: Record<(typeof SCENE_IDS)[number], string> = {
  "fuji-dusk": "#151938",
  "night-sky": "#0b0f22",
  "window-leaves": "#e9dfd0",
  "starlit-room": "#0b0f22",
  "vintage-roses": "#1c1412",
  peonies: "#2a1c1e",
  "flower-stall": "#1a1214",
  "writing-desk": "#1e1915",
  "painted-bouquet": "#2a2420",
  candlelight: "#1a0e0a",
  moonlit: "#0c1430",
  studio: "#e6ddd0",
  "golden-fireworks": "#0a0d26",
  "party-bokeh": "#e9a77e",
  "ivory-silk": "#e9e3d8",
  "wine-satin": "#3a0f19",
  "graphite-plaster": "#1c1a18",
  "sunlit-paper": "#e6dfd3",
};

/** Background colour of the room (body, browser chrome) for this design. */
export function roomBase(d: CustomDesign): string {
  const b = d.background;
  if (b.kind === "gradient") return b.gradient === "two-tone" ? mixHex(b.color, b.color2, 0.6) : GRADIENTS[b.gradient].base;
  if (b.kind === "scene") return SCENE_ROOM[b.scene];
  if (b.kind === "photo") return "#14110f";
  return b.color;
}

/**
 * The design as custom properties — the ONLY way a design reaches CSS.
 * Every value is a validated #hex, a number, or a string authored above.
 */
export function designVars(d: CustomDesign): Record<string, string> {
  const world = d.letter.world ? getTemplate(d.letter.world) : undefined;
  const paper = world ? world.spec.palette.card : PAPER_BASE[d.letter.paper];
  const ink = world ? world.spec.palette.ink : legibleInk(d.letter.ink, paper);
  const dark = groundIsDark(d);
  const onGround = dark ? "#fbf3e6" : "#26191d";
  const b = d.background;
  const ground =
    b.kind === "gradient"
      ? b.gradient === "two-tone"
        ? `linear-gradient(170deg, ${b.color} 0%, ${mixHex(b.color, b.color2, 0.5)} 50%, ${b.color2} 100%)`
        : GRADIENTS[b.gradient].css
      : b.color;
  const seal = d.seal.color;
  const env = d.envelope.color;
  const type = TYPE_PAIRS[(world ? world.spec.type : d.letter.font) as TypePairId];
  return {
    "--cy-ground": ground,
    "--cy-ground-color": b.color,
    "--cy-ground-2": b.color2,
    "--cy-room": roomBase(d),
    "--cy-dim": String(b.dim),
    "--cy-photo-x": `${(b.photo.x * 100).toFixed(1)}%`,
    "--cy-photo-y": `${(b.photo.y * 100).toFixed(1)}%`,
    "--cy-photo-zoom": b.photo.zoom.toFixed(3),
    "--cy-on-ground": onGround,
    "--cy-on-ground-rgb": channels(onGround),
    "--cy-paper": paper,
    "--cy-ink": ink,
    "--cy-ink-soft": mixHex(ink, paper, 0.32),
    "--cy-env": env,
    "--cy-env-deep": mixHex(env, "#000000", 0.14),
    "--cy-env-light": mixHex(env, "#ffffff", 0.25),
    "--cy-env-ink": legibleInk(mixHex(env, "#000000", 0.7), env),
    "--cy-seal": seal,
    "--cx-seal-hi": mixHex(seal, "#ffffff", 0.32),
    "--cx-seal-mid": seal,
    "--cx-seal-lo": mixHex(seal, "#000000", 0.42),
    "--cy-seal-ink": legibleInk(mixHex(seal, "#000000", 0.55), seal),
    "--cy-seal-filter": sealFilter(seal, d.seal.finish ?? "classic"),
    "--cy-accent": d.seal.color,
    "--cy-display": type.display,
    "--cy-text": type.text,
    // The world tokens (theme-world.tsx) take the design's values, so shared rules (card, opening line) follow.
    "--w-ground": b.kind === "gradient" ? GRADIENTS[b.gradient].base || b.color : b.color,
    "--w-ground-deep": mixHex(roomBase(d) || "#111111", "#000000", 0.3),
    "--w-card": paper,
    "--w-ink": ink,
    "--w-ink-soft": mixHex(ink, paper, 0.32),
    "--w-on-ground": onGround,
    "--w-accent": seal,
    "--w-accent-2": mixHex(seal, "#ffffff", 0.3),
    "--w-accent-3": mixHex(seal, "#ffffff", 0.6),
    "--w-rule": `rgb(${channels(mixHex(ink, paper, 0.5))} / 0.45)`,
    "--w-display": type.display,
    "--w-text": type.text,
  };
}

/** Data attributes that select the authored CSS for each choice (ids only). */
export function designAttrs(d: CustomDesign, hasBackdrop: boolean): Record<string, string> {
  return {
    "data-cy-bg": d.background.kind === "photo" && !hasBackdrop ? "gradient" : d.background.kind,
    "data-cy-texture": d.background.texture,
    "data-cy-scene": d.background.scene,
    "data-cy-art": d.background.artwork,
    "data-cy-env-shape": d.envelope.shape,
    "data-cy-env-material": d.envelope.material,
    "data-cy-env-ornament": d.envelope.ornament,
    "data-cy-seal-shape": d.seal.shape,
    "data-cy-paper": d.letter.paper,
    "data-cy-border": d.letter.border,
    "data-cy-music": d.music.skin,
    "data-cy-atmosphere": d.closing.atmosphere,
    "data-cy-dark": groundIsDark(d) ? "1" : "0",
    "data-cy-seal-finish": d.seal.finish ?? "classic",
    "data-cy-world": d.letter.world ? (getTemplate(d.letter.world)?.spec.composition ?? "studio") : "studio",
  };
}

/**
 * The opening film for this design — always one of the production films
 * (components/cinematic): the photographed rose petals (Romantic / Luxury
 * Vintage), the cherry petals (Sakura Dream), or the Golden Stardust reveal.
 * Effects offered by earlier versions of the Studio map onto these (they
 * were generated stand-ins). null = the envelope opens without a film.
 */
export function openingFilm(
  d: CustomDesign | null | undefined,
): { key: string; variant: "C3" | "B" | "F"; palette?: "roses" | "violet" | "sakura" } | null {
  switch (d?.opening.effect ?? "roses") {
    case "sakura":
      return { key: "sakura-dream", variant: "C3" };
    // Flower Burst: coloured by the design's world (cherry blossom with a Sakura Dream letter, roses
    // otherwise), or violet and blue when the sender picks that palette.
    case "flowers":
      return d?.letter.world === "sakura-dream" ? { key: "sakura-dream", variant: "F", palette: "sakura" } : { key: "romantic", variant: "F", palette: "roses" };
    case "flowers-violet":
      return { key: "romantic", variant: "F", palette: "violet" };
    case "gold":
    case "stars":
      return { key: "romantic", variant: "B" };
    case "none":
      return null;
    default:
      return { key: "romantic", variant: "C3" };
  }
}
/** Back-compat name: the film's theme key, or null for no film. */
export function openingFilmKey(d: CustomDesign | null | undefined): string | null {
  return openingFilm(d)?.key ?? null;
}

/** Whether the design's petals are cherry blossom: a Sakura opening, or a Flower Burst coloured as cherry. */
export function cherryPetals(d: CustomDesign): boolean {
  return d.opening.effect === "sakura" || openingFilm(d)?.palette === "sakura";
}

/** The closing's particles, always a production asset (legacy generated effects map onto these). */
export function closingDrift(d: CustomDesign): "petals" | "sakura" | "flower-burst" | "rising-lights" | "still" | ClosingScene {
  const a = d.closing.animation;
  if (a === "still") return "still";
  if (a === "butterflies") return "white-butterflies";
  if (a === "rose-heart" || a === "light-trails" || a === "fireworks" || a === "balloons" || a === "soft-light" || a === "antique-light") return a;
  if (a === "flower-burst") return "flower-burst";
  if (a === "rising-lights" || a === "stars" || a === "gold") return "rising-lights";
  return cherryPetals(d) ? "sakura" : "petals";
}

/** The base colour of the photographed wax seal (public/customer/envelope/photo/seal.webp), measured. */
const SEAL_PHOTO = { h: 3, s: 0.59, l: 0.19 };
function hsl(hexColor: string): { h: number; s: number; l: number } {
  const [r, g, b] = rgbOf(hexColor).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const dlt = max - min;
  const s = l > 0.5 ? dlt / (2 - max - min) : dlt / (max + min);
  const h = max === r ? (g - b) / dlt + (g < b ? 6 : 0) : max === g ? (b - r) / dlt + 2 : (r - g) / dlt + 4;
  return { h: h * 60, s, l };
}
/**
 * The photographed wax seal recoloured (the way Sakura Dream tints it):
 * hue, saturation and lightness moved from the photo's own wax colour to the
 * chosen one; the finish adjusts its sheen. Numbers only, so safe in CSS.
 */
export function sealFilter(color: string, finish: "classic" | "metallic" | "matte"): string {
  const t = hsl(color);
  const rot = Math.round(((t.h - SEAL_PHOTO.h + 540) % 360) - 180);
  const sat = Math.min(2.2, Math.max(0.05, t.s / SEAL_PHOTO.s));
  const bri = Math.min(3.6, Math.max(0.55, t.l / SEAL_PHOTO.l));
  const fin = finish === "metallic" ? " contrast(1.18)" : finish === "matte" ? " contrast(0.88)" : "";
  return `hue-rotate(${rot}deg) saturate(${sat.toFixed(2)}) brightness(${bri.toFixed(2)})${fin}`;
}
