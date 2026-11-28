import type { Variant } from "./cinematic-interlude";

/** Fetch the cinematic modules and petal atlas while the envelope is still sealed. */
export function prefetchCinematic(variant: Variant) {
  void import("./cinematic-interlude");
  void import("./engine");
  if (variant !== "A" && variant !== "B") void import("./memory-galaxy");
  if (variant === "C2" || variant === "C3") {
    // The petal atlas (decoded later by the interlude; the browser cache serves it then).
    const img = new Image();
    // Same choice as the interlude's quality tier (high → 2048, otherwise 1024).
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    img.src = (navigator.hardwareConcurrency ?? 4) > 4 && mem > 4 ? "/customer/cinematic/petals-2048.webp" : "/customer/cinematic/petals-1024.webp";
  }
}
