import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import { generateQrMatrix, QR_QUIET_ZONE_MODULES } from "@/lib/qr/asset";
import { PRINT_CARD_COPY, type PrintCardLocale } from "./copy";

/**
 * The printable "Your star" card for a direct online gift: ONE template,
 * rendered to SVG (on-screen preview, print view, PNG) and to a vector PDF
 * (pdf.ts) from the same list of shapes, so every output is the same card.
 *
 *   - Units are millimetres. The card is 50 × 90 mm (trim) with 3 mm bleed.
 *   - Two faces, as in the approved design: the artwork side (constellation,
 *     "when words turn into stars", QR Starr) and the QR side ("your star",
 *     the white circle, "scan the code — this moment is yours", qrapp.ge).
 *   - The QR is the gift's own code (lib/qr/asset.ts: same URL, same Q level
 *     as the PNG/SVG downloads), drawn as square modules — never reshaped —
 *     28 × 28 mm including its 4-module quiet zone, centred in the white
 *     circle (Ø 40.4 mm), so the circle adds even more white around it.
 *   - Every word is drawn as glyph outlines (fontkit, the brand's Google Sans
 *     files), so the preview, print view, PNG and PDF need no font at all and
 *     look identical everywhere; only the text layer differs by language.
 *
 * Deliberately impersonal, like the old card: no names, message, photo,
 * price or order data — only the code and the brand.
 */

export const CARD = { w: 50, h: 90, bleed: 3 } as const;
export const QR_SIDE_MM = 28;
export const CIRCLE = { cx: 25, cy: 47, r: 20.2, ring: 21.5 } as const;
/** The print sheet: A4 width; the fold-over card (QR side | artwork side) and its marks. */
export const SHEET = { w: 210, h: 172, cardX: 55, cardY: 30 } as const;
export const A4 = { w: 210, h: 297 } as const;

const GOLD = "#ddb862";
const STAR_TEXT = "#f7f1fb";
const SHEET_INK = "#2b1a1f";
const SHEET_MUTED = "#6f6266";
const BACKGROUND_STOPS: [number, string][] = [
  [0, "#56358f"],
  [0.48, "#3a2170"],
  [1, "#1c0c30"],
];

export type Radial = { kind: "radial"; id: string; cx: number; cy: number; r: number; stops: [number, string][] };
export type Prim =
  | { k: "rect"; x: number; y: number; w: number; h: number; fill: string | Radial }
  | { k: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; sw?: number; dash?: [number, number]; opacity?: number }
  | { k: "ellipse"; cx: number; cy: number; rx: number; ry: number; rot: number; stroke: string; sw: number }
  | { k: "path"; d: string; fill?: string; stroke?: string; sw?: number; opacity?: number; dash?: [number, number] }
  | { k: "group"; id: string; tx: number; ty: number; clip?: { x: number; y: number; w: number; h: number }; children: Prim[] };

export type CardFace = "front" | "back";

// ---------------------------------------------------------------- fonts ---

// Google Sans: the site's own UI face (OFL, licence in public/fonts). The
// Georgian file carries Mkhedruli AND Mtavruli; the Latin file everything else.
const FONT_FILES = {
  georgian: "src/lib/online-gift/fonts/google-sans-georgian.ttf",
  latin: "public/fonts/google-sans-latin.woff2",
} as const;

type Fonts = { georgian: fontkit.Font; latin: fontkit.Font };
let fontCache: Fonts | null = null;

function loadFonts(): Fonts {
  if (fontCache) return fontCache;
  const open = (file: string) => {
    const f = fontkit.create(readFileSync(path.join(process.cwd(), file)));
    return "fonts" in f ? f.fonts[0]! : f;
  };
  fontCache = { georgian: open(FONT_FILES.georgian), latin: open(FONT_FILES.latin) };
  return fontCache;
}

const GEORGIAN = /[Ⴀ-ჿᲐ-Ჿⴀ-⴯]/;

/** Splits text into runs by the font that will draw them (Georgian letters vs the rest; spaces join the run they sit in). */
function fontRuns(text: string, fonts: Fonts): { font: fontkit.Font; text: string }[] {
  const runs: { font: fontkit.Font; text: string }[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    let font: fontkit.Font;
    if (ch === " " && runs.length) font = runs[runs.length - 1]!.font;
    else if (GEORGIAN.test(ch)) font = fonts.georgian;
    else font = fonts.latin.hasGlyphForCodePoint(cp) ? fonts.latin : fonts.georgian;
    if (!font.hasGlyphForCodePoint(cp)) throw new Error(`print card: no glyph for U+${cp.toString(16).toUpperCase()}`);
    const last = runs[runs.length - 1];
    if (last && last.font === font) last.text += ch;
    else runs.push({ font, text: ch });
  }
  return runs;
}

