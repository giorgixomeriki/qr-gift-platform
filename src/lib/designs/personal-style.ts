import { z } from "zod";
import { colorSchema } from "@/lib/templates/schema";
import { TYPE_PAIR_IDS, TYPE_PAIRS, type CompositionId, type TypePairId } from "@/lib/templates/vocabulary";

/**
 * Personal style (Premium Product Experience, Phase A/B): how the sender's own
 * words and photographs are presented — in every curated world, not only in
 * Create Your Own. Stored as the optional `style` section of the greeting's
 * design document (custom-design.ts), so there is one customization system:
 * the curated worlds read only this section, Create Your Own reads all of it.
 *
 * DATA, never code: ids from the closed lists below, a validated #hex, a
 * bounded number, and the signature — plain text, rendered by React as text.
 * Every field has a "theme's own" value (null / 1 / "auto"), so an absent or
 * default style renders exactly as the world was authored.
 */

/** Handwriting / script voices added for personal letters (theme-world.css @font-face). */
export const PERSONAL_FONTS = ["handwriting"] as const;
export const STYLE_FONTS = [...TYPE_PAIR_IDS, ...PERSONAL_FONTS] as [TypePairId | (typeof PERSONAL_FONTS)[number], ...(TypePairId | (typeof PERSONAL_FONTS)[number])[]];
export type StyleFont = (typeof STYLE_FONTS)[number];

/** CSS stacks for the personal fonts (Latin handwriting; Georgian keeps the serif letter voice). */
export const PERSONAL_FONT_STACKS: Record<(typeof PERSONAL_FONTS)[number], { text: string; files: { latin: string; georgian: string } }> = {
  handwriting: {
    text: '"QS Handwriting", "QS Serif Georgian", Georgia, serif',
    files: { latin: "/fonts/themes/caveat-latin.woff2", georgian: "/fonts/noto-serif-georgian.woff2" },
  },
};

export function fontStack(id: StyleFont): { text: string; files: { latin: string; georgian: string } } {
  if (id in PERSONAL_FONT_STACKS) return PERSONAL_FONT_STACKS[id as (typeof PERSONAL_FONTS)[number]];
  const pair = TYPE_PAIRS[id as TypePairId];
  return { text: pair.text, files: pair.files };
}

export const TEXT_ALIGNS = ["auto", "start", "center", "end"] as const;

/**
 * Photo presentations. The first nine are the Studio's original mounts
 * (reveal.css); the rest were added with the premium presentation.
 */
export const PHOTO_PRESENTATIONS = [
  "vellum-mount",
  "deckle-mount",
  "washi-mount",
  "cut-paper-slip",
  "inset-hairline",
  "full-bleed",
  "plain",
  "white-border",
  "soft-shadow",
  "polaroid",
  "film-strip",
  "gold-frame",
  "vintage-paper",
  "editorial",
  "floating",
  "floral-frame",
] as const;
export type PhotoPresentation = (typeof PHOTO_PRESENTATIONS)[number];
/** The premium presentations offered in the pickers (the legacy mounts stay valid for saved designs). */
export const PREMIUM_PRESENTATIONS = ["polaroid", "film-strip", "gold-frame", "vintage-paper", "editorial", "floating", "floral-frame"] as const satisfies readonly PhotoPresentation[];

/** Each curated world's recommended presentation (used for greetings on the premium experience). */
export const RECOMMENDED_PRESENTATION: Record<CompositionId, PhotoPresentation> = {
  "quiet-light": "floral-frame",
  "paper-party": "polaroid",
  vellum: "floating",
  signal: "film-strip",
  "ink-and-stone": "gold-frame",
  "just-words": "editorial",
  keepsake: "vintage-paper",
  sakura: "floating",
  studio: "floating",
};

/**
 * Cinematic closing scenes (components/themes/closing-scenes.tsx). Each
 * curated world has its own; Create Your Own picks one through its closing
 * animation (custom-design.ts CLOSING_ANIMATIONS).
 */
