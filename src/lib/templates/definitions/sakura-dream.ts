import type { TemplateDefinition } from "../schema";

/**
 * Sakura Dream — "Hanami at dusk" (docs/design/SAKURA-DREAM.md).
 * An eighth world: Mount Fuji at sunset with the sun on its summit, a
 * blossoming cherry bough, washi-paper lanterns and a letter on washi with
 * a gold seigaiha band; petals fall as it opens. Blush, ivory, muted gold
 * and midnight blue. All artwork is original (procedurally rendered for QR
 * Starr; public/customer/LICENSES.md "sakura/"); type is Shippori Mincho
 * (OFL) with Noto Serif Georgian.
 */
export const sakuraDream = {
  id: "sakura-dream",
  version: 1,
  status: "published",
  origin: "studio",
  category: "love",
  occasions: ["love-note", "anniversary", "birthday", "thank-you", "just-because"],
  moods: ["intimate", "calm", "timeless"],
  tags: ["sakura", "cherry-blossom", "mount-fuji", "lanterns", "washi", "dusk"],
  contentTypes: ["text", "photo", "video", "audio"],
  pricing: "included",
  renderer: 1,
  spec: {
    composition: "sakura",
    finale: "lantern-night",
    type: "mincho",
    dark: true,
    palette: {
      ground: "#2a2a5c",
      groundDeep: "#0e1532",
      card: "#f7efe6",
      ink: "#2b2541",
      inkSoft: "#5d5470",
      onGround: "#fbefe6",
      accent: "#b8955a",
      accent2: "#d98ba3",
      accent3: "#f3c9d3",
      light: "#ffd9a8",
      rule: "rgb(184 149 90 / 0.45)",
      shadow: "14 12 40",
    },
    room: { base: "#151938", glow: "rgb(233 163 160 / 0.26)", texture: "paper-tooth", textureSize: 256, dark: true },
    greeting: {
      entrance: "envelope",
      particle: "petals",
      palette: {
        background: "radial-gradient(120% 80% at 50% 18%, #8e5f8c 0%, #4f3f78 30%, #252a5c 60%, #0e1532 100%)",
        base: "#0e1532",
        text: "#fbefe6",
        textMuted: "rgb(251 239 230 / 0.76)",
        accent: "#e9c48a",
        onAccent: "#1b1a3a",
        card: "rgb(255 255 255 / 0.08)",
        line: "rgb(255 255 255 / 0.16)",
        envelope: "#f4ebe1",
        envelopeFlap: "#eadcd0",
        envelopeInk: "#2b2541",
        seal: "#c4607f",
        sealInk: "#fff1f2",
        paper: "#f7efe6",
        paperInk: "#2b2541",
        paperInkSoft: "#5d5470",
        liner: "repeating-radial-gradient(circle at 50% 100%, #d98ba3 0 3px, #f3c9d3 3px 6px)",
        particleColors: ["#f7c6d3", "#f3b2c4", "#fff1f2"],
        dark: true,
      },
    },
    audio: "none",
  },
} as const satisfies TemplateDefinition;
