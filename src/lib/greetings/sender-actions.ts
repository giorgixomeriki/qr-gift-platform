"use server";

import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { greetings } from "@/db/schema";
import { EDIT_TOKEN_COOKIE_OPTIONS, editTokenCookieName } from "@/lib/security/edit-token";
import { logServerError } from "@/lib/log";
import { isOriginalSender } from "./recipient";

/** How long the sender of an ACTIVE greeting keeps their view (reactions, confirmation, delivery). */
const SENDER_ACCESS_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * The original sender, looking at their own ACTIVE greeting, keeps that view
 * across browser restarts: their own httpOnly edit-token cookie (already
 * verified here against greetings.edit_token_hash) is re-issued with a
 * one-year lifetime instead of the 14-day draft lifetime. Nothing new is
 * granted: an ACTIVE greeting cannot be edited with the token (RLS and
 * verifyGreetingEditAccess are DRAFT-only); it only lets the sender see
 * their confirmation, the delivery page and the recipient's reaction.
 * Drafts keep the 14-day cookie. No cookie or a wrong one: nothing happens.
 */
export async function renewSenderAccessAction(greetingId: string): Promise<void> {
  if (typeof greetingId !== "string" || !/^[0-9a-f-]{36}$/i.test(greetingId)) return;
  try {
    const store = await cookies();
    const name = editTokenCookieName(greetingId);
    const token = store.get(name)?.value;
    if (!token || !(await isOriginalSender(greetingId, token))) return;
    const [row] = await withPublicContext((tx) => tx.select({ status: greetings.status }).from(greetings).where(eq(greetings.id, greetingId)).limit(1));
    if (row?.status !== "ACTIVE") return;
    store.set(name, token, { ...EDIT_TOKEN_COOKIE_OPTIONS, maxAge: SENDER_ACCESS_MAX_AGE });
  } catch (err) {
    logServerError("renewSenderAccessAction", err, { greetingId });
  }
}