export const CLOSING_SCENES = ["rose-heart", "antique-light", "sakura", "light-trails", "white-butterflies", "balloons", "fireworks", "soft-light"] as const;
export type ClosingScene = (typeof CLOSING_SCENES)[number];
export const WORLD_CLOSING: Partial<Record<CompositionId, ClosingScene>> = {
  "quiet-light": "rose-heart",
  keepsake: "antique-light",
  // Sakura Dream keeps its own lanterns and petals (sakura-art.tsx); nothing is added over them.
  "ink-and-stone": "light-trails",
  vellum: "white-butterflies",
  "paper-party": "balloons",
  signal: "fireworks",
  "just-words": "soft-light",
};

export const SIGNATURE_MAX = 40;
/** One line of plain text: no control characters, no line breaks. */
const signature = z
  .string()
  .max(SIGNATURE_MAX)
  .refine((s) => !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(s), "Plain text only");

const hex = colorSchema.refine((v) => /^#[0-9a-f]{6}$/i.test(v), "Expected #rrggbb");

export const personalStyleSchema = z.strictObject({
  /** null = the world's own voice. */
  font: z.enum(STYLE_FONTS).nullable(),
  /** Multiplies the adaptive size (theme-world.tsx useMessageFit); 1 = the recommended size. */
  size: z.number().min(0.8).max(1.25),
  /** null = the world's ink. */
  color: hex.nullable(),
  align: z.enum(TEXT_ALIGNS),
  bold: z.boolean(),
  italic: z.boolean(),
  /** Optional sign-off under the message (the sender's own words; "" = none). */
  signature,
  /** null = the world's recommended presentation. */
  photo: z.enum(PHOTO_PRESENTATIONS).nullable(),
});
export type PersonalStyle = z.infer<typeof personalStyleSchema>;

export const DEFAULT_STYLE: PersonalStyle = { font: null, size: 1, color: null, align: "auto", bold: false, italic: false, signature: "", photo: null };

/** True when the style changes nothing (the world as authored). */
export function isDefaultStyle(s: PersonalStyle | null | undefined): boolean {
  if (!s) return true;
  return (Object.keys(DEFAULT_STYLE) as (keyof PersonalStyle)[]).every((k) => s[k] === DEFAULT_STYLE[k]);
}

/** The text part as custom properties + attributes on the world (theme-world.tsx); the ONLY way a style reaches CSS. */
export function styleVars(s: PersonalStyle | null | undefined, paper?: string): { style: Record<string, string>; attrs: Record<string, string> } {
  if (!s || isDefaultStyle(s)) return { style: {}, attrs: {} };
  const style: Record<string, string> = { "--u-size": s.size.toFixed(2) };
  const attrs: Record<string, string> = { "data-u": "" };
  if (s.font) {
    style["--u-font"] = fontStack(s.font).text;
    attrs["data-u-font"] = s.font;
  }
  if (s.color) {
    style["--u-ink"] = paper ? readableOn(s.color, paper) : s.color;
    attrs["data-u-ink"] = "";
  }
  if (s.align !== "auto") attrs["data-u-align"] = s.align;
  if (s.bold) attrs["data-u-bold"] = "";
  if (s.italic) attrs["data-u-italic"] = "";
  return { style, attrs };
}

/** Normalise a signature for storage: trimmed, inner whitespace collapsed. */
export function cleanSignature(s: string): string {
  return s.replace(/\s+/g, " ").trim().slice(0, SIGNATURE_MAX);
}

/* ---- Contrast: a chosen ink is always readable on the paper it is set on --- */
function rgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lum(h: string): number {
  const c = rgb(h).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
/** The chosen ink if it keeps ≥ 4.5:1 on the paper, else the nearer of a dark or light ink. */
export function readableOn(ink: string, paper: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(paper)) return ink;
  if (contrastRatio(ink, paper) >= 4.5) return ink;
  return contrastRatio("#231a1d", paper) >= contrastRatio("#f8efe2", paper) ? "#231a1d" : "#f8efe2";
}

/** Curated inks offered to senders (any #hex validates; these are the premium suggestions). */
export const STYLE_INKS = ["#231a1d", "#5a1a2a", "#1f2a44", "#2e3b2c", "#6b4a2b", "#8a6a2a", "#7a2e4a", "#f8efe2"] as const;
