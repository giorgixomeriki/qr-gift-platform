import type { Variant } from "./cinematic-interlude";
import { FLOWER_ATLAS } from "./flower-atlas";

type Atlas = { high: string; mid: string };
const ROSE_PETALS: Atlas = { high: "/customer/cinematic/petals-2048.webp", mid: "/customer/cinematic/petals-1024.webp" };
/** Worlds whose opening film throws their own petals (same 8 × 4 atlas layout; rows are the four grades). */
const PETALS_BY_THEME: Record<string, Atlas> = {
  "sakura-dream": { high: "/customer/cinematic/petals-sakura-2048.webp", mid: "/customer/cinematic/petals-sakura-1024.webp" },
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
  if (variant === "C2" || variant === "C3" || variant === "F") {
    // The petal (or flower) atlas, decoded later by the interlude; the browser cache serves it then.
    const img = new Image();
    // Same choice as the interlude's quality tier (high → 2048, otherwise 1024).
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const atlas = variant === "F" ? FLOWER_ATLAS : petalAtlasFor(themeKey);
    img.src = (navigator.hardwareConcurrency ?? 4) > 4 && mem > 4 ? atlas.high : atlas.mid;
  }
}
