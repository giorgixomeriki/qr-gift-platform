/**
 * The signature scenes of the six launch compositions (docs/design/QR-STARR-MOTION-LANGUAGE.md). Each is a
 * miniature story — arrival, anticipation, reveal, peak, rest — composed
 * from the primitives, ending exactly on the world's CSS rest state.
 * Chosen from 18 directions (docs/visual-walkthrough/theme-picker-immersive/README.md).
 */
import type { CompositionId } from "@/lib/templates/vocabulary";
import {
  cue,
  drawFrame,
  editorialShutters,
  equilibrium,
  grow,
  hold,
  inkLines,
  paperBurst,
  playFilm,
  q,
  qa,
  sheen,
  starrIgnition,
  themeLight,
  throughLight,
  vellumReveal,
  type SceneContext,
} from "./primitives";
import type { Gsap } from "./runtime";

type Timeline = ReturnType<Gsap["timeline"]>;

/** Romantic — "Leaves at the window": dusk; window light and real leaf shadows enter; the honeysuckle grows; the card is set down; the words are inked. */
function romantic(ctx: SceneContext, tl: Timeline) {
  const { cq } = ctx;
  hold(tl, 0.35);
  themeLight(ctx, tl, 0.35, { dusk: q(ctx, ".tw__dusk"), light: q(ctx, ".tw__light") });
  playFilm(ctx, tl, 0.6, q<HTMLVideoElement>(ctx, ".tw__leaves-film"), { fadeTo: 0.55, fadeFor: 1.6 });
  grow(tl, 1.0, q(ctx, ".tw__engraving"), "bottom", 2);
  const taper = q(ctx, ".tw__prop--taper");
  if (taper) tl.from(taper, { opacity: 0, duration: 1.6, ease: "power1.out" }, 0.5);
  const roses = qa(ctx, ".tw__prop--bloom, .tw__prop--bud");
  if (roses.length) tl.from(roses, { opacity: 0, y: cq(5), rotation: "-=6", duration: 1.5, stagger: 0.2, ease: "power2.out" }, 2.3);
  tl.from(q(ctx, ".tw__opening"), { opacity: 0, y: cq(2), duration: 1.2, ease: "power2.out" }, 1.4)
    .from(q(ctx, ".tw__card"), { opacity: 0, y: cq(10), rotation: -4.5, duration: 1.4, ease: "qs-settle" }, 1.8)
    .from(q(ctx, ".tw__vellum"), { opacity: 0, y: cq(6), duration: 1, ease: "power2.out" }, 2.5);
  inkLines(ctx, tl, 2.6, [q(ctx, ".tw__message")!], { stagger: 0.22 });
  tl.from(q(ctx, ".tw__mark"), { scale: 0, rotation: -90, duration: 0.8, ease: "back.out(3)" }, 3.6);
  cue(ctx, "leaves", 0.6);
  cue(ctx, "card-set", 2.2);
  cue(ctx, "ink", 2.6);
}

/** Wedding — "The vellum ritual": sealed vellum; the seal is pressed; the sheet is drawn away; the olive appears; light passes over the letterpress; the words; the band. */
function wedding(ctx: SceneContext, tl: Timeline) {
  const { cq } = ctx;
  const drawn = vellumReveal(ctx, tl, 0.3, { sheet: q(ctx, ".tw__veil"), seal: q(ctx, ".tw__seal") });
  grow(tl, drawn + 0.6, q(ctx, ".tw__engraving"), "right", 1.8);
  sheen(tl, drawn + 1.0, q(ctx, ".tw__sheen"), ctx.el.clientWidth);
  const flowers = qa(ctx, ".tw__prop--bloom, .tw__prop--sprig");
  if (flowers.length) tl.from(flowers, { opacity: 0, scale: 0.94, duration: 1.4, stagger: 0.15, ease: "power2.out" }, drawn + 0.3);
  const pearls = q(ctx, ".tw__prop--pearls");
  if (pearls) tl.from(pearls, { opacity: 0, x: cq(-8), duration: 1.2, ease: "power2.out" }, drawn + 0.8);
  inkLines(ctx, tl, drawn + 1.1, [q(ctx, ".tw__opening")!, q(ctx, ".tw__message")!], { stagger: 0.16, duration: 1 });
  tl.from(q(ctx, ".tw__mark"), { scale: 0, duration: 0.6, ease: "back.out(3)" }, drawn + 1.6).from(
    q(ctx, ".tw__vellum"),
    { opacity: 0, y: cq(-6), duration: 0.9, ease: "power2.out" },
    drawn + 2.2,
  );
  if (q(ctx, ".tw__seal")) cue(ctx, "seal-press", 0.3 + 0.95);
  cue(ctx, "vellum-draw", drawn);
  cue(ctx, "sheen", drawn + 1.0);
}

