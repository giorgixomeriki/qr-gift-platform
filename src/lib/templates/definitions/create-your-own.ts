import type { TemplateDefinition } from "../schema";

/**
 * Create Your Own — შექმენი თავად (docs/design/CREATE-YOUR-OWN.md).
 * The ninth world: the sender designs it in the Design Studio. The template
 * holds the shell (composition `studio`, its finale, fallbacks for the room
 * and the legacy renderer palette); the look itself is the greeting's own
 * design document (lib/designs/custom-design.ts), which overrides these
 * tokens wherever a design is present. Without one (a design that failed to
 * load), the world renders as its default design, "Rose letter".
 */
export const createYourOwn = {
  id: "create-your-own",
  version: 1,
  status: "published",
  origin: "custom",
  category: "essentials",
  occasions: ["love-note", "anniversary", "birthday", "thank-you", "just-because", "wedding"],
  moods: ["intimate", "warm", "timeless"],
  tags: ["custom", "design-studio", "your-own"],
  contentTypes: ["text", "photo", "video", "audio"],
  pricing: "included",
  renderer: 1,
  spec: {
    composition: "studio",
    finale: "studio-close",
    type: "letter-italic",
    dark: true,
    palette: {
      ground: "#3a1424",
      groundDeep: "#1d0a13",
      card: "#f8f1e5",
      ink: "#3a1f28",
      inkSoft: "#6b5359",
      onGround: "#fbf3e6",
      accent: "#7a1f35",
      accent2: "#b8955a",
      accent3: "#f1d9cf",
      light: "#ffe2c2",
      rule: "rgb(184 149 90 / 0.45)",
      shadow: "30 8 16",
    },
    room: { base: "#2a0f1b", glow: "rgb(214 120 140 / 0.24)", texture: "paper-tooth", textureSize: 256, dark: true },
    greeting: {
      entrance: "envelope",
      particle: "petals",
      palette: {
        background: "radial-gradient(120% 85% at 50% 15%, #a5506a 0%, #6b2740 38%, #3a1424 72%, #1d0a13 100%)",
        base: "#2a0f1b",
        text: "#fbf3e6",
        textMuted: "rgb(251 243 230 / 0.76)",
        accent: "#e9c48a",
        onAccent: "#2a0f1b",
        card: "rgb(255 255 255 / 0.08)",
        line: "rgb(255 255 255 / 0.16)",
        envelope: "#efe3d2",
        envelopeFlap: "#e4d4bd",
        envelopeInk: "#3a1f28",
        seal: "#7a1f35",
        sealInk: "#fbe9ec",
        paper: "#f8f1e5",
        paperInk: "#3a1f28",
        paperInkSoft: "#6b5359",
        liner: "repeating-linear-gradient(45deg, #7a1f35 0 3px, #b8955a 3px 6px)",
        particleColors: ["#8e1a30", "#e2bba6", "#f3e8d8"],
        dark: true,
      },
    },
    audio: "none",
  },
} as const satisfies TemplateDefinition;
