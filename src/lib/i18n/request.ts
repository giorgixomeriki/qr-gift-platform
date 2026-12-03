import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from "./config";
import { LOCALE_HEADER } from "./routing";

/**
 * Locale is deliberately NOT part of the URL: the permanent public QR URL
 * (`/g/{token}`) must stay identical regardless of language (architecture plan
 * §5, §15). This resolves a locale for the surrounding app chrome (partner/admin
 * dashboards) from the visitor's explicit choice (the NEXT_LOCALE cookie set by
 * the language switcher), else Georgian. Browser/device language
 * (Accept-Language) is deliberately ignored: Georgian is the product default
 * for every visitor until they pick English themselves.
 *
 * Exception — the public marketing pages carry their language in the URL
 * (routing.ts): middleware sets LOCALE_HEADER from the URL (and strips any
 * client-sent value), and that wins over the cookie, so `/en/about` is always
 * English and `/about` always Georgian for crawlers and shared links.
 *
 * The sender/recipient surfaces do NOT use this — they render in the greeting's
 * own `locale` column (or the partner's `defaultLocale` before one is set),
 * fetched explicitly per-request, since that locale belongs to the QR/greeting,
 * not to the visiting browser's preference.
 */
export default getRequestConfig(async () => {
  const urlLocale = (await headers()).get(LOCALE_HEADER) ?? undefined;
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;

  const locale: Locale = isLocale(urlLocale) ? urlLocale : isLocale(cookieLocale) ? cookieLocale : defaultLocale;

  // messages/site/<locale>.json holds the public information pages' copy
  // (site, about, service, pricing, contact, refunds, privacy, terms): long
  // form, so kept apart from the app's UI strings. Namespaces never overlap
  // (scripts/verify-site-content.ts).
  const [app, site] = await Promise.all([import(`../../messages/${locale}.json`), import(`../../messages/site/${locale}.json`)]);
  return { locale, messages: { ...app.default, ...site.default } };
});
