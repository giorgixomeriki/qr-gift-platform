"use client";

import { useId, type CSSProperties } from "react";
import { SPARK_PATH } from "@/components/ui/logo";
import { designAttrs, type CustomDesign } from "@/lib/designs/custom-design";
import { useDesign } from "./design-context";

/**
 * The drawn pieces of the "Create Your Own" world (composition `studio`):
 * the sender's wax seal, envelope ornaments, the world's scene layers and
 * the drifting particles of the closing. Original vector artwork plus the
 * eight worlds' own images (sakura bough and sprig, Redouté rose, olive and
 * honeysuckle engravings, Linotype vine); every choice is an id from
 * lib/designs/custom-design.ts, styled in studio.css.
 */

/* ---- Seal --------------------------------------------------------------- */

const SCALLOP = (() => {
  const n = 14;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const p = (a: number, r: number) => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
    d += `${i === 0 ? `M${p(a0, 40)}` : ""} Q${p(am, 50)} ${p(a1, 40)} `;
  }
  return `${d}Z`;
})();

const FLOWER = (() => {
  // Five overlapping round petals (union drawn as five circles + a centre).
  return Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return { cx: 50 + Math.cos(a) * 22, cy: 50 + Math.sin(a) * 22, r: 24 };
  });
})();

const OCTAGON = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return `${(50 + Math.cos(a) * 46).toFixed(2)},${(50 + Math.sin(a) * 46).toFixed(2)}`;
}).join(" ");

const HEART = "M50 88 C 20 66, 6 48, 10 30 C 13 16, 30 8, 42 16 C 46 19, 48 22, 50 26 C 52 22, 54 19, 58 16 C 70 8, 87 16, 90 30 C 94 48, 80 66, 50 88 Z";

/** Symbols drawn in a 40 × 40 box (debossed into the wax). */
const SYMBOLS: Record<Exclude<CustomDesign["seal"]["symbol"], "initial">, string> = {
  spark: "",
  heart: "M20 34 C 8 25, 3 18, 5 11 C 6.5 5.5, 13 3, 17 6.5 C 18.4 7.6, 19.3 9, 20 10.5 C 20.7 9, 21.6 7.6, 23 6.5 C 27 3, 33.5 5.5, 35 11 C 37 18, 32 25, 20 34 Z",
  rose: "M20 6 C 27 6, 33 11, 33 18 C 33 26, 26 33, 20 33 C 13 33, 7 27, 7 20 C 7 14, 11 10, 16 10 C 22 10, 26 14, 26 19 C 26 24, 22 27, 19 27 C 15 27, 13 24, 13 21 C 13 18, 15 16, 18 16 C 20.5 16, 22 18, 22 20 M20 33 L 20 38",
  sakura: Array.from({ length: 5 }, (_, i) => {
    const r = (i * 72 * Math.PI) / 180;
    const rot = (x: number, y: number) => {
      const dx = x - 20;
      const dy = y - 20;
      return `${(20 + dx * Math.cos(r) - dy * Math.sin(r)).toFixed(2)} ${(20 + dx * Math.sin(r) + dy * Math.cos(r)).toFixed(2)}`;
    };
    return `M${rot(20, 20)} C${rot(13, 15)} ${rot(14, 5)} ${rot(18.5, 4)} L${rot(20, 6.5)} L${rot(21.5, 4)} C${rot(26, 5)} ${rot(27, 15)} ${rot(20, 20)} Z`;
  }).join(" "),
  star: (() => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 16 : 6.6;
      pts.push(`${(20 + Math.cos(a) * r).toFixed(2)} ${(21 + Math.sin(a) * r).toFixed(2)}`);
    }
    return `M${pts.join(" L")} Z`;
  })(),
};

function SealShape({ shape, fill, filter }: { shape: CustomDesign["seal"]["shape"]; fill: string; filter?: string }) {
  switch (shape) {
    case "scalloped":
      return <path d={SCALLOP} fill={fill} filter={filter} />;
    case "flower":
      return (
        <g fill={fill} filter={filter}>
          {FLOWER.map((p, i) => (
            <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />
          ))}
          <circle cx="50" cy="50" r="26" />
        </g>
      );
    case "octagon":
      return <polygon points={OCTAGON} fill={fill} filter={filter} />;
    case "heart":
      return <path d={HEART} fill={fill} filter={filter} />;
    default:
      return <circle cx="50" cy="50" r="44" fill={fill} filter={filter} />;
  }
}

