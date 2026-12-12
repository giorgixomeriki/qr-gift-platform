"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { sql } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { enforceRateLimit, getClientIp, RateLimitedError } from "@/lib/rate-limit";
import { logServerError } from "@/lib/log";
import { resolveQrState } from "@/lib/qr/resolve-state";
import { notifySenderOfReaction } from "./sender-email";
import { REACTIONS, REPLY_MAX, reactionsEnabled } from "./reactions";

export type ReactionResult = { ok: true } | { ok: false; error: "disabled" | "invalid" | "limit" | "unavailable" | "failed" };

/**
 * A recipient's reaction (and optional reply) to the greeting behind this
 * link. The link is the capability, as for opening the greeting; the greeting
 * must be OPEN (paid, not scheduled, not refund-suspended — the database's
 * app_greeting_public_state). No account, no personal data. Rate-limited per
 * IP and per greeting; the database caps changes at 20 per greeting.
 */
export async function setReactionAction(publicToken: string, raw: { reaction?: unknown; reply?: unknown }): Promise<ReactionResult> {
  if (!reactionsEnabled()) return { ok: false, error: "disabled" };
  const reaction = typeof raw.reaction === "string" && (REACTIONS as readonly string[]).includes(raw.reaction) ? raw.reaction : null;
  const reply = typeof raw.reply === "string" ? raw.reply.replace(/\s+/g, " ").trim() : "";
  if (!reaction || reply.length > REPLY_MAX || /\p{Cc}/u.test(reply) || typeof publicToken !== "string" || publicToken.length > 200) return { ok: false, error: "invalid" };
  try {
    const ip = getClientIp(await headers());
    await enforceRateLimit({ key: `reaction:ip:${ip}`, limit: 12, windowSeconds: 600 });
    await enforceRateLimit({ key: `reaction:t:${publicToken}`, limit: 10, windowSeconds: 3_600 });
    const resolution = await resolveQrState(publicToken);
    if (resolution.kind !== "active") return { ok: false, error: "unavailable" };
    const ok = await withPublicContext(async (tx) => {
      const [state] = await tx.execute<{ state: string }>(sql`select app_greeting_public_state(${resolution.greetingId}::uuid) as state`);
      if (state?.state !== "OPEN") return false;
      const [row] = await tx.execute<{ ok: boolean }>(sql`select app_set_greeting_reaction(${publicToken}, ${reaction}, ${reply || null}) as ok`);
      return !!row?.ok;
    });
    if (!ok) return { ok: false, error: "unavailable" };
    // After the response: the recipient never waits for, or learns of, the sender's optional email.
    after(() => notifySenderOfReaction(resolution.greetingId));
    return { ok: true };
  } catch (err) {
    if (err instanceof RateLimitedError) return { ok: false, error: "limit" };
    logServerError("setReactionAction", err);
    return { ok: false, error: "failed" };
  }
}
