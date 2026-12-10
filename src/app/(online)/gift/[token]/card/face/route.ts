import { printCardLocale, PRINT_CARD_COPY } from "@/lib/online-gift/print-card/copy";
import { renderFaceSvg } from "@/lib/online-gift/print-card/template";
import { authorizeDownload } from "@/lib/online-gift/download";

export const dynamic = "force-dynamic";

/**
 * One face of the printable card as SVG, trim size (50 × 90 mm): the
 * delivery screen's preview images and the source of its PNG download.
 * ?lang=ka|en&side=back (QR side, default) |front. Text is outlined, so the
 * image needs no font; it carries no user input and no script.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auth = await authorizeDownload(token);
  if (!auth.ok) return auth.response;

  const search = new URL(request.url).searchParams;
  const lang = printCardLocale(search.get("lang"));
  const side = search.get("side") === "front" ? "front" : "back";
  const copy = PRINT_CARD_COPY[lang];
  const label = side === "back" ? `${copy.backTitle} — ${copy.backBody.join(" ")}` : copy.frontLines.join(" ");
  const svg = renderFaceSvg(side, lang, auth.publicToken, `card-${side}-${lang}`, label);
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // Sender-only content: never stored by a shared cache.
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      // Opened directly, the image can do nothing but draw itself.
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
