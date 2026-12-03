import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db/client";
import { auditLogs, greetings, marketplaceOrders, qrCodes, type MarketplaceOrder } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { generatePublicToken } from "@/lib/security/public-token";
import { isUniqueViolation } from "@/lib/payments/service";

/**
 * External marketplace orders (migrations/0034). Every function runs inside
 * an admin transaction (requireAdmin, financial: MFA) — the RLS policies are
 * admin-only and the database trigger enforces the status flow, immutability
 * and who verified what; this module adds input validation, audit history and
 * readable errors. Nothing here touches orders, payments, the ledger or BOG.
 */

export const MARKETPLACES = ["ETSY"] as const;
export const CLOSING_REASONS = ["BUYER_CANCELED", "NOT_PAID", "DUPLICATE", "SELLER_CANCELED", "MARKETPLACE_REFUND", "CHARGEBACK", "GOODWILL"] as const;
export type ClosingReason = (typeof CLOSING_REASONS)[number];

export class MarketplaceError extends Error {
  constructor(
    public readonly code: "invalid" | "duplicate" | "not_found" | "not_verified" | "not_ready" | "no_message" | "closed_channel" | "bad_transition" | "attestation_required",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "MarketplaceError";
  }
}

const digits = z
  .string()
  .trim()
  .regex(/^[0-9]{1,20}$/);

/** What the admin copies from the marketplace receipt. Amount in major units ("12.99"), converted here. */
export const recordOrderSchema = z.object({
  marketplace: z.enum(MARKETPLACES),
  externalOrderId: digits,
  externalTransactionId: digits.optional().or(z.literal("").transform(() => undefined)),
  listingRef: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 ._/-]{1,80}$/),
  productKind: z.enum(["STANDARD", "CUSTOM"]),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/),
  amount: z
    .string()
    .trim()
    .regex(/^[0-9]{1,6}(\.[0-9]{1,2})?$/),
});

