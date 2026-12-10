import "server-only";
import { eq, sql } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { qrCodes, greetings } from "@/db/schema";
import { isGreetingExpired } from "@/lib/greetings/availability";

/** How the QR was acquired (migrations/0033): a printed card or a direct online gift. Never rendered to a recipient. */
export type QrChannel = "PHYSICAL_PARTNER" | "DIRECT_ONLINE" | "MARKETPLACE";
type Ids = { qrId: string; greetingId: string; partnerId: string; channel: QrChannel };

export type QrResolution =
  | { kind: "not_found" }
  | { kind: "available"; qrId: string; partnerId: string; channel: QrChannel }
  | ({ kind: "draft" } & Ids)
  | ({ kind: "active" } & Ids)
  /** Paid and activated, but past its availability window (lib/greetings/availability.ts). Nothing is deleted. */
  | ({ kind: "expired" } & Ids)
  /** Paid and activated, but the sender chose a later moment (migrations/0030): only the locked envelope and its countdown render. */
  | ({ kind: "scheduled" } & Ids)
  /** A confirmed full refund (Refund Model C): public access is suspended, the content is kept. Never re-opened by a schedule. */
  | ({ kind: "suspended" } & Ids)
  | { kind: "blocked" };

/**
 * The single place that turns a scanned public_token into "what should render
 * at /g/{token} right now" (architecture plan §2). No caller-supplied ID is
 * ever trusted here — the token IS the lookup key, resolved with zero actor
 * context (withPublicContext), consistent with the public QR identity model.
 * `partnerId` is returned (never rendered — only used server-side for
 * analytics attribution by the caller) so the dashboards' "scanned" figures
 * reflect real traffic; a "not_found"/"blocked" resolution never reaches this
 * far, so it carries no partnerId and cannot leak partner existence either way.
 *
 * Suspended partner (QA-04): no new commercial activity — an AVAILABLE card
 * can't be started and a DRAFT can't be continued to checkout, so both
 * resolve to "blocked". A greeting that is already ACTIVE (paid for) stays
 * readable by its recipient: suspension is about the partner's business,
 * not about taking away something a customer already bought. Central stock
 * is never suspended (migrations/0043), so its printed cards always scan.
 *
 * Refund Model C: an ACTIVE greeting whose purchase was fully refunded
 * (order REFUNDED, no PAID order — app_greeting_refund_suspended) resolves to
 * "suspended". A duplicate-charge refund or a partial refund does not.
 */
export async function resolveQrState(publicToken: string): Promise<QrResolution> {
  return withPublicContext(async (tx) => {
    const [qr] = await tx
      .select({
        id: qrCodes.id,
        status: qrCodes.status,
        partnerId: qrCodes.partnerId,
        channel: qrCodes.channel,
        deletedAt: qrCodes.deletedAt,
        partnerActive: sql<boolean>`app_partner_is_active(${qrCodes.partnerId})`,
      })
      .from(qrCodes)
      .where(eq(qrCodes.publicToken, publicToken))
      .limit(1);

    // A card removed with its deleted partner (migrations/0041) never existed, as far as the public can tell.
    if (!qr || qr.deletedAt !== null) return { kind: "not_found" };
    if (!qr.partnerActive && (qr.status === "AVAILABLE" || qr.status === "DRAFT")) return { kind: "blocked" };

    switch (qr.status) {
      case "AVAILABLE":
        return { kind: "available", qrId: qr.id, partnerId: qr.partnerId, channel: qr.channel };
      case "BLOCKED":
        // Never distinguish "blocked" from "never existed" beyond this point —
        // no internal IDs, moderation reasons, or sender info are exposed.
        return { kind: "blocked" };
      case "DRAFT":
      case "ACTIVE": {
        const [greeting] = await tx
          .select({
            id: greetings.id,
            status: greetings.status,
            activatedAt: greetings.activatedAt,
            // migrations/0029: the one authority for "fully refunded" (the content RLS policy enforces it too).
            refundSuspended: sql<boolean>`app_greeting_refund_suspended(${greetings.id})`,
          })
          .from(greetings)
          .where(eq(greetings.qrCodeId, qr.id))
          .limit(1);
        if (!greeting) return { kind: "blocked" }; // inconsistent state — fail closed, not found-shaped
        if (qr.status === "ACTIVE" && greeting.status === "ACTIVE") {
          const ids = { qrId: qr.id, greetingId: greeting.id, partnerId: qr.partnerId, channel: qr.channel };
          // The database decides, on its own clock (migrations/0030): the same
          // function gates the content table's RLS, so page and data agree.
          // Model C first, belt and braces: the direct authority, then the combined state.
          if (greeting.refundSuspended !== false) return { kind: "suspended", ...ids };
          const [access] = await tx.execute<{ state: string }>(sql`select app_greeting_public_state(${greeting.id}::uuid) as state`);
          if (access?.state === "SUSPENDED") return { kind: "suspended", ...ids };
          if (isGreetingExpired(greeting.activatedAt)) return { kind: "expired", ...ids };
          if (access?.state === "SCHEDULED") return { kind: "scheduled", ...ids };
          if (access?.state !== "OPEN") return { kind: "blocked" }; // fail closed
          return { kind: "active", ...ids };
        }
        return { kind: "draft", qrId: qr.id, greetingId: greeting.id, partnerId: qr.partnerId, channel: qr.channel };
      }
    }
  });
}
