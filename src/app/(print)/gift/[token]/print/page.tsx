import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { loadOnlineDelivery } from "@/lib/online-gift/delivery";
import { PRINT_CARD_COPY, printCardLocale } from "@/lib/online-gift/print-card/copy";
import { renderSheetSvg } from "@/lib/online-gift/print-card/template";
import { PrintSheetActions } from "@/components/online-gift/print-card-panel";
import { SetHtmlLang } from "@/components/print/set-html-lang";
import "@/components/online-gift/print-card.css";

/**
 * The print view of a direct online gift's card (/gift/{token}/print):
 * the very sheet the PDF holds — fold-over card, crop marks, steps — as one
 * vector SVG at real size (210 × 172 mm), with nothing else on the printed
 * page. Opens the browser's print dialog by itself; Print and Back stay on
 * screen only. Same gate as the delivery screen (sender cookie + ACTIVE).
 *
 * Its own route group: only the root layout (no site header/footer), so the
 * print output is the sheet alone.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onlineGift.delivery");
  return { title: { absolute: t("printMetaTitle") }, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function OnlineGiftPrintPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> }) {
  const [{ token }, { lang }] = await Promise.all([params, searchParams]);
  const delivery = await loadOnlineDelivery(token);
  if (delivery.kind !== "ready") notFound();

  const t = await getTranslations("onlineGift.delivery");
  const cardLang = printCardLocale(lang ?? (await getLocale()));
  const sheet = renderSheetSvg(cardLang, delivery.publicToken, PRINT_CARD_COPY[cardLang].docTitle);

  return (
    <div className="pc-print" data-testid="print-card-sheet-page" data-lang={cardLang}>
      <SetHtmlLang lang={cardLang} />
      <PrintSheetActions backHref={`/gift/${delivery.publicToken}`} labels={{ print: t("cardPrint"), back: t("printBack"), hint: t("printHint") }} />
      {/* Server-rendered from the template: outlined text, QR modules from the gift's own URL — no user input in it. */}
      <div className="pc-print__sheet" data-testid="print-card-sheet" dangerouslySetInnerHTML={{ __html: sheet }} />
    </div>
  );
}