export function toMinor(amount: string): number {
  const [whole, frac = ""] = amount.split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

/** pg error → MarketplaceError for the messages the migration raises. */
function translate(err: unknown): never {
  for (let e = err as { message?: string; code?: string; cause?: unknown } | undefined, i = 0; e && i < 4; e = e.cause as typeof e, i++) {
    const m = e.message ?? "";
    if (m.startsWith("marketplace_order_not_found")) throw new MarketplaceError("not_found");
    if (m.startsWith("marketplace_order_not_verified")) throw new MarketplaceError("not_verified");
    if (m.startsWith("marketplace_order_not_ready") || m.startsWith("marketplace_qr_not_draft") || m.startsWith("marketplace_greeting_not_draft")) throw new MarketplaceError("not_ready", m);
    if (m.startsWith("marketplace_greeting_has_no_message")) throw new MarketplaceError("no_message");
    if (m.startsWith("marketplace_channel_closed")) throw new MarketplaceError("closed_channel");
    if (e.code === "23514" || e.code === "42501") throw new MarketplaceError("bad_transition", m);
  }
  throw err;
}

export async function recordOrder(tx: Tx, adminUserId: string, input: z.infer<typeof recordOrderSchema>): Promise<string> {
  const amountMinor = toMinor(input.amount);
  if (amountMinor <= 0) throw new MarketplaceError("invalid", "amount");
  try {
    // A savepoint, so a duplicate leaves the admin transaction usable.
    const id = await tx.transaction(async (sp) => {
      const [row] = await sp
        .insert(marketplaceOrders)
        .values({
          marketplace: input.marketplace,
          externalOrderId: input.externalOrderId,
          externalTransactionId: input.externalTransactionId ?? null,
          listingRef: input.listingRef,
          productKind: input.productKind,
          currency: input.currency,
          grossAmountMinor: amountMinor,
          createdBy: adminUserId,
        })
        .returning({ id: marketplaceOrders.id });
      return row!.id;
    });
    await audit(tx, adminUserId, "MARKETPLACE_ORDER_RECORDED", id, {
      marketplace: input.marketplace,
      externalOrderId: input.externalOrderId,
      amountMinor,
      currency: input.currency,
    });
    return id;
  } catch (err) {
    if (isUniqueViolation(err, "marketplace_orders_external_unique")) throw new MarketplaceError("duplicate");
    translate(err);
  }
}

/** Manual verification: the admin confirms, in the marketplace's own seller panel, that this receipt is paid and the amount matches. */
export async function verifyOrder(tx: Tx, adminUserId: string, id: string, attest: { paid: boolean; amountMatches: boolean }): Promise<void> {
  if (!attest.paid || !attest.amountMatches) throw new MarketplaceError("attestation_required");
  await update(tx, id, {
    status: "VERIFIED",
    verificationMethod: "ADMIN_MANUAL",
    verifiedBy: adminUserId,
    verifiedAt: new Date(),
    verificationEvidence: {
      receipt_paid: true,
      amount_matches: true,
      checked_in: "SELLER_PANEL",
    },
  });
  await audit(tx, adminUserId, "MARKETPLACE_ORDER_VERIFIED", id, {
    method: "ADMIN_MANUAL",
  });
}

/** Mints the order's QR (once) and returns its public token; the caller then starts the greeting. */
export async function createOrderQr(tx: Tx, id: string): Promise<{ publicToken: string; qrCodeId: string; created: boolean }> {
  const existing = await getOrder(tx, id);
  if (existing.qrCodeId) {
    const [qr] = await tx.select({ publicToken: qrCodes.publicToken }).from(qrCodes).where(eq(qrCodes.id, existing.qrCodeId)).limit(1);
    return {
      publicToken: qr!.publicToken,
      qrCodeId: existing.qrCodeId,
      created: false,
    };
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = generatePublicToken();
    try {
      const rows = (await tx.transaction((sp) => sp.execute(sql`select app_create_marketplace_qr(${id}::uuid, ${token}) as id`))) as unknown as { id: string }[];
      return { publicToken: token, qrCodeId: rows[0]!.id, created: true };
    } catch (err) {
      if (isUniqueViolation(err, "qr_codes_public_token_unique")) continue;
      translate(err);
    }
  }
  throw new Error("Could not allocate a marketplace QR token");
}

export async function markPreviewSent(tx: Tx, adminUserId: string, id: string): Promise<void> {
  await update(tx, id, { status: "PREVIEW_SENT" });
  await audit(tx, adminUserId, "MARKETPLACE_PREVIEW_SENT", id);
}

export async function reopenForChanges(tx: Tx, adminUserId: string, id: string): Promise<void> {
  await update(tx, id, { status: "IN_PROGRESS" });
  await audit(tx, adminUserId, "MARKETPLACE_CHANGES_REQUESTED", id);
}

/** Greeting + QR → ACTIVE, only through the database function (it re-checks everything). Idempotent. */
export async function activateOrder(tx: Tx, id: string): Promise<{ activated: boolean }> {
  try {
    const rows = (await tx.transaction((sp) => sp.execute(sql`select app_activate_marketplace_order(${id}::uuid) as activated`))) as unknown as { activated: boolean }[];
    return { activated: rows[0]!.activated };
  } catch (err) {
    translate(err);
  }
}

export async function markFulfilled(tx: Tx, adminUserId: string, id: string): Promise<void> {
  await update(tx, id, { status: "FULFILLED", fulfilledAt: new Date() });
  await audit(tx, adminUserId, "MARKETPLACE_ORDER_FULFILLED", id);
}

/** Before activation only: nothing is activated, the draft stays unreachable. */
export async function cancelOrder(tx: Tx, adminUserId: string, id: string, reason: ClosingReason): Promise<void> {
  await update(tx, id, {
    status: "CANCELED",
    closingReason: reason,
    closedAt: new Date(),
  });
  await audit(tx, adminUserId, "MARKETPLACE_ORDER_CANCELED", id, { reason });
}

/**
 * Mirrors a refund made ON the marketplace (QR STARR moves no money here).
 * Full refund → REFUNDED: an activated greeting is suspended by Refund Model C
 * (app_greeting_refund_suspended, widened in 0034). Partial → stays open.
 */
export async function recordRefund(tx: Tx, adminUserId: string, id: string, input: { amount: string; reason: ClosingReason }): Promise<{ status: "REFUNDED" | "PARTIALLY_REFUNDED" }> {
  if (!/^[0-9]{1,6}(\.[0-9]{1,2})?$/.test(input.amount)) throw new MarketplaceError("invalid", "amount");
  const order = await getOrder(tx, id);
  const minor = toMinor(input.amount);
  const total = order.refundedAmountMinor + minor;
  if (minor <= 0 || total > order.grossAmountMinor) throw new MarketplaceError("invalid", "amount");
  const status = total === order.grossAmountMinor ? "REFUNDED" : "PARTIALLY_REFUNDED";
  await update(tx, id, {
    status,
    refundedAmountMinor: total,
    closingReason: input.reason,
    closedAt: status === "REFUNDED" ? new Date() : null,
  });
  await audit(tx, adminUserId, "MARKETPLACE_ORDER_REFUND_RECORDED", id, {
    amountMinor: minor,
    totalRefundedMinor: total,
    status,
    reason: input.reason,
  });
  return { status };
}

async function update(tx: Tx, id: string, values: Partial<typeof marketplaceOrders.$inferInsert>): Promise<void> {
  try {
    const rows = await tx.transaction((sp) => sp.update(marketplaceOrders).set(values).where(eq(marketplaceOrders.id, id)).returning({ id: marketplaceOrders.id }));
    if (rows.length === 0) throw new MarketplaceError("not_found");
  } catch (err) {
    if (err instanceof MarketplaceError) throw err;
    translate(err);
  }
}

async function audit(tx: Tx, adminUserId: string, action: string, id: string, metadata: Record<string, unknown> = {}) {
  await recordAuditLog(tx, {
    actorType: "ADMIN",
    actorId: adminUserId,
    action,
    targetType: "marketplace_order",
    targetId: id,
    metadata,
  });
}

export async function getOrder(tx: Tx, id: string): Promise<MarketplaceOrder> {
  if (!z.string().uuid().safeParse(id).success) throw new MarketplaceError("not_found");
  const [row] = await tx.select().from(marketplaceOrders).where(eq(marketplaceOrders.id, id)).limit(1);
  if (!row) throw new MarketplaceError("not_found");
  return row;
}

export type MarketplaceOrderView = MarketplaceOrder & {
  publicToken: string | null;
  greetingId: string | null;
  greetingStatus: string | null;
  qrStatus: string | null;
  refundSuspended: boolean;
};

export async function listOrders(tx: Tx, limit = 100): Promise<MarketplaceOrderView[]> {
  const rows = await tx
    .select({
      order: marketplaceOrders,
      publicToken: qrCodes.publicToken,
      qrStatus: qrCodes.status,
      greetingId: greetings.id,
      greetingStatus: greetings.status,
      refundSuspended: sql<boolean>`coalesce(app_greeting_refund_suspended(${greetings.id}), false)`,
    })
    .from(marketplaceOrders)
    .leftJoin(qrCodes, eq(qrCodes.id, marketplaceOrders.qrCodeId))
    .leftJoin(greetings, eq(greetings.qrCodeId, marketplaceOrders.qrCodeId))
    .orderBy(desc(marketplaceOrders.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    ...r.order,
    publicToken: r.publicToken,
    qrStatus: r.qrStatus,
    greetingId: r.greetingId,
    greetingStatus: r.greetingStatus,
    refundSuspended: r.refundSuspended,
  }));
}

