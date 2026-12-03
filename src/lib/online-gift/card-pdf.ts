import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import { generateQrMatrix, QR_QUIET_ZONE_MODULES, publicQrUrl } from "@/lib/qr/asset";

/**
 * The printable gift card for a direct online gift (A5 portrait; prints at
 * actual size on A5 or centred on A4). Vector throughout: the QR is drawn as
 * squares from the very matrix the PNG/SVG downloads encode, so it stays
 * sharp at any print size; the QR STARR lockup is the approved brand file
 * (public/brand/qr-starr-lockup.svg) drawn as paths.
 *
 * Deliberately impersonal: no names, message, photo or other customer media,
 * no price, no order data — only the code, how to scan it, and blank lines to
 * write "for" and "from" by hand. Gender- and religion-neutral wording.
 */
export type CardLocale = "ka" | "en";

const PAGE = { w: 419.53, h: 595.28 }; // A5 in points
const INK = "#2b1a1f";
const BURGUNDY = "#6d1f33";
const GOLD = "#9a7b4f";
const PAPER = "#fbf7f0";
const MUTED = "#6f6266";

// TTF (decompressed once from public/fonts/*.woff2 with fontTools; OFL, licences
// alongside): fontkit's subsetter loses the outlines of WOFF2 sources.
const FONT_FILES = {
  kaTitle: "src/lib/online-gift/fonts/noto-serif-georgian.ttf",
  kaBody: "src/lib/online-gift/fonts/google-sans-georgian.ttf",
  latinTitle: "src/lib/online-gift/fonts/cormorant-garamond-italic-latin.ttf",
  latinBody: "src/lib/online-gift/fonts/cormorant-garamond-latin.ttf",
} as const;

const COPY: Record<CardLocale, { kicker: string; title: string; for: string; from: string; steps: string[]; fallback: string }> = {
  en: {
    kicker: "A DIGITAL GIFT",
    title: "Something special awaits you",
    for: "For",
    from: "From",
    steps: ["Open your phone camera and point it at the code.", "Your greeting opens in the browser — no app needed."],
    fallback: "Or type this address:",
  },
  ka: {
    kicker: "ციფრული საჩუქარი",
    title: "შენთვის საჩუქარი გელოდება",
    for: "ვის",
    from: "ვისგან",
    steps: ["გახსენი ტელეფონის კამერა და მიმართე კოდს.", "მილოცვა ბრაუზერში გაიხსნება — აპლიკაცია არ არის საჭირო."],
    fallback: "ან აკრიფე მისამართი:",
  },
};

const GEORGIAN = /[Ⴀ-ჿᲐ-Ჿⴀ-⴯]/;

let fontCache: Record<keyof typeof FONT_FILES, Buffer> | null = null;
let lockupCache: string | null = null;

async function loadAssets() {
  const root = process.cwd();
  if (!fontCache) {
    const entries = await Promise.all(Object.entries(FONT_FILES).map(async ([k, f]) => [k, await readFile(path.join(root, f))] as const));
    fontCache = Object.fromEntries(entries) as Record<keyof typeof FONT_FILES, Buffer>;
  }
  lockupCache ??= await readFile(path.join(root, "public/brand/qr-starr-lockup.svg"), "utf8");
  return { fonts: fontCache, lockup: lockupCache };
}

/** Splits text into runs the subset fonts can draw: Georgian letters vs everything else (Latin, digits, punctuation, spaces). */
function scriptRuns(text: string): { georgian: boolean; text: string }[] {
  const runs: { georgian: boolean; text: string }[] = [];
  for (const ch of text) {
    // A space joins whatever run it sits in; both font families have one.
    const georgian = ch === " " && runs.length ? runs[runs.length - 1]!.georgian : GEORGIAN.test(ch);
    const last = runs[runs.length - 1];
    if (last && last.georgian === georgian) last.text += ch;
    else runs.push({ georgian, text: ch });
  }
  return runs;
}

