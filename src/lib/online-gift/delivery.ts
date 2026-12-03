import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { withPublicContext } from "@/db/client";
import { greetings } from "@/db/schema";
import { resolveQrState } from "@/lib/qr/resolve-state";
import { publicQrUrl } from "@/lib/qr/asset";
import { isOriginalSender } from "@/lib/greetings/recipient";
import { editTokenCookieName } from "@/lib/security/edit-token";
import { isOnlineGiftToken } from "./session";

export type OnlineDelivery =
  /** Unknown token, a physical card, or a blocked QR: callers answer 404 (never say which). */
  | { kind: "not_found" }
  /** A real online gift, but this browser is not its sender. */
  | { kind: "no_access" }
  /** The sender's own gift, not paid yet: back to the editor / checkout. */
  | { kind: "draft"; publicToken: string }
  /** Paid (only a verified payment makes a greeting ACTIVE) — the QR and downloads may be shown. */
  | {
      kind: "ready";
      publicToken: string;
      greetingId: string;
      recipientUrl: string;
      /** Scheduled Reveal: the recipient sees the countdown until then. */
      scheduled: { unlockAt: Date; timeZone: string } | null;
    }
  /** Paid once, but no longer open: past its availability window, or fully refunded (Refund Model C). */
  | { kind: "unavailable"; reason: "expired" | "suspended" };

/**
 * The one authorization for the gift-delivery screen and its downloads
 * (/gift/{token}, /gift/{token}/qr, /gift/{token}/card).
 *
 *   - DIRECT_ONLINE QRs only. A printed card's QR is the card itself.
 *   - Only the gift's own sender: the HttpOnly edit-token cookie must match
 *     greetings.edit_token_hash (kept after activation for exactly this kind
 *     of "is this the sender" check — lib/greetings/recipient.ts).
 *   - "ready" only once the database says the greeting is ACTIVE (open or
 *     scheduled). Activation happens only in the verified payment path
 *     (webhook / reconciliation), never from the browser's return URL.
 *
 * The delivery screen reveals nothing beyond the recipient URL itself — no
 * edit token, no order or payment data.
 */
export async function loadOnlineDelivery(publicToken: string): Promise<OnlineDelivery> {
  if (!isOnlineGiftToken(publicToken)) return { kind: "not_found" };
  const resolution = await resolveQrState(publicToken);
  if (resolution.kind === "not_found" || resolution.kind === "blocked" || resolution.kind === "available") return { kind: "not_found" };
  if (resolution.channel !== "DIRECT_ONLINE") return { kind: "not_found" };

  const presented = (await cookies()).get(editTokenCookieName(resolution.greetingId))?.value;
  if (!(await isOriginalSender(resolution.greetingId, presented))) return { kind: "no_access" };

  switch (resolution.kind) {
    case "draft":
      return { kind: "draft", publicToken };
    case "expired":
    case "suspended":
      return { kind: "unavailable", reason: resolution.kind };
    case "active":
    case "scheduled": {
      let scheduled: { unlockAt: Date; timeZone: string } | null = null;
      if (resolution.kind === "scheduled") {
        const [row] = await withPublicContext((tx) =>
          tx.select({ unlockAt: greetings.unlockAt, timeZone: greetings.unlockTimeZone }).from(greetings).where(eq(greetings.id, resolution.greetingId)).limit(1),
        );
        if (row?.unlockAt) scheduled = { unlockAt: row.unlockAt, timeZone: row.timeZone ?? "Asia/Tbilisi" };
      }
      return { kind: "ready", publicToken, greetingId: resolution.greetingId, recipientUrl: publicQrUrl(publicToken), scheduled };
    }
  }
}
