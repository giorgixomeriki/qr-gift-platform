import type { CSSProperties } from "react";

/**
 * Sakura Dream's pieces (composition `sakura`, theme-world.tsx): the rendered
 * washi lanterns, the falling petals and the five-petal sakura crest (SVG);
 * styled and laid out in theme-world.css / sakura-dream.css, moved by the
 * world's scene (scenes/scenes.ts "sakura") and finale ("lantern-night").
 */

/**
 * A chōchin of washi on bamboo ribs: lacquer caps with a gold rim, a warm light
 * inside, a silk tassel. A rendered photoreal cut-out (public/customer/sakura/
 * lantern-200, transparent, 40:72), decorative.
 */
function Lantern() {
  return (
    <picture>
      <source srcSet="/customer/sakura/lantern-200.avif" type="image/avif" />
      <img src="/customer/sakura/lantern-200.webp" alt="" width={200} height={360} decoding="async" draggable={false} />
    </picture>
  );
}

export function SakuraLanterns() {
  return (
    <span className="tw__lanterns">
      <span className="tw__lantern tw__lantern--a">
        <span className="tw__lantern-glow" />
        <Lantern />
      </span>
      <span className="tw__lantern tw__lantern--b">
        <span className="tw__lantern-glow" />
        <Lantern />
      </span>
    </span>
  );
}

/** One petal of the crest, heel at the centre (20, 20), notched tip at the top. */
const PETAL = "M20 19.4 C 14.6 15.6, 12.6 8.6, 15.6 3.6 Q 17.8 2.6, 20 6.4 Q 22.2 2.6, 24.4 3.6 C 27.4 8.6, 25.4 15.6, 20 19.4 Z";

function Crest() {
  return (
    <>
      {[0, 72, 144, 216, 288].map((a) => (
        <path key={a} d={PETAL} transform={`rotate(${a} 20 20)`} />
      ))}
    </>
  );
}

/** The five-petal sakura crest, struck in gold: QR Starr's seal for this world. */
export function SakuraCrest() {
  return (
    <svg viewBox="0 0 40 40" focusable="false">
      <g fill="currentColor">
        <Crest />
      </g>
      <circle cx="20" cy="20" r="2.4" fill="var(--crest-hole, var(--w-card))" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx="20" cy="15.6" r="0.75" fill="var(--crest-hole, var(--w-card))" transform={`rotate(${a + 36} 20 20)`} />
      ))}
    </svg>
  );
}

/**
 * Petals at rest: a few still in the air, a few settled on the letter and its
 * band (cqw: x of 100, y of 125). The scene lets them fall into these places.
 */
const PETALS: { x: number; y: number; r: number; s: number }[] = [
  { x: 23, y: 33, r: -28, s: 0.9 },
  { x: 6, y: 62, r: 22, s: 1 },
  { x: 93, y: 74, r: -40, s: 0.8 },
  { x: 49, y: 40, r: 64, s: 0.7 },
  { x: 18, y: 110, r: 32, s: 1 },
  { x: 29, y: 114, r: -62, s: 1.15 },
  { x: 74, y: 108, r: 78, s: 0.85 },
  { x: 84, y: 114, r: 8, s: 0.95 },
  { x: 62, y: 117, r: -18, s: 0.8 },
];

export function SakuraPetals() {
  return PETALS.map((p, i) => (
    <span key={i} className="tw__petal" style={{ "--x": `${p.x}cqw`, "--y": `${p.y}cqw`, "--r": `${p.r}deg`, "--s": p.s } as CSSProperties} />
  ));
}
