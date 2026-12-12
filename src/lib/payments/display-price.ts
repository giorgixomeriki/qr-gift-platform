import "server-only";
import { eq } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { products } from "@/db/schema";
import { resolveActivePrice } from "./pricing";
import { pilotPriceOverrideMinor } from "./pilot-price";
import { DEFAULT_PRODUCT_KEY } from "@/lib/greetings/constants";

/**
 * Server-authoritative price for display only (Sender Entry / Preview CTA) —
 * NEVER snapshotted or trusted as a checkout amount; startCheckout
 * (lib/payments/service.ts) re-resolves and snapshots its own price
 * independently. Returns null if no active price exists, so callers can fail
 * safely — never invent or fall back to a hardcoded amount (Phase 2 §14).
 */
export async function getDisplayPrice(
  partnerId: string,
  productId: string,
  currency = "GEL",
): Promise<{ amountMinor: number; currency: string } | null> {
  try {
    return await withPublicContext(async (tx) => {
      const price = await resolveActivePrice(tx, productId, partnerId, currency);
      return { amountMinor: price.amountMinor, currency: price.currency };
    });
  } catch {
    return null;
  }
}

/** Convenience for the Sender Entry / Preview paths, which only ever price the one default product. */
export async function getDefaultProductPrice(
  partnerId: string,
  qrCodeId?: string,
  /** Online gifts only (the caller decides via the QR's channel); physical cards are GEL. */
  currency = "GEL",
): Promise<{ amountMinor: number; currency: string } | null> {
  const [product] = await withPublicContext((tx) => tx.select({ id: products.id }).from(products).where(eq(products.key, DEFAULT_PRODUCT_KEY)).limit(1));
  if (!product) return null;
  // The owner pilot card shows the pilot price (the same rule startCheckout
  // applies, always GEL); every other card shows the configured price.
  const pilotAmountMinor = pilotPriceOverrideMinor(qrCodeId);
  const price = await getDisplayPrice(partnerId, product.id, pilotAmountMinor === null ? currency : "GEL");
  if (price && pilotAmountMinor !== null) return { amountMinor: pilotAmountMinor, currency: price.currency };
  return price;
}

/** Re-exported from the client-safe module so server and client format identically. */
export { formatMinorAmount } from "@/lib/format/money";
