import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/db/client";

/**
 * Admin partner deletion (migrations/0041). The database decides everything —
 * which cards are removed, which are preserved, whether a bank payment is
 * still open — in app_partner_deletion_plan(); this module only calls the two
 * SECURITY DEFINER functions inside the caller's admin transaction.
 *
 * The confirmation dialog shows the preview's numbers and sends back the two
 * the admin confirmed (cards to delete, paid greetings preserved): if either
 * changed in between, nothing is deleted ("counts_changed").
 */
export type PartnerDeletionPreview = {
  partnerId: string;
  name: string;
  deleted: boolean;
  protected: boolean;
  qrToDelete: number;
  qrHardDelete: number;
  qrSoftDelete: number;
  draftsToRemove: number;
  mediaFiles: number;
  ordersToCancel: number;
  paidPreserved: number;
  otherPreserved: number;
  paymentPending: number;
  logins: number;
  pendingInvitations: number;
  publicLocations: number;
};

export type PartnerDeletionResult = {
  qrDeleted: number;
  qrHardDeleted: number;
  qrSoftDeleted: number;
  draftsRemoved: number;
  contentRemoved: number;
  mediaQueued: number;
  ordersCanceled: number;
  batchesRemoved: number;
  paidPreserved: number;
  otherPreserved: number;
  loginsRevoked: number;
  invitationsRevoked: number;
  locationsHidden: number;
};

export const PARTNER_DELETION_ERRORS = [
  "partner_delete_forbidden",
  "partner_not_found",
  "partner_protected",
  "partner_already_deleted",
  "payment_pending",
  "counts_changed",
] as const;
export type PartnerDeletionErrorCode = (typeof PARTNER_DELETION_ERRORS)[number];

export class PartnerDeletionError extends Error {
  constructor(readonly code: PartnerDeletionErrorCode) {
    super(code);
    this.name = "PartnerDeletionError";
  }
}

/** Maps the functions' P0001 messages to typed errors; anything else is rethrown. */
function mapError(err: unknown): never {
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    const message = e instanceof Error ? e.message : "";
    const code = PARTNER_DELETION_ERRORS.find((c) => message === c);
    if (code) throw new PartnerDeletionError(code);
    e = e instanceof Error ? (e as Error & { cause?: unknown }).cause : undefined;
  }
  throw err;
}

export async function previewPartnerDeletion(tx: Tx, partnerId: string): Promise<PartnerDeletionPreview> {
  try {
    const rows = await tx.execute<{ preview: PartnerDeletionPreview }>(
      sql`select app_admin_partner_deletion_preview(${partnerId}::uuid) as preview`,
    );
    return rows[0]!.preview;
  } catch (err) {
    mapError(err);
  }
}

export async function deletePartner(
  tx: Tx,
  partnerId: string,
  confirmed: { qrToDelete: number; paidPreserved: number },
): Promise<PartnerDeletionResult> {
  try {
    const rows = await tx.execute<{ result: PartnerDeletionResult }>(
      sql`select app_admin_delete_partner(${partnerId}::uuid, ${confirmed.qrToDelete}::int, ${confirmed.paidPreserved}::int) as result`,
    );
    return rows[0]!.result;
  } catch (err) {
    mapError(err);
  }
}
