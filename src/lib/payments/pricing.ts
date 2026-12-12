import { and, eq, isNull, or, sql } from "drizzle-orm";
import { prices } from "@/db/schema";
import type { Tx } from "@/db/client";

// Re-exported so existing server callers keep one import site; the definition
// (and its rounding rule) lives in the client-safe module.
export { splitCommission } from "./split";

/**
 * Server-authoritative pricing resolution (Phase 0.5 §6). The client may
 * display a price but never dictates it — this is the only place a checkout
 * amount is decided, and its result is snapshotted into the order, never
 * re-derived from live prices afterward.
 */
export async function resolveActivePrice(tx: Tx, productId: string, partnerId: string, currency = "GEL") {
  // A partner-specific override (partner_id = this partner) wins over the
  // platform default (partner_id IS NULL) when both exist. Always within ONE
  // currency (migrations/0042): GEL for every physical card; USD/EUR rows
  // exist only for the direct-online house partner, so a non-GEL request for
  // anyone else finds no row and fails instead of borrowing another price.
  const rows = await tx
    .select()
    .from(prices)
    .where(
      and(
        eq(prices.productId, productId),
        eq(prices.active, true),
        eq(prices.currency, currency),
        or(eq(prices.partnerId, partnerId), isNull(prices.partnerId)),
      ),
    )
    .orderBy(sql`${prices.partnerId} is null`) // false (partner-specific) sorts before true (platform default)
    .limit(1);

  const price = rows[0];
  if (!price) {
    throw new Error(`No active ${currency} price found for product ${productId} (partner ${partnerId})`);
  }
  return price;
}

/**
 * Reads via the SECURITY DEFINER app_partner_commission_rate_bps() function
 * (migrations/0004_checkout_helpers.sql) rather than selecting from
 * `partners` directly — that table isn't publicly readable, and an
 * unauthenticated checkout request has no partner/admin RLS context.
 */
export async function getPartnerCommissionRateBps(tx: Tx, partnerId: string): Promise<number> {
  const [row] = await tx.execute<{ app_partner_commission_rate_bps: number | null }>(
    sql`select app_partner_commission_rate_bps(${partnerId}::uuid)`,
  );
  if (!row || row.app_partner_commission_rate_bps === null) {
    throw new Error(`Partner ${partnerId} not found`);
  }
  return row.app_partner_commission_rate_bps;
}
