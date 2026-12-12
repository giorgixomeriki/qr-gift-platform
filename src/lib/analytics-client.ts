import type { PublicFunnelEvent } from "@/lib/validation/analytics-events";

/**
 * Browser side of POST /api/funnel. Fire-and-forget; never throws, never
 * delays navigation (sendBeacon survives the page unloading on a link click).
 * Only the closed PublicFunnelEvent shape can be sent — no greeting content.
 */
export function trackFunnel(event: PublicFunnelEvent): void {
  try {
    const body = JSON.stringify(event);
    if (navigator.sendBeacon?.("/api/funnel", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/funnel", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
  } catch {
    /* analytics never breaks the page */
  }
}
