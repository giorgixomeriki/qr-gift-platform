import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Tx } from "@/db/client";
import { orders, partnerLedgerEntries } from "@/db/schema";
import { getPartnerInventorySummary } from "./inventory";

export type PartnerMetrics = {
  qrIssued: number;
  qrAvailable: number;
  qrDraft: number;
  qrActive: number;
  qrBlocked: number;
  qrDistributed: number;
  /** Distinct cards scanned at least once (not scan events). */
  qrScanned: number;
  batchCount: number;
  successfulSales: number;
  /** Sum of gross amounts of still-PAID orders (refunded sales excluded). */
  grossSalesMinor: number;
  commissionEarnedMinor: number;
  /** Commission clawed back by refunds (COMMISSION_REVERSAL), as a positive number. */
  commissionReversedMinor: number;
  commissionPaidMinor: number;
  commissionUnpaidMinor: number;
  currency: string;
};

/**
 * Every figure here is a live aggregate over rows RLS already scopes to this
 * partner (the caller runs this inside withPartnerContext) — never a
 * client-supplied filter, never fabricated/placeholder data (Phase 1 §"no
 * fake data").
 */
export async function getPartnerMetrics(tx: Tx, partnerId: string): Promise<PartnerMetrics> {
  // Card counts come from the one shared definition (also on the admin's
  // page for this partner), so the two screens can't disagree.
  const inventory = await getPartnerInventorySummary(tx, partnerId);

  const [salesRow] = await tx
    .select({
      count: sql<number>`count(*)::int`,
      gross: sql<number>`coalesce(sum(${orders.grossAmountMinor}), 0)::int`,
    })
    .from(orders)
    // Partner figures are GEL (physical cards are GEL only, migrations/0042); a
    // sum never mixes currencies. Online USD/EUR sales (house partner) are
    // reported per currency on the admin dashboard.
    .where(and(eq(orders.partnerId, partnerId), eq(orders.status, "PAID"), eq(orders.currency, "GEL")));

  // Sign convention (see schema/partner-ledger.ts): COMMISSION_EARNED positive,
  // COMMISSION_REVERSAL and PAYOUT negative. Unpaid balance is a plain SUM(amount_minor) — NOT
  // filtered by payout_id IS NULL, since partner_ledger_entries has no
  // UPDATE RLS policy at all (append-only, by design), so nothing can ever
  // retroactively mark an earning row's payout_id — see
  // lib/payments/payouts.ts's getPartnerUnpaidBalance doc comment for the
  // full explanation (this is the same figure, computed inline here since
  // this function is scoped to a caller-provided partner tx already).
  const [ledgerRow] = await tx
    .select({
      earned: sql<number>`coalesce(sum(${partnerLedgerEntries.amountMinor}) filter (where ${partnerLedgerEntries.type} = 'COMMISSION_EARNED'), 0)::int`,
      reversed: sql<number>`coalesce(-sum(${partnerLedgerEntries.amountMinor}) filter (where ${partnerLedgerEntries.type} = 'COMMISSION_REVERSAL'), 0)::int`,
      paidOut: sql<number>`coalesce(-sum(${partnerLedgerEntries.amountMinor}) filter (where ${partnerLedgerEntries.type} = 'PAYOUT'), 0)::int`,
      unpaid: sql<number>`coalesce(sum(${partnerLedgerEntries.amountMinor}), 0)::int`,
      currency: sql<string | null>`min(${partnerLedgerEntries.currency})`,
    })
    .from(partnerLedgerEntries)
    .where(and(eq(partnerLedgerEntries.partnerId, partnerId), eq(partnerLedgerEntries.currency, "GEL")));

  return {
    qrIssued: inventory.issued,
    qrAvailable: inventory.available,
    qrDraft: inventory.draft,
    qrActive: inventory.active,
    qrBlocked: inventory.blocked,
    qrDistributed: inventory.distributed,
    qrScanned: inventory.scannedCards,
    batchCount: inventory.batchCount,
    successfulSales: salesRow?.count ?? 0,
    grossSalesMinor: salesRow?.gross ?? 0,
    commissionEarnedMinor: ledgerRow?.earned ?? 0,
    commissionReversedMinor: ledgerRow?.reversed ?? 0,
    commissionPaidMinor: ledgerRow?.paidOut ?? 0,
    commissionUnpaidMinor: ledgerRow?.unpaid ?? 0,
    currency: "GEL",
  };
}
