import "server-only";
import { cookies, headers } from "next/headers";
import { CURRENCY_COOKIE, CURRENCY_TZ_COOKIE, SUPPORTED_CURRENCIES, suggestCurrency, type Currency, type CurrencySource } from "./currency";

/**
 * Multicurrency online gifts (USD / EUR next to GEL): OFF unless
 * MULTICURRENCY_ENABLED=1. While off every surface and every new order is
 * GEL exactly as before. Read per request: switching needs no rebuild.
 * Physical partner cards are GEL either way (also enforced by the database,
 * migrations/0042).
 */
export function multicurrencyEnabled(): boolean {
  return process.env.MULTICURRENCY_ENABLED === "1";
}

/**
 * The currencies an online gift may be priced in right now: GEL always, plus
 * those listed in MULTICURRENCY_CURRENCIES (default "USD,EUR") while the flag
 * is on. Lets one currency be switched off alone (e.g. its BOG terminal is
 * not active) without touching the others.
 */
export function enabledCurrencies(): Currency[] {
  if (!multicurrencyEnabled()) return ["GEL"];
  const listed = (process.env.MULTICURRENCY_CURRENCIES ?? "USD,EUR").split(",").map((c) => c.trim().toUpperCase());
  return SUPPORTED_CURRENCIES.filter((c) => c === "GEL" || listed.includes(c));
}

/** The buyer's suggestion mapped onto what is enabled: a disabled EUR falls back to USD, then GEL. */
function availableFor(currency: Currency, enabled: Currency[]): Currency {
  if (enabled.includes(currency)) return currency;
  if (currency === "EUR" && enabled.includes("USD")) return "USD";
  return "GEL";
}

/**
 * Country headers some hosting edges add (none is a third-party lookup and
 * none needs browser permission). Whichever is present first is used.
 */
const GEO_HEADERS = ["cf-ipcountry", "x-vercel-ip-country", "cloudfront-viewer-country", "x-country-code"];

/**
 * The currency to show (and, at checkout, to price) for this request's
 * buyer. A preference only: amounts always come from the prices table.
 * GEL with source "default" while the feature is off.
 */
export async function requestCurrency(): Promise<{ currency: Currency; source: CurrencySource }> {
  const enabled = enabledCurrencies();
  if (enabled.length < 2) return { currency: "GEL", source: "default" };
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  const geoCountry = GEO_HEADERS.map((h) => headerList.get(h)).find((v) => !!v) ?? null;
  const s = suggestCurrency({
    cookie: cookieStore.get(CURRENCY_COOKIE)?.value,
    geoCountry,
    tzCountry: cookieStore.get(CURRENCY_TZ_COOKIE)?.value,
    acceptLanguage: headerList.get("accept-language"),
  });
  return { currency: availableFor(s.currency, enabled), source: s.source };
}
