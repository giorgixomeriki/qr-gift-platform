"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import type { ClosingScene as SceneId } from "@/lib/designs/personal-style";
import "./closing-scenes.css";

/**
 * Cinematic closing scenes (Premium Product Experience, Phase B): each world's
 * own memorable ending, played over the world once the greeting reaches its
 * ending beat. Decorative (aria-hidden, pointer-events none), finite (every
 * scene plays out and settles into light, no endless loops on a phone), and
 * compositor-only CSS except the fireworks (one small 2D canvas, DPR ≤ 2).
 * Reduced motion: only the scene's light, at rest.
 *
 * Photographed petals come from the opening film's atlases
 * (public/customer/cinematic, see LICENSES.md there); butterflies, balloons,
 * confetti and light are original vector/CSS artwork.
 */
export function ClosingScene({ kind, className = "" }: { kind: SceneId; className?: string }) {
  const reduce = useSyncExternalStore(subscribe, reducedMotion, () => true);
  if (kind === "sakura") return null;
  return (
    <div className={`cs cs--${kind} ${className}`} data-scene={kind} data-reduced={reduce || undefined} aria-hidden data-testid="closing-scene">
      {kind === "rose-heart" && (
        <>
          <span className="cs__light cs__light--warm" />
          <HeartLight />
          {!reduce && <Petals count={18} tone="rose" />}
        </>
      )}
      {kind === "white-butterflies" && (
        <>
          <span className="cs__light cs__light--ivory" />
          {!reduce && <Petals count={14} tone="white" />}
          {!reduce && <Butterflies />}
        </>
      )}
      {kind === "balloons" && (
        <>
          <span className="cs__light cs__light--party" />
          {!reduce && <Balloons />}
          {!reduce && <Confetti />}
        </>
      )}
      {kind === "fireworks" && (
        <>
          <span className="cs__light cs__light--night" />
          {!reduce && <Fireworks />}
          {!reduce && <Motes count={16} tone="gold" twinkle />}
        </>
      )}
      {kind === "light-trails" && (
        <>
          <span className="cs__light cs__light--gold" />
          {!reduce && <Trails />}
          {!reduce && <Motes count={18} tone="gold" />}
        </>
      )}
      {kind === "soft-light" && <span className="cs__light cs__light--soft" />}
      {kind === "antique-light" && (
        <>
          <span className="cs__light cs__light--amber" />
          <span className="cs__shaft" />
          {!reduce && <Motes count={14} tone="amber" />}
        </>
      )}
    </div>
  );
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function subscribe(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Deterministic pseudo-random (no hydration drift, same scene every replay). */
function rnd(i: number, salt: number) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/* ---- Light ---------------------------------------------------------------- */

const HEART = "M50 88 C22 66 6 50 6 31 C6 16 18 6 31 6 C40 6 46 11 50 18 C54 11 60 6 69 6 C82 6 94 16 94 31 C94 50 78 66 50 88 Z";

/** A delicate heart of light: a soft glow, not a drawn shape. */
function HeartLight() {
  return (
    <svg className="cs__heart" viewBox="0 0 100 94" focusable="false">
      <defs>
        <radialGradient id="cs-heart-g" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#fff4dc" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#f6c78f" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#e88a8a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={HEART} fill="url(#cs-heart-g)" />
      <path d={HEART} fill="none" stroke="#ffe6b8" strokeOpacity="0.5" strokeWidth="0.6" />
    </svg>
  );
}

/* ---- Petals (photographed rose petals from the opening film) ------------- */

const ROSE_ATLAS = "/customer/cinematic/petals-1024.webp";

function Petals({ count, tone }: { count: number; tone: "rose" | "white" }) {
  return (
    <div className="cs__petals" data-tone={tone}>
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--x": `${(rnd(i, 1) * 100).toFixed(1)}%`,
              "--w": `${(1.1 + rnd(i, 2) * 1.2).toFixed(2)}rem`,
              "--d": `${(7 + rnd(i, 3) * 5).toFixed(2)}s`,
              "--delay": `${(rnd(i, 4) * 5).toFixed(2)}s`,
              "--sway": `${((rnd(i, 5) - 0.5) * 9).toFixed(1)}rem`,
              "--spin": `${Math.round(180 + rnd(i, 6) * 360)}deg`,
              backgroundImage: `url(${ROSE_ATLAS})`,
              backgroundPosition: `${(Math.floor(rnd(i, 7) * 8) * 100) / 7}% ${(Math.floor(rnd(i, 8) * 4) * 100) / 3}%`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/* ---- Motes: small points of light rising ---------------------------------- */

function Motes({ count, tone, twinkle = false }: { count: number; tone: "gold" | "amber"; twinkle?: boolean }) {
  return (
    <div className="cs__motes" data-tone={tone} data-twinkle={twinkle || undefined}>
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--x": `${(rnd(i, 11) * 100).toFixed(1)}%`,
              "--y": `${(10 + rnd(i, 12) * 70).toFixed(1)}%`,
              "--s": `${(3 + rnd(i, 13) * 6).toFixed(1)}px`,
              "--d": `${(4 + rnd(i, 14) * 4).toFixed(2)}s`,
              "--delay": `${(0.6 + rnd(i, 15) * 4).toFixed(2)}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/* ---- Golden light trails ------------------------------------------------- */

const TRAILS = [
  "M-10 120 C 60 40, 140 160, 210 70",
  "M-10 40 C 70 110, 120 10, 210 120",
  "M-10 160 C 50 110, 150 120, 210 20",
  "M30 -10 C 70 70, 130 60, 170 190",
];

function Trails() {
  return (
    <svg className="cs__trails" viewBox="0 0 200 180" preserveAspectRatio="none" focusable="false">
      <defs>
        <linearGradient id="cs-trail-g" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f7d58b" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff1cf" stopOpacity="1" />
          <stop offset="1" stopColor="#d9a54e" stopOpacity="0" />
        </linearGradient>
      </defs>
      {TRAILS.map((d, i) => (
        <path key={i} d={d} pathLength={1} className="cs__trail" style={{ "--i": i } as CSSProperties} />
      ))}
    </svg>
  );
}

/* ---- White butterflies ---------------------------------------------------- */

/** One wing (the right one; the left is mirrored): fore and hind wing, translucent ivory with fine veins. */
function Wing() {
  return (
    <svg viewBox="0 0 50 60" className="cs__wing-art" focusable="false">
      <path d="M2 26 C 8 6, 30 -2, 46 6 C 50 14, 40 26, 22 30 C 12 32, 5 30, 2 26 Z" fill="url(#cs-wing-g)" />
      <path d="M2 30 C 12 32, 30 36, 34 48 C 34 58, 20 60, 12 52 C 6 46, 3 38, 2 30 Z" fill="url(#cs-wing-g2)" />
      <path d="M3 27 C 14 22, 28 14, 42 8 M3 28 C 16 26, 30 24, 40 20 M3 31 C 12 36, 22 44, 28 52" stroke="#bcae98" strokeOpacity="0.45" strokeWidth="0.5" fill="none" />
      <circle cx="40" cy="10" r="1.6" fill="#a99a84" fillOpacity="0.35" />
    </svg>
  );
}

const FLIGHTS = 6;

function Butterflies() {
  return (
    <div className="cs__butterflies">
      <svg width="0" height="0" style={{ position: "absolute" }} focusable="false">
        <defs>
          <radialGradient id="cs-wing-g" cx="20%" cy="60%" r="90%">
            <stop offset="0" stopColor="#fffdf7" stopOpacity="0.98" />
            <stop offset="0.7" stopColor="#f7f0e2" stopOpacity="0.92" />
            <stop offset="1" stopColor="#e8dcc6" stopOpacity="0.85" />
          </radialGradient>
          <radialGradient id="cs-wing-g2" cx="15%" cy="20%" r="95%">
            <stop offset="0" stopColor="#fffdf8" stopOpacity="0.96" />
            <stop offset="1" stopColor="#ece2cf" stopOpacity="0.85" />
          </radialGradient>
        </defs>
      </svg>
      {Array.from({ length: FLIGHTS }, (_, i) => (
        <span
          key={i}
          className="cs__flight"
          style={
            {
              "--i": i,
              "--y0": `${(55 + rnd(i, 21) * 35).toFixed(0)}`,
              "--y1": `${(20 + rnd(i, 22) * 40).toFixed(0)}`,
              "--y2": `${(-10 - rnd(i, 23) * 20).toFixed(0)}`,
              "--x0": `${(rnd(i, 24) * 80).toFixed(0)}`,
              "--x1": `${(10 + rnd(i, 25) * 80).toFixed(0)}`,
              "--x2": `${(rnd(i, 26) * 100).toFixed(0)}`,
              "--d": `${(7 + rnd(i, 27) * 3).toFixed(2)}s`,
              "--delay": `${(0.4 + i * 0.7).toFixed(2)}s`,
              "--size": `${(2.8 + rnd(i, 28) * 1.4).toFixed(2)}rem`,
            } as CSSProperties
          }
        >
          <span className="cs__butterfly">
            <span className="cs__wing cs__wing--l">
              <Wing />
            </span>
            <span className="cs__body" />
            <span className="cs__wing cs__wing--r">
              <Wing />
            </span>
          </span>
        </span>
      ))}
    </div>
  );
}

/* ---- Balloons and confetti ------------------------------------------------ */

const BALLOON_COLORS = [
  ["#f2a7b4", "#c2566d"],
  ["#f6d58c", "#c4913a"],
  ["#fbf3e6", "#cbbca4"],
  ["#f0a58a", "#c25f43"],
  ["#b9d3e6", "#6a8fae"],
  ["#d9b8e8", "#8e64a6"],
  ["#f6d58c", "#c4913a"],
] as const;

function Balloons() {
  return (
    <div className="cs__balloons">
      {BALLOON_COLORS.map(([hi, lo], i) => (
        <span
          key={i}
          className="cs__balloon"
          style={
            {
              "--x": `${(6 + ((i * 13 + rnd(i, 31) * 8) % 86)).toFixed(0)}%`,
              "--d": `${(7.5 + rnd(i, 32) * 3).toFixed(2)}s`,
              "--delay": `${(0.2 + rnd(i, 33) * 2.2).toFixed(2)}s`,
              "--size": `${(3.4 + rnd(i, 34) * 1.6).toFixed(2)}rem`,
              "--sway": `${((rnd(i, 35) - 0.5) * 3).toFixed(1)}rem`,
            } as CSSProperties
          }
        >
          <svg viewBox="0 0 60 110" focusable="false">
            <defs>
              <radialGradient id={`cs-b${i}`} cx="35%" cy="30%" r="75%">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
                <stop offset="0.12" stopColor={hi} />
                <stop offset="0.75" stopColor={lo} />
                <stop offset="1" stopColor={lo} stopOpacity="0.95" />
              </radialGradient>
            </defs>
            <path d="M30 2 C 48 2, 58 18, 56 34 C 54 52, 40 66, 30 70 C 20 66, 6 52, 4 34 C 2 18, 12 2, 30 2 Z" fill={`url(#cs-b${i})`} />
            <ellipse cx="20" cy="18" rx="6" ry="9" fill="#fff" fillOpacity="0.32" transform="rotate(-24 20 18)" />
            <path d="M27 70 L33 70 L31 75 L29 75 Z" fill={lo} />
            <path d="M30 75 C 26 84, 34 92, 29 100 S 31 106, 30 110" stroke="#d8cbb4" strokeOpacity="0.8" strokeWidth="0.7" fill="none" />
          </svg>
        </span>
      ))}
    </div>
  );
}

const CONFETTI_COLORS = ["#f2a7b4", "#f6d58c", "#fbf3e6", "#f0a58a", "#b9d3e6", "#d9b8e8", "#e7c26b"];

function Confetti() {
  return (
    <div className="cs__confetti">
      {Array.from({ length: 42 }, (_, i) => (
        <i
          key={i}
          data-shape={i % 3}
          style={
            {
              "--x": `${(rnd(i, 41) * 100).toFixed(1)}%`,
              "--c": CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              "--d": `${(3.8 + rnd(i, 42) * 2.6).toFixed(2)}s`,
              "--delay": `${(rnd(i, 43) * 2.4).toFixed(2)}s`,
              "--sway": `${((rnd(i, 44) - 0.5) * 6).toFixed(1)}rem`,
              "--rx": `${Math.round(360 + rnd(i, 45) * 720)}deg`,
              "--ry": `${Math.round(360 + rnd(i, 46) * 540)}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/* ---- Golden fireworks (canvas) ------------------------------------------- */

const GOLDS = ["255,226,160", "255,240,205", "246,196,108", "255,250,235", "232,170,80"];

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number };
type Rocket = { x: number; y: number; vy: number; ty: number; burst: boolean };

function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    const size = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);

    const sparks: Spark[] = [];
    const rockets: Rocket[] = [];
    const schedule = [0.5, 1.3, 2.0, 2.6, 3.5, 4.3, 5.0, 6.1];
    let launched = 0;
    const start = performance.now();
    let last = start;
    let raf = 0;
    const burst = (x: number, y: number, n: number) => {
      const c = GOLDS[n % GOLDS.length]!;
      const count = 64 + (n % 3) * 12;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rnd(i, n) * 0.2;
        const sp = (1.6 + rnd(i, n + 7) * 1.4) * Math.min(w, h) * 0.0016 * 60;
        sparks.push({ x: x + Math.cos(a) * sp * 0.05, y: y + Math.sin(a) * sp * 0.05, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1.3 + rnd(i, n + 3) * 0.9, c: rnd(i, n + 9) > 0.8 ? GOLDS[3]! : c, r: 1 + rnd(i, n + 5) * 0.9 });
      }
    };
    const frame = (now: number) => {
      const t = (now - start) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      while (launched < schedule.length && t >= schedule[launched]!) {
        const n = launched++;
        rockets.push({ x: w * (0.18 + rnd(n, 51) * 0.64), y: h, vy: -h * (0.9 + rnd(n, 52) * 0.25), ty: h * (0.14 + rnd(n, 53) * 0.3), burst: false });
      }
      // Trails: fade what was drawn instead of clearing, on a transparent canvas.
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const r of rockets) {
        if (r.burst) continue;
        r.y += r.vy * dt;
        ctx.fillStyle = "rgba(255,236,190,0.9)";
        ctx.beginPath();
        ctx.arc(r.x, r.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
        if (r.y <= r.ty) {
          r.burst = true;
          burst(r.x, r.y, rockets.indexOf(r));
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]!;
        s.life += dt;
        if (s.life >= s.max) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + 38 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const k = 1 - s.life / s.max;
        // Fade each spark in over its first 0.12 s, so a burst opens as a ring of light rather than a white disc.
        ctx.fillStyle = `rgba(${s.c},${(k * 0.95 * Math.min(1, s.life / 0.12)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.6 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      if (launched < schedule.length || sparks.length || rockets.some((r) => !r.burst)) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);
  return <canvas ref={ref} className="cs__canvas" />;
}
