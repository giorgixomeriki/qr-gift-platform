"use client";

import { useEffect, useState } from "react";
import { useC3Opening } from "@/components/cinematic/c3-opening";

const NO_PHOTOS: { url: string }[] = [];

/**
 * The landing hero's flower explosion: the production Flower Burst film (variant F), mounted through the
 * very hook the recipient's envelope uses (useC3Opening → CinematicInterlude: WebGL flower atlas, GSAP
 * timing, lite CSS fallback on weak devices, skip button). No photos, so no galaxy. `pressAt` is the
 * performance.now() of the moment the star seal breaks on the hero envelope; the film starts there.
 */
export default function HeroFlowerBurst({ theme, pressAt }: { theme: string; pressAt: number }) {
  const opening = useC3Opening(theme, NO_PHOTOS, "F", "roses");
  const [phase, setPhase] = useState<"wait" | "play" | "done">("wait");

  useEffect(() => {
    const t = window.setTimeout(() => setPhase("play"), Math.max(0, pressAt - performance.now()));
    return () => window.clearTimeout(t);
  }, [pressAt]);

  if (phase !== "play") return null;
  return <div data-testid="hero-flower-burst">{opening({ reveal: () => {}, done: () => setPhase("done"), pressedAt: pressAt })}</div>;
}
