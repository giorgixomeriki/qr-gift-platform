import "server-only";
import { createHash, randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { env } from "@/lib/env";
import { hashEditToken } from "@/lib/security/edit-token";
import { emailDeliveryConfigured, sendEmail, type OutgoingEmail } from "@/lib/notify/email";
import { enforceRateLimit, RateLimitedError } from "@/lib/rate-limit";
import { logServerError, logServerWarning } from "@/lib/log";
import { generateSenderToken, hashSenderToken, senderAccessEnabled, senderLinkUrl } from "./sender-access";
import kaMessages from "@/messages/ka.json";
import enMessages from "@/messages/en.json";

/**
 * Optional emails to a greeting's sender, over the same Resend transport as
 * the partner emails but from SENDER_EMAIL_FROM. OFF unless that is set and
 * SENDER_EMAIL_ENABLED=1 as well as SENDER_ACCESS_ENABLED=1 — the published privacy policy must describe these
 * emails before it is switched on.
 *
 * Three messages only: a verification code, the sender's own private link
 * (after the address is verified), and "there is a reaction / reply". None
 * ever contains the greeting, the reaction or the reply.
 */
export function senderEmailEnabled(): boolean {
  return senderAccessEnabled() && process.env.SENDER_EMAIL_ENABLED === "1" && emailDeliveryConfigured() && env.SENDER_EMAIL_FROM !== undefined;
}

type EmailLocale = "ka" | "en";
const COPY = { ka: kaMessages.senderAccess.mail, en: enMessages.senderAccess.mail } as const;
const CONSENT = { ka: kaMessages.senderAccess.email.consent, en: enMessages.senderAccess.email.consent } as const;

/** Identifies the exact consent sentence the sender ticked (stored with the address). */
export function emailConsentSha256(locale: EmailLocale): string {
  return createHash("sha256").update(CONSENT[locale], "utf8").digest("hex");
}

export function generateEmailCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Bound to the greeting and the address, so a code can prove nothing else. */
export function hashEmailCode(greetingId: string, code: string): string {
  return hashEditToken(`sender-email-code:${greetingId}:${code}`);
}

/** Hard ceiling on all sender emails together, per UTC day: they share the Resend quota with partner sign-in emails. */
export async function enforceDailyEmailBudget(): Promise<void> {
  const configured = Number(process.env.SENDER_EMAIL_DAILY_LIMIT);
  await enforceRateLimit({ key: "sender-email:all", limit: Number.isInteger(configured) && configured >= 0 ? configured : 50, windowSeconds: 86_400, failClosed: true });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function compose(to: string, locale: EmailLocale, copy: { subject: string; body: string; button?: string }, opts: { link?: string; code?: string; footer: string; key: string }): OutgoingEmail {
  const { link, code, footer, key } = opts;
  const text = [copy.body, "", ...(code ? [code, ""] : []), ...(link ? [`${copy.button}:`, link, ""] : []), footer, "", "QR STARR"].join("\n");
  const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"></head><body style="margin:0;background:#070b1f;padding:24px 12px;font-family:system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.55">
<div style="max-width:480px;margin:0 auto;background:#0c1433;border:1px solid #4b4333;border-radius:18px;padding:28px 24px;color:#f4efe4">
<p style="margin:0 0 18px;color:#e2bf78;font-size:12px;letter-spacing:3px">QR STARR</p>
<p style="margin:0 0 20px;font-size:16px">${escapeHtml(copy.body)}</p>
${code ? `<p style="margin:0 0 20px;font-size:30px;letter-spacing:8px;color:#f5dca6"><strong>${code}</strong></p>` : ""}${
    link ? `<p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="display:inline-block;background:#e2bf78;color:#1a1408;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(copy.button ?? "")}</a></p>` : ""
  }
<p style="margin:0;font-size:13px;color:#b9bdd0">${escapeHtml(footer)}</p>
</div></body></html>`;
  return { to, from: env.SENDER_EMAIL_FROM, subject: copy.subject, text, html, idempotencyKey: key, headers: { "X-Entity-Ref-ID": key } };
}

export async function sendVerificationCode(to: string, locale: EmailLocale, code: string): Promise<void> {
  const c = COPY[locale];
  await enforceDailyEmailBudget();
  await sendEmail(compose(to, locale, c.code, { code, footer: c.codeFooter, key: `sender-code-${crypto.randomUUID()}` }));
}

export async function sendPrivateLink(to: string, locale: EmailLocale, token: string): Promise<void> {
  const c = COPY[locale];
  await enforceDailyEmailBudget();
  await sendEmail(compose(to, locale, c.link, { link: senderLinkUrl(token), footer: c.linkFooter, key: `sender-link-${crypto.randomUUID()}` }));
}

/**
 * After a recipient's reaction was saved: tells the sender, if they asked to
 * be told. Runs after the response (next/server after) and never throws — the
 * recipient's reaction must not depend on it. The database claims each
 * notification once (app_sender_notification_claim): one for the first
 * reaction, one for the first reply, however often they are changed. The
 * email carries its own fresh private link; only its hash is kept.
 */
export async function notifySenderOfReaction(greetingId: string): Promise<void> {
  if (!senderEmailEnabled()) return;
  const token = generateSenderToken();
  const hash = hashSenderToken(token);
  try {
    const [claim] = await withPublicContext((tx) =>
      tx.execute<{ email: string; locale: EmailLocale; kind: "reaction" | "reply" }>(sql`select email, locale, kind from app_sender_notification_claim(${greetingId}::uuid, ${hash})`),
    );
    if (!claim) return;
    const locale: EmailLocale = claim.locale === "en" ? "en" : "ka";
    const c = COPY[locale];
    try {
      await enforceDailyEmailBudget();
      await sendEmail(compose(claim.email, locale, c[claim.kind], { link: senderLinkUrl(token), footer: c.notifyFooter, key: `sender-${claim.kind}-${hash.slice(0, 32)}` }));
    } catch (err) {
      await withPublicContext((tx) => tx.execute(sql`select app_sender_notification_release(${greetingId}::uuid, ${hash}, ${claim.kind})`));
      if (err instanceof RateLimitedError) logServerWarning("notifySenderOfReaction", "daily-limit", { greetingId });
      else throw err;
    }
  } catch (err) {
    logServerError("notifySenderOfReaction", err, { greetingId });
  }
}
