import "server-only";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { prices, products } from "@/db/schema";
import { DEFAULT_PRODUCT_KEY } from "@/lib/greetings/constants";

/**
 * Display only, for the /gift start page: the configured retail price (the
 * platform default row). An online gift is priced at checkout exactly like
 * any card (lib/payments/service.ts resolves and snapshots it; the house
 * partner has no price row of its own unless one is deliberately approved),
 * and the wizard shows the gift's own resolved price. Null on any failure —
 * never a hardcoded amount.
 *
 * USD / EUR (migrations/0042): those rows can exist only for the house
 * partner (database trigger), so the one active non-GEL partner row of the
 * default product IS the online price. GEL stays the platform default row.
 */
export async function getOnlineDisplayPrice(currency = "GEL"): Promise<{ amountMinor: number; currency: string } | null> {
  try {
    return await withPublicContext(async (tx) => {
      const scope = currency === "GEL" ? isNull(prices.partnerId) : isNotNull(prices.partnerId);
      const [row] = await tx
        .select({ amountMinor: prices.amountMinor, currency: prices.currency })
        .from(prices)
        .innerJoin(products, eq(products.id, prices.productId))
        .where(and(eq(products.key, DEFAULT_PRODUCT_KEY), scope, eq(prices.currency, currency), eq(prices.active, true)))
        .limit(1);
      return row ?? null;
    });
  } catch {
    return null;
  }
}
