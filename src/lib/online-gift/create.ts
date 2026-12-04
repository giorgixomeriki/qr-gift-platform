import "server-only";
import { sql } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { generatePublicToken } from "@/lib/security/public-token";
import { startGreeting } from "@/lib/greetings/start";
import { isUniqueViolation } from "@/lib/payments/service";

export type OnlineGiftErrorCode = "closed" | "capacity" | "failed";

export class OnlineGiftError extends Error {
  constructor(readonly code: OnlineGiftErrorCode, message: string = code) {
    super(message);
    this.name = "OnlineGiftError";
  }
}

/** Postgres error (raised by app_create_direct_online_qr) through drizzle's wrapper. */
function pgMessage(err: unknown): string {
  for (let e = err as { message?: string; cause?: unknown } | undefined, i = 0; e && i < 4; e = e.cause as typeof e, i++) {
    if (typeof e.message === "string" && e.message.startsWith("online_qr_")) return e.message;
  }
  return "";
}

/**
 * Mints a DIRECT_ONLINE QR identity (migrations/0033,
 * app_create_direct_online_qr: one card, owned by the house partner, never
 * physical inventory) and claims it at once through the ordinary start flow
 * (lib/greetings/start.ts) — the same DRAFT greeting, the same edit token,
 * the same /g/{token} editor and checkout as a scanned card.
 *
 * The public token uses the printed-card scheme (24 chars, ~120 bits). It is
 * the recipient URL; it is never enough to edit (that needs the edit-token
 * cookie) and the greeting is unreadable until a verified payment activates it.
 *
 * Returns the PLAINTEXT edit token exactly once — the caller sets it as the
 * HttpOnly cookie immediately and never logs or stores it.
 */
export async function createOnlineGift(): Promise<{ publicToken: string; greetingId: string; editToken: string }> {
  let publicToken: string | null = null;
  for (let attempt = 0; attempt < 3 && !publicToken; attempt++) {
    const candidate = generatePublicToken();
    try {
      await withPublicContext((tx) => tx.execute(sql`select app_create_direct_online_qr(${candidate}) as id`));
      publicToken = candidate;
    } catch (err) {
      if (isUniqueViolation(err, "qr_codes_public_token_unique")) continue; // ~2^-120: retry with a fresh token
      const msg = pgMessage(err);
      if (msg.startsWith("online_qr_channel_closed")) throw new OnlineGiftError("closed");
      if (msg.startsWith("online_qr_capacity")) throw new OnlineGiftError("capacity");
      throw err;
    }
  }
  if (!publicToken) throw new OnlineGiftError("failed", "Could not allocate an online QR token");

  const { greetingId, editToken } = await startGreeting(publicToken);
  return { publicToken, greetingId, editToken };
}
