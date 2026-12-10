/**
 * Client-safe currency rules for direct online gifts (docs/payments/MULTICURRENCY.md).
 * No server imports: shared by the server (which decides) and the switcher
 * (which only expresses a preference).
 *
 * The currency is a buyer PREFERENCE among a fixed set. It never carries an
 * amount: every amount is the server's `prices` row for that currency,
 * snapshotted into the order (lib/payments/service.ts). Physical partner
 * cards are always GEL, whatever this module suggests.
 */
export const SUPPORTED_CURRENCIES = ["GEL", "USD", "EUR"] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

/** Cookie holding the buyer's own manual choice (remembered for a year). */
export const CURRENCY_COOKIE = "qr_currency";
/**
 * Cookie holding only a two-letter country code (or "XX") that the browser
 * derived locally from its own time zone setting. The time zone itself is
 * never sent; no GPS, no IP lookup service.
 */
export const CURRENCY_TZ_COOKIE = "qr_cur_tz";

/**
 * Euro area members (21 since Bulgaria joined on 2026-01-01) plus the
 * territories that use the euro by agreement or de facto.
 */
export const EURO_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
  "AD", "MC", "SM", "VA", "ME", "XK",
  // French overseas departments and other euro-using EU territories with their own ISO codes.
  "GF", "GP", "MQ", "RE", "YT", "PM", "BL", "MF", "AX",
]);

/** Georgia → GEL, euro countries → EUR, anywhere else (or unknown) → USD. */
export function currencyForCountry(country: string | null | undefined): Currency {
  const c = (country ?? "").trim().toUpperCase();
  if (c === "GE") return "GEL";
  if (EURO_COUNTRIES.has(c)) return "EUR";
  return "USD";
}

/** A plausible ISO 3166-1 alpha-2 code ("XX"/"T1" etc. from CDNs mean unknown). */
export function normalizeCountry(value: string | null | undefined): string | null {
  const c = (value ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c) || c === "XX" || c === "ZZ") return null;
  return c;
}

/**
 * Best country guess from an Accept-Language header: the first tag with a
 * region ("de-AT" → AT), else Georgian ("ka" → GE: the language is spoken
 * essentially only in Georgia). Null when nothing usable is there.
 */
export function countryFromAcceptLanguage(header: string | null | undefined): string | null {
  if (!header) return null;
  const tags = header
    .split(",")
    .map((part) => part.split(";")[0]!.trim())
    .filter(Boolean);
  for (const tag of tags) {
    const region = /^[a-z]{2,3}[-_]([a-z]{2})(?:$|[-_])/i.exec(tag)?.[1];
    if (region) return normalizeCountry(region);
  }
  if (tags.some((t) => /^ka(?:$|[-_])/i.test(t))) return "GE";
  return null;
}

/**
 * IANA time zones that identify Georgia or a euro country. Anything else
 * maps to null (→ USD by the default rule), so the table only needs the
 * zones that change the answer.
 */
const ZONE_COUNTRY: Record<string, string> = {
  "Asia/Tbilisi": "GE",
  "Europe/Vienna": "AT", "Europe/Brussels": "BE", "Europe/Sofia": "BG", "Europe/Zagreb": "HR",
  "Asia/Nicosia": "CY", "Asia/Famagusta": "CY", "Europe/Nicosia": "CY", "Europe/Tallinn": "EE",
  "Europe/Helsinki": "FI", "Europe/Mariehamn": "AX", "Europe/Paris": "FR", "Europe/Berlin": "DE",
  "Europe/Busingen": "DE", "Europe/Athens": "GR", "Europe/Dublin": "IE", "Europe/Rome": "IT",
  "Europe/Riga": "LV", "Europe/Vilnius": "LT", "Europe/Luxembourg": "LU", "Europe/Malta": "MT",
  "Europe/Amsterdam": "NL", "Europe/Lisbon": "PT", "Atlantic/Madeira": "PT", "Atlantic/Azores": "PT",
  "Europe/Bratislava": "SK", "Europe/Ljubljana": "SI", "Europe/Madrid": "ES", "Africa/Ceuta": "ES",
  "Atlantic/Canary": "ES", "Europe/Andorra": "AD", "Europe/Monaco": "MC", "Europe/San_Marino": "SM",
  "Europe/Vatican": "VA", "Europe/Podgorica": "ME",
};

/** Country for a browser time zone, or null when the zone does not point to GE / a euro country. */
export function countryFromTimeZone(timeZone: string | null | undefined): string | null {
  return (timeZone && ZONE_COUNTRY[timeZone]) || null;
}

export type CurrencySource = "manual" | "geo" | "timezone" | "locale" | "default";

/**
 * The suggestion rule, in priority order:
 *   1. the buyer's own earlier choice (cookie);
 *   2. the hosting edge's country header, when the host provides one;
 *   3. the country the browser derived from its time zone;
 *   4. the browser's language region;
 *   5. USD.
 * Pure, so it is tested without a request.
 */
export function suggestCurrency(input: {
  cookie?: string | null;
  geoCountry?: string | null;
  tzCountry?: string | null;
  acceptLanguage?: string | null;
}): { currency: Currency; source: CurrencySource } {
  if (isCurrency(input.cookie)) return { currency: input.cookie, source: "manual" };
  const geo = normalizeCountry(input.geoCountry);
  if (geo) return { currency: currencyForCountry(geo), source: "geo" };
  // "XX" from the browser means "my zone is known and is neither GE nor euro" → USD.
  if (input.tzCountry === "XX") return { currency: "USD", source: "timezone" };
  const tz = normalizeCountry(input.tzCountry);
  if (tz) return { currency: currencyForCountry(tz), source: "timezone" };
  const lang = countryFromAcceptLanguage(input.acceptLanguage);
  if (lang) return { currency: currencyForCountry(lang), source: "locale" };
  return { currency: "USD", source: "default" };
}

/** Full currency name for the "exact amount and currency" line before payment. */
export const CURRENCY_SYMBOL: Record<Currency, string> = { GEL: "₾", USD: "$", EUR: "€" };
