"use client";

import type { CSSProperties } from "react";
import { SPARK_PATH } from "@/components/ui/logo";
import { cherryPetals, closingDrift, designAttrs, sealFilter, type CustomDesign } from "@/lib/designs/custom-design";
import { FlowerBurst } from "./flower-burst";
import { PetalDrift } from "./petal-drift";
import { useDesign } from "./design-context";
import { ClosingScene } from "./closing-scenes";

/**
 * The drawn pieces of the "Create Your Own" world (composition `studio`):
 * the sender's wax seal, envelope ornaments, the world's scene layers and
 * the drifting particles of the closing. Original vector artwork plus the
 * eight worlds' own images (sakura bough and sprig, Redouté rose, olive and
 * honeysuckle engravings, Linotype vine); every choice is an id from
 * lib/designs/custom-design.ts, styled in studio.css.
 */

/* ---- Seal ----------------------------------------------------------------- */

/**
 * The sender's wax seal: QR Starr's photographed wax seal (the envelope's own,
 * public/customer/envelope/photo/seal.webp — real wax, embossed Starr,
 * irregular edge) recoloured with a filter, the way Sakura Dream tints it.
 * Shape and symbol choices of earlier Studio versions are not drawn: the
 * photographed seal is always round with the Starr.
 */
export function DesignSeal({ className = "", seal }: { className?: string; seal?: CustomDesign["seal"] }) {
  const ctx = useDesign();
  const s = seal ?? ctx.design.seal;
  return <span className={`cy-pseal ${className}`} style={{ filter: sealFilter(s.color, s.finish ?? "classic") }} aria-hidden />;
}

/* ---- Envelope ornament ---------------------------------------------------- */

/** Laid over the envelope's pocket (reveal-envelope.tsx, chrome.tsx); styled per ornament id in studio.css. */
export function EnvelopeOrnament() {
  const { design } = useDesign();
  const o = design.envelope.ornament;
  // The rose (Luxury Vintage) and the sprig (Sakura Dream) are those themes' own envelope rules (studio.css → their CSS).
  if (o === "none" || o === "rose" || o === "sakura-sprig") return null;
  return (
    <span className="cy-ornament" data-ornament={o} aria-hidden>
      {o === "stars" &&
        STARS.map((s, i) => (
          <svg key={i} viewBox="0 0 24 24" style={{ left: s.x, top: s.y, width: s.w } as CSSProperties}>
            <path d={SPARK_PATH} />
          </svg>
        ))}
    </span>
  );
}
const STARS = [
  { x: "12%", y: "58%", w: "6%" },
  { x: "22%", y: "74%", w: "3.6%" },
  { x: "80%", y: "62%", w: "5%" },
  { x: "70%", y: "80%", w: "3%" },
  { x: "88%", y: "84%", w: "3.6%" },
  { x: "34%", y: "86%", w: "2.6%" },
];

/* ---- The world's scene layers ------------------------------------------------ */

/** Background photo, veil and artwork — inside ThemeWorld, above its ground. */
export function StudioScene() {
  const { design, backdropUrl } = useDesign();
  const photo = design.background.kind === "photo" && backdropUrl && /^(https?:|blob:)/.test(backdropUrl) ? backdropUrl : null;
  return (
    <>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from the private media bucket
        <img className="cy__photo" src={photo} alt="" decoding="async" draggable={false} />
      )}
      <span className="cy__veil" />
      <span className="cy__art" data-depth="1.6" />
    </>
  );
}

/** The card's own dressing: the border and the sender's seal pressed on it. */
export function StudioCard() {
  return (
    <>
      <span className="cy__border" />
      <span className="cy__seal">
        <DesignSeal />
      </span>
    </>
  );
}

/* ---- Particles ------------------------------------------------------------- */

const ATLAS: Record<string, string> = {
  roses: "/customer/cinematic/petals-1024.webp",
  sakura: "/customer/cinematic/petals-sakura-1024.webp",
};

const DRIFT = Array.from({ length: 14 }, (_, i) => ({
  x: `${(i * 37 + 7) % 100}%`,
  w: `${1.1 + ((i * 5) % 7) * 0.16}rem`,
  d: `${9 + ((i * 7) % 8)}s`,
  delay: `${-((i * 2.3) % 14).toFixed(1)}s`,
  sway: `${(i % 2 ? 1 : -1) * (2 + (i % 4) * 2)}rem`,
  o: (0.6 + ((i * 3) % 5) * 0.08).toFixed(2),
  col: (i * 3) % 8,
  row: i % 4,
}));

/**
 * The closing's particles drifting through the room: sprites from the same
 * atlases the opening film throws (compositor-only CSS animation, fixed
 * count, decorative; none under reduced motion — studio.css).
 */
export function DesignDrift({ kind, petals = "roses", tone }: { kind: CustomDesign["closing"]["animation"]; petals?: "roses" | "sakura"; tone?: "violet" }) {
  if (kind === "still") return null;
  // Blooms of the same petals opening and bursting outward (flower-burst.tsx).
  if (kind === "flower-burst") return <FlowerBurst petals={petals} tone={tone} />;
  // Sakura petals are Sakura Dream's own drift (petal-drift.tsx).
  if (kind === "petals" && petals === "sakura") return <PetalDrift />;
  const atlas = kind === "petals" ? ATLAS[petals] : kind === "rising-lights" ? null : ATLAS[kind];
  return (
    <div className="cy-drift" data-kind={kind} aria-hidden>
      {DRIFT.map((p, i) => (
        <i
          key={i}
          style={
            {
              "--x": p.x,
              "--w": p.w,
              "--d": p.d,
              "--delay": p.delay,
              "--sway": p.sway,
              "--o": p.o,
              ...(atlas && { backgroundImage: `url(${atlas})`, backgroundPosition: `${(p.col * 100) / 7}% ${(p.row * 100) / 3}%` }),
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** The closing atmosphere (a light that gathers over the world) and its particles — the finale's own layer. */
export function StudioFinale() {
  const { design } = useDesign();
  return (
    <>
      <span className="cy__atmo" data-atmosphere={design.closing.atmosphere} />
      <ClosingDrift design={design} />
    </>
  );
}

/** The recipient's room for the studio world: the design's ground, photograph and veil, full screen behind the greeting. */
export function StudioRoom() {
  const { design, backdropUrl } = useDesign();
  const photo = design.background.kind === "photo" && backdropUrl && /^(https?:|blob:)/.test(backdropUrl) ? backdropUrl : null;
  // Its own copy of the design's ids, so the room's ground rules (studio.css `.cy-room[data-cy-*]`) apply wherever it is placed.
  return (
    <div className="cy-room" {...designAttrs(design, !!photo)} aria-hidden>
      <span className="cy-room__ground" />
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from the private media bucket
        <img className="cy-room__photo" src={photo} alt="" decoding="async" draggable={false} />
      )}
      <span className="cy-room__veil" />
    </div>
  );
}

/** The closing particles of a design, always a production asset (custom-design.ts closingDrift). */
export function ClosingDrift({ design }: { design: CustomDesign }) {
  const k = closingDrift(design);
  if (k === "still") return null;
  // Flower Burst follows the opening's petals too: cherry blossoms after a Sakura opening, roses otherwise.
  if (k === "flower-burst") return <FlowerBurst petals={cherryPetals(design) ? "sakura" : "roses"} />;
  if (k !== "petals" && k !== "sakura" && k !== "rising-lights") return <ClosingScene kind={k} />;
  return <DesignDrift kind={k === "sakura" ? "petals" : k} petals={k === "sakura" ? "sakura" : "roses"} />;
}