export async function getOrderView(tx: Tx, id: string): Promise<MarketplaceOrderView> {
  await getOrder(tx, id);
  const all = await tx
    .select({
      order: marketplaceOrders,
      publicToken: qrCodes.publicToken,
      qrStatus: qrCodes.status,
      greetingId: greetings.id,
      greetingStatus: greetings.status,
      refundSuspended: sql<boolean>`coalesce(app_greeting_refund_suspended(${greetings.id}), false)`,
    })
    .from(marketplaceOrders)
    .leftJoin(qrCodes, eq(qrCodes.id, marketplaceOrders.qrCodeId))
    .leftJoin(greetings, eq(greetings.qrCodeId, marketplaceOrders.qrCodeId))
    .where(eq(marketplaceOrders.id, id))
    .limit(1);
  const r = all[0]!;
  return {
    ...r.order,
    publicToken: r.publicToken,
    qrStatus: r.qrStatus,
    greetingId: r.greetingId,
    greetingStatus: r.greetingStatus,
    refundSuspended: r.refundSuspended,
  };
}

/** Audit history of one order, oldest first (who did what, when — ids and codes only). */
export async function getOrderHistory(tx: Tx, id: string) {
  return tx
    .select({
      action: auditLogs.action,
      actorId: auditLogs.actorId,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(and(eq(auditLogs.targetType, "marketplace_order"), eq(auditLogs.targetId, id)))
    .orderBy(auditLogs.createdAt);
}

/** Marketplace figures, per currency — never mixed into the GEL channel metrics. */
export async function getMarketplaceSummary(tx: Tx) {
  const rows = (await tx.execute(sql`
    select currency,
           count(*)::int as orders,
           count(*) filter (where status in ('ACTIVATED', 'FULFILLED', 'PARTIALLY_REFUNDED'))::int as live,
           count(*) filter (where status in ('RECORDED', 'VERIFIED', 'IN_PROGRESS', 'PREVIEW_SENT'))::int as open,
           count(*) filter (where status = 'CANCELED')::int as canceled,
           count(*) filter (where status = 'REFUNDED')::int as refunded,
           coalesce(sum(gross_amount_minor) filter (where status <> 'CANCELED'), 0)::bigint as gross,
           coalesce(sum(refunded_amount_minor), 0)::bigint as refunds,
           percentile_cont(0.5) within group (order by extract(epoch from (fulfilled_at - verified_at)) / 3600.0)
             filter (where fulfilled_at is not null) as median_hours
      from marketplace_orders group by currency order by currency`)) as unknown as {
    currency: string;
    orders: number;
    live: number;
    open: number;
    canceled: number;
    refunded: number;
    gross: string | number;
    refunds: string | number;
    median_hours: number | null;
  }[];
  return rows.map((r) => ({
    ...r,
    gross: Number(r.gross),
    refunds: Number(r.refunds),
    medianHours: r.median_hours == null ? null : Number(r.median_hours),
  }));
}
