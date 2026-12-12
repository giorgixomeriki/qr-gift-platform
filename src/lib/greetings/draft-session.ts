import "server-only";
import { sql } from "drizzle-orm";
import { db, type Tx } from "@/db/client";
import { env } from "@/lib/env";
import { hashEditToken } from "@/lib/security/edit-token";
import { deleteStorageObject } from "@/lib/storage/media";
import { logServerError } from "@/lib/log";
import { DraftExpiredError, InvalidEditTokenError, StaleDraftSessionError } from "./edit-errors";

export { DraftExpiredError, DRAFT_EXPIRED_MESSAGE, StaleDraftSessionError } from "./edit-errors";

/**
 * Physical draft expiry (migrations/0038, docs/drafts/PHYSICAL_DRAFT_EXPIRY.md).
 *
 * A printed card's draft with no MEANINGFUL edit for DRAFT_IDLE_TIMEOUT_SECONDS
 * (default 5 minutes) is erased by the database and the card returns to
 * AVAILABLE, so the next customer who picks the card off the shelf starts
 * clean. The rules (what protects a draft, what is erased) live in one SQL
 * function, app_expire_abandoned_draft; this module only decides WHEN to ask:
 *
 *   - lazily, whenever a draft is touched: the scan page, startGreeting, and
 *     every edit (withDraftSession / checkDraftSession), so an idle draft is
 *     gone the moment anyone looks at it, sweep or no sweep;
 *   - in bulk (sweepAbandonedDrafts): the admin and partner dashboards before
 *     they count, and the scheduled /api/cron/draft-expiry.
 *
 * Only edits move the clock (touch). Page loads, polling, signed-URL refreshes
 * and payment-return checks never do, so a background tab cannot keep a card.
 */

export type DraftExpiryOutcome =
  | "EXPIRED"
  | "NOT_FOUND"
  | "NOT_DRAFT"
  | "NOT_PHYSICAL"
  | "PARTNER_INACTIVE"
  | "ACTIVE_RECENTLY"
  | "UPLOAD_IN_PROGRESS"
  | "PAYMENT_OPEN"
  | "ORDER_BLOCKS";

type GuardResult = "OK" | "NOT_FOUND" | "TOKEN_MISMATCH" | "NOT_DRAFT" | "EXPIRED";

export function draftExpiryConfig() {
  return {
    enabled: env.PHYSICAL_DRAFT_EXPIRY_ENABLED === "1",
    idleSeconds: env.DRAFT_IDLE_TIMEOUT_SECONDS,
    uploadGraceSeconds: env.DRAFT_UPLOAD_GRACE_SECONDS,
    paymentGraceSeconds: env.DRAFT_PAYMENT_GRACE_SECONDS,
  };
}

async function runGuard(tx: Tx, greetingId: string, tokenHash: string, touch: boolean): Promise<GuardResult> {
  const c = draftExpiryConfig();
  const [row] = await tx.execute<{ result: GuardResult }>(
    sql`select app_draft_session_guard(${greetingId}::uuid, ${tokenHash}, ${touch}, ${c.idleSeconds}::int, ${c.uploadGraceSeconds}::int, ${c.paymentGraceSeconds}::int, ${c.enabled}) as result`,
  );
  return row?.result ?? "NOT_FOUND";
}

function refusal(result: Exclude<GuardResult, "OK">): Error {
  switch (result) {
    case "EXPIRED":
      return new DraftExpiredError();
    case "NOT_DRAFT":
      return new InvalidEditTokenError("Greeting is no longer editable");
    case "NOT_FOUND":
      return new InvalidEditTokenError("Greeting not found");
    case "TOKEN_MISMATCH":
      return new StaleDraftSessionError();
  }
}

/**
 * THE way to write to a draft. One transaction that:
 *   1. runs app_draft_session_guard, which locks the greeting row, checks the
 *      token is still this draft's token, lazily expires an idle draft, and
 *      (touch) records the edit as activity;
 *   2. sets the edit-session context (app.editable_greeting_id + the token
 *      hash the 0038 triggers demand for every write);
 *   3. runs `fn` while the row lock is held, so no expiry can land between
 *      the check and the write.
 * An expired draft's transaction still commits (the expiry is kept), then the
 * caller gets DraftExpiredError.
 */
