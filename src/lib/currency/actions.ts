"use server";

import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { CURRENCY_COOKIE, isCurrency } from "./currency";
import { enabledCurrencies } from "./server";

/**
 * Remembers the buyer's manual currency choice. A preference, not a price:
 * anything outside GEL / USD / EUR is ignored, and the amount is always the
 * server's own price for that currency. Language is a separate cookie and is
 * never touched here.
 */
export async function setCurrencyPreferenceAction(currency: string): Promise<{ ok: boolean }> {
  if (!isCurrency(currency) || !enabledCurrencies().includes(currency) || enabledCurrencies().length < 2) return { ok: false };
  const cookieStore = await cookies();
  cookieStore.set(CURRENCY_COOKIE, currency, {
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return { ok: true };
}
