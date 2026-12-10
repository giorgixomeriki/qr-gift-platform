import Module from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * The printable "Your star" card of a direct online gift
 * (lib/online-gift/print-card): measures the real outputs.
 *   - PDF: one A4 page, no embedded fonts (all text outlined), card faces at
 *     real size; the QR measured on a poppler raster at 1200 dpi: square,
 *     28 mm with quiet zone, data area centred in the white circle, nothing
 *     else inside the quiet zone
 *   - the QR decodes (jsQR) to the gift's own URL from the PDF at
 *     600/300/200/150 dpi, for Georgian and English, several tokens
 *   - SVG faces and the print sheet: real-size units, no <text>/font/script,
 *     no token in clear, unique gradient ids; Georgian copy set in Mtavruli
 *   - language: Georgian and English cards differ only in the text layer
 * Needs poppler (pdfinfo, pdftoppm). No database.
 *
 *   npm run verify:print-card   (encodes https://qrapp.ge unless NEXT_PUBLIC_APP_URL is set)
 */

// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

process.env.NEXT_PUBLIC_APP_URL ??= "https://qrapp.ge";
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://127.0.0.1:54321";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= "sb_publishable_verify_only_not_a_key";

const tpl = require("../src/lib/online-gift/print-card/template") as typeof import("../src/lib/online-gift/print-card/template");
const pdfLib = require("../src/lib/online-gift/print-card/pdf") as typeof import("../src/lib/online-gift/print-card/pdf");
const copyLib = require("../src/lib/online-gift/print-card/copy") as typeof import("../src/lib/online-gift/print-card/copy");
const asset = require("../src/lib/qr/asset") as typeof import("../src/lib/qr/asset");
const jsQR = (require("jsqr") as { default?: typeof import("jsqr").default }).default ?? (require("jsqr") as typeof import("jsqr").default);
const { generatePublicToken } = require("../src/lib/security/public-token") as typeof import("../src/lib/security/public-token");

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean, detail?: string) {
  if (condition) passed++;
  else failed++;
  console.log(`  ${condition ? "✓" : "✗"} ${name}${detail ? `  (${detail})` : ""}`);
}
const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;

const work = mkdtempSync(path.join(tmpdir(), "print-card-"));
const tokens = Array.from({ length: 3 }, () => generatePublicToken());
const locales = ["ka", "en"] as const;

