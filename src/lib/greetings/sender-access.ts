import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { EDIT_TOKEN_COOKIE_OPTIONS, editTokenCookieName, hashEditToken } from "@/lib/security/edit-token";
import { publicEnv } from "@/lib/env.public";
import { isGreetingExpired } from "./availability";
import { isOriginalSender } from "./recipient";
import { REACTIONS, reactionForSender, reactionsEnabled, type SenderReaction } from "./reactions";

/**
 * Private sender access (migrations/0046): a link that opens the sender's own
 * page for a greeting on any device, next to the edit-token cookie of the
 * browser that made it. OFF unless SENDER_ACCESS_ENABLED=1 (0046 must be
 * applied first); off, the sender is the original browser only, as before.
 *
 * The token travels in the link's #fragment: browsers never send that part to
 * a server, so it cannot reach request logs, the Referer header, analytics or
 * a chat app's link preview. /my-gift hands it to a server action, which
 * keeps it in an HttpOnly cookie; every request then re-checks its hash in
 * the database, so replacing or turning off the link ends access everywhere.
 */
export function senderAccessEnabled(): boolean {
  return process.env.SENDER_ACCESS_ENABLED === "1";
}

const COOKIE_PREFIX = "qr_sender_";
/** A phone's browser keeps a sender signed in to their own page for a year; the link itself does not expire. */
export const SENDER_COOKIE_OPTIONS = { ...EDIT_TOKEN_COOKIE_OPTIONS, maxAge: 60 * 60 * 24 * 365 };

export function senderCookieName(greetingId: string): string {
  return `${COOKIE_PREFIX}${greetingId}`;
}

/** 256 random bits. Only its hash is ever stored. */
export function generateSenderToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isSenderTokenShape(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

/** Keyed like edit tokens, in a separate domain: neither can ever stand in for the other. */
export function hashSenderToken(token: string): string {
  return hashEditToken(`sender-link:${token}`);
}

export function senderLinkUrl(token: string): string {
  return `${publicEnv.NEXT_PUBLIC_APP_URL}/my-gift#${token}`;
}

export function senderPagePath(greetingId: string): string {
  return `/my-gift/${greetingId}`;
}

export function isGreetingId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

/** What this browser presents for a greeting: hashes for SQL, and the link's token so its own sender can copy it again. */
export type SenderCredentials = { editHash: string | null; tokenHash: string | null; token: string | null };

export async function senderCredentials(greetingId: string): Promise<SenderCredentials> {
  const store = await cookies();
  const edit = store.get(editTokenCookieName(greetingId))?.value;
  const raw = store.get(senderCookieName(greetingId))?.value;
  const token = isSenderTokenShape(raw) ? raw : null;
  return { editHash: edit ? hashEditToken(edit) : null, tokenHash: token ? hashSenderToken(token) : null, token };
}

/** Is the private link this browser holds still in force? (The edit cookie does not count here.) */
export async function activeSenderToken(greetingId: string): Promise<string | null> {
  if (!senderAccessEnabled()) return null;
  const { token, tokenHash } = await senderCredentials(greetingId);
  if (!token) return null;
  const [row] = await withPublicContext((tx) => tx.execute<{ proof: string | null }>(sql`select app_sender_proof(${greetingId}::uuid, null, ${tokenHash}) as proof`));
  return row?.proof === "link" ? token : null;
}

/** The original browser, or (SENDER_ACCESS_ENABLED) any device that opened a private link in force. View only: never grants editing. */
export async function greetingSenderVia(greetingId: string): Promise<"edit" | "link" | null> {
  const store = await cookies();
  if (await isOriginalSender(greetingId, store.get(editTokenCookieName(greetingId))?.value)) return "edit";
  return (await activeSenderToken(greetingId)) ? "link" : null;
}

/** The reaction for whoever is this greeting's sender on this device (greetingSenderVia); null for anyone else. */
export async function reactionForThisSender(greetingId: string): Promise<SenderReaction | null> {
  if (senderAccessEnabled()) return (await loadSenderDashboard(greetingId))?.reaction ?? null;
  return reactionForSender(greetingId, (await cookies()).get(editTokenCookieName(greetingId))?.value);
}

export type SenderDashboard = {
  greetingId: string;
  via: "edit" | "link";
  status: "open" | "scheduled" | "expired" | "unavailable";
  /** Null when nothing may be shared any more (refunded, blocked, availability ended). */
  publicToken: string | null;
  online: boolean;
  activatedAt: Date | null;
  scheduled: { unlockAt: Date; timeZone: string } | null;
  openedAt: Date | null;
  reaction: SenderReaction | null;
  /** The private link this browser holds, if it is in force; only its own sender's page ever receives it. */
  linkUrl: string | null;
  link: "none" | "exists" | "revoked";
  email: string | null;
  notify: boolean;
  pendingEmail: string | null;
};

type DashboardRow = {
  proof: "edit" | "link";
  state: string;
  public_token: string | null;
  channel: string;
  activated_at: Date | string | null;
  unlock_at: Date | string | null;
  unlock_time_zone: string | null;
  opened_at: Date | string | null;
  reaction: string | null;
  reply: string | null;
  reacted_at: Date | string | null;
  link_exists: boolean;
  link_revoked: boolean;
  email: string | null;
  notify_enabled: boolean;
  pending_email: string | null;
};

/** "g•••@gmail.com": enough for the sender to recognise, useless to anyone else the link reached. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  return `${email.slice(0, 1)}•••${email.slice(at)}`;
}

const date = (v: Date | string | null) => (v === null ? null : new Date(v));

/** The sender's private page, or null for anyone who is not its sender (SQL decides: app_sender_dashboard). */
export async function loadSenderDashboard(greetingId: string): Promise<SenderDashboard | null> {
  if (!senderAccessEnabled() || !isGreetingId(greetingId)) return null;
  const cred = await senderCredentials(greetingId);
  if (!cred.editHash && !cred.tokenHash) return null;
  const [row] = await withPublicContext((tx) => tx.execute<DashboardRow>(sql`select * from app_sender_dashboard(${greetingId}::uuid, ${cred.editHash}, ${cred.tokenHash})`));
  if (!row) return null;
  const token = await activeSenderToken(greetingId);
  const open = row.state === "OPEN" || row.state === "SCHEDULED";
  const expired = open && isGreetingExpired(date(row.activated_at));
  const status = !open ? "unavailable" : expired ? "expired" : row.state === "SCHEDULED" ? "scheduled" : "open";
  const reaction = reactionsEnabled() && row.reaction && (REACTIONS as readonly string[]).includes(row.reaction) && row.reacted_at;
  return {
    greetingId,
    via: row.proof,
    status,
    publicToken: expired ? null : row.public_token,
    online: row.channel === "DIRECT_ONLINE",
    activatedAt: date(row.activated_at),
    scheduled: status === "scheduled" && row.unlock_at ? { unlockAt: new Date(row.unlock_at), timeZone: row.unlock_time_zone ?? "Asia/Tbilisi" } : null,
    openedAt: date(row.opened_at),
    reaction: reaction ? { reaction: row.reaction as SenderReaction["reaction"], reply: row.reply, updatedAt: new Date(row.reacted_at!).toISOString() } : null,
    linkUrl: token ? senderLinkUrl(token) : null,
    link: row.link_exists ? "exists" : row.link_revoked ? "revoked" : "none",
    email: row.email ? maskEmail(row.email) : null,
    notify: row.notify_enabled,
    pendingEmail: row.pending_email ? maskEmail(row.pending_email) : null,
  };
}
