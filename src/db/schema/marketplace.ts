import { sql } from "drizzle-orm";
import { pgTable, uuid, text, integer, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { marketplaceOrderStatusEnum } from "./enums";
import { qrCodes } from "./qr";
import type { Marketplace } from "@/lib/marketplace/platforms";

/**
 * One external marketplace purchase (migrations/0034_marketplace_orders.sql,
 * widened to several channels + fees by 0037_multi_marketplace.sql).
 * Admin-only. The constraints, the status trigger, the unique receipt index
 * and the two SECURITY DEFINER functions (mint a QR, activate) live in that
 * migration. No buyer personal data is stored here.
 */
export const marketplaceOrders = pgTable(
  "marketplace_orders",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    marketplace: text("marketplace").notNull().$type<Marketplace>(),
    externalOrderId: text("external_order_id").notNull(),
    externalTransactionId: text("external_transaction_id"),
    listingRef: text("listing_ref").notNull(),
    productKind: text("product_kind").notNull().$type<"STANDARD" | "CUSTOM">(),
    currency: text("currency").notNull(),
    grossAmountMinor: integer("gross_amount_minor").notNull(),
    /** What the marketplace kept (0037). Recorded once; null until known. */
    marketplaceFeeMinor: integer("marketplace_fee_minor"),
    status: marketplaceOrderStatusEnum("status").notNull().default("RECORDED"),
    verificationMethod: text("verification_method").$type<"ADMIN_MANUAL" | "ETSY_API" | "GUMROAD_PING" | "PAYHIP_WEBHOOK">(),
    verifiedBy: uuid("verified_by"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verificationEvidence: jsonb("verification_evidence").notNull().default({}),
    qrCodeId: uuid("qr_code_id")
      .unique()
      .references(() => qrCodes.id, { onDelete: "restrict" }),
    refundedAmountMinor: integer("refunded_amount_minor").notNull().default(0),
    closingReason: text("closing_reason"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    fulfilledAt: timestamp("fulfilled_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [index("marketplace_orders_status_idx").on(t.status, t.createdAt)],
).enableRLS();

export type MarketplaceOrder = typeof marketplaceOrders.$inferSelect;
