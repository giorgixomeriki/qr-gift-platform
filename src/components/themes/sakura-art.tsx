import { useId, type CSSProperties } from "react";

/**
 * Sakura Dream's drawn pieces (composition `sakura`, theme-world.tsx): washi
 * paper lanterns, the falling petals and the five-petal sakura crest. Original
 * vector artwork; styled and laid out in sakura-dream.css, moved by the
 * world's scene (scenes/scenes.ts "sakura") and finale ("lantern-night").
 */

/** A chōchin of washi on bamboo ribs: lacquer caps with a gold rim, a warm light inside, a silk tassel. */
function Lantern({ id }: { id: string }) {
  const ribs = [17.5, 22, 26.5, 31, 35.5, 40, 44.5, 49, 53.5];
  // The barrel's half-width at height y (the body path below).
  const half = (y: number) => 8 + 9.2 * Math.sin(((y - 13) / 45) * Math.PI);
  return (
    <svg viewBox="0 0 40 72" focusable="false">
      <defs>
        <radialGradient id={`${id}-paper`} cx="0.45" cy="0.45" r="0.62">
          <stop offset="0" stopColor="#fff6e2" />
          <stop offset="0.5" stopColor="#f8d6a4" />
          <stop offset="0.85" stopColor="#e2a676" />
          <stop offset="1" stopColor="#c27f5a" />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" x2="1">
          <stop offset="0" stopColor="#8a6a34" />
          <stop offset="0.45" stopColor="#e6cc8c" />
          <stop offset="1" stopColor="#8a6a34" />
        </linearGradient>
      </defs>
      <path d="M12 13 C 1.5 22, 1.5 49, 12 58 L 28 58 C 38.5 49, 38.5 22, 28 13 Z" fill={`url(#${id}-paper)`} />
      {ribs.map((y) => (
        <path key={y} d={`M${20 - half(y)} ${y} Q 20 ${y + 1.4} ${20 + half(y)} ${y}`} fill="none" stroke="rgb(124 72 44 / 0.32)" strokeWidth="0.45" />
      ))}
      <path d="M20 13.2 V 57.8" stroke="rgb(124 72 44 / 0.14)" strokeWidth="0.5" />
      <g transform="translate(13.4 28.6) scale(0.33)" fill="#d9718f" opacity="0.62">
        <Crest />
      </g>
      <rect x="11" y="9" width="18" height="4.6" rx="1.2" fill="#1c1a2c" />
      <rect x="11" y="12.6" width="18" height="1" fill={`url(#${id}-gold)`} />
      <rect x="11" y="57.4" width="18" height="4.2" rx="1.2" fill="#1c1a2c" />
      <rect x="11" y="57.4" width="18" height="1" fill={`url(#${id}-gold)`} />
      <path d="M20 61.6 V 64.5" stroke="#b8955a" strokeWidth="0.8" />
      <path d="M17.6 64.4 h4.8 l0.6 7.6 h-6 z" fill="#c4607f" />
    </svg>
  );
}

export function SakuraLanterns() {
  const id = useId().replace(/[^a-zA-Z0-9-]/g, "");
  return (
    <span className="tw__lanterns">
      <span className="tw__lantern tw__lantern--a">
        <span className="tw__lantern-glow" />
        <Lantern id={`${id}a`} />
      </span>
      <span className="tw__lantern tw__lantern--b">
        <span className="tw__lantern-glow" />
        <Lantern id={`${id}b`} />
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