/** Birthday — "Paper party": a quiet stage; the pieces arrive; the words drop in; the card is tossed; a burst of cut paper lands in place. */
function birthday(ctx: SceneContext, tl: Timeline) {
  const { cq, gsap } = ctx;
  const split = new ctx.SplitText(q(ctx, ".tw__opening")!, { type: "words" });
  ctx.splits.push(split);
  hold(tl, 0.25);
  // The balloons (.tw__disc) float up from below; the satin curls (.tw__arc) drop in from above.
  tl.from(q(ctx, ".tw__disc"), { y: cq(48), rotation: -6, opacity: 0, duration: 1.1, ease: "back.out(1.2)" }, 0.25)
    .from(q(ctx, ".tw__arc"), { y: cq(-30), opacity: 0, duration: 0.8, ease: "back.out(1.6)" }, 0.4)
    .fromTo(q(ctx, ".tw__streamer"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.5, ease: "power2.out", clearProps: "clipPath" }, 0.55)
    .from(split.words, { yPercent: -120, opacity: 0, rotation: () => gsap.utils.random(-12, 12), duration: 0.7, stagger: 0.09, ease: "back.out(2.2)" }, 0.75)
    .from(q(ctx, ".tw__card"), { x: cq(14), y: cq(-50), rotation: 19, opacity: 0, duration: 0.75, ease: "back.out(1.7)" }, 1.25);
  paperBurst(ctx, tl, 1.85, qa(ctx, ".tw__bit"), { x: 66, y: 96 });
  tl.from(qa(ctx, ".tw__dot"), { scale: 0, duration: 0.5, stagger: 0.06, ease: "back.out(3)" }, 2.4).from(
    q(ctx, ".tw__mark"),
    { scale: 0, rotation: -120, duration: 0.6, ease: "back.out(3)" },
    2.6,
  );
  cue(ctx, "card-toss", 1.25);
  cue(ctx, "confetti", 1.85);
}

/** Celebration — "Night of the Starr": darkness; the sky appears; a tiny Starr; ignition; rays travel; a streak of light; the words appear through the light; sparks; stillness. */
function celebration(ctx: SceneContext, tl: Timeline) {
  const { cq } = ctx;
  tl.from(q(ctx, ".tw__sky"), { opacity: 0, duration: 2.2, ease: "power1.inOut" }, 0.2);
  playFilm(ctx, tl, 0.2, q<HTMLVideoElement>(ctx, ".tw__sky-film"), { fadeTo: 1, fadeFor: 2.2 });
  const ignite = starrIgnition(ctx, tl, 0.8, { starr: q(ctx, ".tw__focus"), flash: q(ctx, ".tw__flash") });
  tl.fromTo(qa(ctx, ".tw__ray"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, stagger: 0.018, ease: "power3.out" }, ignite + 0.05);
  const fireworks = q(ctx, ".tw__prop--fireworks");
  if (fireworks) tl.from(fireworks, { opacity: 0, scale: 0.92, transformOrigin: "84% 12%", duration: 1.6, ease: "power2.out" }, ignite + 0.1);
  const streak = q(ctx, ".tw__streak");
  if (streak) tl.fromTo(streak, { opacity: 1, x: 0, y: 0 }, { x: cq(70), y: cq(-108), opacity: 0, duration: 0.9, ease: "power2.in" }, ignite + 0.25);
  throughLight(ctx, tl, ignite + 0.5, q(ctx, ".tw__opening"));
  tl.from(q(ctx, ".tw__card"), { opacity: 0, y: cq(26), rotation: 9, duration: 1, ease: "back.out(1.3)" }, ignite + 0.95).from(
    qa(ctx, ".tw__spark"),
    { opacity: 0, scale: 0, duration: 0.6, stagger: 0.12, ease: "back.out(3)" },
    ignite + 1.35,
  );
  cue(ctx, "ignite", ignite);
  cue(ctx, "sparks", ignite + 1.35);
}

