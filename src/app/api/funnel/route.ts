import { recordAnalyticsEvent } from "@/lib/analytics";
import { publicFunnelEventSchema } from "@/lib/validation/analytics-events";
import { publicEnv } from "@/lib/env.public";
import { logServerError } from "@/lib/log";

/**
 * Browser funnel beacon (docs/growth/WORLD_OF_EMOTIONS_2026-12-10.md §Analytics):
 * LANDING_VIEWED, DEMO_OPENED, REFERRAL_CLICKED only — the closed
 * publicFunnelEventSchema, so no greeting content, id or free text can be
 * recorded. Stores no IP and sets no cookie. Same-origin only, small bodies,
 * and a per-instance rate limit; it always answers 204 so it tells a caller
 * nothing. Analytics must never break a page, so failures are only logged.
 */
export const dynamic = "force-dynamic";

const MAX_BODY = 512;
const WINDOW_MS = 10 * 60_000;
const PER_CLIENT = 40;
const GLOBAL = 3_000;
const hits = new Map<string, { n: number; since: number }>();
let global = { n: 0, since: 0 };

function allowed(key: string, now: number): boolean {
  if (now - global.since > WINDOW_MS) global = { n: 0, since: now };
  if (++global.n > GLOBAL) return false;
  const h = hits.get(key);
  if (!h || now - h.since > WINDOW_MS) {
    if (hits.size > 5_000) hits.clear();
    hits.set(key, { n: 1, since: now });
    return true;
  }
  return ++h.n <= PER_CLIENT;
}

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin) return done();
  // The key lives only in this process's memory for the window; it is never stored.
  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allowed(key, Date.now())) return done();
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return done();
    const parsed = publicFunnelEventSchema.safeParse(JSON.parse(text));
    if (parsed.success) await recordAnalyticsEvent(parsed.data);
  } catch (err) {
    if (!(err instanceof SyntaxError)) logServerError("funnelBeacon", err);
  }
  return done();
}
