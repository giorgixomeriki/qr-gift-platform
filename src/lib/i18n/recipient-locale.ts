import "server-only";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import type { Locale } from "./config";

/**
 * The language a recipient sees on /g/{token} when they have not chosen one
 * themselves (no NEXT_LOCALE cookie):
 *   1. the sender's language, from the checkout consent they accepted
 *      (migrations/0044, ACTIVE greetings only);
 *   2. for an ACTIVE greeting without one (marketplace or older orders), the
 *      browser's language: Georgian if Georgian is among its languages, else
 *      English;
 *   3. otherwise null: the caller keeps the Georgian product default. A card that
 *      isn't activated yet is being scanned by its sender, so nothing changes there.
 */
export const senderLocaleForToken = cache(async (publicToken: string): Promise<string | null> => {
  try {
    const [row] = await withPublicContext((tx) => tx.execute<{ locale: string | null }>(sql`select app_greeting_sender_locale(${publicToken}) as locale`));
    return row?.locale ?? null;
  } catch {
    return null; // never let language detection break the page
  }
});

export function browserLocale(acceptLanguage: string | null): Locale | null {
  if (!acceptLanguage?.trim()) return null;
  const tags = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { lang: (tag ?? "").split("-")[0] ?? "", q: q ? Number(q.slice(2)) : 1 };
    })
    .filter((t) => t.lang && t.lang !== "*" && t.q > 0);
  if (tags.length === 0) return null;
  return tags.some((t) => t.lang === "ka") ? "ka" : "en";
}

export function recipientLocale(senderLocale: string | null, acceptLanguage: string | null): Locale | null {
  if (senderLocale === "ka" || senderLocale === "en") return senderLocale;
  if (senderLocale === "") return browserLocale(acceptLanguage);
  return null;
}
