import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { recordAuditLog } from "@/lib/audit";
import { marketplaceOrdersEnabled } from "@/lib/marketplace/flag";
import { getOrderView, MarketplaceError } from "@/lib/marketplace/service";
import { renderGiftCardPdf } from "@/lib/online-gift/card-pdf";
import { downloadHeaders } from "@/lib/online-gift/download";

/**
 * The printable A5 card for an ACTIVATED marketplace greeting (the same
 * impersonal card as an online gift: QR + how to open it, no names, no
 * message). Admin with a second factor only; never before activation — the
 * card is the key to the greeting. Audit logged, never cached.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!marketplaceOrdersEnabled()) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const locale = request.nextUrl.searchParams.get("locale") === "ka" ? "ka" : "en";
  let token: string;
  try {
    token = await requireAdmin(
      async (tx, adminUserId) => {
        const o = await getOrderView(tx, id);
        if (!o.publicToken || !(o.status === "ACTIVATED" || o.status === "FULFILLED" || o.status === "PARTIALLY_REFUNDED")) throw new MarketplaceError("not_ready");
        await recordAuditLog(tx, {
          actorType: "ADMIN",
          actorId: adminUserId,
          action: "MARKETPLACE_CARD_DOWNLOADED",
          targetType: "marketplace_order",
          targetId: o.id,
          metadata: { locale },
        });
        return o.publicToken;
      },
      { financial: true },
    );
  } catch (err) {
    if (err instanceof MarketplaceError)
      return new Response("Not found", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    return new Response("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const pdf = await renderGiftCardPdf(token, locale);
  return new Response(new Uint8Array(pdf), {
    headers: downloadHeaders("application/pdf", `qr-starr-card-${locale}.pdf`),
  });
}
