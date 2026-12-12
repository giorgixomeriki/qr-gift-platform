import { sql } from "drizzle-orm";
import { pgTable, uuid, text, integer, timestamp, index, check, boolean, primaryKey } from "drizzle-orm/pg-core";
import { qrStatusEnum, qrDistributionStatusEnum, qrHandoverStatusEnum, qrChannelEnum, actorTypeEnum } from "./enums";
import { partners } from "./partners";

export const qrBatches = pgTable(
  "qr_batches",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "restrict" }),
    label: text("label").notNull(),
    quantity: integer("quantity").notNull(),
    exportedAt: timestamp("exported_at", { withTimezone: true }),
    /** migrations/0033: DIRECT_ONLINE exactly when the partner is the house online row (DB trigger). */
    channel: qrChannelEnum("channel").notNull().default("PHYSICAL_PARTNER"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => [
    // Hard backstop behind the app-layer quantity validation in
    // lib/validation/qr.ts — a batch's declared quantity must always match
    // how many qr_codes rows were actually generated for it.
    check("qr_batches_quantity_range", sql`${table.quantity} > 0 and ${table.quantity} <= 2000`),
  ],
).enableRLS();

/**
 * publicToken is the QR's permanent identity — the only thing ever printed on the
 * physical card (see architecture plan section 5). Generated with nanoid(24) at
 * batch-creation time: not sequential, not practically enumerable.
 *
 * Ownership: partner_id is denormalized from the batch for query/RLS speed,
 * but the DB guarantees it equals qr_batches.partner_id, and public_token /
 * batch_id / partner_id can never change after insert (migrations/0013,
 * trg_qr_codes_attribution) — a sold card's attribution is permanent.
 *
 * No `greeting_id` column here on purpose: `greetings.qr_code_id` is the single
 * FK direction, so QR<->greeting state can't desync into two disagreeing rows.
 */
export const qrCodes = pgTable(
  "qr_codes",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    publicToken: text("public_token").notNull().unique(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => qrBatches.id, { onDelete: "restrict" }),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "restrict" }),
    status: qrStatusEnum("status").notNull().default("AVAILABLE"),
    /** migrations/0033: always its batch's channel; immutable. Physical inventory = PHYSICAL_PARTNER only. */
    channel: qrChannelEnum("channel").notNull().default("PHYSICAL_PARTNER"),
    // Physical distribution — independent of `status` above (see
    // qrDistributionStatusEnum). A QR can be ACTIVE (scanned, paid, live) while
    // still NOT_DISTRIBUTED if it was never actually printed/shipped by the
    // partner — that's a data-quality signal worth keeping visible, not
    // something to auto-correct.
    distributionStatus: qrDistributionStatusEnum("distribution_status").notNull().default("NOT_DISTRIBUTED"),
    distributedAt: timestamp("distributed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    /**
     * migrations/0041: a card removed with its deleted partner but still
     * referenced by history (orders, handovers, scans). Never counted as
     * inventory, resolves as not found, never changes again.
     */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("qr_codes_partner_id_idx").on(table.partnerId),
    index("qr_codes_batch_id_idx").on(table.batchId),
    index("qr_codes_distribution_status_idx").on(table.distributionStatus),
  ],
).enableRLS();

/**
 * QR transfers (migrations/0026 + 0027). An admin scans or selects physical
 * cards and transfers them to a partner; ownership moves at once, atomically,
 * inside app_admin_transfer_qr_cards() — no partner step (0027). Rows from
 * the earlier two-step flow keep their statuses for history. All
 * transitions are guarded by DB triggers; see lib/qr/handovers.ts.
 */
export const qrHandovers = pgTable(
  "qr_handovers",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    fromPartnerId: uuid("from_partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "restrict" }),
    toPartnerId: uuid("to_partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "restrict" }),
    status: qrHandoverStatusEnum("status").notNull().default("PENDING"),
    quantity: integer("quantity").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull().unique(),
    note: text("note"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
    disputedAt: timestamp("disputed_at", { withTimezone: true }),
    disputedBy: uuid("disputed_by"),
    disputeReceivedCount: integer("dispute_received_count"),
    disputeNote: text("dispute_note"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by"),
    resolvedActorType: actorTypeEnum("resolved_actor_type"),
    resolutionNote: text("resolution_note"),
    resultBatchId: uuid("result_batch_id").references(() => qrBatches.id, { onDelete: "restrict" }),
  },
  (table) => [
    index("qr_handovers_to_partner_idx").on(table.toPartnerId, table.createdAt),
    index("qr_handovers_status_idx").on(table.status, table.createdAt),
  ],
).enableRLS();

export const qrHandoverItems = pgTable(
  "qr_handover_items",
  {
    handoverId: uuid("handover_id")
      .notNull()
      .references(() => qrHandovers.id, { onDelete: "restrict" }),
    qrCodeId: uuid("qr_code_id")
      .notNull()
      .references(() => qrCodes.id, { onDelete: "restrict" }),
    fromBatchId: uuid("from_batch_id")
      .notNull()
      .references(() => qrBatches.id, { onDelete: "restrict" }),
    reserved: boolean("reserved").notNull().default(true),
  },
  (table) => [primaryKey({ columns: [table.handoverId, table.qrCodeId] }), index("qr_handover_items_qr_idx").on(table.qrCodeId)],
).enableRLS();

/**
 * A partner's report that the physical count of a completed transfer does not
 * match (migrations/0027). Support only: it never changes ownership. Written
 * only by app_report_qr_handover_discrepancy(); read by admins and the
 * receiving partner.
 */
export const qrHandoverReports = pgTable(
  "qr_handover_reports",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    handoverId: uuid("handover_id")
      .notNull()
      .references(() => qrHandovers.id, { onDelete: "restrict" }),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partners.id, { onDelete: "restrict" }),
    reportedBy: uuid("reported_by").notNull(),
    receivedCount: integer("received_count"),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => [index("qr_handover_reports_handover_idx").on(table.handoverId, table.createdAt)],
).enableRLS();

/**
 * Tokens of cards removed with a deleted partner (migrations/0041), SHA-256
 * hashed: a DB trigger refuses to mint any of them again. No policies, no
 * grants: written only by app_admin_delete_partner().
 */
export const retiredQrTokens = pgTable("retired_qr_tokens", {
  tokenSha256: text("token_sha256").primaryKey(),
  qrCodeId: uuid("qr_code_id").notNull(),
  partnerId: uuid("partner_id").notNull(),
  removal: text("removal").notNull(),
  retiredBy: uuid("retired_by"),
  retiredAt: timestamp("retired_at", { withTimezone: true }).notNull().default(sql`now()`),
}).enableRLS();
