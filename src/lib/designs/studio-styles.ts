import type { CustomDesign } from "./custom-design";

/**
 * Ready-made styles for the Design Studio (design-studio.tsx): each card is a
 * complete, named look for one part of the design — the sender picks a
 * beautiful whole in one tap and only optionally refines details. A style is
 * a partial section of the design document (ids and #hex only), so it
 * produces nothing the schema does not already accept.
 */
type Section<K extends keyof CustomDesign> = Partial<CustomDesign[K]>;
/** `premium`: offered only while PERSONAL_STYLE_ENABLED is on (lib/designs/flag.ts). */
export type StudioStyle<K extends keyof CustomDesign> = { id: string; group?: string; patch: Section<K>; premium?: boolean };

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
  { id: "golden-fireworks", group: "night", patch: { kind: "scene", scene: "golden-fireworks", artwork: "none", dim: 0.1 } },
  { id: "party-bokeh", group: "glow", patch: { kind: "scene", scene: "party-bokeh", artwork: "balloons", dim: 0 } },
  { id: "ivory-silk", group: "fabric", patch: { kind: "scene", scene: "ivory-silk", artwork: "white-rose", dim: 0 } },
  { id: "wine-satin", group: "fabric", patch: { kind: "scene", scene: "wine-satin", artwork: "garden-rose", dim: 0.05 } },
  { id: "graphite-plaster", group: "neutral", patch: { kind: "scene", scene: "graphite-plaster", artwork: "eucalyptus", dim: 0.05 } },
  { id: "sunlit-paper", group: "paper", patch: { kind: "scene", scene: "sunlit-paper", artwork: "none", dim: 0 } },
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

/** Envelopes: the photographed QR Starr envelope — as the curated themes dress it, or in another paper colour. */
export const ENVELOPE_STYLES: StudioStyle<"envelope">[] = [
  { id: "signature", patch: { shape: "classic", material: "embossed", color: "#ffffff", ornament: "none" } },
  { id: "luxury-vintage", patch: { shape: "classic", material: "cotton", color: "#ffffff", ornament: "rose" } },
  { id: "sakura-dream", patch: { shape: "classic", material: "cotton", color: "#ffffff", ornament: "sakura-sprig" } },
  { id: "kraft", patch: { shape: "classic", material: "kraft", color: "#c9a27a", ornament: "none" } },
  { id: "blush-satin", patch: { shape: "classic", material: "satin", color: "#f2d3d6", ornament: "none" } },
  { id: "champagne-satin", patch: { shape: "classic", material: "satin", color: "#ecdcc0", ornament: "none" } },
  { id: "burgundy-velvet", patch: { shape: "classic", material: "velvet", color: "#5a1428", ornament: "none" } },
  { id: "navy-velvet", patch: { shape: "classic", material: "velvet", color: "#1b2340", ornament: "none" } },
  { id: "emerald-velvet", patch: { shape: "classic", material: "velvet", color: "#163a31", ornament: "none" } },
];

/** Seals: the photographed wax seal, in a wax colour and finish. */
export const SEAL_STYLES: StudioStyle<"seal">[] = [
  { id: "classic-burgundy", patch: { color: "#4d1613", finish: "classic", shape: "round", symbol: "spark" } },
  { id: "deep-red", patch: { color: "#8a1620", finish: "classic", shape: "round", symbol: "spark" } },
  { id: "rose", patch: { color: "#a8455e", finish: "classic", shape: "round", symbol: "spark" } },
  { id: "gold-metallic", patch: { color: "#8a6a2a", finish: "metallic", shape: "round", symbol: "spark" } },
  { id: "silver-metallic", patch: { color: "#5e6066", finish: "metallic", shape: "round", symbol: "spark" } },
  { id: "ivory-matte", patch: { color: "#9b8f7a", finish: "matte", shape: "round", symbol: "spark" } },
  { id: "forest-green", patch: { color: "#1e4034", finish: "classic", shape: "round", symbol: "spark" } },
  { id: "navy", patch: { color: "#1a2448", finish: "classic", shape: "round", symbol: "spark" } },
  { id: "black-cherry", patch: { color: "#2a0a12", finish: "metallic", shape: "round", symbol: "spark" } },
];

