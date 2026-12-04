import "server-only";
import { and, eq, isNull } from "drizzle-orm";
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
 */
export async function getOnlineDisplayPrice(): Promise<{ amountMinor: number; currency: string } | null> {
  try {
    return await withPublicContext(async (tx) => {
      const [row] = await tx
        .select({ amountMinor: prices.amountMinor, currency: prices.currency })
        .from(prices)
        .innerJoin(products, eq(products.id, prices.productId))
        .where(and(eq(products.key, DEFAULT_PRODUCT_KEY), isNull(prices.partnerId), eq(prices.active, true)))
        .limit(1);
      return row ?? null;
    });
  } catch {
    return null;
  }
}
