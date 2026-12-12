import type { CSSProperties } from "react";

/**
 * Petals drifting through the recipient's room — a world's `falling-petals`
 * ambience (lib/templates/vocabulary.ts). A dozen CSS-animated petals
 * (transform and opacity only), decorative and hidden under reduced motion;
 * styled in sakura-dream.css (`.sk-drift`). Deterministic, so server and
 * client render the same markup.
 */
const DRIFT = Array.from({ length: 12 }, (_, i) => ({
  x: `${(i * 37 + 7) % 100}%`,
  w: `${0.7 + ((i * 5) % 7) * 0.12}rem`,
  d: `${11 + ((i * 7) % 9)}s`,
  delay: `${-((i * 2.3) % 14).toFixed(1)}s`,
  sway: `${(i % 2 ? 1 : -1) * (3 + (i % 4) * 2)}rem`,
  o: (0.55 + ((i * 3) % 5) * 0.09).toFixed(2),
}));

export function PetalDrift() {
  return (
    <div className="sk-drift" aria-hidden>
      {DRIFT.map((p, i) => (
        <i key={i} style={{ "--x": p.x, "--w": p.w, "--d": p.d, "--delay": p.delay, "--sway": p.sway, "--o": p.o } as CSSProperties} />
      ))}
    </div>
  );
}
