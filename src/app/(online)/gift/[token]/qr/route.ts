import { generateQrPng, generateQrSvg } from "@/lib/qr/asset";
import { authorizeDownload, downloadHeaders } from "@/lib/online-gift/download";

export const dynamic = "force-dynamic";

/** The gift's QR: ?format=png (2048 px) or ?format=svg. Same URL, same Q-level code as the printable card. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auth = await authorizeDownload(token);
  if (!auth.ok) return auth.response;

  const format = new URL(request.url).searchParams.get("format");
  if (format === "svg") {
    return new Response(await generateQrSvg(auth.publicToken), { headers: downloadHeaders("image/svg+xml; charset=utf-8", "qr-starr-gift.svg") });
  }
  const png = await generateQrPng(auth.publicToken, 2048);
  return new Response(new Uint8Array(png), { headers: downloadHeaders("image/png", "qr-starr-gift.png") });
}
