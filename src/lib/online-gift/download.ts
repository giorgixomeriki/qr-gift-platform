import "server-only";
import { enforceRateLimit, RateLimitedError } from "@/lib/rate-limit";
import { loadOnlineDelivery } from "./delivery";

/** Shared by the delivery downloads: the same gate as the delivery screen (not the creation flag — bought gifts stay deliverable), plus a per-gift rate limit. */
export async function authorizeDownload(token: string): Promise<{ ok: true; publicToken: string } | { ok: false; response: Response }> {
  const notFound = { ok: false as const, response: new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } }) };
  try {
    await enforceRateLimit({ key: `online-gift-download:${token}`, limit: 40, windowSeconds: 60 });
  } catch (err) {
    if (err instanceof RateLimitedError) return { ok: false, response: new Response("Too many requests", { status: 429, headers: { "Retry-After": String(err.retryAfterSeconds) } }) };
    throw err;
  }
  const delivery = await loadOnlineDelivery(token);
  if (delivery.kind !== "ready") return notFound;
  return { ok: true, publicToken: delivery.publicToken };
}

export function downloadHeaders(contentType: string, filename: string): HeadersInit {
  return {
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="${filename}"`,
    // Sender-only content: never stored by a shared cache.
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  };
}