const n = (v: number) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};

type TextSpec = {
  text: string;
  x: number;
  /** Visual middle of the line's ink (align "middle") or its baseline. */
  y: number;
  /** Em size in mm. */
  size: number;
  /** Extra space after each glyph, in em. */
  tracking?: number;
  align?: "center" | "left";
  vAlign?: "middle" | "baseline";
  /** Shrinks the size so the line never gets wider than this (mm). */
  maxWidth?: number;
  fill: string;
  opacity?: number;
};

/** One line of text as a single filled outline path. Returns the path and its final width. */
export function textOutline(spec: TextSpec, fonts = loadFonts()): { prim: Prim; width: number; size: number } {
  const laid = fontRuns(spec.text, fonts).map((run) => ({ font: run.font, ...run.font.layout(run.text) }));
  const track = spec.tracking ?? 0;
  const measure = (size: number) => {
    let w = 0;
    let count = 0;
    for (const run of laid) {
      const s = size / run.font.unitsPerEm;
      for (const p of run.positions) {
        w += p.xAdvance * s + track * size;
        count++;
      }
    }
    return count ? w - track * size : 0;
  };
  let size = spec.size;
  let width = measure(size);
  if (spec.maxWidth && width > spec.maxWidth) {
    size *= spec.maxWidth / width;
    width = measure(size);
  }

  // Vertical extent of the ink, for optical centring.
  let minY = Infinity;
  let maxY = -Infinity;
  for (const run of laid) {
    const s = size / run.font.unitsPerEm;
    for (const g of run.glyphs) {
      if (!g.path.commands.length) continue;
      minY = Math.min(minY, g.bbox.minY * s);
      maxY = Math.max(maxY, g.bbox.maxY * s);
    }
  }
  const baseline = (spec.vAlign ?? "middle") === "middle" && Number.isFinite(minY) ? spec.y + (minY + maxY) / 2 : spec.y;
  let pen = (spec.align ?? "center") === "center" ? spec.x - width / 2 : spec.x;

  const parts: string[] = [];
  for (const run of laid) {
    const s = size / run.font.unitsPerEm;
    run.glyphs.forEach((g, i) => {
      const pos = run.positions[i]!;
      const ox = pen + pos.xOffset * s;
      const oy = baseline - pos.yOffset * s;
      for (const c of g.path.commands) {
        const pts: string[] = [];
        for (let a = 0; a < c.args.length; a += 2) pts.push(`${n(ox + c.args[a]! * s)} ${n(oy - c.args[a + 1]! * s)}`);
        const op = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" }[c.command];
        parts.push(op + pts.join(" "));
      }
      pen += pos.xAdvance * s + track * size;
    });
  }
  return { prim: { k: "path", d: parts.join(""), fill: spec.fill, opacity: spec.opacity }, width, size };
}

// -------------------------------------------------------------- artwork ---

/** Deterministic star field (same card every time — nothing random between renders). */
function starField(seed: number, avoid: { x: number; y: number; w: number; h: number }[]): Prim[] {
  let t = seed >>> 0;
  const rand = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const stars: Prim[] = [];
  for (let i = 0; i < 70; i++) {
    const x = -CARD.bleed + rand() * (CARD.w + CARD.bleed * 2);
    const y = -CARD.bleed + rand() * (CARD.h + CARD.bleed * 2);
    const big = rand() < 0.22;
    const r = big ? 0.24 + rand() * 0.12 : 0.1 + rand() * 0.1;
    const opacity = 0.3 + rand() * 0.45;
    if (avoid.some((a) => x > a.x - 0.6 && x < a.x + a.w + 0.6 && y > a.y - 0.6 && y < a.y + a.h + 0.6)) continue;
    stars.push({ k: "circle", cx: x, cy: y, r, fill: "#ffffff", opacity });
  }
  return stars;
}

