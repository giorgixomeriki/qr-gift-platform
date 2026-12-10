import "server-only";
import { deflateRawSync, deflateSync } from "node:zlib";
import PDFDocument from "pdfkit";
import { generateQrMatrix, QR_QUIET_ZONE_MODULES } from "@/lib/qr/asset";

/**
 * Print-ready QR export for professional printing (Admin only).
 *
 * The printed square is EXACTLY 28 mm × 28 mm and that square already holds
 * the quiet zone: 4 light modules (the QR spec minimum, lib/qr/asset.ts) on
 * every side. So the module pitch is 28 mm / (matrix + 8) — for the live
 * https://qrapp.ge/g/<24-char token> URL that is version 4 (33 modules) →
 * 41 modules → 0.683 mm per module.
 *
 * Nothing here screenshots the UI: the PDF draws the module matrix of
 * generateQrMatrix (the same URL, same Q error correction as every other
 * QR asset) as vector squares, and the PNG rasterises that same matrix at an
 * integer number of pixels per module.
 *
 * Only the code is printed: no token, URL, logo or crop marks. The token is
 * in the file name (PNG) or the PDF bookmarks, never on the image.
 */

export const QR_PRINT_SIZE_MM = 28;
export const MM_TO_PT = 72 / 25.4;
/** 28 mm in PDF points (1 pt = 1/72 in): 79.370078… */
export const QR_PRINT_SIZE_PT = QR_PRINT_SIZE_MM * MM_TO_PT;
/** ISO 216 A4, exact (pdfkit's "A4" preset is rounded to 595.28 × 841.89). */
export const A4_PT = { w: 210 * MM_TO_PT, h: 297 * MM_TO_PT } as const;
export const PNG_MIN_DPI = 600;

export type QrPrintPage = "a4" | "exact";
export type QrPrintItem = { publicToken: string };

/** Total modules across the printed square (matrix + quiet zone on both sides). */
export function printModuleCount(publicToken: string): number {
  return generateQrMatrix(publicToken).size + 2 * QR_QUIET_ZONE_MODULES;
}

/** Where the 28 mm square sits on the page, in points, PDF user space (origin top-left in pdfkit). */
export function qrPlacement(page: QrPrintPage) {
  const size = QR_PRINT_SIZE_PT;
  if (page === "exact") return { pageW: size, pageH: size, x: 0, y: 0, size };
  return { pageW: A4_PT.w, pageH: A4_PT.h, x: (A4_PT.w - size) / 2, y: (A4_PT.h - size) / 2, size };
}

// Process black/white for press: K-only black (no rich black, so no CMY
// registration fringe on small modules) on unprinted paper.
const PRESS_BLACK: [number, number, number, number] = [0, 0, 0, 100];
const PAPER_WHITE: [number, number, number, number] = [0, 0, 0, 0];

/**
 * One QR per page, in the given order. Page N is items[N-1]; each page gets a
 * PDF bookmark (outline entry) "N · TOKEN" so the file maps back to tokens
 * without anything printed on the sheet.
 */
