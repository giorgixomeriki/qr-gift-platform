/**
 * The text layer of the printable "Your star" card — the only part of the
 * template that changes with the language. Artwork, colours, the circle and
 * the QR are shared by both versions (template.ts).
 *
 * Card faces use capitals, as in the approved design: Georgian is set in
 * Mtavruli (String#toUpperCase maps Mkhedruli to it), English in Latin caps.
 * The brand line and the address keep their own spelling.
 */
export type PrintCardLocale = "ka" | "en";

export function printCardLocale(value: string | null | undefined): PrintCardLocale {
  return value === "en" ? "en" : "ka";
}

export type PrintCardCopy = {
  /** QR side: the line above the circle. */
  backTitle: string;
  /** QR side: two lines under the circle. */
  backBody: [string, string];
  /** Artwork side: two lines under the constellation. */
  frontLines: [string, string];
  brand: string;
  site: string;
  /** The print sheet around the card (PDF page and print view), never on the card itself. */
  sheetTitle: string;
  sheetSteps: string[];
  sheetSpec: string;
  /** PDF document title. */
  docTitle: string;
};

export const PRINT_CARD_COPY: Record<PrintCardLocale, PrintCardCopy> = {
  ka: {
    backTitle: "შენი ვარსკვლავი",
    backBody: ["დაასკანერე კოდი —", "ეს წამი შენია"],
    frontLines: ["როცა სიტყვები", "ვარსკვლავებად იქცევა"],
    brand: "QR Starr",
    site: "qrapp.ge",
    sheetTitle: "შენი დასაბეჭდი ბარათი",
    sheetSteps: [
      "1. დაბეჭდე 100%-ზე („რეალური ზომა“) — არა „გვერდზე მორგებით“.",
      "2. ამოჭერი კუთხის ნიშნულების მიხედვით.",
      "3. შუა ხაზზე გადაკეცე — ნახატი გარეთ დარჩება.",
      "4. საჩუქრამდე კოდი ტელეფონით შეამოწმე.",
    ],
    sheetSpec: "ბარათი 50 × 90 მმ · QR კოდი 28 × 28 მმ",
    docTitle: "QR Starr — დასაბეჭდი ბარათი",
  },
  en: {
    backTitle: "Your star",
    backBody: ["Scan the code —", "this moment is yours"],
    frontLines: ["When words", "turn into stars"],
    brand: "QR Starr",
    site: "qrapp.ge",
    sheetTitle: "Your printable card",
    sheetSteps: [
      "1. Print at 100% (“Actual size”), not “Fit to page”.",
      "2. Cut along the corner marks.",
      "3. Fold along the middle line, artwork facing out.",
      "4. Scan the code with your phone before you give the gift.",
    ],
    sheetSpec: "Card 50 × 90 mm · QR code 28 × 28 mm",
    docTitle: "QR Starr — printable card",
  },
};
