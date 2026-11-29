import type { CustomDesign } from "./custom-design";

/**
 * Ready-made styles for the Design Studio (design-studio.tsx): each card is a
 * complete, named look for one part of the design — the sender picks a
 * beautiful whole in one tap and only optionally refines details. A style is
 * a partial section of the design document (ids and #hex only), so it
 * produces nothing the schema does not already accept.
 */
type Section<K extends keyof CustomDesign> = Partial<CustomDesign[K]>;
export type StudioStyle<K extends keyof CustomDesign> = { id: string; group?: string; patch: Section<K> };

/** Backgrounds, grouped as the gallery shows them. */
export const BACKGROUND_STYLES: StudioStyle<"background">[] = [
  { id: "vintage-roses", group: "floral", patch: { kind: "scene", scene: "vintage-roses", artwork: "none", dim: 0.15 } },
  { id: "peonies", group: "floral", patch: { kind: "scene", scene: "peonies", artwork: "none", dim: 0.2 } },
  { id: "painted-bouquet", group: "painted", patch: { kind: "scene", scene: "painted-bouquet", artwork: "none", dim: 0.15 } },
  { id: "fuji-dusk", group: "painted", patch: { kind: "scene", scene: "fuji-dusk", artwork: "sakura-bough", dim: 0.1 } },
  { id: "candlelight", group: "glow", patch: { kind: "scene", scene: "candlelight", artwork: "none", dim: 0.05 } },
  { id: "flower-stall", group: "glow", patch: { kind: "scene", scene: "flower-stall", artwork: "none", dim: 0.25 } },
  { id: "moonlit", group: "night", patch: { kind: "scene", scene: "moonlit", artwork: "none", dim: 0.05 } },
  { id: "night-sky", group: "night", patch: { kind: "scene", scene: "night-sky", artwork: "none", dim: 0.15 } },
  { id: "writing-desk", group: "interior", patch: { kind: "scene", scene: "writing-desk", artwork: "none", dim: 0.3 } },
  { id: "window-light", group: "interior", patch: { kind: "scene", scene: "window-leaves", artwork: "honeysuckle", dim: 0 } },
  { id: "burgundy-velvet", group: "fabric", patch: { kind: "texture", texture: "velvet", color: "#5a1428", artwork: "none", dim: 0.05 } },
  { id: "navy-velvet", group: "fabric", patch: { kind: "texture", texture: "velvet", color: "#1a2550", artwork: "none", dim: 0.05 } },
  { id: "champagne-satin", group: "fabric", patch: { kind: "texture", texture: "satin", color: "#e8d6b4", artwork: "none", dim: 0 } },
  { id: "blush-satin", group: "fabric", patch: { kind: "texture", texture: "satin", color: "#f0c8cc", artwork: "none", dim: 0 } },
  { id: "cotton-paper", group: "paper", patch: { kind: "texture", texture: "paper", color: "#f1ebe0", artwork: "olive-branch", dim: 0 } },
  { id: "aged-parchment", group: "paper", patch: { kind: "texture", texture: "parchment", color: "#e9dcc3", artwork: "vine-frame", dim: 0 } },
  { id: "gold-leaf", group: "paper", patch: { kind: "texture", texture: "gold-foil", color: "#d8bf86", artwork: "none", dim: 0 } },
  { id: "studio", group: "neutral", patch: { kind: "scene", scene: "studio", artwork: "none", dim: 0 } },
  { id: "rose-dusk", group: "neutral", patch: { kind: "gradient", gradient: "rose-dusk", artwork: "redoute-rose", dim: 0.1 } },
  { id: "emerald-night", group: "neutral", patch: { kind: "gradient", gradient: "emerald-night", artwork: "none", dim: 0.1 } },
];

export const ENVELOPE_STYLES: StudioStyle<"envelope">[] = [
  { id: "ivory-paper", patch: { material: "cotton", color: "#f3ead9", ornament: "gold-edge" } },
  { id: "embossed-classic", patch: { material: "embossed", color: "#efe5d3", ornament: "none", shape: "classic" } },
  { id: "kraft", patch: { material: "kraft", color: "#c9a27a", ornament: "none" } },
  { id: "burgundy-velvet", patch: { material: "velvet", color: "#5a1428", ornament: "gold-edge" } },
  { id: "navy-velvet", patch: { material: "velvet", color: "#1b2340", ornament: "stars" } },
  { id: "blush-satin", patch: { material: "satin", color: "#f2d3d6", ornament: "none" } },
  { id: "champagne-satin", patch: { material: "satin", color: "#ecdcc0", ornament: "gold-edge" } },
  { id: "matte-charcoal", patch: { material: "matte", color: "#3a3a3e", ornament: "none" } },
  { id: "pearl", patch: { material: "pearl", color: "#f6eef0", ornament: "sakura-sprig" } },
];