type Doc = PDFKit.PDFDocument;

/** One centred line, switching font per script run. Returns the line's width. */
function centredLine(doc: Doc, text: string, y: number, opts: { ka: string; latin: string; size: number; color: string; spacing?: number; lining?: boolean }) {
  // Lining figures where digits must read unambiguously (the typed-in fallback address).
  const features: PDFKit.Mixins.OpenTypeFeatures[] = opts.lining ? ["lnum"] : [];
  const runs = scriptRuns(text).map((r) => {
    const font = r.georgian ? opts.ka : opts.latin;
    doc.font(font).fontSize(opts.size);
    return { ...r, font, width: doc.widthOfString(r.text, { characterSpacing: opts.spacing ?? 0, features }) };
  });
  const total = runs.reduce((s, r) => s + r.width, 0);
  let x = (PAGE.w - total) / 2;
  for (const r of runs) {
    doc.font(r.font).fontSize(opts.size).fillColor(opts.color).text(r.text, x, y, { lineBreak: false, characterSpacing: opts.spacing ?? 0, features });
    x += r.width;
  }
  return total;
}

/** Draws public/brand/qr-starr-lockup.svg (circles + paths, scale/translate groups only) at the given box. */
function drawLockup(doc: Doc, svg: string, x: number, y: number, width: number) {
  const vb = /viewBox="([-\d.\s]+)"/.exec(svg)?.[1]?.trim().split(/\s+/).map(Number) ?? [0, 0, 198, 68];
  const [vx, vy, vw] = vb as [number, number, number, number];
  const s = width / vw;
  doc.save();
  doc.translate(x, y).scale(s).translate(-vx, -vy);
  const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  for (const m of svg.matchAll(/<(\/?)(g|circle|path)\b([^>]*?)\/?>/g)) {
    const [whole, closing, el, rest] = m as unknown as [string, string, string, string];
    if (el === "g") {
      if (closing) {
        doc.restore();
        continue;
      }
      doc.save();
      const t = attr(rest, "transform") ?? "";
      for (const op of t.matchAll(/(translate|scale)\(([^)]*)\)/g)) {
        const nums = op[2]!.split(/[\s,]+/).filter(Boolean).map(Number);
        if (op[1] === "translate") doc.translate(nums[0] ?? 0, nums[1] ?? 0);
        else doc.scale(nums[0] ?? 1, nums[1] ?? nums[0] ?? 1);
      }
      if (whole.endsWith("/>")) doc.restore();
      continue;
    }
    if (el === "circle") {
      const stroke = attr(rest, "stroke");
      doc.circle(Number(attr(rest, "cx")), Number(attr(rest, "cy")), Number(attr(rest, "r")));
      if (stroke) doc.lineWidth(Number(attr(rest, "stroke-width") ?? 1)).strokeColor(stroke).stroke();
      else doc.fillColor(attr(rest, "fill") ?? BURGUNDY).fill();
      continue;
    }
    const d = attr(rest, "d");
    if (!d) continue;
    doc.path(d).fill(attr(rest, "fill") ?? BURGUNDY, attr(rest, "fill-rule") === "evenodd" ? "even-odd" : "non-zero");
  }
  doc.restore();
}

function divider(doc: Doc, y: number) {
  const cx = PAGE.w / 2;
  doc.save().lineWidth(0.6).strokeColor(GOLD);
  doc.moveTo(cx - 70, y).lineTo(cx - 7, y).stroke();
  doc.moveTo(cx + 7, y).lineTo(cx + 70, y).stroke();
  doc.polygon([cx, y - 3.2], [cx + 3.2, y], [cx, y + 3.2], [cx - 3.2, y]).fill(GOLD);
  doc.restore();
}

