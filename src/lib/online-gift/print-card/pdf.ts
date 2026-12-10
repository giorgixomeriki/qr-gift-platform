import "server-only";
import PDFDocument from "pdfkit";
import { PRINT_CARD_COPY, type PrintCardLocale } from "./copy";
import { A4, sheetScene, type Prim } from "./template";

/**
 * The printable card as a one-page A4 PDF: the same shapes as the preview
 * (template.ts), drawn as vectors — QR modules, glyph outlines, artwork — in
 * millimetres. Nothing rasterised, no fonts embedded. Print at 100%.
 */
const PT_PER_MM = 72 / 25.4;

type Doc = PDFKit.PDFDocument;

function draw(doc: Doc, prims: Prim[]) {
  for (const p of prims) {
    switch (p.k) {
      case "rect": {
        if (typeof p.fill === "string") {
          doc.rect(p.x, p.y, p.w, p.h).fill(p.fill);
        } else {
          const g = p.fill;
          const grad = doc.radialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.r);
          for (const [offset, color] of g.stops) grad.stop(offset, color);
          doc.rect(p.x, p.y, p.w, p.h).fill(grad);
        }
        break;
      }
      case "circle": {
        doc.save();
        if (p.opacity !== undefined) doc.opacity(p.opacity);
        if (p.fill) doc.circle(p.cx, p.cy, p.r).fill(p.fill);
        if (p.stroke) {
          if (p.dash) doc.dash(p.dash[0], { space: p.dash[1] });
          doc.lineWidth(p.sw ?? 0.2).circle(p.cx, p.cy, p.r).stroke(p.stroke);
          doc.undash();
        }
        doc.restore();
        break;
      }
      case "ellipse":
        doc.save().translate(p.cx, p.cy).rotate(p.rot).lineWidth(p.sw).ellipse(0, 0, p.rx, p.ry).stroke(p.stroke).restore();
        break;
      case "path": {
        doc.save();
        if (p.opacity !== undefined) doc.opacity(p.opacity);
        if (p.fill) doc.path(p.d).fill(p.fill);
        if (p.stroke) {
          if (p.dash) doc.dash(p.dash[0], { space: p.dash[1] });
          doc.lineWidth(p.sw ?? 0.2).lineCap("round").lineJoin("round").path(p.d).stroke(p.stroke);
          doc.undash();
        }
        doc.restore();
        break;
      }
      case "group":
        doc.save().translate(p.tx, p.ty);
        if (p.clip) doc.rect(p.clip.x, p.clip.y, p.clip.w, p.clip.h).clip();
        draw(doc, p.children);
        doc.restore();
        break;
    }
  }
}

export async function renderPrintCardPdf(publicToken: string, locale: PrintCardLocale): Promise<Buffer> {
  const copy = PRINT_CARD_COPY[locale];
  const doc = new PDFDocument({
    size: [A4.w * PT_PER_MM, A4.h * PT_PER_MM],
    margin: 0,
    info: { Title: copy.docTitle, Author: "QR STARR", Creator: "QR STARR", Producer: "QR STARR" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.save().scale(PT_PER_MM);
  draw(doc, sheetScene(locale, publicToken, "pdf"));
  doc.restore();
  doc.end();
  return done;
}