export const SEAL_STYLES: StudioStyle<"seal">[] = [
  { id: "classic-burgundy", patch: { color: "#7a1f35", finish: "classic" } },
  { id: "deep-red", patch: { color: "#9b1c2c", finish: "classic" } },
  { id: "gold-metallic", patch: { color: "#c9a45c", finish: "metallic" } },
  { id: "silver-metallic", patch: { color: "#a9adb5", finish: "metallic" } },
  { id: "ivory-matte", patch: { color: "#e9e0cf", finish: "matte" } },
  { id: "forest-green", patch: { color: "#2f5a4c", finish: "classic" } },
  { id: "navy", patch: { color: "#1b2340", finish: "classic" } },
  { id: "rose-matte", patch: { color: "#c4607f", finish: "matte" } },
  { id: "black-cherry", patch: { color: "#3a0f1a", finish: "metallic" } },
];

export const LETTER_STYLES: StudioStyle<"letter">[] = [
  { id: "ivory-sheet", patch: { paper: "ivory", border: "hairline", font: "letter-italic", ink: "#3a1f28" } },
  { id: "textured-cotton", patch: { paper: "linen", border: "none", font: "ceremonial-garamond", ink: "#2f2a1f" } },
  { id: "aged-parchment", patch: { paper: "parchment", border: "vine", font: "fell-and-script", ink: "#43232c" } },
  { id: "formal", patch: { paper: "cardstock", border: "double-gold", font: "didone-display", ink: "#1f1a17" } },
  { id: "romantic-floral", patch: { paper: "floral", border: "none", font: "letter-italic", ink: "#5a2432" } },
  { id: "card-stock", patch: { paper: "cardstock", border: "deckle", font: "quiet-sans", ink: "#26221e" } },
  { id: "washi", patch: { paper: "washi", border: "seigaiha", font: "mincho", ink: "#2b2541" } },
  { id: "midnight", patch: { paper: "midnight", border: "hairline", font: "didone-display", ink: "#f3e6c4" } },
  { id: "blush-note", patch: { paper: "blush", border: "dots", font: "soft-poster", ink: "#4a1f2b" } },
];

export const PHOTO_STYLES: StudioStyle<"photos">[] = [
  { id: "printed", patch: { frame: "deckle-mount", transition: "rise" } },
  { id: "white-border", patch: { frame: "white-border", transition: "rise" } },
  { id: "soft-shadow", patch: { frame: "soft-shadow", transition: "dissolve" } },
  { id: "fine-art", patch: { frame: "inset-hairline", transition: "dissolve" } },
  { id: "modern-card", patch: { frame: "plain", transition: "slide" } },
  { id: "cinematic", patch: { frame: "full-bleed", transition: "zoom" } },
];

export const CLOSING_STYLES: StudioStyle<"closing">[] = [
  { id: "romantic-glow", patch: { atmosphere: "candlelight", animation: "petals" } },
  { id: "dreamy-floral", patch: { atmosphere: "rose-dusk", animation: "butterflies" } },
  { id: "moonlit-serenity", patch: { atmosphere: "moonlit", animation: "stars" } },
  { id: "gold-sparkle", patch: { atmosphere: "golden-hour", animation: "gold" } },
  { id: "elegant-fade", patch: { atmosphere: "soft-fade", animation: "still" } },
  { id: "celebration", patch: { atmosphere: "festive", animation: "rising-lights" } },
];

/** Does the design's section currently match this style (all patched fields equal)? */
export function styleMatches<K extends keyof CustomDesign>(section: CustomDesign[K], style: StudioStyle<K>): boolean {
  const cur = section as Record<string, unknown>;
  return Object.entries(style.patch).every(([k, v]) => (k === "finish" ? (cur[k] ?? "classic") === v : cur[k] === v));
}