/** Four-pointed star with concave sides. */
function sparkle(cx: number, cy: number, h: number, v = h, waist = h * 0.2): string {
  const k = waist;
  return (
    `M${n(cx)} ${n(cy - v)}` +
    `Q${n(cx + k)} ${n(cy - k)} ${n(cx + h)} ${n(cy)}` +
    `Q${n(cx + k)} ${n(cy + k)} ${n(cx)} ${n(cy + v)}` +
    `Q${n(cx - k)} ${n(cy + k)} ${n(cx - h)} ${n(cy)}` +
    `Q${n(cx - k)} ${n(cy - k)} ${n(cx)} ${n(cy - v)}Z`
  );
}

function background(id: string, cy: number): Prim {
  return {
    k: "rect",
    x: -CARD.bleed,
    y: -CARD.bleed,
    w: CARD.w + CARD.bleed * 2,
    h: CARD.h + CARD.bleed * 2,
    fill: { kind: "radial", id, cx: CARD.w / 2, cy, r: 64, stops: BACKGROUND_STOPS },
  };
}

/** The QR as filled squares, one path per row run, a hair oversized so no rasteriser shows seams. */
export function qrModules(publicToken: string): { prim: Prim; modules: number; cell: number; x: number; y: number } {
  const matrix = generateQrMatrix(publicToken);
  const cell = QR_SIDE_MM / (matrix.size + QR_QUIET_ZONE_MODULES * 2);
  const x0 = CIRCLE.cx - QR_SIDE_MM / 2 + QR_QUIET_ZONE_MODULES * cell;
  const y0 = CIRCLE.cy - QR_SIDE_MM / 2 + QR_QUIET_ZONE_MODULES * cell;
  const over = 0.006;
  const parts: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    let c = 0;
    while (c < matrix.size) {
      if (!matrix.isDark(r, c)) {
        c++;
        continue;
      }
      const start = c;
      while (c < matrix.size && matrix.isDark(r, c)) c++;
      const w = (c - start) * cell + over;
      parts.push(`M${n(x0 + start * cell)} ${n(y0 + r * cell)}h${n(w)}v${n(cell + over)}h${n(-w)}Z`);
    }
  }
  return { prim: { k: "path", d: parts.join(""), fill: "#000000" }, modules: matrix.size, cell, x: x0, y: y0 };
}

/** One face in card coordinates (trim 0..50 × 0..90, bleed beyond). `publicToken` only for the QR side. */
export function faceScene(face: CardFace, locale: PrintCardLocale, publicToken: string | null, idPrefix: string): Prim[] {
  const copy = PRINT_CARD_COPY[locale];
  const fonts = loadFonts();
  const up = (s: string) => s.toUpperCase();

  if (face === "back") {
    if (!publicToken) throw new Error("print card: the QR side needs the gift's token");
    const title = textOutline({ text: up(copy.backTitle), x: 25, y: 22.4, size: 3.55, tracking: 0.05, maxWidth: 30.5, fill: GOLD }, fonts);
    const body = copy.backBody.map((line, i) => textOutline({ text: up(line), x: 25, y: 73.6 + i * 3.9, size: 2.5, tracking: 0.04, maxWidth: 27, fill: STAR_TEXT }, fonts));
    const site = textOutline({ text: copy.site, x: 25, y: 83.4, size: 2.75, tracking: 0.12, fill: GOLD }, fonts);
    const qr = qrModules(publicToken);
    const avoid = [
      { x: 25 - title.width / 2, y: 20, w: title.width, h: 4.8 },
      { x: 5, y: 71, w: 40, h: 8.8 },
      { x: 25 - site.width / 2, y: 81.6, w: site.width, h: 3.6 },
    ];
    return [
      background(`${idPrefix}-bg`, 30),
      ...starField(0x5eed01, avoid),
      title.prim,
      { k: "circle", cx: CIRCLE.cx, cy: CIRCLE.cy, r: CIRCLE.ring, stroke: GOLD, sw: 0.2, dash: [0.9, 0.7], opacity: 0.85 },
      { k: "circle", cx: CIRCLE.cx, cy: CIRCLE.cy, r: CIRCLE.r, fill: "#ffffff" },
      qr.prim,
      ...body.map((b) => b.prim),
      site.prim,
    ];
  }

  const lines = copy.frontLines.map((line, i) => textOutline({ text: up(line), x: 25, y: 66 + i * 4.5, size: 2.95, tracking: 0.04, maxWidth: 37.5, fill: STAR_TEXT }, fonts));
  const brand = textOutline({ text: copy.brand, x: 25, y: 81.2, size: 3.6, tracking: 0.08, fill: GOLD }, fonts);
  const star = { cx: 24.95, cy: 39 };
  const avoid = [
    { x: 5, y: 63.8, w: 40, h: 9 },
    { x: 25 - brand.width / 2, y: 79, w: brand.width, h: 4.4 },
  ];
  const constellation = [
    [24.7, 8.75],
    [18.9, 16.9],
    [27.9, 23.9],
    [16.4, 31.0],
    [31.9, 35.9],
    [26.4, 38.3],
  ] as const;
  return [
    background(`${idPrefix}-bg`, 34),
    ...starField(0x5eed02, avoid),
    // The ring the constellation hangs from (where a ribbon goes on a die-cut tag).
    { k: "circle", cx: 24.95, cy: 6.9, r: 1.85, stroke: GOLD, sw: 0.22 },
    { k: "path", d: constellation.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join(""), stroke: GOLD, sw: 0.22 },
    ...constellation.slice(1, 5).map(([x, y]): Prim => ({ k: "circle", cx: x, cy: y, r: 0.55, fill: GOLD })),
    { k: "ellipse", cx: 24.9, cy: 39.2, rx: 20.6, ry: 4.7, rot: -17, stroke: GOLD, sw: 0.2 },
    { k: "ellipse", cx: 24.9, cy: 39.2, rx: 14.6, ry: 4.2, rot: 21, stroke: GOLD, sw: 0.2 },
    { k: "path", d: sparkle(star.cx, star.cy, 4.25, 4.15, 0.75), fill: GOLD },
    { k: "path", d: sparkle(10.85, 48.9, 0.95, 0.95, 0.2), fill: GOLD },
    { k: "path", d: sparkle(37.8, 51.9, 1.4, 1.4, 0.28), fill: GOLD },
    ...lines.map((l) => l.prim),
    { k: "path", d: `M20 75.9H30`, stroke: GOLD, sw: 0.2 },
    brand.prim,
  ];
}

