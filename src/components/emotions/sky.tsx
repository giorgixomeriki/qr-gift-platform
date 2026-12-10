"use client";

import { useEffect, useRef } from "react";

type Star = { x: number; y: number; r: number; depth: number; phase: number; speed: number; gold: boolean };
type Mote = { x: number; y: number; r: number; vy: number; drift: number; phase: number };

/**
 * The night sky behind "The World of Emotions": twinkling stars in three
 * depths that lean gently toward the pointer (or the phone's tilt), a few gold
 * motes rising, and a rare shooting star. Decorative only (aria-hidden), one
 * small canvas, device pixel ratio capped at 1.5. It draws only while on
 * screen and the tab is visible. Under reduced motion it paints one still
 * frame and never animates.
 */
export function EmotionsSky() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    let stars: Star[] = [];
    let motes: Mote[] = [];
    let raf = 0;
    let visible = true;
    let last = performance.now();
    let nextShot = last + 4000 + Math.random() * 5000;
    let shot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    const lean = { x: 0, y: 0, tx: 0, ty: 0 };

    function seed() {
      const rect = canvas!.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(170, Math.round((w * h) / 7000));
      stars = Array.from({ length: count }, () => {
        const depth = Math.random() < 0.6 ? 0.3 : Math.random() < 0.7 ? 0.6 : 1;
        return { x: Math.random() * w, y: Math.random() * h, r: 0.35 + depth * Math.random() * 1.15, depth, phase: Math.random() * Math.PI * 2, speed: 0.4 + Math.random() * 1.2, gold: Math.random() < 0.18 };
      });
      motes = Array.from({ length: Math.min(26, Math.round(w / 40)) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 1.8,
        vy: 6 + Math.random() * 12,
        drift: 6 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
      }));
    }

    function draw(t: number, dt: number) {
      ctx!.clearRect(0, 0, w, h);
      lean.x += (lean.tx - lean.x) * Math.min(1, dt * 2.5);
      lean.y += (lean.ty - lean.y) * Math.min(1, dt * 2.5);
      for (const s of stars) {
        const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(s.phase + (t / 1000) * s.speed);
        const x = s.x + lean.x * 14 * s.depth;
        const y = s.y + lean.y * 10 * s.depth;
        ctx!.globalAlpha = tw * (0.45 + s.depth * 0.55);
        ctx!.fillStyle = s.gold ? "#f3d9a0" : "#e8eeff";
        ctx!.beginPath();
        ctx!.arc(x, y, s.r, 0, Math.PI * 2);
        ctx!.fill();
        if (s.r > 1.2 && tw > 0.85) {
          ctx!.globalAlpha = (tw - 0.85) * 2.2;
          ctx!.fillRect(x - s.r * 3, y - 0.3, s.r * 6, 0.6);
          ctx!.fillRect(x - 0.3, y - s.r * 3, 0.6, s.r * 6);
        }
      }
      for (const m of motes) {
        if (!still) {
          m.y -= m.vy * dt;
          if (m.y < -10) {
            m.y = h + 10;
            m.x = Math.random() * w;
          }
        }
        const x = m.x + Math.sin(m.phase + t / 2400) * m.drift + lean.x * 22;
        const g = ctx!.createRadialGradient(x, m.y, 0, x, m.y, m.r * 4);
        g.addColorStop(0, "rgba(246, 214, 150, 0.55)");
        g.addColorStop(1, "rgba(246, 214, 150, 0)");
        ctx!.globalAlpha = 1;
        ctx!.fillStyle = g;
        ctx!.beginPath();
        ctx!.arc(x, m.y, m.r * 4, 0, Math.PI * 2);
        ctx!.fill();
      }
      if (!still) {
        if (!shot && t > nextShot) {
          shot = { x: w * (0.2 + Math.random() * 0.6), y: h * Math.random() * 0.35, vx: -(260 + Math.random() * 160), vy: 120 + Math.random() * 60, life: 1 };
          nextShot = t + 7000 + Math.random() * 9000;
        }
        if (shot) {
          shot.x += shot.vx * dt;
          shot.y += shot.vy * dt;
          shot.life -= dt * 0.9;
          const tail = ctx!.createLinearGradient(shot.x, shot.y, shot.x - shot.vx * 0.25, shot.y - shot.vy * 0.25);
          tail.addColorStop(0, `rgba(255, 240, 210, ${Math.max(0, shot.life)})`);
          tail.addColorStop(1, "rgba(255, 240, 210, 0)");
          ctx!.globalAlpha = 1;
          ctx!.strokeStyle = tail;
          ctx!.lineWidth = 1.4;
          ctx!.beginPath();
          ctx!.moveTo(shot.x, shot.y);
          ctx!.lineTo(shot.x - shot.vx * 0.25, shot.y - shot.vy * 0.25);
          ctx!.stroke();
          if (shot.life <= 0) shot = null;
        }
      }
      ctx!.globalAlpha = 1;
    }

    function frame(t: number) {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      draw(t, dt);
      raf = visible && !document.hidden ? requestAnimationFrame(frame) : 0;
    }
    function resume() {
      if (still || raf || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    seed();
    draw(performance.now(), 0);
    if (still) {
      const onResize = () => {
        seed();
        draw(0, 0);
      };
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    const io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting;
      resume();
    });
    io.observe(canvas);
    const onVisibility = () => resume();
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      lean.tx = e.clientX / window.innerWidth - 0.5;
      lean.ty = e.clientY / window.innerHeight - 0.5;
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      lean.tx = Math.max(-0.5, Math.min(0.5, e.gamma / 60));
      lean.ty = Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 90));
    };
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(seed, 150);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("deviceorientation", onTilt, { passive: true });
    window.addEventListener("resize", onResize);
    resume();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.clearTimeout(resizeTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("deviceorientation", onTilt);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={ref} className="emo-sky" aria-hidden />;
}
