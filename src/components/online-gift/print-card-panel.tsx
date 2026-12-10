"use client";

import { useEffect, useState } from "react";
import { FilePdf } from "@phosphor-icons/react/dist/csr/FilePdf";
import { ImageSquare } from "@phosphor-icons/react/dist/csr/ImageSquare";
import { Printer } from "@phosphor-icons/react/dist/csr/Printer";
import type { PrintCardLocale } from "@/lib/online-gift/print-card/copy";

/** The card's trim size and the PNG's resolution: 600 dpi → 1181 × 2126 px. */
const PNG_DPI = 600;
const PNG_W = Math.round((50 / 25.4) * PNG_DPI);
const PNG_H = Math.round((90 / 25.4) * PNG_DPI);

type PanelLabels = {
  title: string;
  lead: string;
  langGroup: string;
  langKa: string;
  langEn: string;
  back: string;
  front: string;
  backAlt: string;
  frontAlt: string;
  print: string;
  pdf: string;
  png: string;
  pngError: string;
};

/**
 * The printable card on the delivery screen: both faces as rendered by the
 * card template (server SVG images — not a screenshot of this page), a
 * card-language switch that starts on the site's language, and Print /
 * Download PDF / Download image. The parent keys this by site locale, so
 * switching the site's language re-renders the preview in that language.
 */
export function PrintCardPanel({ base, initialLang, labels }: { base: string; initialLang: PrintCardLocale; labels: PanelLabels }) {
  const [lang, setLang] = useState<PrintCardLocale>(initialLang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const backSrc = `${base}/card/face?lang=${lang}&side=back`;
  const frontSrc = `${base}/card/face?lang=${lang}&side=front`;

  async function downloadPng() {
    setBusy(true);
    setError(false);
    try {
      // The QR side, drawn from the same vector SVG at 600 dpi (text is outlined, so no font is needed).
      const img = new Image();
      img.decoding = "async";
      img.src = backSrc;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = PNG_W;
      canvas.height = PNG_H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.drawImage(img, 0, 0, PNG_W, PNG_H);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("no blob");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `qr-starr-card-${lang}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pc-panel" aria-labelledby="pc-title" data-testid="print-card-panel" data-lang={lang}>
      <div className="pc-panel__head">
        <div>
          <h2 id="pc-title" className="pc-panel__title">
            {labels.title}
          </h2>
          <p className="pc-panel__lead">{labels.lead}</p>
        </div>
        <div className="pc-lang" role="group" aria-label={labels.langGroup}>
          {(["ka", "en"] as const).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} lang={l} data-testid={`print-card-lang-${l}`}>
              {l === "ka" ? labels.langKa : labels.langEn}
            </button>
          ))}
        </div>
      </div>

      <div className="pc-stage" data-testid="print-card-preview">
        <figure className="pc-face">
          {/* eslint-disable-next-line @next/next/no-img-element -- a private, uncached SVG render of this gift's card; nothing for next/image to optimise */}
          <img src={backSrc} alt={labels.backAlt} width={500} height={900} data-testid="print-card-back" />
          <figcaption>{labels.back}</figcaption>
        </figure>
        <figure className="pc-face">
          {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
          <img src={frontSrc} alt={labels.frontAlt} width={500} height={900} data-testid="print-card-front" />
          <figcaption>{labels.front}</figcaption>
        </figure>
      </div>

      <div className="pc-actions">
        <a className="og-btn og-btn--primary" href={`${base}/print?lang=${lang}`} data-testid="print-card-print">
          <Printer size={18} aria-hidden />
          {labels.print}
        </a>
        <a className="og-btn og-btn--outline" href={`${base}/card?lang=${lang}`} download data-testid="print-card-pdf">
          <FilePdf size={18} aria-hidden />
          {labels.pdf}
        </a>
        <button type="button" className="og-btn og-btn--outline" onClick={downloadPng} disabled={busy} aria-busy={busy} data-testid="print-card-png">
          <ImageSquare size={18} aria-hidden />
          {labels.png}
        </button>
      </div>
      {error && (
        <p className="pc-error" role="alert">
          {labels.pngError}
        </p>
      )}
    </section>
  );
}

/** The print view's on-screen bar: Print and Back. Opens the print dialog once, right after the sheet has drawn. */
export function PrintSheetActions({ backHref, labels }: { backHref: string; labels: { print: string; back: string; hint: string } }) {
  useEffect(() => {
    const id = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="pc-print__bar">
      <p>{labels.hint}</p>
      <div>
        <a href={backHref} data-testid="print-card-back-link">
          {labels.back}
        </a>
        <button type="button" onClick={() => window.print()} data-testid="print-card-print-now">
          {labels.print}
        </button>
      </div>
    </div>
  );
}
