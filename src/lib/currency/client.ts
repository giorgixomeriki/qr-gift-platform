"use client";

import { CURRENCY_TZ_COOKIE, countryFromTimeZone } from "./currency";

/**
 * Privacy-friendly country hint: the browser's own time-zone setting,
 * reduced locally to a two-letter country code ("GE", a euro country, or
 * "XX" for anywhere else). Only that code is stored; no location permission,
 * no IP lookup. Returns true when the cookie was written just now (the
 * server has not seen it yet).
 */
export function ensureTimeZoneCountryCookie(): boolean {
  if (typeof document === "undefined") return false;
  if (document.cookie.split("; ").some((c) => c.startsWith(`${CURRENCY_TZ_COOKIE}=`))) return false;
  let zone: string | undefined;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    zone = undefined;
  }
  const country = countryFromTimeZone(zone) ?? (zone ? "XX" : null);
  if (!country) return false;
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${CURRENCY_TZ_COOKIE}=${country}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax${secure}`;
  return true;
}
