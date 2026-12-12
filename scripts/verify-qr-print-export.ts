import Module from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";

/**
 * Print-ready QR export (lib/qr/print-export.ts): measures the real files.
 *   - PDF page sizes from pdfinfo; the 28 mm square from the content stream;
 *     module extent from a poppler raster at 2400 dpi (±1 px = ±0.011 mm)
 *   - every page decodes (jsQR) to its own token's URL, in order, at 600/300/200 dpi
 *   - PNG: integer px per module, quiet zone, pHYs = exactly 28 mm, ≥600 dpi, decodes
 *   - ZIP: unzip -t clean, entry order, manifest mapping
 * Needs poppler (pdfinfo, pdftoppm) and unzip. No database.
 *
 *   npm run verify:qr-print-export   (encodes https://qrapp.ge unless NEXT_PUBLIC_APP_URL is set)
 */

// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

// No database: only lib/env.public's shape checks need satisfying. The encoded
// origin is the production one unless the caller overrides it.
process.env.NEXT_PUBLIC_APP_URL ??= "https://qrapp.ge";
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://127.0.0.1:54321";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= "sb_publishable_verify_only_not_a_key";

const lib = require("../src/lib/qr/print-export") as typeof import("../src/lib/qr/print-export");
const asset = require("../src/lib/qr/asset") as typeof import("../src/lib/qr/asset");
const jsQR = (require("jsqr") as { default?: typeof import("jsqr").default }).default ?? (require("jsqr") as typeof import("jsqr").default);
const { PNG } = require("pngjs") as { PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } } };
const { generatePublicToken } = require("../src/lib/security/public-token") as typeof import("../src/lib/security/public-token");

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}${detail ? `  (${detail})` : ""}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}${detail ? `  (${detail})` : ""}`);
  }
}
const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;

const work = mkdtempSync(path.join(tmpdir(), "qr-print-export-"));
const tokens = Array.from({ length: 5 }, () => generatePublicToken());

/** Grey raster (PGM P5) of a page region; dpi, crop in px. */
function raster(pdf: string, pageNo: number, dpi: number, crop?: { x: number; y: number; w: number; h: number }) {
  const out = path.join(work, `r-${pageNo}-${dpi}`);
  const args = ["-gray", "-r", String(dpi), "-f", String(pageNo), "-l", String(pageNo), "-singlefile"];
  if (crop) args.push("-x", String(crop.x), "-y", String(crop.y), "-W", String(crop.w), "-H", String(crop.h));
  execFileSync("pdftoppm", [...args, pdf, out]);
  const buf = readFileSync(`${out}.pgm`);
  // P5\n<w> <h>\n<max>\n<data>
  const header = buf.toString("latin1", 0, 64).match(/^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/);
  if (!header) throw new Error("bad PGM");
  const [, w, h] = header.map(Number) as [number, number, number, number];
  const gray = buf.subarray(header[0].length);
  return { w, h, gray };
}

function decodeGray(img: { w: number; h: number; gray: Buffer }): string | null {
  const rgba = new Uint8ClampedArray(img.w * img.h * 4);
  for (let i = 0; i < img.w * img.h; i++) {
    const v = img.gray[i]!;
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
    rgba[i * 4 + 3] = 255;
  }
  // Scanners see the code on a larger sheet: pad with white like the A4 margin.
  return jsQR(rgba, img.w, img.h)?.data ?? null;
}

function darkBox(img: { w: number; h: number; gray: Buffer }) {
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.gray[y * img.w + x]! < 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  return { minX, minY, maxX, maxY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function pdfStreams(pdf: Buffer): string[] {
  const out: string[] = [];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(pdf.toString("latin1")))) {
    const start = m.index + m[0].length;
    const end = pdf.indexOf("endstream", start);
    try {
      out.push(inflateSync(pdf.subarray(start, end)).toString("latin1"));
    } catch {
      out.push(pdf.subarray(start, end).toString("latin1"));
    }
  }
  return out;
}

async function main() {
  const mmPerPt = 25.4 / 72;
  const url0 = asset.publicQrUrl(tokens[0]!);
  const total = lib.printModuleCount(tokens[0]!);
  const moduleMm = lib.QR_PRINT_SIZE_MM / total;
  console.log(`URL ${url0} (${url0.length} chars) → ${total} modules incl. quiet zone, module ${moduleMm.toFixed(4)} mm`);

  console.log("geometry");
  check("28 mm = 79.370079 pt", near(lib.QR_PRINT_SIZE_PT, 79.37007874, 1e-8), lib.QR_PRINT_SIZE_PT.toFixed(6));
  check("quiet zone = 4 modules each side", asset.QR_QUIET_ZONE_MODULES === 4);
  check("module ≥ 0.5 mm (comfortable press + phone scan)", moduleMm >= 0.5, `${moduleMm.toFixed(3)} mm`);
  const a4 = lib.qrPlacement("a4");
  check("A4 placement centred", near(a4.x * 2 + a4.size, a4.pageW, 1e-9) && near(a4.y * 2 + a4.size, a4.pageH, 1e-9), `x=${(a4.x * mmPerPt).toFixed(3)} mm y=${(a4.y * mmPerPt).toFixed(3)} mm`);

  for (const page of ["a4", "exact"] as const) {
    console.log(`PDF ${page}`);
    const pdfBuf = await lib.buildQrPrintPdf(tokens.map((t) => ({ publicToken: t })), { page, title: "verify" });
    const pdf = path.join(work, `export-${page}.pdf`);
    writeFileSync(pdf, pdfBuf);
    const info = execFileSync("pdfinfo", ["-f", "1", "-l", String(tokens.length), "-box", pdf]).toString();
    const pages = Number(/Pages:\s+(\d+)/.exec(info)?.[1]);
    check("one page per QR", pages === tokens.length, `${pages} pages`);
    const sizes = [...info.matchAll(/Page\s+\d+\s+size:\s+([\d.]+) x ([\d.]+) pts/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const want = page === "a4" ? [210, 297] : [28, 28];
    check(
      `every page ${want[0]} × ${want[1]} mm`,
      sizes.length === tokens.length && sizes.every(([w, h]) => near(w! * mmPerPt, want[0]!, 0.01) && near(h! * mmPerPt, want[1]!, 0.01)),
      sizes[0] ? `${(sizes[0][0]! * mmPerPt).toFixed(3)} × ${(sizes[0][1]! * mmPerPt).toFixed(3)} mm` : "none",
    );
    const mediaBox = /MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/.exec(pdfBuf.toString("latin1"));
    check("MediaBox exact (raw object)", !!mediaBox && near(Number(mediaBox[1]) * mmPerPt, want[0]!, 1e-4) && near(Number(mediaBox[2]) * mmPerPt, want[1]!, 1e-4), mediaBox?.slice(1).join(" × ") + " pt");

    // The first rect on each page is the 28 mm quiet-zone square.
    const contents = pdfStreams(pdfBuf).filter((s) => / re\b/.test(s));
    const squares = contents.map((s) => /([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re/.exec(s)).filter(Boolean) as RegExpExecArray[];
    check(
      "white square exactly 28.000 × 28.000 mm on every page (quiet zone inside)",
      squares.length === tokens.length && squares.every((m) => near(Number(m[3]) * mmPerPt, 28, 1e-4) && near(Math.abs(Number(m[4])) * mmPerPt, 28, 1e-4)),
      squares[0] ? `${(Number(squares[0][3]) * mmPerPt).toFixed(5)} mm` : "",
    );
    check("square position = centred", squares.every((m) => near(Number(m[1]), page === "a4" ? a4.x : 0, 1e-3)), squares[0] ? `x=${squares[0][1]} pt` : "");
    check("K-only press black modules (CMYK 0/0/0/100) on 0/0/0/0 paper", contents.every((s) => /\/DeviceCMYK cs\s+0 0 0 1 scn\s+f/.test(s) && /\/DeviceCMYK cs\s+0 0 0 0 scn\s+f/.test(s)));

    // Raster at 2400 dpi around the square: dark-module extent must be (total-8) modules, offset 4 modules.
    const dpi = 2400;
    const pxPerMm = dpi / 25.4;
    const origin = page === "a4" ? { x: a4.x * mmPerPt, y: a4.y * mmPerPt } : { x: 0, y: 0 };
    const pad = page === "a4" ? 2 : 0; // mm of page around the square
    const crop = { x: Math.round((origin.x - pad) * pxPerMm), y: Math.round((origin.y - pad) * pxPerMm), w: Math.round((28 + 2 * pad) * pxPerMm), h: Math.round((28 + 2 * pad) * pxPerMm) };
    const hi = raster(pdf, 1, dpi, crop);
    const box = darkBox(hi);
    const darkMm = (total - 8) * moduleMm;
    check(
      "dark modules span (N−8)·module, ±1 px @2400 dpi",
      near(box.w / pxPerMm, darkMm, 1.5 / pxPerMm) && near(box.h / pxPerMm, darkMm, 1.5 / pxPerMm),
      `${(box.w / pxPerMm).toFixed(3)} × ${(box.h / pxPerMm).toFixed(3)} mm, want ${darkMm.toFixed(3)}`,
    );
    const quietMm = box.minX / pxPerMm - pad; // from the square's edge
    check("quiet zone = 4 modules (left/top)", near(box.minX / pxPerMm - pad, 4 * moduleMm, 1.5 / pxPerMm) && near(box.minY / pxPerMm - pad, 4 * moduleMm, 1.5 / pxPerMm), `${quietMm.toFixed(3)} mm, want ${(4 * moduleMm).toFixed(3)}`);

    // Scan every page, in order, at print-ish and degraded resolutions.
    for (const scanDpi of [600, 300, 200]) {
      const ppm = scanDpi / 25.4;
      const c = { x: Math.round((origin.x - pad) * ppm), y: Math.round((origin.y - pad) * ppm), w: Math.round((28 + 2 * pad) * ppm), h: Math.round((28 + 2 * pad) * ppm) };
      const decoded = tokens.map((_, i) => decodeGray(raster(pdf, i + 1, scanDpi, page === "a4" ? c : undefined)));
      check(`decode @${scanDpi} dpi: page N = token N`, decoded.every((d, i) => d === asset.publicQrUrl(tokens[i]!)), decoded.map((d) => (d ? "ok" : "FAIL")).join(" "));
    }
    check("token never printed as text", !contents.some((s) => tokens.some((t) => s.includes(t)) || / Tj\b|TJ\b/.test(s)));
  }

  console.log("PNG");
  const { png, px, dpi } = await lib.buildQrPrintPng(tokens[0]!);
  const img = PNG.sync.read(png);
  const geo = lib.pngGeometry(total);
  check("≥ 600 dpi", dpi >= 600, `${dpi.toFixed(2)} dpi, ${px} px, ${geo.scale} px/module`);
  check("integer px per module, image = total·scale", img.width === total * geo.scale && img.height === img.width);
  const phys = png.indexOf("pHYs");
  const ppmX = png.readUInt32BE(phys + 4);
  const ppmY = png.readUInt32BE(phys + 8);
  check("pHYs → exactly 28.000 mm", ppmX === ppmY && png[phys + 12] === 1 && (img.width / ppmX) * 1000 === 28, `${ppmX} px/m → ${((img.width / ppmX) * 1000).toFixed(6)} mm`);
  const pngGray = { w: img.width, h: img.height, gray: Buffer.from(Array.from({ length: img.width * img.height }, (_, i) => img.data[i * 4]!)) };
  const pngBox = darkBox(pngGray);
  check("PNG quiet zone = 4 modules exactly", pngBox.minX === 4 * geo.scale && pngBox.minY === 4 * geo.scale && img.width - 1 - pngBox.maxX === 4 * geo.scale);
  check("PNG pure black/white only", pngGray.gray.every((v) => v === 0 || v === 255));
  check("PNG decodes to its URL", decodeGray(pngGray) === url0);

  console.log("ZIP");
  const zipBuf = await lib.buildQrPngZip(tokens.map((t) => ({ publicToken: t })));
  const zipPath = path.join(work, "export.zip");
  writeFileSync(zipPath, zipBuf);
  const test = execFileSync("unzip", ["-t", zipPath]).toString();
  check("unzip -t: no errors", /No errors detected/.test(test));
  const listing = execFileSync("unzip", ["-Z1", zipPath]).toString().trim().split("\n");
  const expected = [...tokens.map((t, i) => `${String(i + 1).padStart(4, "0")}_${t}.png`), "manifest.csv"];
  check("entries in export order, token in file name", JSON.stringify(listing) === JSON.stringify(expected), listing.slice(0, 2).join(", "));
  const manifest = execFileSync("unzip", ["-p", zipPath, "manifest.csv"]).toString().trim().split(/\r?\n/);
  check("manifest maps order → token → file", manifest.length === tokens.length + 1 && tokens.every((t, i) => manifest[i + 1]!.startsWith(`${i + 1},${t},${expected[i]}`)));
  const third = execFileSync("unzip", ["-p", zipPath, expected[2]!]);
  const thirdImg = PNG.sync.read(third);
  const thirdGray = { w: thirdImg.width, h: thirdImg.height, gray: Buffer.from(Array.from({ length: thirdImg.width * thirdImg.height }, (_, i) => thirdImg.data[i * 4]!)) };
  check("ZIP file #3 decodes to token #3", decodeGray(thirdGray) === asset.publicQrUrl(tokens[2]!));

  console.log("file names");
  const names = lib.exportFileNames({ batchLabel: "ცენტრალური საწყობი / CNT", batchId: "0f1e2d3c-aaaa-bbbb-cccc-000000000000", count: 200, page: "exact", ext: "pdf", now: new Date("2026-12-10T09:05:00Z") });
  check("UTF-8 name: label + UTC timestamp + count", names.utf8 === "ცენტრალური-საწყობი-CNT_20261210-0905Z_200qr_exact28mm.pdf", names.utf8);
  check("ASCII fallback", names.ascii === "qr-batch-0f1e2d3c_20261210-0905Z_200qr_exact28mm.pdf", names.ascii);
  check("Content-Disposition carries both", lib.contentDisposition(names).includes(`filename="${names.ascii}"`) && lib.contentDisposition(names).includes("filename*=UTF-8''"));

  rmSync(work, { recursive: true, force: true });
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  rmSync(work, { recursive: true, force: true });
  process.exit(1);
});
