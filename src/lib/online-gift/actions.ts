"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { editTokenCookieName, EDIT_TOKEN_COOKIE_OPTIONS } from "@/lib/security/edit-token";
import { enforceRateLimit, getClientIp, RateLimitedError } from "@/lib/rate-limit";
import { resolveQrState } from "@/lib/qr/resolve-state";
import { isOriginalSender } from "@/lib/greetings/recipient";
import { logServerError } from "@/lib/log";
import { onlineGiftEnabled } from "./flag";
import { createOnlineGift, OnlineGiftError } from "./create";
import { readRememberedGifts, rememberGift } from "./session";

/**
 * "Create a digital gift" (POST only — a form on /gift; never a GET, so a
 * link preview, crawler or prefetch can't mint anything).
 *
 * Resume first: if this browser already has an unpaid online draft of its
 * own, it continues that one instead of minting another (unless the person
 * explicitly asked for a new gift). That is both the recovery path after a
 * closed tab and the first brake on unlimited unpaid drafts.
 *
 * Abuse limits (PUBLIC EXPENSIVE, fail-closed): 6 new online gifts per IP per
 * hour and 20 per day, behind the database's global cap of 500 per hour
 * (app_create_direct_online_qr). Media per draft is already bounded by the
 * existing upload limits (slots, sizes, per-greeting upload rate).
 */
export async function startOnlineGiftAction(formData: FormData): Promise<never> {
  if (!onlineGiftEnabled()) redirect("/");
  const fresh = formData.get("fresh") === "1";

  if (!fresh) {
    const resumable = await findResumableDraft();
    if (resumable) redirect(`/g/${resumable}`);
  }

  let created: Awaited<ReturnType<typeof createOnlineGift>>;
  try {
    const ip = getClientIp(await headers());
    await enforceRateLimit({ key: `online-gift:ip:${ip}`, limit: 6, windowSeconds: 60 * 60, failClosed: true });
    await enforceRateLimit({ key: `online-gift:ip-day:${ip}`, limit: 20, windowSeconds: 24 * 60 * 60, failClosed: true });
    created = await createOnlineGift();
  } catch (err) {
    if (err instanceof RateLimitedError) redirect("/gift?notice=busy");
    if (err instanceof OnlineGiftError) {
      logServerError("startOnlineGiftAction", err, { code: err.code });
      redirect(`/gift?notice=${err.code === "closed" ? "closed" : "busy"}`);
    }
    logServerError("startOnlineGiftAction", err);
    redirect("/gift?notice=error");
  }

  const store = await cookies();
  store.set(editTokenCookieName(created.greetingId), created.editToken, EDIT_TOKEN_COOKIE_OPTIONS);
  await rememberGift(created.publicToken);
  redirect(`/g/${created.publicToken}`);
}

/** The newest online gift of this browser that is still an unpaid draft it can edit. */
async function findResumableDraft(): Promise<string | null> {
  const store = await cookies();
  for (const token of await readRememberedGifts()) {
    const r = await resolveQrState(token);
    if (r.kind !== "draft" || r.channel !== "DIRECT_ONLINE") continue;
    if (await isOriginalSender(r.greetingId, store.get(editTokenCookieName(r.greetingId))?.value)) return token;
  }
  return null;
}
