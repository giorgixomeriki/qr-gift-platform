import "server-only";
import { env } from "@/lib/env";
import { logServerError } from "@/lib/log";

/**
 * Operations alerts to one Telegram chat (docs/ops/PAYMENT_MONITORING.md).
 *
 * Content rule: callers pass counts, anomaly kinds, amounts and the first 8
 * characters of internal ids only. Never a name, email, phone, greeting text,
 * QR/edit token, card data, provider payload or secret. Telegram is an
 * outside service.
 *
 * Never throws and never blocks longer than DELIVERY_TIMEOUT_MS: a broken
 * alert channel must not fail a payment, a callback or a reconciliation run.
 * Unconfigured (no token or chat id): logs a structured line and returns false.
 */
export type OpsSeverity = "critical" | "warning" | "info";

const DELIVERY_TIMEOUT_MS = 5_000;
const TELEGRAM_API = "https://api.telegram.org";
const MAX_TEXT = 3_500; // Telegram's limit is 4096; leave room for the header.
const ICON: Record<OpsSeverity, string> = { critical: "🔴", warning: "🟠", info: "🔵" };

export function telegramConfigured(): boolean {
  return !!env.TELEGRAM_BOT_TOKEN && !!env.TELEGRAM_ALERT_CHAT_ID;
}

/** The message as sent: severity, a short title, the environment, then the body. Exported for tests. */
export function formatOpsMessage(severity: OpsSeverity, title: string, lines: string[]): string {
  let host = "unknown";
  try {
    host = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "").host || host;
  } catch {
    /* keep "unknown" */
  }
  const body = lines.join("\n");
  const text = `${ICON[severity]} ${severity.toUpperCase()} · ${title}\n${host} · ${new Date().toISOString().slice(0, 16)}Z\n\n${body}`;
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n…(truncated)` : text;
}

export async function sendOpsAlert(severity: OpsSeverity, title: string, lines: string[]): Promise<boolean> {
  const text = formatOpsMessage(severity, title, lines);
  if (!telegramConfigured()) {
    console.warn(JSON.stringify({ level: "warn", scope: "opsAlert", severity, title, delivered: false, timestamp: new Date().toISOString() }));
    return false;
  }
  try {
    // The token travels in the URL: in production only Telegram itself may receive it,
    // whatever TELEGRAM_API_BASE_URL says (that variable exists for local tests).
    const base = env.NODE_ENV === "production" ? TELEGRAM_API : env.TELEGRAM_API_BASE_URL.replace(/\/+$/, "");
    const response = await fetch(`${base}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_ALERT_CHAT_ID, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`telegram answered ${response.status}`);
    return true;
  } catch (err) {
    // Never the URL: it contains the bot token.
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    const status = err instanceof Error && /^telegram answered \d+$/.test(err.message) ? err.message : null;
    logServerError("opsAlert", new Error(timedOut ? "telegram timed out" : (status ?? "telegram delivery failed")), { severity, title });
    return false;
  }
}

/** Fire-and-forget form for request paths (callbacks, return pages): never awaited, never throws. */
export function notifyOps(severity: OpsSeverity, title: string, lines: string[]): void {
  void sendOpsAlert(severity, title, lines).catch(() => undefined);
}

/** First 8 characters of an internal id: enough to find it in the admin report, nothing more. */
export function shortId(id: string | null | undefined): string {
  return (id ?? "").slice(0, 8) || "-";
}

export function money(minor: number, currency = "GEL"): string {
  return `${(minor / 100).toFixed(2)} ${currency}`;
}