type Gray = { w: number; h: number; gray: Buffer };
/** Grey raster of the page; crop in mm. */
function raster(pdf: string, dpi: number, cropMm?: { x: number; y: number; w: number; h: number }): Gray {
  const out = path.join(work, `r-${dpi}-${Math.random().toString(36).slice(2)}`);
  const px = (mm: number) => Math.round((mm / 25.4) * dpi);
  const args = ["-gray", "-r", String(dpi), "-singlefile"];
  if (cropMm) args.push("-x", String(px(cropMm.x)), "-y", String(px(cropMm.y)), "-W", String(px(cropMm.w)), "-H", String(px(cropMm.h)));
  execFileSync("pdftoppm", [...args, pdf, out]);
  const buf = readFileSync(`${out}.pgm`);
  const header = buf.toString("latin1", 0, 64).match(/^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/);
  if (!header) throw new Error("bad PGM");
  return { w: Number(header[1]), h: Number(header[2]), gray: buf.subarray(header[0].length) };
}
function decode(img: Gray): string | null {
  const rgba = new Uint8ClampedArray(img.w * img.h * 4);
  for (let i = 0; i < img.w * img.h; i++) {
    const v = img.gray[i]!;
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
    rgba[i * 4 + 3] = 255;
  }
  return jsQR(rgba, img.w, img.h)?.data ?? null;
}
function darkBox(img: Gray, threshold = 128) {
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.gray[y * img.w + x]! < threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  return { minX, minY, maxX, maxY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

async function main() {
  const { CARD, CIRCLE, QR_SIDE_MM, SHEET, A4 } = tpl;
  const url0 = asset.publicQrUrl(tokens[0]!);
  const qr0 = tpl.qrModules(tokens[0]!);
  const total = qr0.modules + asset.QR_QUIET_ZONE_MODULES * 2;
  console.log(`URL ${url0} → ${qr0.modules} modules + quiet zone = ${total}, module ${qr0.cell.toFixed(4)} mm`);

  console.log("geometry (template)");
  check("QR incl. quiet zone = 28 mm", near(qr0.cell * total, QR_SIDE_MM, 1e-9), `${(qr0.cell * total).toFixed(4)} mm`);
  check("quiet zone = 4 modules (QR spec minimum) inside the 28 mm", asset.QR_QUIET_ZONE_MODULES === 4);
  check("module ≥ 0.6 mm", qr0.cell >= 0.6, `${qr0.cell.toFixed(3)} mm`);
  const halfDiag = (QR_SIDE_MM / 2) * Math.SQRT2;
  check("whole 28 mm square (quiet zone too) lies inside the white circle", halfDiag < CIRCLE.r, `corner at ${halfDiag.toFixed(2)} mm, circle r ${CIRCLE.r} mm`);
  check("data area centred on the circle", near(qr0.x + (qr0.modules * qr0.cell) / 2, CIRCLE.cx, 1e-9) && near(qr0.y + (qr0.modules * qr0.cell) / 2, CIRCLE.cy, 1e-9));
  check("circle centred horizontally on the card", CIRCLE.cx === CARD.w / 2);

  console.log("copy");
  for (const l of locales) {
    const c = copyLib.PRINT_CARD_COPY[l];
    check(`${l}: every card line has text`, [c.backTitle, ...c.backBody, ...c.frontLines, c.brand, c.site].every((s) => s.trim().length > 0));
  }
  const kaUpper = copyLib.PRINT_CARD_COPY.ka.backTitle.toUpperCase();
  check("Georgian card text becomes Mtavruli (U+1C90–U+1CBF)", [...kaUpper.replace(/\s/g, "")].every((ch) => ch.codePointAt(0)! >= 0x1c90 && ch.codePointAt(0)! <= 0x1cbf), kaUpper);
  check("printCardLocale: en → en, anything else → ka", copyLib.printCardLocale("en") === "en" && copyLib.printCardLocale("ka") === "ka" && copyLib.printCardLocale("fr") === "ka" && copyLib.printCardLocale(null) === "ka");

  console.log("SVG");
  for (const l of locales) {
    const back = tpl.renderFaceSvg("back", l, tokens[0]!, `b-${l}`, "label");
    const front = tpl.renderFaceSvg("front", l, tokens[0]!, `f-${l}`, "label");
    const sheet = tpl.renderSheetSvg(l, tokens[0]!, "label");
    for (const [name, svg] of [["back", back], ["front", front], ["sheet", sheet]] as const) {
      check(`${l} ${name}: no <text>, font, script, image or external reference`, !/<(text|script|image|foreignObject|style)\b|font-family|href=/i.test(svg));
      check(`${l} ${name}: token never in clear`, !svg.includes(tokens[0]!));
    }
    check(`${l} back: trim size 50 × 90 mm`, back.includes(`viewBox="0 0 50 90" width="50mm" height="90mm"`));
    check(`${l} sheet: real size 210 × ${SHEET.h} mm`, sheet.includes(`viewBox="0 0 210 ${SHEET.h}" width="210mm" height="${SHEET.h}mm"`));
    const ids = [...sheet.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    check(`${l} sheet: gradient/clip ids unique`, ids.length > 0 && new Set(ids).size === ids.length, `${ids.length} ids`);
    check(`${l}: QR side and artwork side differ`, back !== front);
  }
  const backKa = tpl.renderFaceSvg("back", "ka", tokens[0]!, "x", "label");
  const backEn = tpl.renderFaceSvg("back", "en", tokens[0]!, "x", "label");
  const qrPath = tpl.qrModules(tokens[0]!).prim;
  check("ka and en QR sides differ (text layer)", backKa !== backEn);
  check("ka and en QR sides carry the identical QR", qrPath.k === "path" && backKa.includes(qrPath.d) && backEn.includes(qrPath.d));
  const frontKa = tpl.renderFaceSvg("front", "ka", tokens[0]!, "x", "label");
  check("artwork side is the same for every token (no code on it)", frontKa === tpl.renderFaceSvg("front", "ka", tokens[1]!, "x", "label"));

  for (const l of locales) {
    console.log(`PDF ${l}`);
    for (const [i, token] of tokens.entries()) {
      const url = asset.publicQrUrl(token);
      const buf = await pdfLib.renderPrintCardPdf(token, l);
      const pdf = path.join(work, `card-${l}-${i}.pdf`);
      writeFileSync(pdf, buf);
      if (i === 0) {
        const info = execFileSync("pdfinfo", [pdf]).toString();
        const size = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info);
        const mm = (pt: string) => (Number(pt) * 25.4) / 72;
        check("one A4 page", /Pages:\s+1\b/.test(info) && !!size && near(mm(size[1]!), A4.w, 0.01) && near(mm(size[2]!), A4.h, 0.01), size ? `${mm(size[1]!).toFixed(2)} × ${mm(size[2]!).toFixed(2)} mm` : "?");
        const fonts = execFileSync("pdffonts", [pdf]).toString().trim().split("\n").slice(2);
        check("no fonts embedded (all text outlined)", fonts.length === 0, `${fonts.length} fonts`);
        check("no customer content: token not in the file", !buf.includes(Buffer.from(token)));

        // The QR side sits at (cardX, cardY) on the sheet; the 28 mm square around the circle centre.
        const cx = SHEET.cardX + CIRCLE.cx;
        const cy = SHEET.cardY + CIRCLE.cy;
        const dpi = 1200;
        const img = raster(pdf, dpi, { x: cx - QR_SIDE_MM / 2, y: cy - QR_SIDE_MM / 2, w: QR_SIDE_MM, h: QR_SIDE_MM });
        const box = darkBox(img);
        const pxPerMm = dpi / 25.4;
        const dataMm = qr0.modules * qr0.cell;
        check("data area measures 33 modules wide and high", near(box.w / pxPerMm, dataMm, 0.06) && near(box.h / pxPerMm, dataMm, 0.06), `${(box.w / pxPerMm).toFixed(3)} × ${(box.h / pxPerMm).toFixed(3)} mm, expected ${dataMm.toFixed(3)}`);
        const left = box.minX / pxPerMm;
        const right = (img.w - 1 - box.maxX) / pxPerMm;
        const top = box.minY / pxPerMm;
        const bottom = (img.h - 1 - box.maxY) / pxPerMm;
        const quiet = asset.QR_QUIET_ZONE_MODULES * qr0.cell;
        check("quiet zone ≥ 4 modules on all four sides, pure white", [left, right, top, bottom].every((m) => m >= quiet - 0.06), `${[left, right, top, bottom].map((m) => m.toFixed(2)).join(" / ")} mm, need ${quiet.toFixed(2)}`);
        check("QR centred in the circle (±0.05 mm)", near(left, right, 0.1) && near(top, bottom, 0.1), `Δx ${(left - right).toFixed(3)} Δy ${(top - bottom).toFixed(3)} mm`);
        const square = box.w / box.h;
        check("QR is square, not reshaped", near(square, 1, 0.003), square.toFixed(4));
      }
      for (const dpi of i === 0 ? [600, 300, 200, 150] : [300]) {
        const face = raster(pdf, dpi, { x: SHEET.cardX - CARD.bleed, y: SHEET.cardY - CARD.bleed, w: CARD.w + CARD.bleed, h: CARD.h + CARD.bleed * 2 });
        const got = decode(face);
        check(`token ${i + 1} decodes at ${dpi} dpi from the printed card`, got === url, got ?? "not decoded");
      }
    }
    const page = raster(path.join(work, `card-${l}-0.pdf`), 150);
    check("whole A4 page at 150 dpi decodes (phone seeing the full sheet)", decode(page) === url0);
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  rmSync(work, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  rmSync(work, { recursive: true, force: true });
  process.exit(1);
});
