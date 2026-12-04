import { renderGiftCardPdf } from "@/lib/online-gift/card-pdf";
import { authorizeDownload, downloadHeaders } from "@/lib/online-gift/download";

export const dynamic = "force-dynamic";

/** The printable A5 gift card as PDF: ?lang=ka (default) or ?lang=en. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auth = await authorizeDownload(token);
  if (!auth.ok) return auth.response;

  const lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "ka";
  const pdf = await renderGiftCardPdf(auth.publicToken, lang);
  return new Response(new Uint8Array(pdf), { headers: downloadHeaders("application/pdf", `qr-starr-gift-card-${lang}.pdf`) });
}
