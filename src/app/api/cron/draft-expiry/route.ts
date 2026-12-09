import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { logServerError } from "@/lib/log";
import { sweepAbandonedDrafts } from "@/lib/greetings/draft-session";

/**
 * Scheduled sweep of abandoned physical-card drafts (migrations/0038) and of
 * their media. Not required for correctness: every scan, start and edit
 * expires an idle draft on the spot. The sweep keeps the dashboards' counts
 * current when nobody touches a card, and finishes the media queue (second
 * pass after signed upload URLs have lapsed).
 *
 * `Authorization: Bearer $CRON_SECRET`, like /api/cron/payments-reconcile;
 * 404 while CRON_SECRET is unset. Counts only in the response. No admin
 * identity is needed: the database functions decide everything.
 */
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
let inFlight = false;

function authorized(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!env.CRON_SECRET) return new Response("Not found", { status: 404, headers });
  if (!authorized(request.headers.get("authorization"), env.CRON_SECRET)) return new Response("Unauthorized", { status: 401, headers });
  if (inFlight) return Response.json({ error: "sweep already running" }, { status: 409, headers });
  inFlight = true;
  try {
    const summary = await sweepAbandonedDrafts(200);
    return Response.json(summary, { headers });
  } catch (err) {
    logServerError("draftExpiryCron", err);
    return Response.json({ error: "draft expiry sweep failed" }, { status: 500, headers });
  } finally {
    inFlight = false;
  }
}