export async function renderGiftCardPdf(publicToken: string, locale: CardLocale): Promise<Buffer> {
  const { fonts, lockup } = await loadAssets();
  const copy = COPY[locale];
  const doc = new PDFDocument({
    size: [PAGE.w, PAGE.h],
    margin: 0,
    info: { Title: locale === "ka" ? "QR STARR — ციფრული საჩუქარი" : "QR STARR — A digital gift", Author: "QR STARR", Creator: "QR STARR", Producer: "QR STARR" },
  });
  for (const [name, buf] of Object.entries(fonts)) doc.registerFont(name, buf);

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  // Paper and the double frame (the lockup's own two rings, as rules).
  doc.rect(0, 0, PAGE.w, PAGE.h).fill(PAPER);
  doc.lineWidth(1.4).strokeColor(BURGUNDY).rect(18, 18, PAGE.w - 36, PAGE.h - 36).stroke();
  doc.lineWidth(0.5).strokeColor(BURGUNDY).rect(24, 24, PAGE.w - 48, PAGE.h - 48).stroke();

  const lockupW = 132;
  drawLockup(doc, lockup, (PAGE.w - lockupW) / 2, 50, lockupW);

  let y = 112;
  centredLine(doc, copy.kicker, y, { ka: "kaBody", latin: "latinBody", size: locale === "en" ? 10 : 8.5, color: GOLD, spacing: locale === "en" ? 2.4 : 1 });
  y += 20;
  if (locale === "ka") centredLine(doc, copy.title, y, { ka: "kaTitle", latin: "latinTitle", size: 18, color: INK });
  else centredLine(doc, copy.title, y - 4, { ka: "kaTitle", latin: "latinTitle", size: 27, color: INK });
  y += 40;
  divider(doc, y);

  // The code: white panel, quiet zone wider than the 4-module minimum.
  const matrix = generateQrMatrix(publicToken);
  const qrSide = 176;
  const cell = qrSide / matrix.size;
  const quiet = Math.max(QR_QUIET_ZONE_MODULES * cell, 18);
  const panel = qrSide + quiet * 2;
  const px = (PAGE.w - panel) / 2;
  const py = y + 20;
  doc.roundedRect(px, py, panel, panel, 6).fill("#ffffff");
  doc.lineWidth(0.5).strokeColor("#e4d9c8").roundedRect(px, py, panel, panel, 6).stroke();
  const ox = px + quiet;
  const oy = py + quiet;
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      // A hair of overlap so neighbouring squares never show seams in a rasteriser.
      if (matrix.isDark(r, c)) doc.rect(ox + c * cell, oy + r * cell, cell + 0.04, cell + 0.04);
    }
  }
  doc.fill("#000000");

  y = py + panel + 22;
  for (const line of copy.steps) {
    centredLine(doc, line, y, { ka: "kaBody", latin: "latinBody", size: locale === "ka" ? 8.6 : 11.5, color: INK });
    y += 15;
  }

  // "For / From", written by hand.
  y += 12;
  doc.lineWidth(0.5).strokeColor(MUTED);
  const lineX = 92;
  const lineW = PAGE.w - lineX * 2;
  for (const label of [copy.for, copy.from]) {
    doc.font(GEORGIAN.test(label) ? "kaBody" : "latinBody").fontSize(GEORGIAN.test(label) ? 8.5 : 11).fillColor(MUTED).text(label, lineX, y, { lineBreak: false });
    doc.moveTo(lineX + 46, y + 10).lineTo(lineX + lineW, y + 10).stroke();
    y += 24;
  }

  const fallbackUrl = publicQrUrl(publicToken).replace(/^https?:\/\//, "");
  y = PAGE.h - 72;
  centredLine(doc, copy.fallback, y, { ka: "kaBody", latin: "latinBody", size: 9, color: MUTED });
  centredLine(doc, fallbackUrl, y + 12, { ka: "kaBody", latin: "latinBody", size: 10, color: INK, spacing: 0.4, lining: true });

  doc.end();
  return done;
}
