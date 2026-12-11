"use server";

import { headers } from "next/headers";
import { enforceRateLimit, getClientIp, RateLimitedError } from "@/lib/rate-limit";
import { logServerError } from "@/lib/log";
import { writerDailyLimit, writerEnabled, writerRequestSchema, writingProvider, WriterError } from "@/lib/ai/writer";
import { verifyGreetingEditAccess } from "./access";
import { getEditToken } from "./edit-token-cookie";

export type WriterResult = { ok: true; text: string } | { ok: false; error: "disabled" | "invalid" | "limit" | "refused" | "failed" };

/**
 * The AI writing assistant (lib/ai/writer.ts). Only the sender of a DRAFT
 * (edit-token cookie) may ask, and only for that draft; nothing is stored
 * — the text comes back to the sender, who edits it and decides whether to
 * insert it. Limits: 6/min and 40/day per greeting, 20/hour per IP, and a
 * global daily cap that fails closed (the cost ceiling).
 */
export async function writeGreetingAction(greetingId: string, raw: unknown): Promise<WriterResult> {
  if (!writerEnabled()) return { ok: false, error: "disabled" };
  const parsed = writerRequestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    await verifyGreetingEditAccess(greetingId, await getEditToken(greetingId));
    const ip = getClientIp(await headers());
    await enforceRateLimit({ key: `ai-writer:g:${greetingId}`, limit: 6, windowSeconds: 60 });
    await enforceRateLimit({ key: `ai-writer:gd:${greetingId}`, limit: 40, windowSeconds: 86_400 });
    await enforceRateLimit({ key: `ai-writer:ip:${ip}`, limit: 20, windowSeconds: 3_600 });
    await enforceRateLimit({ key: "ai-writer:global", limit: writerDailyLimit(), windowSeconds: 86_400, failClosed: true });
    const text = await writingProvider().write(parsed.data);
    if (!text) return { ok: false, error: "failed" };
    return { ok: true, text };
  } catch (err) {
    if (err instanceof RateLimitedError) return { ok: false, error: "limit" };
    if (err instanceof WriterError) return { ok: false, error: err.code === "refused" ? "refused" : err.code === "disabled" ? "disabled" : "failed" };
    logServerError("writeGreetingAction", err, { greetingId });
    return { ok: false, error: "failed" };
  }
}