export async function buildQrPrintPdf(items: QrPrintItem[], options: { page: QrPrintPage; title: string }): Promise<Buffer> {
  const place = qrPlacement(options.page);
  const doc = new PDFDocument({
    size: [place.pageW, place.pageH],
    margin: 0,
    autoFirstPage: false,
    info: { Title: options.title, Creator: "QR STARR Admin", Producer: "QR STARR print export" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  items.forEach((item, index) => {
    doc.addPage({ size: [place.pageW, place.pageH], margin: 0 });
    doc.outline.addItem(`${index + 1} · ${item.publicToken}`);
    drawQr(doc, item.publicToken, place.x, place.y, place.size);
  });
  doc.end();
  return done;
}

function drawQr(doc: PDFKit.PDFDocument, publicToken: string, x: number, y: number, size: number) {
  const matrix = generateQrMatrix(publicToken);
  const total = matrix.size + 2 * QR_QUIET_ZONE_MODULES;
  const m = size / total;

  // The full 28 mm square, quiet zone included, as explicit paper white.
  doc.rect(x, y, size, size).fill(PAPER_WHITE);

  // Dark modules as one filled path; horizontal runs merged so neighbouring
  // modules share no internal edges (no hairline seams when rasterised).
  for (let row = 0; row < matrix.size; row++) {
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < matrix.size && matrix.isDark(row, col)) col++;
      doc.rect(x + (start + QR_QUIET_ZONE_MODULES) * m, y + (row + QR_QUIET_ZONE_MODULES) * m, (col - start) * m, m);
    }
  }
  doc.fill(PRESS_BLACK);
}

/**
 * PNG pixel geometry: an integer number of pixels per module (sharp edges,
 * every module the same width), at least PNG_MIN_DPI over 28 mm, and a whole
 * number of pixels per metre in the pHYs chunk so the declared physical size
 * is exactly 28 mm. pixels-per-metre = px / 0.028 = px·250/7, an integer
 * exactly when 7 divides px.
 */
export function pngGeometry(totalModules: number) {
  const minPx = Math.ceil((PNG_MIN_DPI * QR_PRINT_SIZE_MM) / 25.4);
  let scale = Math.ceil(minPx / totalModules);
  while ((totalModules * scale) % 7 !== 0) scale++;
  const px = totalModules * scale;
  const pixelsPerMetre = (px * 250) / 7;
  return { scale, px, pixelsPerMetre, dpi: (pixelsPerMetre * 254) / 10000 };
}

/**
 * A 1-bit black/white PNG (no anti-aliasing, no grey) drawn from the same
 * module matrix as the PDF, at `scale` pixels per module, with the 4-module
 * quiet zone and a pHYs chunk that declares the physical size: 28 mm exactly.
 */
export async function buildQrPrintPng(publicToken: string): Promise<{ png: Buffer; px: number; dpi: number }> {
  const matrix = generateQrMatrix(publicToken);
  const total = matrix.size + 2 * QR_QUIET_ZONE_MODULES;
  const { scale, px, pixelsPerMetre, dpi } = pngGeometry(total);

  // Scanlines: filter byte 0 + px bits (1 = white, 0 = black for greyscale bit depth 1).
  const rowBytes = Math.ceil(px / 8);
  const raw = Buffer.alloc((rowBytes + 1) * px);
  for (let moduleRow = 0; moduleRow < total; moduleRow++) {
    const line = Buffer.alloc(rowBytes, 0xff);
    const qrRow = moduleRow - QR_QUIET_ZONE_MODULES;
    for (let moduleCol = 0; moduleCol < total; moduleCol++) {
      const qrCol = moduleCol - QR_QUIET_ZONE_MODULES;
      const dark = qrRow >= 0 && qrRow < matrix.size && qrCol >= 0 && qrCol < matrix.size && matrix.isDark(qrRow, qrCol);
      if (!dark) continue;
      for (let x = moduleCol * scale; x < (moduleCol + 1) * scale; x++) line[x >> 3]! &= ~(0x80 >> (x & 7));
    }
    for (let y = moduleRow * scale; y < (moduleRow + 1) * scale; y++) line.copy(raw, y * (rowBytes + 1) + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(px, 0);
  ihdr.writeUInt32BE(px, 4);
  ihdr.writeUInt8(1, 8); // bit depth 1
  ihdr.writeUInt8(0, 9); // greyscale
  const phys = Buffer.alloc(9);
  phys.writeUInt32BE(pixelsPerMetre, 0);
  phys.writeUInt32BE(pixelsPerMetre, 4);
  phys.writeUInt8(1, 8); // unit: metre
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("pHYs", phys),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  return { png, px, dpi };
}

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * ZIP of print PNGs in export order: NNNN_TOKEN.png, plus manifest.csv
 * (order, token, file, pixels, dpi, mm). Built in-process (deflate per
 * entry, no new dependency).
 */
export async function buildQrPngZip(items: QrPrintItem[]): Promise<Buffer> {
  const width = Math.max(4, String(items.length).length);
  const entries: { name: string; data: Buffer }[] = [];
  const manifest = ["order,public_token,file,pixels,dpi,size_mm"];
  for (const [index, item] of items.entries()) {
    const { png, px, dpi } = await buildQrPrintPng(item.publicToken);
    const name = `${String(index + 1).padStart(width, "0")}_${item.publicToken}.png`;
    entries.push({ name, data: png });
    manifest.push(`${index + 1},${item.publicToken},${name},${px}x${px},${dpi.toFixed(2)},${QR_PRINT_SIZE_MM}x${QR_PRINT_SIZE_MM}`);
  }
  entries.push({ name: "manifest.csv", data: Buffer.from(`${manifest.join("\r\n")}\r\n`, "utf8") });
  return zip(entries);
}

export function zip(entries: { name: string; data: Buffer }[]): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  // Fixed DOS date 1980-01-01 00:00: deterministic archives.
  const dosTime = 0;
  const dosDate = (0 << 9) | (1 << 5) | 1;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const compressed = deflateRawSync(entry.data);
    const crc = crc32(entry.data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6); // UTF-8 names
    header.writeUInt16LE(8, 8); // deflate
    header.writeUInt16LE(dosTime, 10);
    header.writeUInt16LE(dosDate, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(entry.data.length, 22);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(0, 28);
    local.push(header, name, compressed);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(8, 10);
    dir.writeUInt16LE(dosTime, 12);
    dir.writeUInt16LE(dosDate, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(compressed.length, 20);
    dir.writeUInt32LE(entry.data.length, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, name);
    offset += header.length + name.length + compressed.length;
  }
  const centralSize = central.reduce((sum, b) => sum + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}

/**
 * "<batch-label>_<YYYYMMDD-HHMM>Z_<n>qr[_exact28mm].<ext>". Unicode letters
 * (Georgian labels) are kept for the UTF-8 filename*; the ASCII fallback
 * uses the batch id prefix instead.
 */
export function exportFileNames(input: { batchLabel: string; batchId: string; count: number; page: QrPrintPage; ext: "pdf" | "zip"; now: Date }) {
  const iso = input.now.toISOString();
  const stamp = `${iso.slice(0, 10).replaceAll("-", "")}-${iso.slice(11, 16).replace(":", "")}Z`;
  const suffix = `${stamp}_${input.count}qr${input.page === "exact" ? "_exact28mm" : ""}.${input.ext}`;
  const label = input.batchLabel.normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "batch";
  const ascii = `qr-batch-${input.batchId.slice(0, 8)}_${suffix}`;
  return { utf8: `${label}_${suffix}`, ascii };
}

export function contentDisposition(names: { utf8: string; ascii: string }): string {
  return `attachment; filename="${names.ascii}"; filename*=UTF-8''${encodeURIComponent(names.utf8)}`;
}
