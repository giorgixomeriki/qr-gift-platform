"use client";

import { useEffect, useRef } from "react";

/**
 * Stardust cursor trail for the cinematic landing: tiny gold and champagne four-point stars and sparkles
 * that follow the mouse, drift, twinkle, shrink and fade. One fixed canvas (pointer-events: none) over the
 * page; sprites are pre-rendered once, so a frame is only drawImage calls. The rAF loop runs only while
 * particles are alive, emission scales with pointer speed and stops when the pointer stops. Mounted only for
 * a fine, hovering pointer without prefers-reduced-motion; touch devices never get it. The native cursor stays.
 */
const MAX = 140;
const COLORS = ["#fff6de", "#f6e3b4", "#e8cd95", "#d9b26f"];
const SPRITE = 64;

type P = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; age: number; life: number; sprite: number; phase: number; tw: number; peak: number };

function makeSprites(): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [];
  for (const color of COLORS) {
    for (const kind of ["star", "dot"] as const) {
      const c = document.createElement("canvas");
      c.width = c.height = SPRITE;
      const g = c.getContext("2d")!;
      const m = SPRITE / 2;
      const glow = g.createRadialGradient(m, m, 0, m, m, m);
      glow.addColorStop(0, "rgba(255,236,196,0.55)");
      glow.addColorStop(0.25, "rgba(232,190,120,0.18)");
      glow.addColorStop(1, "rgba(232,190,120,0)");
      g.fillStyle = glow;
      g.fillRect(0, 0, SPRITE, SPRITE);
      g.fillStyle = color;
      if (kind === "star") {
        // Four-point star with concave sides (the QR STARR spark).
        const r = m * 0.92;
        const w = r * 0.16;
        g.beginPath();
        g.moveTo(m, m - r);
        g.quadraticCurveTo(m + w, m - w, m + r, m);
        g.quadraticCurveTo(m + w, m + w, m, m + r);
        g.quadraticCurveTo(m - w, m + w, m - r, m);
        g.quadraticCurveTo(m - w, m - w, m, m - r);
        g.fill();
      } else {
        g.beginPath();
        g.arc(m, m, m * 0.16, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#fffaf0";
      g.beginPath();
      g.arc(m, m, m * 0.07, 0, Math.PI * 2);
      g.fill();
      out.push(c);
    }
  }
  return out;
}

export function StardustTrail() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const mq = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!mq.matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sprites = makeSprites();
    const ps: P[] = [];
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let lx = -1;
    let ly = -1;
    let lt = 0;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(innerWidth * dpr);
      canvas.height = Math.round(innerHeight * dpr);
    };
    resize();

    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    const frame = (now: number) => {
      const dt = Math.min(48, last ? now - last : 16);
      last = now;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = "lighter";
      const k = dt / 16.7;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]!;
        p.age += dt;
        const t = p.age / p.life;
        if (t >= 1) {
          ps.splice(i, 1);
          continue;
        }
        p.vx *= Math.pow(0.95, k);
        p.vy = p.vy * Math.pow(0.95, k) + 0.006 * k; // a gentle settle
        p.x += p.vx * k;
        p.y += p.vy * k;
        p.rot += p.vr * k;
        const fadeIn = Math.min(1, p.age / 90);
        const twinkle = 0.7 + 0.3 * Math.sin(p.phase + p.age * p.tw);
        const alpha = p.peak * fadeIn * twinkle * (1 - t) * (1 - t * 0.4);
        const s = p.size * Math.pow(1 - t, 0.7) * dpr;
        if (s < 0.3 || alpha < 0.01) continue;
        ctx.globalAlpha = alpha;
        ctx.setTransform(1, 0, 0, 1, p.x * dpr, p.y * dpr);
        ctx.rotate(p.rot);
        ctx.drawImage(sprites[p.sprite]!, -s / 2, -s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      if (ps.length) raf = requestAnimationFrame(frame);
      else {
        raf = 0;
        last = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const now = performance.now();
      if (lx < 0 || now - lt > 120) {
        lx = e.clientX;
        ly = e.clientY;
        lt = now;
        return;
      }
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      const dist = Math.hypot(dx, dy);
      const dtm = Math.max(8, now - lt);
      if (dist < 2) return; // the pointer has stopped: no new stardust
      const speed = dist / dtm; // px per ms
      const n = Math.min(4, Math.floor(dist / 14) + (Math.random() < 0.35 ? 1 : 0));
      for (let i = 0; i < n && ps.length < MAX; i++) {
        const f = Math.random();
        const star = Math.random() < 0.55;
        const big = star && Math.random() < 0.18;
        ps.push({
          x: lx + dx * f + rand(-3, 3),
          y: ly + dy * f + rand(-3, 3),
          vx: (dx / dtm) * rand(0.6, 1.6) * 0.9 + rand(-0.25, 0.25),
          vy: (dy / dtm) * rand(0.6, 1.6) * 0.9 + rand(-0.3, 0.15),
          rot: rand(0, Math.PI),
          vr: rand(-0.04, 0.04),
          size: star ? (big ? rand(14, 20) : rand(7, 12)) * Math.min(1.25, 0.85 + speed * 0.25) : rand(5, 8),
          age: 0,
          life: rand(520, 1150) * (big ? 1.25 : 1),
          sprite: Math.floor(Math.random() * COLORS.length) * 2 + (star ? 0 : 1),
          phase: rand(0, Math.PI * 2),
          tw: rand(0.012, 0.03),
          peak: star ? rand(0.65, 1) : rand(0.4, 0.75),
        });
      }
      lx = e.clientX;
      ly = e.clientY;
      lt = now;
      if (!raf && ps.length) raf = requestAnimationFrame(frame);
    };
    const onLeave = () => {
      lx = -1;
    };
    const onHidden = () => {
      if (document.hidden) {
        ps.length = 0;
        cancelAnimationFrame(raf);
        raf = 0;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onHidden);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={ref} className="sx-stardust" aria-hidden data-testid="stardust-trail" />;
}