/** Stationery for the sender's own letter (used when the letter is not one of the eight worlds). */
export const LETTER_STYLES: StudioStyle<"letter">[] = [
  { id: "ivory-sheet", patch: { paper: "ivory", border: "hairline", font: "letter-italic", ink: "#3a1f28" } },
  { id: "textured-cotton", patch: { paper: "linen", border: "none", font: "ceremonial-garamond", ink: "#2f2a1f" } },
  { id: "aged-parchment", patch: { paper: "parchment", border: "vine", font: "fell-and-script", ink: "#43232c" } },
  { id: "formal", patch: { paper: "cardstock", border: "double-gold", font: "didone-display", ink: "#1f1a17" } },
  { id: "romantic-floral", patch: { paper: "floral", border: "none", font: "letter-italic", ink: "#5a2432" } },
  { id: "washi", patch: { paper: "washi", border: "seigaiha", font: "mincho", ink: "#2b2541" } },
];

/** Photos: the eight worlds' own mounts, each with its native entrance (reveal.css, sakura-dream.css). */
export const PHOTO_STYLES: StudioStyle<"photos">[] = [
  // Premium presentations (media-presentations.css), each with its own transition between media.
  { id: "polaroid", premium: true, patch: { frame: "polaroid", transition: "rise" } },
  { id: "film-strip", premium: true, patch: { frame: "film-strip", transition: "slide" } },
  { id: "gold-frame", premium: true, patch: { frame: "gold-frame", transition: "zoom" } },
  { id: "vintage-paper", premium: true, patch: { frame: "vintage-paper", transition: "dissolve" } },
  { id: "editorial", premium: true, patch: { frame: "editorial", transition: "dissolve" } },
  { id: "floating", premium: true, patch: { frame: "floating", transition: "dissolve" } },
  { id: "floral-frame", premium: true, patch: { frame: "floral-frame", transition: "rise" } },
  { id: "romantic", patch: { frame: "vellum-mount", transition: "rise" } },
  { id: "luxury-vintage", patch: { frame: "deckle-mount", transition: "rise" } },
  { id: "sakura-dream", patch: { frame: "washi-mount", transition: "rise" } },
  { id: "birthday", patch: { frame: "cut-paper-slip", transition: "rise" } },
  { id: "elegant", patch: { frame: "inset-hairline", transition: "rise" } },
  { id: "celebration", patch: { frame: "full-bleed", transition: "rise" } },
  { id: "minimal", patch: { frame: "plain", transition: "rise" } },
];

export const CLOSING_STYLES: StudioStyle<"closing">[] = [
  // Cinematic closing scenes (components/themes/closing-scenes.tsx), one per curated world.
  { id: "rose-heart", premium: true, patch: { atmosphere: "candlelight", animation: "rose-heart" } },
  { id: "white-butterflies", premium: true, patch: { atmosphere: "golden-hour", animation: "butterflies" } },
  { id: "balloons", premium: true, patch: { atmosphere: "festive", animation: "balloons" } },
  { id: "fireworks", premium: true, patch: { atmosphere: "starlit", animation: "fireworks" } },
  { id: "light-trails", premium: true, patch: { atmosphere: "golden-hour", animation: "light-trails" } },
  { id: "antique-light", premium: true, patch: { atmosphere: "candlelight", animation: "antique-light" } },
  { id: "soft-light", premium: true, patch: { atmosphere: "soft-fade", animation: "soft-light" } },
  { id: "romantic-glow", patch: { atmosphere: "candlelight", animation: "petals" } },
  { id: "dreamy-floral", patch: { atmosphere: "rose-dusk", animation: "petals" } },
  { id: "moonlit-serenity", patch: { atmosphere: "moonlit", animation: "rising-lights" } },
  { id: "gold-sparkle", patch: { atmosphere: "golden-hour", animation: "rising-lights" } },
  { id: "elegant-fade", patch: { atmosphere: "soft-fade", animation: "still" } },
  { id: "celebration", patch: { atmosphere: "festive", animation: "rising-lights" } },
];

/** Does the design's section currently match this style (all patched fields equal)? */
export function styleMatches<K extends keyof CustomDesign>(section: CustomDesign[K], style: StudioStyle<K>): boolean {
  const cur = section as Record<string, unknown>;
  return Object.entries(style.patch).every(([k, v]) => (k === "finish" ? (cur[k] ?? "classic") === v : cur[k] === v));
}
