import { defaultLocale, type Locale } from "./config";

/**
 * Language in the URL — for the PUBLIC marketing pages only.
 *
 * Georgian (the default) keeps the historical, unprefixed URLs (`/about`), so
 * every printed card, shared link and bank-reviewed page stays valid. English
 * lives under `/en` (`/en/about`). Middleware rewrites `/en/...` to the same
 * page and forces the English locale through the LOCALE_HEADER request header.
 *
 * Everything else — `/g/{token}` (permanent QR URLs), `/gift/{token}`, the
 * wizard, partner and admin — stays language-neutral and keeps the cookie /
 * greeting-locale behaviour (request.ts). Deliberately a short allow-list: a
 * new public page opts in here, and sitemap.ts, hreflang and the switcher
 * follow automatically.
 */
export const LOCALE_HEADER = "x-qr-locale";
export const EN_PREFIX = "/en";

/**
 * Set by middleware on /g/{token} requests only (any client-sent value is
 * replaced or removed): lets the request locale follow the greeting's sender
 * when the visitor has made no choice of their own (request.ts).
 */
export const GREETING_TOKEN_HEADER = "x-qr-greeting-token";

/** The public token of a /g/{token} page, else null. */
export function greetingTokenOf(pathname: string): string | null {
  const m = /^\/g\/([A-Za-z0-9]{8,64})\/?$/.exec(pathname);
  return m ? m[1]! : null;
}

/** Pages that exist in both languages. Order = sitemap order. */
export const LOCALIZED_PATHS = ["/", "/how-it-works", "/pricing", "/about", "/contact", "/gift", "/terms", "/privacy", "/delivery-and-refunds", "/world-of-emotions", "/christmas-greetings", "/new-year-greetings", "/for-partners"] as const;

/** Pages that exist only in English (international landing). The unprefixed URL redirects to `/en/...`. */
export const EN_ONLY_PATHS = ["/digital-greetings"] as const;

export type PublicPath = (typeof LOCALIZED_PATHS)[number] | (typeof EN_ONLY_PATHS)[number];

const LOCALIZED = new Set<string>(LOCALIZED_PATHS);
const EN_ONLY = new Set<string>(EN_ONLY_PATHS);

export function isLocalizedPath(path: string): boolean {
  return LOCALIZED.has(path);
}

export function isEnglishOnlyPath(path: string): boolean {
  return EN_ONLY.has(path);
}

/** True for any public page that has a language-specific URL. */
export function isPublicPath(path: string): boolean {
  return LOCALIZED.has(path) || EN_ONLY.has(path);
}

/** `/en/about` → { locale: "en", path: "/about" }; `/en` → "/"; anything else → null. */
export function splitEnglishPrefix(pathname: string): { path: string } | null {
  if (pathname === EN_PREFIX || pathname === `${EN_PREFIX}/`) return { path: "/" };
  if (!pathname.startsWith(`${EN_PREFIX}/`)) return null;
  const rest = pathname.slice(EN_PREFIX.length).replace(/\/+$/, "");
  return { path: rest === "" ? "/" : rest };
}

/** The URL of a public page in a locale: ("/about","en") → "/en/about"; ("/","en") → "/en"; ka → unprefixed. */
export function localizedPath(path: string, locale: Locale): string {
  if (locale === defaultLocale && !EN_ONLY.has(path)) return path;
  return path === "/" ? EN_PREFIX : `${EN_PREFIX}${path}`;
}

/** The language-neutral page path for the current URL ("/en/pricing" → "/pricing"). */
export function publicPathOf(pathname: string): string {
  return splitEnglishPrefix(pathname)?.path ?? (pathname.replace(/\/+$/, "") || "/");
}

/** Locales a public page exists in. */
export function localesOf(path: string): Locale[] {
  if (EN_ONLY.has(path)) return ["en"];
  if (LOCALIZED.has(path)) return ["ka", "en"];
  return [];
}
