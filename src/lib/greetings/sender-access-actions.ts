"use server";

import { cookies, headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { withPublicContext } from "@/db/client";
import { greetings, qrCodes } from "@/db/schema";
import { enforceRateLimit, getClientIp, RateLimitedError } from "@/lib/rate-limit";
import { hashEditToken } from "@/lib/security/edit-token";
import { logServerError } from "@/lib/log";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n/config";
import { senderLocaleForToken } from "@/lib/i18n/recipient-locale";
import { activeSenderToken, generateSenderToken, hashSenderToken, isGreetingId, isSenderTokenShape, SENDER_COOKIE_OPTIONS, senderAccessEnabled, senderCookieName, senderCredentials, senderLinkUrl, senderPagePath } from "./sender-access";
import { emailConsentSha256, generateEmailCode, hashEmailCode, sendPrivateLink, senderEmailEnabled, sendVerificationCode } from "./sender-email";

/**
 * Server actions of the private sender page. Who the caller is comes only
 * from their HttpOnly cookies, and every function in the database checks it
 * again (migrations/0046). Nothing here logs a token, a code or an address.
 */
type Failure = { ok: false; error: "denied" | "limit" | "failed" | "invalid" | "wrong" | "expired" | "no_link" };

async function limitByIp(scope: string, limit: number, windowSeconds: number, failClosed = false) {
  await enforceRateLimit({ key: `${scope}:ip:${getClientIp(await headers())}`, limit, windowSeconds, failClosed });
}

async function run<T>(scope: string, greetingId: string | null, fn: () => Promise<T | Failure>): Promise<T | Failure> {
  if (!senderAccessEnabled() || (greetingId !== null && !isGreetingId(greetingId))) return { ok: false, error: "denied" };
  try {
    return await fn();
  } catch (err) {
    if (err instanceof RateLimitedError) return { ok: false, error: "limit" };
    logServerError(scope, err);
    return { ok: false, error: "failed" };
  }
}

/** /my-gift#token → this device's HttpOnly cookie and the page to open. A wrong, replaced or turned-off link: "denied". */
export async function openSenderLinkAction(token: string): Promise<{ ok: true; href: string } | Failure> {
  return run("openSenderLinkAction", null, async () => {
    await limitByIp("sender-open", 30, 600);
    if (!isSenderTokenShape(token)) return { ok: false, error: "denied" };
    const found = await withPublicContext(async (tx) => {
      const [row] = await tx.execute<{ id: string | null }>(sql`select app_sender_resolve_link(${hashSenderToken(token)}) as id`);
      if (!row?.id) return null;
      const [qr] = await tx.select({ publicToken: qrCodes.publicToken }).from(greetings).innerJoin(qrCodes, eq(qrCodes.id, greetings.qrCodeId)).where(eq(greetings.id, row.id)).limit(1);
      return { id: row.id, publicToken: qr?.publicToken ?? null };
    });
    if (!found) return { ok: false, error: "denied" };
    const store = await cookies();
    store.set(senderCookieName(found.id), token, SENDER_COOKIE_OPTIONS);
    // A new device has no language choice yet: open in the language the sender bought in.
    if (!isLocale(store.get(LOCALE_COOKIE)?.value) && found.publicToken) {
      const locale = (await senderLocaleForToken(found.publicToken)) ?? undefined;
      if (isLocale(locale)) store.set(LOCALE_COOKIE, locale, { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365 });
    }
    return { ok: true, href: senderPagePath(found.id) };
  });
}

export type SenderLinkResult = { ok: true; state: "ready"; url: string } | { ok: true; state: "exists" | "revoked" } | Failure;

async function createLink(greetingId: string, replace: boolean): Promise<SenderLinkResult> {
  const cred = await senderCredentials(greetingId);
  const token = generateSenderToken();
  const [row] = await withPublicContext((tx) =>
    tx.execute<{ result: string }>(sql`select app_sender_link_create(${greetingId}::uuid, ${cred.editHash}, ${cred.tokenHash}, ${hashSenderToken(token)}, ${replace}) as result`),
  );
  if (row?.result === "exists" || row?.result === "revoked") return { ok: true, state: row.result };
  if (row?.result !== "created") return { ok: false, error: "denied" };
  (await cookies()).set(senderCookieName(greetingId), token, SENDER_COOKIE_OPTIONS);
  return { ok: true, state: "ready", url: senderLinkUrl(token) };
}

/** The link to show after activation: this browser's own, else a first one for a verified sender. Never replaces one in force. */
export async function ensureSenderLinkAction(greetingId: string): Promise<SenderLinkResult> {
  return run("ensureSenderLinkAction", greetingId, async () => {
    await limitByIp("sender-link", 40, 600);
    const held = await activeSenderToken(greetingId);
    return held ? { ok: true, state: "ready", url: senderLinkUrl(held) } : createLink(greetingId, false);
  });
}

/** A new private link; every earlier one (also those in emails) stops working on every device at once. */
export async function rotateSenderLinkAction(greetingId: string): Promise<SenderLinkResult> {
  return run("rotateSenderLinkAction", greetingId, async () => {
    await limitByIp("sender-rotate", 10, 3_600);
    return createLink(greetingId, true);
  });
}

/** Turns private links off. Only the browser the greeting was made in keeps access. */
export async function revokeSenderLinkAction(greetingId: string): Promise<{ ok: true } | Failure> {
  return run("revokeSenderLinkAction", greetingId, async () => {
    await limitByIp("sender-rotate", 10, 3_600);
    const cred = await senderCredentials(greetingId);
    const [row] = await withPublicContext((tx) => tx.execute<{ ok: boolean }>(sql`select app_sender_link_revoke(${greetingId}::uuid, ${cred.editHash}, ${cred.tokenHash}) as ok`));
    if (!row?.ok) return { ok: false, error: "denied" };
    (await cookies()).delete(senderCookieName(greetingId));
    return { ok: true };
  });
}

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Sends a 6-digit code to the address. Only a paid greeting's own sender can, within tight limits. */
export async function startSenderEmailAction(greetingId: string, rawEmail: string, consent: boolean): Promise<{ ok: true } | Failure> {
  return run("startSenderEmailAction", greetingId, async () => {
    if (!senderEmailEnabled()) return { ok: false, error: "denied" };
    const email = emailSchema.safeParse(rawEmail);
    if (!email.success || consent !== true) return { ok: false, error: "invalid" };
    // The verified address receives the private link, so this browser must hold one.
    if (!(await activeSenderToken(greetingId))) return { ok: false, error: "no_link" };
    await limitByIp("sender-email", 6, 3_600, true);
    await enforceRateLimit({ key: `sender-email:g:${greetingId}`, limit: 4, windowSeconds: 3_600, failClosed: true });
    await enforceRateLimit({ key: `sender-email:to:${hashEditToken(`sender-email-address:${email.data}`).slice(0, 32)}`, limit: 5, windowSeconds: 86_400, failClosed: true });
    const locale = (await getLocale()) === "en" ? "en" : "ka";
    const code = generateEmailCode();
    const cred = await senderCredentials(greetingId);
    const [row] = await withPublicContext((tx) =>
      tx.execute<{ result: string }>(
        sql`select app_sender_email_start(${greetingId}::uuid, ${cred.editHash}, ${cred.tokenHash}, ${email.data}, ${locale}, ${hashEmailCode(greetingId, code)}, ${emailConsentSha256(locale)}) as result`,
      ),
    );
    if (row?.result !== "ok") return { ok: false, error: row?.result === "limit" ? "limit" : "denied" };
    await sendVerificationCode(email.data, locale, code);
    return { ok: true };
  });
}

/** The address as stored: for sending to it only, never returned to a browser (the page shows it masked). */
async function verifiedEmail(greetingId: string): Promise<string | null> {
  const cred = await senderCredentials(greetingId);
  const [row] = await withPublicContext((tx) => tx.execute<{ email: string | null }>(sql`select email from app_sender_dashboard(${greetingId}::uuid, ${cred.editHash}, ${cred.tokenHash})`));
  return row?.email ?? null;
}

/** The right code: the address is the sender's, notifications are on, and their private link is emailed to it. */
export async function verifySenderEmailAction(greetingId: string, rawCode: string): Promise<{ ok: true; linkSent: boolean } | Failure> {
  return run("verifySenderEmailAction", greetingId, async () => {
    if (!senderEmailEnabled()) return { ok: false, error: "denied" };
    await limitByIp("sender-email-code", 30, 3_600, true);
    const code = typeof rawCode === "string" ? rawCode.replace(/\s/g, "") : "";
    if (!/^\d{6}$/.test(code)) return { ok: false, error: "wrong" };
    const cred = await senderCredentials(greetingId);
    const [row] = await withPublicContext((tx) =>
      tx.execute<{ result: string }>(sql`select app_sender_email_verify(${greetingId}::uuid, ${cred.editHash}, ${cred.tokenHash}, ${hashEmailCode(greetingId, code)}) as result`),
    );
    if (row?.result !== "ok") return { ok: false, error: row?.result === "wrong" ? "wrong" : row?.result === "expired" ? "expired" : "denied" };
    // Verified either way; a failed send is reported so the sender can ask for the link again.
    const sent = await emailLink(greetingId).catch((err) => {
      if (!(err instanceof RateLimitedError)) logServerError("verifySenderEmailAction.link", err, { greetingId });
      return false;
    });
    return { ok: true, linkSent: sent };
  });
}

async function emailLink(greetingId: string): Promise<boolean> {
  const [token, to] = [await activeSenderToken(greetingId), await verifiedEmail(greetingId)];
  if (!token || !to) return false;
  await enforceRateLimit({ key: `sender-email:link:${greetingId}`, limit: 3, windowSeconds: 86_400, failClosed: true });
  await sendPrivateLink(to, (await getLocale()) === "en" ? "en" : "ka", token);
  return true;
}

/** "Email me my link" again, e.g. after making a new one. */
export async function emailSenderLinkAction(greetingId: string): Promise<{ ok: true } | Failure> {
  return run("emailSenderLinkAction", greetingId, async () => {
    if (!senderEmailEnabled()) return { ok: false, error: "denied" };
    return (await emailLink(greetingId)) ? { ok: true } : { ok: false, error: "no_link" };
  });
}

/** Notifications on or off, or forget the address. Works while sender emails are switched off, so leaving is always possible. */
export async function setSenderEmailAction(greetingId: string, change: "on" | "off" | "remove"): Promise<{ ok: true } | Failure> {
  return run("setSenderEmailAction", greetingId, async () => {
    await limitByIp("sender-email-set", 30, 600);
    const cred = await senderCredentials(greetingId);
    const [row] = await withPublicContext((tx) =>
      tx.execute<{ ok: boolean }>(sql`select app_sender_email_set(${greetingId}::uuid, ${cred.editHash}, ${cred.tokenHash}, ${change === "on"}, ${change === "remove"}) as ok`),
    );
    return row?.ok ? { ok: true } : { ok: false, error: "denied" };
  });
}

/** The recipient opened the envelope (recipient-view.tsx, once). The link is the capability, as for a reaction. */
export async function markGreetingOpenedAction(publicToken: string): Promise<void> {
  if (!senderAccessEnabled() || typeof publicToken !== "string" || !/^[A-Za-z0-9]{8,64}$/.test(publicToken)) return;
  try {
    await limitByIp("greeting-opened", 60, 600);
    await withPublicContext((tx) => tx.execute(sql`select app_mark_greeting_opened(${publicToken})`));
  } catch (err) {
    if (!(err instanceof RateLimitedError)) logServerError("markGreetingOpenedAction", err);
  }
}