/**
 * The print sheet (A4 width): title, the fold-over card — QR side on the
 * left, artwork side on the right, so one sheet needs no double-sided
 * printing — with crop marks, fold marks and the steps. Bleed only on the
 * outer edges; the two faces meet at the fold.
 */
export function sheetScene(locale: PrintCardLocale, publicToken: string, idPrefix: string): Prim[] {
  const copy = PRINT_CARD_COPY[locale];
  const fonts = loadFonts();
  const { cardX: x, cardY: y } = SHEET;
  const b = CARD.bleed;
  const marks: string[] = [];
  const gap = b + 1; // marks start 1 mm outside the bleed
  const len = 5;
  for (const [cx, sx] of [
    [x, -1],
    [x + CARD.w * 2, 1],
  ] as const) {
    for (const [cy, sy] of [
      [y, -1],
      [y + CARD.h, 1],
    ] as const) {
      marks.push(`M${n(cx + sx * gap)} ${n(cy)}h${n(sx * len)}`);
      marks.push(`M${n(cx)} ${n(cy + sy * gap)}v${n(sy * len)}`);
    }
  }
  const fold = `M${n(x + CARD.w)} ${n(y - gap)}v${n(-len)}M${n(x + CARD.w)} ${n(y + CARD.h + gap)}v${n(len)}`;

  const title = textOutline({ text: copy.sheetTitle, x: SHEET.w / 2, y: 14, size: 5, maxWidth: 150, fill: SHEET_INK }, fonts);
  const steps = copy.sheetSteps.map((s, i) => textOutline({ text: s, x: SHEET.w / 2, y: y + CARD.h + 18 + i * 6, size: 3.3, maxWidth: 170, fill: SHEET_INK }, fonts));
  const spec = textOutline({ text: copy.sheetSpec, x: SHEET.w / 2, y: y + CARD.h + 18 + copy.sheetSteps.length * 6 + 4, size: 2.9, maxWidth: 170, fill: SHEET_MUTED }, fonts);

  return [
    title.prim,
    { k: "group", id: `${idPrefix}-back`, tx: x, ty: y, clip: { x: -b, y: -b, w: CARD.w + b, h: CARD.h + b * 2 }, children: faceScene("back", locale, publicToken, `${idPrefix}-back`) },
    { k: "group", id: `${idPrefix}-front`, tx: x + CARD.w, ty: y, clip: { x: 0, y: -b, w: CARD.w + b, h: CARD.h + b * 2 }, children: faceScene("front", locale, null, `${idPrefix}-front`) },
    { k: "path", d: marks.join(""), stroke: "#000000", sw: 0.2 },
    { k: "path", d: fold, stroke: "#000000", sw: 0.2, dash: [1, 0.8] },
    ...steps.map((s) => s.prim),
    spec.prim,
  ];
}

