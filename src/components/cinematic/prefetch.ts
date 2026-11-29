import type { Variant } from "./cinematic-interlude";

type Atlas = { high: string; mid: string };
const ROSE_PETALS: Atlas = { high: "/customer/cinematic/petals-2048.webp", mid: "/customer/cinematic/petals-1024.webp" };
/** Worlds whose opening film throws their own petals (same 8 × 4 atlas layout; rows are the four grades). */
const PETALS_BY_THEME: Record<string, Atlas> = {
  "sakura-dream": { high: "/customer/cinematic/petals-sakura-2048.webp", mid: "/customer/cinematic/petals-sakura-1024.webp" },
  // Create Your Own's opening effects (original atlases, docs/design/create-your-own/build/fx_atlases.py).
  "fx-butterflies": { high: "/customer/cinematic/fx-butterflies-2048.webp", mid: "/customer/cinematic/fx-butterflies-1024.webp" },
  "fx-hearts": { high: "/customer/cinematic/fx-hearts-2048.webp", mid: "/customer/cinematic/fx-hearts-1024.webp" },
  "fx-stars": { high: "/customer/cinematic/fx-stars-2048.webp", mid: "/customer/cinematic/fx-stars-1024.webp" },
  "fx-gold": { high: "/customer/cinematic/fx-gold-2048.webp", mid: "/customer/cinematic/fx-gold-1024.webp" },
};
/** The petal photographs (or, for Sakura Dream, the rendered cherry petals) a world's opening film uses. */
export function petalAtlasFor(themeKey: string): Atlas {
  return PETALS_BY_THEME[themeKey] ?? ROSE_PETALS;
}

/** Fetch the cinematic modules and petal atlas while the envelope is still sealed. */
export function prefetchCinematic(variant: Variant, themeKey = "") {
  void import("./cinematic-interlude");
  void import("./engine");
  if (variant !== "A" && variant !== "B") void import("./memory-galaxy");
  if (variant === "C2" || variant === "C3") {
    // The petal atlas (decoded later by the interlude; the browser cache serves it then).
    const img = new Image();
    // Same choice as the interlude's quality tier (high → 2048, otherwise 1024).
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const atlas = petalAtlasFor(themeKey);
    img.src = (navigator.hardwareConcurrency ?? 4) > 4 && mem > 4 ? atlas.high : atlas.mid;
  }
}
