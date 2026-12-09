import type { CSSProperties } from "react";

/**
 * "Flower Burst" (closing animation `flower-burst`, custom-design.ts):
 * a few blooms open at the edges of the room, hold for a breath, then burst
 * outward and drift away — built from the same photographed petals as the
 * falling petals (petal atlases, 8 × 4 tiles), so the two read as one family.
 *
 * Performance: a fixed set of ~70 small layers animated with transform and
 * opacity only (compositor), no JS per frame, no filters or blend modes.
 * Readability: the blooms sit in the outer bands of the screen, away from the
 * letter's text column, and never take pointer events. Hidden under reduced
 * motion (`.cy-drift`, studio.css). Deterministic: server and client render
 * the same markup.
 */

const ATLAS = {
  roses: "/customer/cinematic/petals-1024.webp",
  sakura: "/customer/cinematic/petals-sakura-1024.webp",
} as const;

/** One cycle of a bloom (open → hold → burst → rest), seconds. */
const CYCLE = 11;

/** Where the blooms open: corners and side gutters only (x ≤ 14 % or ≥ 86 %), above the closing's buttons; staggered so two or three are in motion at once. */
const BLOOMS = [
  { x: 14, y: 13, k: 1, outer: 0, inner: 1, delay: 0.2, turn: 0 },
  { x: 86, y: 14, k: 0.86, outer: 2, inner: 0, delay: 1.3, turn: 22 },
  { x: 9, y: 50, k: 0.8, outer: 3, inner: 2, delay: 3.4, turn: 41 },
  { x: 91, y: 66, k: 1, outer: 1, inner: 0, delay: 5.6, turn: 13 },
  { x: 10, y: 82, k: 0.9, outer: 2, inner: 1, delay: 7.8, turn: 30 },
];

const OUTER = 6;
const INNER = 4;
const SPARKS = 3;

const tile = (col: number, row: number) => `${((col % 8) * 100) / 7}% ${(row * 100) / 3}%`;

export function FlowerBurst({ petals = "roses", tone }: { petals?: "roses" | "sakura"; tone?: "violet" }) {
  const atlas = `url(${ATLAS[petals]})`;
  // tone="violet": the studio's hint of the violet Flower Burst film (a static recolour, studio.css).
  return (
    <div className="cy-drift cy-burst" data-kind="flower-burst" data-tone={tone} aria-hidden>
      {BLOOMS.map((b, bi) => (
        <span
          key={bi}
          className="cy-burst__bloom"
          style={{ "--bx": `${b.x}%`, "--by": `${b.y}%`, "--k": b.k, "--d": `${CYCLE}s`, "--delay": `${b.delay}s` } as CSSProperties}
        >
          <span className="cy-burst__glow" />
          {Array.from({ length: OUTER }, (_, j) => (
            <span
              key={`o${j}`}
              className="cy-burst__petal"
              style={
                {
                  "--a": `${b.turn + (j * 360) / OUTER}deg`,
                  "--lag": `${(j % 3) * 0.06}s`,
                  "--spin": `${(j % 2 ? 1 : -1) * (70 + ((j * 37 + bi * 11) % 90))}deg`,
                  backgroundImage: atlas,
                  backgroundPosition: tile(j * 3 + bi, b.outer),
                } as CSSProperties
              }
            />
          ))}
          {Array.from({ length: INNER }, (_, j) => (
            <span
              key={`i${j}`}
              className="cy-burst__petal cy-burst__petal--in"
              style={
                {
                  "--a": `${b.turn + 45 + (j * 360) / INNER}deg`,
                  "--lag": `${0.12 + (j % 2) * 0.05}s`,
                  "--spin": `${(j % 2 ? -1 : 1) * (60 + ((j * 53 + bi * 7) % 80))}deg`,
                  backgroundImage: atlas,
                  backgroundPosition: tile(j * 5 + bi + 2, b.inner),
                } as CSSProperties
              }
            />
          ))}
          {Array.from({ length: SPARKS }, (_, j) => (
            <span key={`s${j}`} className="cy-burst__spark" style={{ "--a": `${b.turn + 20 + (j * 360) / SPARKS}deg` } as CSSProperties} />
          ))}
        </span>
      ))}
    </div>
  );
}