/** Elegant — "Shutters": two graphite panels hold the world closed; a slit of light; they part; the card is revealed; the rule, the words, the frame. */
function elegant(ctx: SceneContext, tl: Timeline) {
  const open = editorialShutters(tl, 0.4, { left: q(ctx, ".tw__shutter--l"), right: q(ctx, ".tw__shutter--r"), slit: q(ctx, ".tw__slit") });
  tl.from(q(ctx, ".tw__card"), { scale: 1.04, duration: 2, ease: "power3.out" }, open + 0.15).from(
    q(ctx, ".tw__rule"),
    { scaleY: 0, transformOrigin: "top", duration: 1, ease: "power2.inOut" },
    open + 0.75,
  );
  inkLines(ctx, tl, open + 1.15, [q(ctx, ".tw__opening")!, q(ctx, ".tw__message")!], { stagger: 0.12 });
  drawFrame(tl, open + 1.45, qa(ctx, ".tw__frame i"));
  const sprig = q(ctx, ".tw__prop--sprig");
  if (sprig) tl.from(sprig, { opacity: 0, y: ctx.cq(6), duration: 1.4, ease: "power2.out" }, open + 0.9);
  const seal = q(ctx, ".tw__prop--seal");
  if (seal) {
    tl.from(seal, { scale: 1.35, opacity: 0, rotation: -10, duration: 0.5, ease: "power2.out" }, open + 2.4)
      .to(seal, { scale: 0.92, duration: 0.14, ease: "power2.in" }, open + 2.9)
      .to(seal, { scale: 1, duration: 0.4, ease: "back.out(3)" }, open + 3.04);
  }
  tl.from(q(ctx, ".tw__mark"), { opacity: 0, duration: 0.8 }, open + 2.6);
  if (q(ctx, ".tw__shutter--l")) cue(ctx, "shutters", open);
}

/** Minimal — "Equilibrium": one point; one word; the next; the layout finds its balance; the opening line is inked last. */
function minimal(ctx: SceneContext, tl: Timeline) {
  equilibrium(ctx, tl, 0.4, { message: q(ctx, ".tw__message"), point: q(ctx, ".tw__point") });
  tl.from(q(ctx, ".tw__opening"), { opacity: 0, duration: 0.9 }, 3.6).from(q(ctx, ".tw__hairline"), { scaleX: 0, transformOrigin: "left", duration: 1.1, ease: "power2.inOut" }, 3.3);
  const pen = q(ctx, ".tw__prop--pen");
  if (pen) tl.from(pen, { opacity: 0, x: ctx.cq(10), y: ctx.cq(4), duration: 1.4, ease: "power3.out" }, 3.9);
}

/**
 * Luxury Vintage — "The keepsake letter": candlelight on the desk; the parchment is laid down; the gold vine
 * frame is printed edge by edge; the Redouté rose appears as if pressed into the page; the opening is written
 * in script; the words are inked; the wax seal is pressed.
 */
