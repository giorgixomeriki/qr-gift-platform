"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { petalAtlasFor, prefetchCinematic } from "./prefetch";
import type { FlowerPalette } from "./film-flowers";

/**
 * The approved cinematic opening (C3 · Luxury Film Reveal), wired once for every screen that shows the
 * recipient's envelope: the public recipient page and the sender's "See it as the recipient" preview.
 * Code-split so it never lengthens hydration (a tap before hydration is lost); it is fetched as soon as the
 * view mounts, together with three.js and the petal photographs, and the film waits for them
 * (cinematic-interlude.tsx). The interlude itself makes no requests besides its assets: no analytics.
 */
const CinematicInterlude = lazy(() => import("./cinematic-interlude"));
const WAIT_LIGHT: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 60,
  pointerEvents: "none",
  background:
    "radial-gradient(ellipse 60% 34% at 50% 44%, rgba(255,232,190,0.55), rgba(214,160,90,0.18) 45%, transparent 75%)",
};

type Controls = { reveal: () => void; done: () => void; pressedAt: number };

/**
 * GreetingRenderer's `openingInterlude` for C3, with the greeting's own photographs in the memory galaxy.
 * The same wiring plays the Golden Stardust film (B) and the Flower Burst film (F, coloured by `palette`).
 */
export function useC3Opening(
  themeKey: string,
  photos: { url: string }[],
  variant: "C3" | "B" | "F" = "C3",
  palette: FlowerPalette = "roses",
): (controls: Controls) => ReactNode {
  const tg = useTranslations("greeting");
  const tc = useTranslations("common");
  // Fetch the opening (code, three.js, petal photographs) right away, while the envelope is sealed.
  useEffect(() => prefetchCinematic(variant, themeKey), [variant, themeKey]);
  // The galaxy shows the greeting's own photographs (the same URLs as the photo beats), never repeated.
  const galleryPhotos = useMemo(
    () => photos.map((p, i) => ({ url: p.url, alt: tg("photoAlt", { n: i + 1, total: photos.length }) })),
    [photos, tg],
  );
  return useCallback(
    ({ reveal, done, pressedAt }: Controls) => (
      // While the opening's code is still arriving, the envelope's warm light already rises (CSS only).
      <Suspense fallback={<div aria-hidden style={WAIT_LIGHT} />}>
        <CinematicInterlude
          variant={variant}
          themeKey={themeKey}
          petalAtlas={petalAtlasFor(themeKey)}
          flowerPalette={palette}
          photos={galleryPhotos}
          phrases={[]}
          galaxy={galleryPhotos.length > 0}
          // The whole automatic opening stays well within 5 s (petals 2.3 s + galaxy 0.9 s + exit 1.1 s ≈ 4.3 s); skip is immediate.
          galaxyHoldMs={900}
          // F (Flower Burst) holds its full-screen wall a little longer: burst 2.7 s + galaxy 0.9 s + exit 1.1 s ≈ 4.7 s.
          maxMs={variant === "F" ? 5000 : 4800}
          pressedAt={pressedAt}
          labels={{ skip: tg("cinematicSkip"), openLetter: tg("cinematicOpenLetter"), close: tc("close") }}
          reveal={reveal}
          done={done}
        />
      </Suspense>
    ),
    [themeKey, galleryPhotos, tg, tc, variant, palette],
  );
}