export async function withDraftSession<T>(
  greetingId: string,
  editToken: string,
  opts: { touch: boolean },
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const tokenHash = hashEditToken(editToken);
  type Outcome = { refused: Exclude<GuardResult, "OK"> } | { value: T };
  const outcome = await db.transaction(async (tx): Promise<Outcome> => {
    const result = await runGuard(tx, greetingId, tokenHash, opts.touch);
    if (result !== "OK") return { refused: result };
    await tx.execute(sql`select set_config('app.editable_greeting_id', ${greetingId}, true)`);
    await tx.execute(sql`select set_config('app.edit_session_hash', ${tokenHash}, true)`);
    return { value: await fn(tx) };
  });
  if ("refused" in outcome) {
    if (outcome.refused === "EXPIRED") await processDraftMediaCleanup().catch(() => {});
    throw refusal(outcome.refused);
  }
  return outcome.value;
}

/** Guard only: authorizes (and with touch, records activity) without writing anything else. */
export async function checkDraftSession(greetingId: string, editToken: string, opts: { touch: boolean }): Promise<void> {
  await withDraftSession(greetingId, editToken, opts, async () => undefined);
}

/**
 * Expires this one card's draft if it is abandoned. Safe to call for any card
 * (an active, paid, online or protected draft answers something other than
 * EXPIRED and is left alone). True when the card is AVAILABLE again.
 */
export async function expireDraftIfAbandoned(qrCodeId: string, trigger: "scan" | "start"): Promise<boolean> {
  const c = draftExpiryConfig();
  if (!c.enabled) return false;
  const [row] = await db.execute<{ outcome: DraftExpiryOutcome }>(
    sql`select app_expire_abandoned_draft(${qrCodeId}::uuid, ${c.idleSeconds}::int, ${c.uploadGraceSeconds}::int, ${c.paymentGraceSeconds}::int, ${trigger}) as outcome`,
  );
  if (row?.outcome !== "EXPIRED") return false;
  await processDraftMediaCleanup().catch(() => {});
  return true;
}

export type SweepSummary = { examined: number; expired: number; protected: Partial<Record<DraftExpiryOutcome, number>>; media: MediaCleanupSummary };

/** Expires every abandoned physical draft (bounded), then empties the media queue. */
export async function sweepAbandonedDrafts(limit = 200): Promise<SweepSummary> {
  const c = draftExpiryConfig();
  const summary: SweepSummary = { examined: 0, expired: 0, protected: {}, media: { deleted: 0, failed: 0 } };
  if (c.enabled) {
    const rows = await db.execute<{ qr_code_id: string; outcome: DraftExpiryOutcome }>(
      sql`select qr_code_id, outcome from app_expire_abandoned_drafts(${c.idleSeconds}::int, ${c.uploadGraceSeconds}::int, ${c.paymentGraceSeconds}::int, ${limit}::int)`,
    );
    for (const r of rows) {
      summary.examined++;
      if (r.outcome === "EXPIRED") summary.expired++;
      else summary.protected[r.outcome] = (summary.protected[r.outcome] ?? 0) + 1;
    }
  }
  summary.media = await processDraftMediaCleanup();
  return summary;
}

/** Dashboards: count after the sweep, but never fail the page because of it. */
export async function sweepAbandonedDraftsQuietly(): Promise<void> {
  try {
    await sweepAbandonedDrafts(100);
  } catch (err) {
    logServerError("draftExpirySweep", err);
  }
}

export type MediaCleanupSummary = { deleted: number; failed: number };

/**
 * Deletes the storage objects of expired drafts' content. Each queued key is
 * an exact object in the expired greeting's own folder (the SQL queues no
 * other), skipped if any content row references it again, and deleted twice
 * (now, and after a signed upload URL can no longer be used). `remove` is for
 * tests; production uses the Storage API.
 */
export async function processDraftMediaCleanup(
  limit = 50,
  remove: (storageKey: string) => Promise<void> = deleteStorageObject,
): Promise<MediaCleanupSummary> {
  const due = await db.execute<{ id: string; storage_key: string }>(sql`select id, storage_key from app_claim_draft_media_cleanup(${limit}::int)`);
  const summary: MediaCleanupSummary = { deleted: 0, failed: 0 };
  for (const item of due) {
    try {
      await remove(item.storage_key);
      await db.execute(sql`select app_finish_draft_media_cleanup(${item.id}::uuid, true, null)`);
      summary.deleted++;
    } catch (err) {
      summary.failed++;
      const message = err instanceof Error ? err.message : String(err);
      await db.execute(sql`select app_finish_draft_media_cleanup(${item.id}::uuid, false, ${message})`).catch(() => {});
      logServerError("draftMediaCleanup", err, { id: item.id });
    }
  }
  return summary;
}