/** The sender's wax seal: their shape, colour and symbol, pressed like QR Starr's own (wax-seal.tsx). */
export function DesignSeal({ className = "", seal }: { className?: string; seal?: CustomDesign["seal"] }) {
  const ctx = useDesign();
  const s = seal ?? ctx.design.seal;
  const finish = s.finish ?? "classic";
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const wax = `cyw${id}`;
  const rough = `cyr${id}`;
  const soft = `cys${id}`;
  const symbol =
    s.symbol === "initial" ? null : s.symbol === "spark" ? (
      <path d={SPARK_PATH} transform="translate(8 8) scale(1)" />
    ) : (
      <path d={SYMBOLS[s.symbol]} fill={s.symbol === "rose" ? "none" : undefined} stroke={s.symbol === "rose" ? "currentColor" : undefined} strokeWidth={s.symbol === "rose" ? 2.6 : undefined} strokeLinecap="round" />
    );
  return (
    <svg viewBox="0 0 100 100" overflow="visible" className={`cy-seal ${className}`} data-shape={s.shape} aria-hidden focusable="false">
      <defs>
        <radialGradient id={wax} cx="36%" cy="30%" r={finish === "matte" ? "95%" : "75%"}>
          {finish === "metallic" ? (
            <>
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="14%" style={{ stopColor: "var(--cx-seal-hi)" }} />
              <stop offset="52%" style={{ stopColor: "var(--cx-seal-mid)" }} />
              <stop offset="80%" style={{ stopColor: "var(--cx-seal-lo)" }} />
              <stop offset="100%" style={{ stopColor: "var(--cx-seal-mid)" }} />
            </>
          ) : (
            <>
              <stop offset="0%" style={{ stopColor: finish === "matte" ? "var(--cx-seal-mid)" : "var(--cx-seal-hi)" }} />
              <stop offset="48%" style={{ stopColor: "var(--cx-seal-mid)" }} />
              <stop offset="100%" style={{ stopColor: "var(--cx-seal-lo)" }} />
            </>
          )}
        </radialGradient>
        <filter id={rough} x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="11" />
          <feDisplacementMap in="SourceGraphic" scale="5" />
        </filter>
        <filter id={soft} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>
      <ellipse cx="51" cy="56" rx="42" ry="39" fill="#1a0a10" opacity="0.3" filter={`url(#${soft})`} />
      <SealShape shape={s.shape} fill={`url(#${wax})`} filter={s.shape === "round" || s.shape === "scalloped" ? `url(#${rough})` : undefined} />
      <g transform="translate(50 50) scale(0.82) translate(-50 -50)">
        <SealShape shape={s.shape} fill={`url(#${wax})`} />
      </g>
      <g transform="translate(30 30)" style={{ color: "var(--cx-seal-lo)" }}>
        {symbol ? (
          <>
            <g transform="translate(0.55 0.6)" fill="#fff" fillOpacity="0.38" style={{ color: "rgb(255 255 255 / 0.38)" }}>
              {symbol}
            </g>
            <g transform="translate(-0.45 -0.45)" fill="#000" fillOpacity="0.42" style={{ color: "rgb(0 0 0 / 0.42)" }}>
              {symbol}
            </g>
            <g fill="var(--cx-seal-lo)">{symbol}</g>
          </>
        ) : (
          <>
            <text x="20.5" y="21" textAnchor="middle" dominantBaseline="central" className="cy-seal__initial" fill="#fff" fillOpacity="0.38">
              {s.initial || "★"}
            </text>
            <text x="19.6" y="20.2" textAnchor="middle" dominantBaseline="central" className="cy-seal__initial" fill="var(--cx-seal-lo)">
              {s.initial || "★"}
            </text>
          </>
        )}
      </g>
      {finish !== "matte" && (
        <ellipse cx="36" cy="30" rx={finish === "metallic" ? 13 : 11} ry={finish === "metallic" ? 5 : 6.5} fill="#fff" opacity={finish === "metallic" ? 0.42 : 0.18} transform="rotate(-28 36 30)" filter={`url(#${soft})`} />
      )}
    </svg>
  );
}

/* ---- Envelope ornament ---------------------------------------------------- */

/** Laid over the envelope's pocket (reveal-envelope.tsx, chrome.tsx); styled per ornament id in studio.css. */
export function EnvelopeOrnament() {
  const { design } = useDesign();
  const o = design.envelope.ornament;
  if (o === "none") return null;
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
  butterflies: "/customer/cinematic/fx-butterflies-1024.webp",
  hearts: "/customer/cinematic/fx-hearts-1024.webp",
  stars: "/customer/cinematic/fx-stars-1024.webp",
  gold: "/customer/cinematic/fx-gold-1024.webp",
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
export function DesignDrift({ kind, petals = "roses" }: { kind: CustomDesign["closing"]["animation"]; petals?: "roses" | "sakura" }) {
  if (kind === "still") return null;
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
      <DesignDrift kind={design.closing.animation} petals={design.opening.effect === "sakura" ? "sakura" : "roses"} />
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
