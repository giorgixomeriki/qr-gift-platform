import { renderPrintCardPdf } from "@/lib/online-gift/print-card/pdf";
import { printCardLocale } from "@/lib/online-gift/print-card/copy";
import { authorizeDownload, downloadHeaders } from "@/lib/online-gift/download";

export const dynamic = "force-dynamic";

/** The printable "Your star" card as a one-page A4 PDF (fold-over card, crop marks): ?lang=ka (default) or ?lang=en. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auth = await authorizeDownload(token);
  if (!auth.ok) return auth.response;

  const lang = printCardLocale(new URL(request.url).searchParams.get("lang"));
  const pdf = await renderPrintCardPdf(auth.publicToken, lang);
  return new Response(new Uint8Array(pdf), { headers: downloadHeaders("application/pdf", `qr-starr-card-${lang}.pdf`) });
}
