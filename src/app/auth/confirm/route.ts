import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { enforceRateLimit, getClientIp, RateLimitedError } from "@/lib/rate-limit";
import { publicEnv } from "@/lib/env.public";
import { recoveryRole, resetPasswordRedirect } from "@/lib/auth/recovery-redirect";

/**
 * Supabase email-link landing point (password recovery today; the same
 * pattern would serve email-confirmation links later). Exchanges the
 * short-lived `code` for a real session server-side, then redirects to the
 * actual "set a new password" screen.
 *
 * `next` is NEVER reflected as a raw redirect target — only "admin" or
 * "partner" are accepted, mapped to a fixed internal path. This is the
 * allowlisted-redirect requirement from the audit: a URL like
 * `?next=https://evil.example` cannot make this handler redirect anywhere
 * an attacker chose. The redirect origin is the configured NEXT_PUBLIC_APP_URL,
 * never request.url (on Render that is the internal localhost:10000 listener).
 */

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const role = recoveryRole(request.nextUrl.searchParams.get("next"));

  // AUTHENTICATION-SENSITIVE: this handler burns a Supabase auth call
  // (exchangeCodeForSession) per hit, keyed by IP since the code itself is
  // single-use and unauthenticated at this point. Fails open (see
  // checkRateLimit) so a rate-limit-store outage never blocks a real
  // password reset — Supabase's own [auth.rate_limit] remains the backstop.
  const ip = getClientIp(request.headers);
  try {
    await enforceRateLimit({ key: `auth-confirm:${ip}`, limit: 20, windowSeconds: 60 });
  } catch (err) {
    if (err instanceof RateLimitedError) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(err.retryAfterSeconds) } },
      );
    }
    throw err;
  }

  if (!code) {
    return NextResponse.redirect(resetPasswordRedirect(publicEnv.NEXT_PUBLIC_APP_URL, role, true));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(resetPasswordRedirect(publicEnv.NEXT_PUBLIC_APP_URL, role, true));
  }

  return NextResponse.redirect(resetPasswordRedirect(publicEnv.NEXT_PUBLIC_APP_URL, role));
}
