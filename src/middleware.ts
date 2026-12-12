import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env.public";
import { buildContentSecurityPolicy, createNonce } from "@/lib/security/csp";
import { musicArtOrigins, spotifyEmbedEnabled, youtubeEmbedEnabled } from "@/lib/music/flag";
import { LOCALE_COOKIE } from "@/lib/i18n/config";
import { GREETING_TOKEN_HEADER, greetingTokenOf, isEnglishOnlyPath, isPublicPath, LOCALE_HEADER, localizedPath, splitEnglishPrefix } from "@/lib/i18n/routing";

/**
 * Two jobs:
 *
 * 1. Production Content-Security-Policy with a per-request nonce (every
 *    page). The policy goes on the REQUEST so Next.js can stamp the nonce on
 *    the inline scripts it streams, and on the RESPONSE so the browser
 *    enforces it. See lib/security/csp.ts for why a nonce is required. Not
 *    applied in development: React's dev runtime relies on eval, and the
 *    other security headers are production-only too (next.config.ts).
 *
 * 2. Standard @supabase/ssr session refresh, only on partner/admin routes —
 *    the sender/recipient surfaces have no Supabase session, so /g/* never
 *    pays for an auth round-trip.
 *
 * 3. Language URLs for the public pages (lib/i18n/routing.ts): `/en/...` is
 *    rewritten to the same page with the English locale forced through a
 *    request header (and remembered in the NEXT_LOCALE cookie); a Georgian
 *    URL forces Georgian, unless the visitor chose English, in which case a
 *    plain page view is redirected to its `/en` URL. Server-action POSTs are
 *    never redirected. Nothing else (/g, /gift/{token}, wizard, dashboards)
 *    changes.
 */
export async function middleware(request: NextRequest) {
  const csp =
    process.env.NODE_ENV === "production" ? buildContentSecurityPolicy(createNonce(), publicEnv.NEXT_PUBLIC_SUPABASE_URL, { spotifyEmbed: spotifyEmbedEnabled(), youtubeEmbed: youtubeEmbedEnabled(), musicArtOrigins: musicArtOrigins() }) : null;

  // Rebuilt from the request each time so cookie updates made below by the
  // Supabase client are forwarded along with the CSP header.
  const { pathname } = request.nextUrl;
  const locale = resolvePublicLocale(request);
  if (locale.redirect) return withCsp(NextResponse.redirect(locale.redirect, locale.status), csp);

  const forward = () => {
    const headers = new Headers(request.headers);
    if (csp) headers.set("content-security-policy", csp);
    if (locale.force) headers.set(LOCALE_HEADER, locale.force);
    else headers.delete(LOCALE_HEADER); // only public pages carry a language
    const greetingToken = greetingTokenOf(pathname);
    if (greetingToken) headers.set(GREETING_TOKEN_HEADER, greetingToken);
    else headers.delete(GREETING_TOKEN_HEADER);
    if (locale.rewrite) return NextResponse.rewrite(locale.rewrite, { request: { headers } });
    return NextResponse.next({ request: { headers } });
  };

  let response = forward();
  if (locale.remember) {
    response.cookies.set(LOCALE_COOKIE, locale.remember, { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365 });
  }

  if (pathname.startsWith("/partner") || pathname.startsWith("/admin")) {
    const supabase = createServerClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.SUPABASE_PUBLISHABLE_KEY, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = forward();
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    });
    await supabase.auth.getUser();
  }

  if (csp) response.headers.set("Content-Security-Policy", csp);
  return response;
}

function withCsp(response: NextResponse, csp: string | null) {
  if (csp) response.headers.set("Content-Security-Policy", csp);
  return response;
}

type PublicLocale = { force?: "ka" | "en"; rewrite?: URL; redirect?: URL; status?: 307 | 308; remember?: "en" };

/** See (3) above. Returns nothing for non-public paths. */
function resolvePublicLocale(request: NextRequest): PublicLocale {
  const { pathname } = request.nextUrl;
  const isPageView = (request.method === "GET" || request.method === "HEAD") && !request.headers.has("next-action");
  // From nextUrl, not request.url: the same origin Next routes on, so a rewrite stays internal (never proxied back through middleware).
  const to = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    return url;
  };

  // Next runs middleware again for the path a rewrite points to, with the
  // headers the first pass forwarded: keep the language it resolved from the
  // URL. (A client could send this header itself; it would only change the
  // language it sees — these pages are dynamic and never shared-cached.)
  const resolved = request.headers.get(LOCALE_HEADER);
  if ((resolved === "en" || resolved === "ka") && isPublicPath(pathname.replace(/\/+$/, "") || "/")) return { force: resolved };

  // `/ka` and `/ka/...` are never canonical: Georgian is unprefixed.
  if (pathname === "/ka" || pathname.startsWith("/ka/")) {
    const rest = pathname.slice(3) || "/";
    if (isPublicPath(rest)) return { redirect: to(rest), status: 308 };
    return {};
  }

  const en = splitEnglishPrefix(pathname);
  if (en) {
    if (!isPublicPath(en.path)) return { force: "en" }; // e.g. /en/nope: not a page; Next answers 404, in English
    return { force: "en", rewrite: to(en.path), remember: "en" };
  }

  const path = pathname.replace(/\/+$/, "") || "/";
  if (!isPublicPath(path)) return {};
  if (isEnglishOnlyPath(path)) return isPageView ? { redirect: to(localizedPath(path, "en")), status: 308 } : { force: "en" };
  if (isPageView && request.cookies.get(LOCALE_COOKIE)?.value === "en") return { redirect: to(localizedPath(path, "en")), status: 307 };
  return { force: "ka" };
}

export const config = {
  matcher: [
    {
      // Every page. Skips static files and API routes (JSON/CSV/SVG
      // responses execute no scripts), and prefetches (they reuse the
      // nonce-bearing document that triggered them).
      source: "/((?!api|_next/static|_next/image|fonts/|customer/|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    // Partner/admin keep the session refresh on every request, prefetches
    // included — exactly as before the CSP moved here.
    "/partner/:path*",
    "/admin/:path*",
  ],
};
