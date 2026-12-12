import "server-only";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/**
 * "Your gifts on this device": the public tokens of the online gifts this
 * browser started, newest first, so a buyer who closed the tab can find the
 * draft or the delivery screen again from /gift. The cookie holds public
 * tokens only — never an edit token. It is a convenience list, not an
 * authorization: every gift it names still needs that gift's own HttpOnly
 * edit-token cookie (lib/online-gift/delivery.ts) before anything is shown.
 */
export const ONLINE_GIFTS_COOKIE = "qr_online_gifts";
const MAX_REMEMBERED = 6;
const TOKEN_RE = /^[23456789A-HJ-NP-Z]{24}$/;

export const ONLINE_GIFTS_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 180,
};

export function isOnlineGiftToken(value: string): boolean {
  return TOKEN_RE.test(value);
}

export function parseRememberedGifts(raw: string | undefined): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(".").filter(isOnlineGiftToken))].slice(0, MAX_REMEMBERED);
}

export async function readRememberedGifts(): Promise<string[]> {
  return parseRememberedGifts((await cookies()).get(ONLINE_GIFTS_COOKIE)?.value);
}

/** Server Action / Route Handler only (cookies are read-only during render). */
export async function rememberGift(publicToken: string): Promise<void> {
  const store = await cookies();
  const next = [publicToken, ...parseRememberedGifts(store.get(ONLINE_GIFTS_COOKIE)?.value).filter((t) => t !== publicToken)].slice(0, MAX_REMEMBERED);
  store.set(ONLINE_GIFTS_COOKIE, next.join("."), ONLINE_GIFTS_COOKIE_OPTIONS);
}