function keepsake(ctx: SceneContext, tl: Timeline) {
  const { cq } = ctx;
  tl.from(q(ctx, ".tw__candle"), { opacity: 0, scale: 0.85, duration: 1.8, ease: "power1.out" }, 0);
  tl.from(q(ctx, ".tw__card"), { opacity: 0, y: cq(12), rotation: -5, duration: 1.3, ease: "qs-settle" }, 0.3);
  const [top, right, bottom, left] = qa(ctx, ".tw__vine i");
  if (top && right && bottom && left) {
    tl.fromTo(top, { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.55, ease: "none", clearProps: "clipPath" }, 1.1)
      .fromTo(right, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.55, ease: "none", clearProps: "clipPath" }, 1.65)
      .fromTo(bottom, { clipPath: "inset(0 0 0 100%)" }, { clipPath: "inset(0 0 0 0%)", duration: 0.55, ease: "none", clearProps: "clipPath" }, 2.2)
      .fromTo(left, { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: 0.55, ease: "power1.out", clearProps: "clipPath" }, 2.75);
  }
  grow(tl, 1.4, q(ctx, ".tw__rose"), "bottom", 1.8);
  tl.from(q(ctx, ".tw__opening"), { opacity: 0, y: cq(2), duration: 1.2, ease: "power2.out" }, 1.6);
  inkLines(ctx, tl, 2.3, [q(ctx, ".tw__message")!], { stagger: 0.2 });
  const wax = q(ctx, ".tw__wax");
  if (wax) {
    tl.from(wax, { scale: 1.35, opacity: 0, rotation: -12, duration: 0.55, ease: "power2.out" }, 3.5)
      .to(wax, { scale: 0.9, duration: 0.16, ease: "power2.in" }, 4.05)
      .to(wax, { scale: 1, duration: 0.45, ease: "back.out(3)" }, 4.21);
    cue(ctx, "seal-press", 4.05);
  }
  cue(ctx, "card-set", 0.9);
  cue(ctx, "ink", 2.3);
}

/**
 * Sakura Dream — "Hanami at dusk": night lifts and the sun blooms on Fuji's summit; the lanterns are let down
 * and sway to rest; the bough leans into the frame; the washi letter is laid and its seigaiha band is drawn;
 * the words are inked while petals drift down into place; the crest is pressed.
 */
function sakura(ctx: SceneContext, tl: Timeline) {
  const { cq } = ctx;
  tl.fromTo(q(ctx, ".tw__night"), { opacity: 0.9 }, { opacity: 0, duration: 2.4, ease: "power1.out", clearProps: "opacity" }, 0);
  tl.from(q(ctx, ".tw__sun"), { opacity: 0, scale: 0.55, duration: 2.6, ease: "power2.out" }, 0.2);
  tl.from(q(ctx, ".tw__ground"), { scale: 1.07, duration: 4.4, ease: "power2.out" }, 0);
  qa(ctx, ".tw__lantern").forEach((lantern, i) => {
    tl.from(lantern, { y: -cq(30), duration: 1.1, ease: "power3.out" }, 0.45 + i * 0.22).from(
      lantern,
      { rotation: i ? -7 : 9, duration: 2.6, ease: "elastic.out(1, 0.32)" },
      0.9 + i * 0.22,
    );
  });
  tl.from(qa(ctx, ".tw__lantern-glow"), { opacity: 0, duration: 1.4, stagger: 0.25, ease: "power1.out" }, 1.1);
  tl.from(q(ctx, ".tw__bough"), { opacity: 0, scale: 0.9, rotation: 5, duration: 2, ease: "power2.out" }, 0.7);
  tl.from(q(ctx, ".tw__opening"), { opacity: 0, y: cq(2), duration: 1.3, ease: "power2.out" }, 1.0);
  tl.from(q(ctx, ".tw__card"), { opacity: 0, y: cq(10), rotation: -3, duration: 1.3, ease: "qs-settle" }, 1.0);
  const band = q(ctx, ".tw__band");
  if (band) tl.fromTo(band, { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 1.3, ease: "power2.inOut", clearProps: "clipPath" }, 1.7);
  inkLines(ctx, tl, 2.0, [q(ctx, ".tw__message")!], { stagger: 0.2 });
  tl.from(q(ctx, ".tw__mark"), { opacity: 0, scale: 0.4, duration: 0.7, ease: "back.out(3)" }, 3.0);
  qa(ctx, ".tw__petal").forEach((petal, i) => {
    const at = 0.8 + ((i * 0.37) % 2.1);
    tl.from(petal, { y: -cq(55 + (i % 3) * 18), x: cq(((i % 2) * 2 - 1) * (6 + (i % 4) * 3)), rotation: (i % 2 ? 1 : -1) * 220, opacity: 0, duration: 2.6 + (i % 3) * 0.35, ease: "sine.out" }, at);
  });
  const crest = q(ctx, ".tw__crest");
  if (crest) {
    tl.from(crest, { scale: 1.4, opacity: 0, duration: 0.5, ease: "power2.out" }, 3.7)
      .to(crest, { scale: 0.92, duration: 0.14, ease: "power2.in" }, 4.2)
      .to(crest, { scale: 1, duration: 0.4, ease: "back.out(3)" }, 4.34);
    cue(ctx, "seal-press", 4.2);
  }
  cue(ctx, "leaves", 0.7);
  cue(ctx, "petals", 0.8);
  cue(ctx, "card-set", 1.6);
  cue(ctx, "ink", 2.0);
}