// ------------------------------------------------------------------ SVG ---

function svgPrims(prims: Prim[]): { defs: string[]; body: string } {
  const defs: string[] = [];
  const out: string[] = [];
  const op = (o?: number) => (o !== undefined && o < 1 ? ` opacity="${n(o)}"` : "");
  const dash = (d?: [number, number]) => (d ? ` stroke-dasharray="${n(d[0])} ${n(d[1])}"` : "");
  for (const p of prims) {
    switch (p.k) {
      case "rect": {
        let fill: string;
        if (typeof p.fill === "string") fill = p.fill;
        else {
          const g = p.fill;
          defs.push(
            `<radialGradient id="${g.id}" gradientUnits="userSpaceOnUse" cx="${n(g.cx)}" cy="${n(g.cy)}" r="${n(g.r)}">` +
              g.stops.map(([o, c]) => `<stop offset="${n(o)}" stop-color="${c}"/>`).join("") +
              `</radialGradient>`,
          );
          fill = `url(#${g.id})`;
        }
        out.push(`<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" fill="${fill}"/>`);
        break;
      }
      case "circle":
        out.push(
          `<circle cx="${n(p.cx)}" cy="${n(p.cy)}" r="${n(p.r)}" fill="${p.fill ?? "none"}"` +
            (p.stroke ? ` stroke="${p.stroke}" stroke-width="${n(p.sw ?? 0.2)}"${dash(p.dash)}` : "") +
            `${op(p.opacity)}/>`,
        );
        break;
      case "ellipse":
        out.push(`<ellipse cx="${n(p.cx)}" cy="${n(p.cy)}" rx="${n(p.rx)}" ry="${n(p.ry)}" transform="rotate(${n(p.rot)} ${n(p.cx)} ${n(p.cy)})" fill="none" stroke="${p.stroke}" stroke-width="${n(p.sw)}"/>`);
        break;
      case "path":
        out.push(
          `<path d="${p.d}" fill="${p.fill ?? "none"}"` +
            (p.stroke ? ` stroke="${p.stroke}" stroke-width="${n(p.sw ?? 0.2)}" stroke-linecap="round" stroke-linejoin="round"${dash(p.dash)}` : "") +
            `${op(p.opacity)}/>`,
        );
        break;
      case "group": {
        const inner = svgPrims(p.children);
        defs.push(...inner.defs);
        let clip = "";
        if (p.clip) {
          defs.push(`<clipPath id="${p.id}-clip"><rect x="${n(p.clip.x)}" y="${n(p.clip.y)}" width="${n(p.clip.w)}" height="${n(p.clip.h)}"/></clipPath>`);
          clip = ` clip-path="url(#${p.id}-clip)"`;
        }
        out.push(`<g transform="translate(${n(p.tx)} ${n(p.ty)})"><g${clip}>${inner.body}</g></g>`);
        break;
      }
    }
  }
  return { defs, body: out.join("") };
}

function svgDocument(prims: Prim[], box: { x: number; y: number; w: number; h: number }, label: string): string {
  const { defs, body } = svgPrims(prims);
  const esc = label.replace(/[<&"]/g, (c) => ({ "<": "&lt;", "&": "&amp;", '"': "&quot;" })[c]!);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(box.x)} ${n(box.y)} ${n(box.w)} ${n(box.h)}" width="${n(box.w)}mm" height="${n(box.h)}mm" role="img" aria-label="${esc}">` +
    (defs.length ? `<defs>${defs.join("")}</defs>` : "") +
    body +
    `</svg>`
  );
}

/** One face at trim size (0 0 50 90), for the on-screen preview and the PNG. `idPrefix` keeps gradient ids unique when several cards share a page. */
export function renderFaceSvg(face: CardFace, locale: PrintCardLocale, publicToken: string, idPrefix: string, label: string): string {
  return svgDocument(faceScene(face, locale, face === "back" ? publicToken : null, idPrefix), { x: 0, y: 0, w: CARD.w, h: CARD.h }, label);
}

/** The whole print sheet (210 × 172 mm) for the browser's print view. */
export function renderSheetSvg(locale: PrintCardLocale, publicToken: string, label: string): string {
  return svgDocument(sheetScene(locale, publicToken, `sheet-${locale}`), { x: 0, y: 0, w: SHEET.w, h: SHEET.h }, label);
}
