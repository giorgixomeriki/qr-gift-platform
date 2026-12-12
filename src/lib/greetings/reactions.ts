import "server-only";
import { sql } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { hashEditToken } from "@/lib/security/edit-token";

/**
 * Recipient reactions (migrations/0045). OFF unless REACTIONS_ENABLED=1 —
 * and 0045 must be applied before it is switched on. While off nothing
 * here touches the database and no reaction UI is shown.
 */
export const REACTIONS = ["heart", "love", "happy", "emotional", "thankful", "magical"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REPLY_MAX = 280;

export function reactionsEnabled(): boolean {
  return process.env.REACTIONS_ENABLED === "1";
}

export type SenderReaction = { reaction: Reaction; reply: string | null; updatedAt: string };

/** The original sender's view of the reaction (their edit token is the authority, checked in SQL). */
export async function reactionForSender(greetingId: string, editToken: string | undefined): Promise<SenderReaction | null> {
  if (!reactionsEnabled() || !editToken) return null;
  try {
    const rows = await withPublicContext((tx) =>
      tx.execute<{ reaction: string; reply: string | null; updated_at: Date | string }>(
        sql`select reaction, reply, updated_at from app_greeting_reaction_for_sender(${greetingId}::uuid, ${hashEditToken(editToken)})`,
      ),
    );
    const row = rows[0];
    if (!row || !(REACTIONS as readonly string[]).includes(row.reaction)) return null;
    return { reaction: row.reaction as Reaction, reply: row.reply, updatedAt: new Date(row.updated_at).toISOString() };
  } catch {
    // 0045 not applied yet, or the database is unreachable: the page renders without it.
    return null;
  }
}