/** Create Your Own — "The sender's own design": the ground breathes in, their artwork arrives, the letter is set down in their paper, the words are inked in their ink and their seal is pressed. */
function studio(ctx: SceneContext, tl: Timeline) {
  const { cq } = ctx;
  tl.from(q(ctx, ".tw__ground"), { scale: 1.06, duration: 4, ease: "power2.out" }, 0);
  tl.from(q(ctx, ".cy__photo"), { scale: 1.08, opacity: 0, duration: 2.2, ease: "power2.out" }, 0);
  tl.from(q(ctx, ".cy__art"), { opacity: 0, y: cq(4), duration: 1.8, ease: "power2.out" }, 0.4);
  tl.from(q(ctx, ".tw__opening"), { opacity: 0, y: cq(2), duration: 1.2, ease: "power2.out" }, 0.8);
  tl.from(q(ctx, ".tw__card"), { opacity: 0, y: cq(10), rotation: -3, duration: 1.3, ease: "qs-settle" }, 1.0);
  const border = q(ctx, ".cy__border");
  if (border) tl.from(border, { opacity: 0, scale: 1.04, duration: 1, ease: "power2.out" }, 1.6);
  inkLines(ctx, tl, 1.9, [q(ctx, ".tw__message")!], { stagger: 0.2 });
  tl.from(q(ctx, ".tw__mark"), { opacity: 0, scale: 0.4, duration: 0.7, ease: "back.out(3)" }, 2.9);
  const seal = q(ctx, ".cy__seal");
  if (seal) tl.from(seal, { scale: 1.4, opacity: 0, duration: 0.5, ease: "power2.out" }, 3.3).to(seal, { scale: 0.92, duration: 0.14, ease: "power2.in" }, 3.8).to(seal, { scale: 1, duration: 0.4, ease: "back.out(3)" }, 3.94);
  if (seal) cue(ctx, "seal-press", 3.8);
  cue(ctx, "card-set", 1.6);
  cue(ctx, "ink", 1.9);
}

/** One signature scene per authored composition — every template set in a composition shares its story. */
export const SCENES: Record<CompositionId, (ctx: SceneContext, tl: Timeline) => void> = {
  "quiet-light": romantic,
  vellum: wedding,
  "paper-party": birthday,
  signal: celebration,
  "ink-and-stone": elegant,
  "just-words": minimal,
  keepsake,
  sakura,
  studio,
};
